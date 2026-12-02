"""Centro de Control interactivo (ipywidgets) y laboratorios de RNA, lógica difusa y AG para ARES-X.

Paneles del documento: A mapa (ruta planificada vs ejecutada), B telemetría con unidades/límites/validez,
C explicación por algoritmo, D historia filtrable y exportable, E controles. Vistas secundarias: Laboratorio RNA,
Laboratorio Difuso, Laboratorio Genético y Comparación de políticas. Todos los métodos públicos funcionan sin UI
(se usan en las pruebas automatizadas).
"""
from __future__ import annotations

import html
import os

import ipywidgets as widgets
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from IPython.display import display

from .config import ESCENARIOS, MODOS, PLANETAS, ConfigError, MissionConfig, SimParams, compatibilidad, validar_config
from .fuzzy import ENTRADAS, REGLAS, FuzzyController
from .genetic import PESOS_DEFAULT
from .perception import obtener_percepcion
from .supervisor import DESCRIPCION_VARIANTES, VARIANTES, Mission
from .viz import (plot_ablacion, plot_ag, plot_barrido_difuso, plot_difuso, plot_mapa, plot_matriz_confusion,
                  plot_rna, plot_rna_entrenamiento, plot_telemetria, tabla_candidatos, tabla_operaciones,
                  tabla_telemetria)
from .vista3d import Vista3D
from .world import CLASES, FEATURES

EVENTOS = ("tormenta_polvo", "sismo", "meteorito", "desprendimiento", "forzar_noche", "forzar_dia", "bateria_baja",
           "apagon_comunicaciones", "senal_anomala", "contacto_ficticio", "rafaga_viento", "corrosion_acida",
           "erupcion_volcanica", "geiser",
           "fallo_sensor:camara", "fallo_sensor:lidar", "fallo_sensor:imu", "fallo_sensor:bateria",
           "fallo_sensor:proximidad", "fallo_sensor:termometro", "restaurar_sensor:camara", "restaurar_sensor:lidar")
LAB_RNA = [("pendiente_deg", 8, 0, 80, 1), ("rugosidad", .3, 0, 1, .01), ("albedo", .3, 0, 1, .01),
           ("textura", .3, 0, 1, .01), ("inercia_termica", .5, 0, 1, .01), ("caida_m", .2, 0, 20, .1),
           ("granularidad", .3, 0, 1, .01)]
LAB_DIFUSO = {"distancia": 10, "bateria": 70, "inclinacion": 10, "temperatura": 20, "riesgo": .3, "incertidumbre": .3}
TITULOS = ("Mapa", "Telemetría", "Explicación", "Historia", "Laboratorio RNA", "Laboratorio Difuso",
           "Laboratorio Genético", "Comparación de políticas")


def _error(texto: str) -> str:
    return f"<b style='color:#b00020'>Configuración no válida:</b> {html.escape(texto)}"


class Dashboard:
    """Panel de control, inspección y exportación de una misión ARES-X."""

    def __init__(self):
        self.mision = None
        self.carpeta_exportacion = "exports"
        self._fc = FuzzyController()
        W = widgets
        # --- E: configuración
        self.planeta = W.Dropdown(options=list(PLANETAS), value="Marte", description="Planeta")
        self.modo = W.Dropdown(options=MODOS, value="rover", description="Modo")
        self.escenario = W.Dropdown(options=[(f"{k} ({v['dificultad']})", k) for k, v in ESCENARIOS.items()],
                                    value="accidentado", description="Escenario")
        self.semilla = W.IntText(value=7, description="Semilla")
        self.tam_mapa = W.IntSlider(value=24, min=10, max=60, description="Mapa")
        self.n_objetivos = W.IntSlider(value=6, min=0, max=10, description="Objetivos")
        self.n_refugios = W.IntSlider(value=1, min=0, max=4, description="Refugios")
        self.bateria_inicial = W.FloatSlider(value=100, min=0, max=100, step=1, description="Batería %")
        self.variante = W.Dropdown(options=[(f"{k}: {DESCRIPCION_VARIANTES[k]}", k) for k in VARIANTES],
                                   value="hibrido", description="Política")
        self.pasos_max = W.BoundedIntText(value=300, min=1, max=5000, description="Pasos máx")
        self.ficcion = W.Checkbox(value=False, description="Ficción alienígena")
        self.peso_ciencia = W.FloatSlider(value=PESOS_DEFAULT["ciencia"], min=0, max=2, step=.05, description="Peso ciencia")
        self.peso_riesgo = W.FloatSlider(value=PESOS_DEFAULT["riesgo"], min=0, max=2, step=.05, description="Peso riesgo")
        # --- E: ejecución, eventos y edición del mapa
        self.b_inicializar = W.Button(description="Inicializar", button_style="primary")
        self.b_paso = W.Button(description="Un paso")
        self.ejecutar_n = W.IntText(value=10, description="N pasos")
        self.b_ejecutar = W.Button(description="Ejecutar N")
        self.b_reiniciar = W.Button(description="Reiniciar")
        self.velocidad = W.IntSlider(value=1000, min=200, max=3000, step=100, description="Intervalo ms")
        self.play = W.Play(value=0, min=0, max=100000, step=1, interval=1000, description="Play")
        self._play_anterior = 0
        self.evento = W.Dropdown(options=EVENTOS, description="Evento")
        self.b_inyectar = W.Button(description="Inyectar evento")
        self.b_retornar, self.b_pausar, self.b_reanudar = (W.Button(description=d) for d in
                                                           ("Ordenar retorno", "Pausar misión", "Reanudar misión"))
        self.fila, self.columna = W.BoundedIntText(min=0, max=59, description="Fila"), W.BoundedIntText(min=0, max=59, description="Col")
        self.b_agregar = W.Button(description="Agregar barranco")
        self.fila_hacia, self.col_hacia = (W.BoundedIntText(min=0, max=59, description=d) for d in ("→ fila", "→ col"))
        self.b_mover = W.Button(description="Desplazar barranco")
        self.b_exportar = W.Button(description="Exportar CSV/JSON")
        self.b_repetir = W.Button(description="Reejecutar misma semilla")
        self.estado_html = W.HTML(value="<b>Sin misión inicializada.</b>")
        # --- salidas
        self.salida_mapa, self.salida_telemetria, self.salida_explicacion, self.salida_historia = (W.Output() for _ in range(4))
        self.salida_lab_rna, self.salida_lab_difuso, self.salida_ag, self.salida_comparacion = (W.Output() for _ in range(4))
        # --- D: historia
        self.hist_codigo = W.Dropdown(options=["(todos)"], description="Código")
        self.hist_accion = W.Dropdown(options=["(todas)"], description="Acción")
        self.hist_texto = W.Text(description="Texto")
        self.b_exportar_historia = W.Button(description="Exportar historia CSV")
        # --- laboratorios
        self.lab_sliders = {n: W.FloatSlider(value=v, min=lo, max=hi, step=st, description=n)
                            for n, v, lo, hi, st in LAB_RNA}
        self.lab_camara = W.Checkbox(value=True, description="Cámara disponible")
        self.lab_lidar = W.Checkbox(value=True, description="Lidar disponible")
        self.epoca = W.IntSlider(value=1, min=1, max=1, description="Época")
        self.lab_fuzzy_sliders = {
            n: W.FloatSlider(value=v, min=float(ENTRADAS[n].rango[0]), max=float(ENTRADAS[n].rango[1]),
                             step=max(.01, (ENTRADAS[n].rango[1] - ENTRADAS[n].rango[0]) / 200), description=n)
            for n, v in LAB_DIFUSO.items()}
        self.regla = W.Dropdown(options=[r.id for r in REGLAS], description="Regla")
        self.generacion = W.IntSlider(value=0, min=0, max=0, description="Generación")
        self.b_comparar = W.Button(description="Comparar políticas (misma semilla)")
        self.vista3d = Vista3D(al_mensaje=self._mensaje_3d)
        self._conectar()
        self.tabs = W.Tab(children=[
            self.salida_mapa, self.salida_telemetria, self.salida_explicacion,
            W.VBox([W.HBox([self.hist_codigo, self.hist_accion, self.hist_texto, self.b_exportar_historia]),
                    self.salida_historia]),
            W.VBox([W.HBox([W.VBox(list(self.lab_sliders.values())[:4]), W.VBox(list(self.lab_sliders.values())[4:]),
                            W.VBox([self.lab_camara, self.lab_lidar, self.epoca])]), self.salida_lab_rna]),
            W.VBox([W.HBox([W.VBox(list(self.lab_fuzzy_sliders.values())[:3]),
                            W.VBox(list(self.lab_fuzzy_sliders.values())[3:]), self.regla]), self.salida_lab_difuso]),
            W.VBox([self.generacion, self.salida_ag]),
            W.VBox([self.b_comparar, self.salida_comparacion])])
        for i, t in enumerate(TITULOS):
            self.tabs.set_title(i, t)
        self.tabs.observe(lambda _c: self._actualizar_vistas(), names="selected_index")
        controles = W.VBox([
            W.HBox([self.planeta, self.modo, self.escenario, self.semilla]),
            W.HBox([self.tam_mapa, self.n_objetivos, self.n_refugios, self.bateria_inicial]),
            W.HBox([self.variante, self.pasos_max, self.ficcion]),
            W.HBox([self.peso_ciencia, self.peso_riesgo]),
            W.HBox([self.b_inicializar, self.b_paso, self.ejecutar_n, self.b_ejecutar, self.b_reiniciar]),
            W.HBox([self.play, self.velocidad]),
            W.HBox([self.evento, self.b_inyectar, self.b_retornar, self.b_pausar, self.b_reanudar]),
            W.HBox([self.fila, self.columna, self.b_agregar, self.fila_hacia, self.col_hacia, self.b_mover]),
            W.HBox([self.b_exportar, self.b_repetir]), self.estado_html])
        self.layout = W.VBox([controles, self.vista3d, self.tabs])

    def _conectar(self) -> None:
        acciones = [
            (self.b_inicializar, self.inicializar), (self.b_reiniciar, self.inicializar), (self.b_paso, self.paso),
            (self.b_ejecutar, lambda: self.ejecutar(self.ejecutar_n.value)),
            (self.b_inyectar, lambda: self.inyectar(self.evento.value)),
            (self.b_retornar, lambda: self._comando("retornar")), (self.b_pausar, lambda: self._comando("pausar")),
            (self.b_reanudar, lambda: self._comando("reanudar")),
            (self.b_agregar, lambda: self.agregar_barranco(self.fila.value, self.columna.value)),
            (self.b_mover, lambda: self.mover_barranco((self.fila.value, self.columna.value),
                                                       (self.fila_hacia.value, self.col_hacia.value))),
            (self.b_exportar, self.exportar), (self.b_repetir, self.reejecutar_misma_semilla),
            (self.b_comparar, self.comparar_ablaciones), (self.b_exportar_historia, self.exportar_historia)]
        for boton, f in acciones:
            boton.on_click(lambda _b, f=f: f())
        self.play.observe(self._tick_play, names="value")
        self.play.observe(lambda c: setattr(self.vista3d, "reproduciendo", bool(c["new"])), names="playing")
        self.velocidad.observe(lambda c: setattr(self.vista3d, "duracion_ms", int(min(900, 0.7 * c["new"]))), names="value")
        self.velocidad.observe(lambda c: setattr(self.play, "interval", c["new"]), names="value")
        for w in (self.hist_codigo, self.hist_accion, self.hist_texto):
            w.observe(lambda _c: self._actualizar_historia(), names="value")
        for w in list(self.lab_sliders.values()) + [self.lab_camara, self.lab_lidar, self.epoca]:
            w.observe(lambda _c: self._vista_lab_rna(), names="value")
        for w in list(self.lab_fuzzy_sliders.values()) + [self.regla]:
            w.observe(lambda _c: self.actualizar_lab_difuso(), names="value")
        self.generacion.observe(lambda c: self.actualizar_lab_ag(c["new"]), names="value")

    # ------------------------------------------------------------------ configuración y ejecución
    def _configuracion(self) -> MissionConfig:
        return MissionConfig(planeta=self.planeta.value, modo=self.modo.value, escenario=self.escenario.value,
                             semilla=self.semilla.value, tam_mapa=self.tam_mapa.value,
                             n_objetivos=self.n_objetivos.value, n_refugios=self.n_refugios.value,
                             bateria_inicial_pct=float(self.bateria_inicial.value),
                             ficcion_alienigena=self.ficcion.value,
                             pesos_ag={"ciencia": float(self.peso_ciencia.value), "riesgo": float(self.peso_riesgo.value)},
                             params=SimParams(pasos_max=int(self.pasos_max.value)))

    def inicializar(self):
        """Valida y crea la misión. Una configuración inválida (p. ej. rover en Júpiter) se explica sin excepción."""
        self.mision = None
        self.play.playing = False
        try:
            cfg = self._configuracion()
            advertencias = validar_config(cfg)
            self.mision = Mission(cfg, variante=self.variante.value)
        except ConfigError as exc:
            texto = _error(str(exc))
            comp = compatibilidad(self.planeta.value, self.modo.value)
            if comp.get("sugerencia"):
                texto += (f"<br>Propuesta: cambie <b>Modo</b> a «{comp['sugerencia']}» (sonda atmosférica virtual); "
                          "un rover de ruedas no puede rodar en un planeta sin superficie sólida.")
            self.estado_html.value = texto
            self._limpiar_salidas()
            return None
        self._advertencias = advertencias
        self._configurar_slider_ag()
        self._actualizar_vistas()
        return self.mision

    def paso(self):
        if self.mision is None and self.inicializar() is None:
            return None
        reg = self.mision.paso()
        if self.mision.terminada:
            self.play.playing = False
        self._configurar_slider_ag()
        self._actualizar_vistas(reg)
        return reg

    def ejecutar(self, n):
        if self.mision is None and self.inicializar() is None:
            return None
        self.mision.ejecutar(max_pasos=max(0, int(n)))
        self._configurar_slider_ag()
        self._actualizar_vistas()
        return self.mision.resumen()

    def inyectar(self, nombre):
        """Encola un evento; varios eventos encolados se resuelven en el mismo paso por prioridad de seguridad."""
        if self.mision is None:
            self.estado_html.value = "Inicializa una misión antes de inyectar eventos."
            return None
        self.mision.inyectar_evento(nombre)
        self.estado_html.value += f"<br>Evento encolado: {html.escape(nombre)}"
        return nombre

    def agregar_barranco(self, f, c):
        if self.mision is None:
            return None
        rec = self.mision.agregar_obstaculo((int(f), int(c)), "barranco")
        self.estado_html.value += f"<br>{html.escape(rec['efecto'])}"
        self._actualizar_vistas()
        return rec

    def mover_barranco(self, desde, hacia):
        if self.mision is None:
            return None
        rec = self.mision.mover_obstaculo(tuple(desde), tuple(hacia))
        self.estado_html.value += f"<br>{html.escape(rec['efecto'])}"
        self._actualizar_vistas()
        return rec

    def _comando(self, orden):
        if self.mision is None:
            self.estado_html.value = "Inicializa una misión antes de enviar comandos."
            return
        self.mision.comando(orden)
        self.estado_html.value += f"<br>Orden enviada (con latencia de enlace): {orden}"

    def _mensaje_3d(self, msg: dict) -> None:
        """Órdenes enviadas desde los botones de la escena 3D."""
        tipo = msg.get("tipo")
        if tipo == "paso":
            self.paso()
        elif tipo == "play":
            if self.mision is None:
                self.inicializar()
            self.play.playing = True
        elif tipo == "pausa":
            self.play.playing = False
        elif tipo == "reiniciar":
            self.inicializar()
        elif tipo == "evento" and msg.get("nombre"):
            self.inyectar(str(msg["nombre"]))

    def _tick_play(self, change):
        if change["new"] != self._play_anterior:
            self._play_anterior = change["new"]
            if self.mision is not None and self.mision.terminada:
                self.play.playing = False
                return
            self.paso()

    # ------------------------------------------------------------------ exportación y comparación
    def exportar(self):
        if self.mision is None:
            self.estado_html.value = "No hay misión para exportar."
            return {}
        m = self.mision
        rutas = m.log.exportar(self.carpeta_exportacion, f"ares_x_{m.cfg.planeta}_{m.cfg.semilla}",
                               meta=dict(config=m.cfg.to_dict(), resumen=m.resumen(), variante=m.variante))
        self.estado_html.value += "<br>Exportación: " + " · ".join(html.escape(v) for v in rutas.values())
        return rutas

    def comparar_ablaciones(self) -> pd.DataFrame:
        """Todas las políticas con la misma configuración y semilla (comparación pareada) + CSV."""
        cfg = self._configuracion()
        try:
            filas = [Mission(cfg, variante=v).ejecutar() for v in VARIANTES]
        except ConfigError as exc:
            self.estado_html.value = _error(str(exc))
            return pd.DataFrame()
        df = pd.DataFrame(filas)
        os.makedirs(self.carpeta_exportacion, exist_ok=True)
        df.to_csv(os.path.join(self.carpeta_exportacion, "comparacion_politicas.csv"), index=False)
        with self.salida_comparacion:
            self.salida_comparacion.clear_output(wait=True)
            display(df[["variante", "estado_final", "exito", "frac_ciencia", "violaciones_seguridad", "pasos",
                        "bateria_final_pct", "replanificaciones", "t_decision_ms_media", "motivo_final"]])
            fig = plot_ablacion(df, "frac_ciencia")
            display(fig)
            plt.close(fig)
        self.tabs.selected_index = TITULOS.index("Comparación de políticas")
        return df

    def reejecutar_misma_semilla(self) -> dict:
        """Corre dos veces la misma configuración y compara trazas (sin la columna de tiempo de cómputo)."""
        cfg = self._configuracion()
        try:
            a, b = Mission(cfg, variante=self.variante.value), Mission(cfg, variante=self.variante.value)
        except ConfigError as exc:
            self.estado_html.value = _error(str(exc))
            return {"identicas": False, "metricas": pd.DataFrame()}
        a.ejecutar()
        b.ejecutar()
        da, db = (x.log.plano().drop(columns=["t_decision_ms"]) for x in (a, b))
        identicas = bool(da.equals(db))
        sin_tiempo = lambda r: {k: v for k, v in r.items() if not k.startswith("t_")}
        metricas = pd.DataFrame([sin_tiempo(a.resumen()), sin_tiempo(b.resumen())], index=["primera", "segunda"])
        self.estado_html.value += f"<br>Reejecución con semilla {cfg.semilla}: trazas idénticas = {identicas}"
        return {"identicas": identicas, "metricas": metricas}

    # ------------------------------------------------------------------ laboratorios
    def actualizar_lab_rna(self) -> dict:
        x = np.array([self.lab_sliders[n].value for n in FEATURES], dtype=float)
        if not self.lab_camara.value:
            x[[0, 1, 2, 3, 4, 6]] = np.nan
        if not self.lab_lidar.value:
            x[5] = np.nan
        return obtener_percepcion(0).explicar(x)

    def _vista_lab_rna(self) -> None:
        datos = self.actualizar_lab_rna()
        met = obtener_percepcion(0).metricas
        self.epoca.max = max(1, len(met["curva_perdida"]))
        with self.salida_lab_rna:
            self.salida_lab_rna.clear_output(wait=True)
            print(f"Predicción: {datos['pred']} (confianza {datos['confianza']:.2f}, riesgo {datos['riesgo']:.2f}) | "
                  f"3 clases: {datos['probs_3clases']}")
            display(pd.DataFrame([datos["entrada"], datos["normalizada"]], index=["entrada", "normalizada"]).round(3))
            display(pd.DataFrame(datos["capas"])[["capa", "neuronas", "activas", "top"]])
            display(pd.Series(datos["probs"]).to_frame("probabilidad"))
            print(f"Prueba (mapas no vistos): macro-F1 {met['f1_macro_test']:.3f}, recall barrancos "
                  f"{met['recall_barranco_test']:.3f}, baseline por umbrales macro-F1 {met['baseline_umbral_f1_macro']:.3f}")
            for fig in (plot_matriz_confusion(met["matriz_confusion"], CLASES), plot_rna_entrenamiento(met, self.epoca.value)):
                display(fig)
                plt.close(fig)

    def actualizar_lab_difuso(self) -> dict:
        x = {n: w.value for n, w in self.lab_fuzzy_sliders.items()}
        res = self._fc.inferir(**x)
        activa = next((a for a in res["reglas_activadas"] if a["id"] == self.regla.value), None)
        regla = next(r for r in REGLAS if r.id == self.regla.value)
        with self.salida_lab_difuso:
            self.salida_lab_difuso.clear_output(wait=True)
            print(f"{self._fc.describir_regla(regla.id)}  → grado actual {activa['grado'] if activa else 0.0:.3f}")
            print(f"Justificación: {regla.descripcion}")
            print("Salidas (centroide):", {k: round(v, 3) for k, v in res["salidas"].items()},
                  "| sin reglas:", res["sin_reglas"] or "ninguna")
            display(pd.DataFrame(res["reglas_activadas"])[["id", "grado", "consecuentes"]] if res["reglas_activadas"]
                    else pd.DataFrame({"aviso": ["ninguna regla activa: salida de respaldo"]}))
            fijas = {k: v for k, v in x.items() if k != "distancia"}
            for fig in (plot_difuso(res), plot_barrido_difuso(self._fc, "distancia", np.linspace(0, 20, 81), **fijas)):
                display(fig)
                plt.close(fig)
        return res

    def actualizar_lab_ag(self, gen):
        if not self.mision or not self.mision.ultimo_ag:
            return None
        res = self.mision.ultimo_ag
        tabla, ops = tabla_candidatos(res, gen, n=3), tabla_operaciones(res, gen)
        with self.salida_ag:
            self.salida_ag.clear_output(wait=True)
            fig = plot_ag(res, gen)
            display(fig)
            plt.close(fig)
            print(f"Generación {gen}: tres mejores cromosomas (fitness desglosado)")
            display(tabla)
            print("Operaciones efectivas registradas en esta generación (torneo, cruce, mutación)")
            display(ops)
        return {"candidatos": tabla, "operaciones": ops}

    # ------------------------------------------------------------------ vistas
    def _actualizar_historia(self) -> pd.DataFrame:
        if self.mision is None:
            return pd.DataFrame()
        df = self.mision.log.plano()
        if df.empty:
            with self.salida_historia:
                self.salida_historia.clear_output(wait=True)
                print("Sin pasos registrados todavía.")
            return df
        for widget, col, todos in ((self.hist_codigo, "codigo", "(todos)"), (self.hist_accion, "accion", "(todas)")):
            opciones = [todos] + sorted(df[col].dropna().astype(str).unique().tolist())
            if tuple(widget.options) != tuple(opciones):
                actual = widget.value
                widget.options = opciones
                widget.value = actual if actual in opciones else todos
            if widget.value != todos:
                df = df[df[col].astype(str) == widget.value]
        if self.hist_texto.value:
            mask = df.astype(str).apply(lambda c: c.str.contains(self.hist_texto.value, case=False, regex=False)).any(axis=1)
            df = df[mask]
        with self.salida_historia:
            self.salida_historia.clear_output(wait=True)
            display(df[["paso", "estado", "codigo", "accion", "fila", "col", "velocidad", "bateria_wh", "vetos",
                        "eventos", "explicacion"]].tail(200))
        return df

    def exportar_historia(self):
        if self.mision is None:
            return None
        df = self._actualizar_historia()
        os.makedirs(self.carpeta_exportacion, exist_ok=True)
        ruta = os.path.join(self.carpeta_exportacion, "historia_filtrada.csv")
        df.to_csv(ruta, index=False)
        return ruta

    def mostrar(self):
        display(self.layout)
        self._vista_lab_rna()
        self.actualizar_lab_difuso()
        return self.layout

    def _configurar_slider_ag(self) -> None:
        res = self.mision.ultimo_ag if self.mision else None
        self.generacion.max = max(0, len(res.historia) - 1) if res else 0
        if res:
            self.generacion.value = min(res.generacion_seleccionada, self.generacion.max)

    def _actualizar_vistas(self, registro=None) -> None:
        if self.mision is None:
            return
        m = self.mision
        reg = registro or (m.log.registros[-1] if m.log.registros else None)
        # solo se redibuja la pestaña visible (cada figura cuesta ~0,3–0,5 s de render en el navegador)
        pestaña = TITULOS[self.tabs.selected_index or 0]
        if pestaña == "Mapa":
            self._dibujar(self.salida_mapa, plot_mapa(m))
        elif pestaña == "Telemetría":
            self._dibujar(self.salida_telemetria, plot_telemetria(m.log.plano()))
            with self.salida_telemetria:
                display(tabla_telemetria(reg))
        elif pestaña == "Explicación":
            self._vista_explicacion(m, reg)
        elif pestaña == "Laboratorio Genético":
            self.actualizar_lab_ag(self.generacion.value)
        elif pestaña == "Historia":
            self._actualizar_historia()
        self.vista3d.actualizar(m, reg)
        self._estado(m, reg)

    def _vista_explicacion(self, m, reg) -> None:
        with self.salida_explicacion:
            self.salida_explicacion.clear_output(wait=True)
            if reg:
                print(reg["explicacion"])
                fig = plot_rna(reg)
                display(fig)
                plt.close(fig)
                if reg.get("difuso"):
                    fig = plot_difuso(reg["difuso"])
                    display(fig)
                    plt.close(fig)
                print("Plan AG vigente:", {k: m.plan.get(k) for k in ("plan_id", "orden", "instrumentos", "fitness",
                                                                       "factible", "motivo")})
                print("Supervisor:", reg["vetos"] or "sin vetos", "| motivos:", reg["motivos"] or "-")

    def _estado(self, m, reg) -> None:
        noche = " · noche" if reg and reg.get("es_noche") else ""
        self.estado_html.value = (f"<b>{html.escape(m.cfg.planeta)} · {html.escape(m.estado)}</b>{noche} · paso "
                                  f"{m.paso_k} · batería {m.bateria_wh:.1f} Wh · T interior {m.temp_int_c:.1f} °C · "
                                  f"ciencia {m.ciencia:.2f}<br>{html.escape(PLANETAS[m.cfg.planeta].nota_o2())}"
                                  + (f"<br>{html.escape(m.motivo_final)}" if m.terminada else ""))

    @staticmethod
    def _dibujar(salida, figura) -> None:
        with salida:
            salida.clear_output(wait=True)
            display(figura)
        plt.close(figura)

    def _limpiar_salidas(self) -> None:
        for out in (self.salida_mapa, self.salida_telemetria, self.salida_explicacion, self.salida_historia,
                    self.salida_ag, self.salida_comparacion):
            out.clear_output(wait=True)
