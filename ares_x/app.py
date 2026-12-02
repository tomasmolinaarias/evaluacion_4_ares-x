"""ARES-X en una sola pantalla: la escena 3D con toda la interfaz alrededor (estilo aplicación web).

La interfaz (botones, tarjetas de planetas, laboratorios, gráficos) la dibuja el navegador dentro del widget
`Vista3D`; toda la simulación, la RNA, la lógica difusa y el AG siguen corriendo en Python. Este módulo traduce los
mensajes de la interfaz a llamadas sobre `Mission` y responde con datos JSON.

Protocolo (navegador → Python, `model.send`):
  {tipo:"configurar", config:{...}}   cambia la configuración (no reinicia)
  {tipo:"inicializar"} | {tipo:"reiniciar"}   crea la misión con la configuración actual
  {tipo:"paso"}                       un paso (el Play del navegador manda uno tras recibir cada estado)
  {tipo:"evento", nombre}             encola un evento
  {tipo:"comando", orden}             retornar | pausar | reanudar
  {tipo:"objetivo", r, c} | {tipo:"barranco", r, c} | {tipo:"mover_barranco", desde:[r,c], hacia:[r,c]}
  {tipo:"consulta", consulta, id, datos}   lab_rna | lab_difuso | lab_ag | comparar | exportar | reejecutar
Python → navegador: traits `catalogo`, `opciones`, `config`, `aviso`, `mundo`, `estado`, y mensajes
  {tipo:"resultado", consulta, id, datos} (o {tipo:"resultado", ..., error}).
"""
from __future__ import annotations

import copy
import os
from typing import Dict, Optional

import numpy as np
import pandas as pd
from IPython.display import display

from .apariencia import APARIENCIA
from .config import (ESCENARIOS, ESTACIONES, MODOS, NOMBRES_ESTACIONES, PLANETAS, ConfigError,
                    MissionConfig, SimParams, compatibilidad)
from .fuzzy import ENTRADAS, REGLAS, SALIDAS, FuzzyController
from .genetic import PESOS_DEFAULT
from .logger import _limpiar
from .perception import ENTRADAS_RED, obtener_percepcion
from .supervisor import DESCRIPCION_VARIANTES, VARIANTES, Mission
from .vista3d import FICHAS, ORDEN_CLASES, Vista3D
from .world import CLASES, FEATURES

EVENTOS_APP = [
    ("tormenta_polvo", "Tormenta de polvo"), ("sismo", "Sismo"), ("meteorito", "Meteorito"),
    ("desprendimiento", "Desprendimiento"),
    ("forzar_noche", "Forzar noche"), ("forzar_dia", "Forzar día"), ("bateria_baja", "Batería baja"),
    ("apagon_comunicaciones", "Baja conectividad"), ("senal_anomala", "Señal anómala"),
    ("contacto_ficticio", "Contacto alienígena (ficción)"),
    ("rafaga_viento", "Ráfaga de viento"),
    ("fallo_sensor:lidar", "Falla lidar"),
    ("fallo_sensor:camara", "Falla cámara"), ("fallo_sensor:imu", "Falla inclinómetro"),
    ("fallo_sensor:proximidad", "Falla proximidad"), ("restaurar_sensor:lidar", "Restaurar lidar"),
    ("restaurar_sensor:camara", "Restaurar cámara"),
]


def requisito_evento(evento: str) -> Optional[dict]:
    """Eventos que solo tienen efecto en ciertos cuerpos o modos (mismas reglas que `World.aplicar_evento`).

    Devuelve None si el evento vale en cualquier misión; si no, {cuerpos, modo, texto}."""
    def con_rasgo(rasgo):
        return [n for n in PLANETAS if rasgo in APARIENCIA[n]["rasgos"]]
    if evento == "erupcion_volcanica":
        cuerpos = con_rasgo("volcanes")
        return dict(cuerpos=cuerpos, modo=None, texto=f"solo en cuerpos con volcanes ({', '.join(cuerpos)})")
    if evento == "geiser":
        cuerpos = con_rasgo("geiseres")
        return dict(cuerpos=cuerpos, modo=None, texto=f"solo en cuerpos con géiseres ({', '.join(cuerpos)})")
    if evento == "corrosion_acida":
        cuerpos = [n for n, p in PLANETAS.items() if p.corrosivo]
        return dict(cuerpos=cuerpos, modo=None, texto=f"solo en {', '.join(cuerpos)}")
    if evento == "rafaga_viento":
        return dict(cuerpos=None, modo="sonda", texto="solo en modo sonda (gigantes gaseosos)")
    return None


def evento_aplicable(evento: str, planeta: str, modo: str) -> bool:
    req = requisito_evento(evento)
    return req is None or ((req["cuerpos"] is None or planeta in req["cuerpos"]) and (req["modo"] in (None, modo)))


def destino_evento(evento: str, planeta: str, modo: str) -> tuple:
    """Cuerpo y modo donde el evento sí tiene efecto, lo más cerca posible de la misión actual."""
    req = requisito_evento(evento)
    if req is None or evento_aplicable(evento, planeta, modo):
        return planeta, modo
    if req["modo"] == "sonda":
        gigantes = [n for n, p in PLANETAS.items() if p.es_gigante]
        return (planeta if planeta in gigantes else gigantes[0]), "sonda"
    destino = planeta if planeta in req["cuerpos"] else req["cuerpos"][0]
    return destino, ("rover" if compatibilidad(destino, "rover")["viable"] else "sonda")


CONFIG_INICIAL = dict(planeta="Marte", modo="rover", escenario="accidentado", semilla=7, tam_mapa=24, n_objetivos=6,
                      n_refugios=1, bateria_inicial_pct=100.0, ficcion_alienigena=False, variante="hibrido",
                      peso_ciencia=PESOS_DEFAULT["ciencia"], peso_riesgo=PESOS_DEFAULT["riesgo"], pasos_max=300,
                      estacion="neutra", aprendizaje_en_linea=False, robot="ares")
ROBOTS = [("ares", "ESCARABAJO-6 · carapacha y 6 ruedas"), ("oruga", "ARAÑA-6 · caminante de 6 patas"),
          ("rover", "MANTA-3 · trimóvil con abanico solar")]


CUERPOS_VISIBLES = ("Marte", "Luna", "Júpiter")   # la interfaz muestra solo 3 cuerpos (el motor sigue soportando los 18)


def catalogo() -> list:
    out = []
    for nombre, p in PLANETAS.items():
        if nombre not in CUERPOS_VISIBLES:
            continue
        ap = APARIENCIA[nombre]
        out.append(dict(nombre=nombre, categoria=p.categoria, gigante=p.es_gigante, gravedad=p.gravedad_ms2,
                        temp_dia=p.temp_dia_c, temp_noche=p.temp_noche_c, presion=p.presion_bar,
                        energia=p.fuente_energia, color=ap["terreno"]["seguro"],
                        colores=[ap["terreno"][k] for k in ORDEN_CLASES], cielo=ap["cielo"], rasgos=ap["rasgos"],
                        objeto_cielo=ap["objeto_cielo"], ficha=FICHAS.get(nombre),
                        rover_viable=compatibilidad(nombre, "rover")["viable"]))
    return out


def _variable(v) -> dict:
    return dict(nombre=v.nombre, rango=list(v.rango),
                terminos={t: dict(tipo=tipo, params=list(par)) for t, (tipo, par) in v.terminos.items()})


def opciones() -> dict:
    fc = FuzzyController()
    return dict(
        modos=list(MODOS), robots=[dict(id=i, nombre=n) for i, n in ROBOTS],
        escenarios=[dict(id=k, dificultad=v["dificultad"]) for k, v in ESCENARIOS.items()],
        politicas=[dict(id=k, descripcion=DESCRIPCION_VARIANTES[k]) for k in VARIANTES],
        estaciones=[dict(id=k, nombre=NOMBRES_ESTACIONES[k]) for k in ESTACIONES],
        eventos=[dict(id=i, nombre=n, requiere=(requisito_evento(i) or {}).get("texto")) for i, n in EVENTOS_APP],
        difuso=dict(entradas={k: _variable(v) for k, v in ENTRADAS.items()},
                    salidas={k: _variable(v) for k, v in SALIDAS.items()},
                    reglas=[dict(id=r.id, texto=fc.describir_regla(r.id), justificacion=r.descripcion) for r in REGLAS]),
        rna=dict(rasgos=FEATURES, entradas_red=ENTRADAS_RED, clases=CLASES,
                 rangos=dict(pendiente_deg=[0, 80], rugosidad=[0, 1], albedo=[0, 1], textura=[0, 1],
                             inercia_termica=[0, 1], caida_m=[0, 20], granularidad=[0, 1]),
                 ejemplo=[8, .3, .3, .3, .5, .2, .3]),
    )


class AppAresX:
    """Aplicación de una sola pantalla. Uso en el notebook: `AppAresX().mostrar()`."""

    def __init__(self, alto: int = 880, carpeta_exportacion: str = "exports"):
        self.config = dict(CONFIG_INICIAL)
        self.carpeta_exportacion = carpeta_exportacion
        self.mision: Optional[Mission] = None
        self._fc = FuzzyController()
        self.vista = Vista3D(al_mensaje=self.atender, alto=alto, modo_app=True)
        self.vista.catalogo = catalogo()
        self.vista.opciones = opciones()
        self.vista.config = dict(self.config)

    # ------------------------------------------------------------------ API pública (también usada por las pruebas)
    def mostrar(self):
        obtener_percepcion(0)
        self.inicializar()
        display(self.vista)
        return self.vista

    def mision_config(self) -> MissionConfig:
        c = self.config
        return MissionConfig(planeta=c["planeta"], modo=c["modo"], escenario=c["escenario"], semilla=int(c["semilla"]),
                             tam_mapa=int(c["tam_mapa"]), n_objetivos=int(c["n_objetivos"]),
                             n_refugios=int(c["n_refugios"]), bateria_inicial_pct=float(c["bateria_inicial_pct"]),
                             ficcion_alienigena=bool(c["ficcion_alienigena"]), estacion=c.get("estacion", "neutra"),
                             aprendizaje_en_linea=bool(c.get("aprendizaje_en_linea", False)),
                             pesos_ag={"ciencia": float(c["peso_ciencia"]), "riesgo": float(c["peso_riesgo"])},
                             params=SimParams(pasos_max=int(c["pasos_max"])))

    def configurar(self, _seq=None, **cambios) -> dict:
        for k, v in cambios.items():
            if k in CONFIG_INICIAL:
                self.config[k] = v
        if "ficcion_alienigena" in cambios and self.mision is not None:   # se puede activar en plena misión
            self.mision.cfg.ficcion_alienigena = bool(cambios["ficcion_alienigena"])
        # un solo eco por cambio, con su número de secuencia: la interfaz descarta ecos atrasados
        self.vista.config = dict(self.config) if _seq is None else dict(self.config, _seq=int(_seq))
        self.vista.robot = self.config["robot"]
        return self.config

    def inicializar(self) -> Optional[Mission]:
        try:
            cfg = self.mision_config()
            m = Mission(cfg, variante=self.config["variante"])
        except (ConfigError, ValueError, TypeError) as exc:
            comp = compatibilidad(self.config["planeta"], self.config["modo"])
            self.vista.aviso = dict(nivel="error", texto=str(exc), sugerencia=comp.get("sugerencia"))
            return None
        self.mision = m
        self.vista.robot = self.config["robot"]
        self.vista.aviso = dict(nivel="info" if not m.advertencias else "advertencia",
                                texto=" ".join(m.advertencias) or f"Misión lista en {cfg.planeta}.", sugerencia=None)
        self.vista.actualizar(m, None)
        return m

    def paso(self) -> Optional[Dict]:
        if self.mision is None and self.inicializar() is None:
            return None
        reg = self.mision.paso()
        if self.vista.aviso.get("nivel") == "info":   # el aviso «encolado» ya se aplicó en este paso
            self.vista.aviso = dict(nivel="info", texto="", sugerencia=None)
        self.vista.actualizar(self.mision, reg)
        return reg

    # ------------------------------------------------------------------ mensajes del navegador
    def atender(self, msg: Dict) -> None:
        tipo = msg.get("tipo")
        try:
            if tipo == "configurar":
                self.configurar(_seq=msg.get("seq"), **(msg.get("config") or {}))
            elif tipo in ("inicializar", "reiniciar"):
                self.inicializar()
            elif tipo == "paso":
                self.paso()
            elif tipo == "evento" and self.mision is not None and msg.get("nombre") in ("contacto_ficticio", "ataque_ovni") \
                    and not self.mision.cfg.ficcion_alienigena:
                self.vista.aviso = dict(nivel="advertencia", sugerencia="ficcion", evento=str(msg.get("nombre")),
                                        texto="El contacto alienígena es un evento de FICCIÓN opcional y está desactivado "
                                              "(una señal anómala no confirma vida). ¿Activarlo para esta misión?")
            elif tipo == "evento" and self.mision is not None:
                self._evento(str(msg.get("nombre")))
            elif tipo == "evento":
                self.vista.aviso = dict(nivel="advertencia", texto="Inicia una misión antes de lanzar eventos.", sugerencia=None)
            elif tipo == "ir_evento":
                self._ir_y_lanzar(str(msg.get("nombre")))
            elif tipo == "comando" and self.mision is not None:
                self.mision.comando(str(msg.get("orden")))
                self.vista.aviso = dict(nivel="info", texto=f"Orden enviada con latencia de enlace: {msg.get('orden')}",
                                        sugerencia=None)
            elif tipo == "barranco" and self.mision is not None:
                rec = self.mision.agregar_obstaculo((int(msg["r"]), int(msg["c"])), msg.get("clase", "barranco"))
                self.vista.aviso = dict(nivel="info" if rec["aceptado"] else "error", texto=rec["efecto"], sugerencia=None)
                self.vista.actualizar(self.mision, self.mision.log.registros[-1] if self.mision.log.registros else None)
            elif tipo == "objetivo" and self.mision is not None:
                rec = self.mision.agregar_objetivo((int(msg["r"]), int(msg["c"])))
                self.vista.aviso = dict(nivel="info" if rec["aceptado"] else "error", texto=rec["efecto"], sugerencia=None)
                self.vista.actualizar(self.mision, self.mision.log.registros[-1] if self.mision.log.registros else None)
            elif tipo == "mover_barranco" and self.mision is not None:
                rec = self.mision.mover_obstaculo(tuple(msg["desde"]), tuple(msg["hacia"]))
                self.vista.aviso = dict(nivel="info" if rec["aceptado"] else "error", texto=rec["efecto"], sugerencia=None)
                self.vista.actualizar(self.mision, self.mision.log.registros[-1] if self.mision.log.registros else None)
            elif tipo == "consulta":
                self._responder(msg)
        except Exception as exc:   # la interfaz nunca debe dejar al kernel con una excepción sin respuesta
            self.vista.aviso = dict(nivel="error", texto=f"{type(exc).__name__}: {exc}", sugerencia=None)
            if tipo == "consulta":
                self.vista.send(dict(tipo="resultado", consulta=msg.get("consulta"), id=msg.get("id"), error=str(exc)))

    def _evento(self, nombre: str) -> None:
        cfg, etiqueta = self.mision.cfg, dict(EVENTOS_APP).get(nombre, nombre)
        if not evento_aplicable(nombre, cfg.planeta, cfg.modo):
            # Antes se encolaba igual y el mundo lo rechazaba en silencio en el paso siguiente.
            planeta, modo = destino_evento(nombre, cfg.planeta, cfg.modo)
            self.vista.aviso = dict(nivel="advertencia", sugerencia="ir_evento", evento=nombre, planeta=planeta, modo=modo,
                                    texto=f"«{etiqueta}» ocurre {requisito_evento(nombre)['texto']}: en {cfg.planeta} "
                                          f"({cfg.modo}) no tendría efecto. Puedes ir a {planeta} en modo {modo} y lanzarlo.")
            return
        if nombre == "ataque_ovni":   # ficción: aparece el visitante y lanza un meteorito cerca del rover
            self.mision.inyectar_evento("contacto_ficticio")
            self.mision.inyectar_evento("meteorito")
        else:
            self.mision.inyectar_evento(nombre)
        self.vista.aviso = dict(nivel="info", texto=f"Evento encolado: {etiqueta} (se aplica en el próximo paso)",
                                sugerencia=None)

    def _ir_y_lanzar(self, nombre: str) -> None:
        """Nueva misión en el cuerpo/modo ya configurados por la interfaz, con el evento aplicado en el primer paso."""
        if self.inicializar() is None:
            return
        cfg, etiqueta = self.mision.cfg, dict(EVENTOS_APP).get(nombre, nombre)
        if not evento_aplicable(nombre, cfg.planeta, cfg.modo):
            self._evento(nombre)
            return
        self.mision.inyectar_evento(nombre)
        self.paso()
        self.vista.aviso = dict(nivel="info", sugerencia=None,
                                texto=f"Nueva misión en {cfg.planeta} ({cfg.modo}): se aplicó «{etiqueta}». Dale Play para verla avanzar.")

    def _responder(self, msg: Dict) -> None:
        consulta, datos = msg.get("consulta"), msg.get("datos") or {}
        manejador = {"lab_rna": self.lab_rna, "lab_difuso": self.lab_difuso, "lab_ag": self.lab_ag,
                     "comparar": self.comparar, "exportar": self.exportar, "reejecutar": self.reejecutar,
                     "reporte": self.reporte, "evolucion": self.evolucion}[consulta]
        self.vista.send(dict(tipo="resultado", consulta=consulta, id=msg.get("id"), datos=_limpiar(manejador(**datos))))

    # ------------------------------------------------------------------ consultas
    def evolucion(self) -> dict:
        """Candidatos del último AG por generación, como secuencias de puntos (rover → objetivos → refugio)."""
        m = self.mision
        if m is None or m.ultimo_ag is None:
            return dict(disponible=False, motivo="todavía no hay un plan del AG")
        r, pos_obj = m.ultimo_ag, {o.id: list(o.pos) for o in m.world.objetivos}
        ruta = m.plan.get("ruta") or []
        inicio = list(ruta[0]) if ruta else list(m.pos)
        fin = list(ruta[-1]) if ruta else list(min(m.world.refugios, key=lambda q: abs(q[0] - inicio[0]) + abs(q[1] - inicio[1])))
        gens = []
        for g, tops in enumerate(r.top_por_generacion):
            gens.append(dict(generacion=g, mejor=r.historia[g]["mejor"], media=r.historia[g]["media"],
                             candidatos=[dict(rango=c["rango"], fitness=round(float(c["fitness"]), 4), factible=bool(c["factible"]),
                                              puntos=[inicio] + [pos_obj[t] for t in c["orden"] if t in pos_obj] + [fin])
                                         for c in tops]))
        return dict(disponible=True, generaciones=gens, seleccionada=r.generacion_seleccionada)

    def reporte(self) -> dict:
        """Reporte HTML autocontenido de la misión actual (para descargar o imprimir a PDF)."""
        from .reporte import generar_reporte
        if self.mision is None:
            raise ValueError("Inicia una misión antes de generar el reporte.")
        m = self.mision
        return dict(html=generar_reporte(m), nombre=f"ARES-X_reporte_{m.cfg.planeta}_semilla{m.cfg.semilla}_paso{m.paso_k}.html")

    def lab_rna(self, rasgos=None, camara=True, lidar=True) -> dict:
        p = obtener_percepcion(0)
        x = np.array(rasgos if rasgos is not None else opciones()["rna"]["ejemplo"], dtype=float)
        if not camara:
            x[[0, 1, 2, 3, 4, 6]] = np.nan
        if not lidar:
            x[5] = np.nan
        e = p.explicar(x)
        m = p.metricas
        e["metricas"] = {k: m[k] for k in ("accuracy_test", "f1_macro_test", "f1_macro_3clases_test", "recall_barranco_test",
                                           "recall_barranco_veto_test", "ece_test", "baseline_umbral_f1_macro",
                                           "baseline_mayoritaria_f1_macro", "mapas_train", "mapas_val", "mapas_test",
                                           "t_entrenamiento_s", "arquitectura")}
        e["matriz_confusion"], e["clases"] = m["matriz_confusion"], CLASES
        mlp = p.modelo.named_steps["mlp"]
        # pesos de cada capa (redondeados) para dibujar las conexiones de la red: 9×32, 32×16, 16×5
        e["pesos"] = [np.round(W, 3).tolist() for W in mlp.coefs_]
        x = np.asarray(e["normalizada"] and list(e["normalizada"].values()), dtype=float)
        e["salida_logits"] = np.round(np.maximum(0, np.maximum(0, x @ mlp.coefs_[0] + mlp.intercepts_[0]) @ mlp.coefs_[1]
                                                 + mlp.intercepts_[1]) @ mlp.coefs_[2] + mlp.intercepts_[2], 3).tolist()
        e["curva_perdida"], e["curva_val_accuracy"] = m["curva_perdida"], m["curva_val_accuracy"]
        return e

    def lab_difuso(self, entradas=None, barrer="distancia") -> dict:
        x = {k: float(v) for k, v in (entradas or {}).items() if v is not None}
        res = self._fc.inferir(**x)
        lo, hi = ENTRADAS[barrer].rango
        valores = np.linspace(lo, hi, 61)
        barrido = self._fc.barrido(barrer, valores, **{k: v for k, v in x.items() if k != barrer})
        res["barrido"] = dict(variable=barrer, valores=valores.round(3).tolist(),
                              salidas={s: [round(b["salidas"][s], 4) for b in barrido] for s in SALIDAS})
        res["universos"] = {s: SALIDAS[s].universo.round(4).tolist() for s in SALIDAS}
        return res

    def lab_ag(self, gen=None) -> dict:
        if self.mision is None or self.mision.ultimo_ag is None:
            return dict(disponible=False, motivo="todavía no hay un plan del AG (da un paso o usa una política con AG)")
        r = self.mision.ultimo_ag
        g = r.generacion_seleccionada if gen is None else int(np.clip(int(gen), 0, len(r.historia) - 1))
        return dict(disponible=True, generacion=g, generaciones=len(r.historia) - 1,
                    seleccionada=r.generacion_seleccionada, historia=r.historia, candidatos=r.candidatos(g, 3),
                    operaciones=r.operaciones_de(g) if g < len(r.operaciones) else {}, plan=self.mision.plan.get("orden"),
                    plan_id=self.mision.plan.get("plan_id"), paso_plan=self.mision.plan.get("paso"),
                    tiempo_ms=round(r.t_s * 1000, 1), parada_temprana=r.parada_temprana)

    def comparar(self) -> dict:
        cfg = self.mision_config()
        filas = [Mission(copy.deepcopy(cfg), variante=v).ejecutar() for v in VARIANTES]
        df = pd.DataFrame(filas)
        os.makedirs(self.carpeta_exportacion, exist_ok=True)
        ruta = os.path.join(self.carpeta_exportacion, "comparacion_politicas.csv")
        df.to_csv(ruta, index=False)
        cols = ["variante", "estado_final", "exito", "frac_ciencia", "violaciones_seguridad", "pasos",
                "bateria_final_pct", "longitud_ruta_m", "replanificaciones", "t_decision_ms_media", "motivo_final"]
        return dict(filas=df[cols].to_dict("records"), csv=ruta, semilla=cfg.semilla, planeta=cfg.planeta)

    def exportar(self) -> dict:
        if self.mision is None:
            return dict(ok=False, motivo="no hay misión")
        m = self.mision
        rutas = m.log.exportar(self.carpeta_exportacion, f"ares_x_{m.cfg.planeta}_{m.cfg.semilla}",
                               meta=dict(config=m.cfg.to_dict(), resumen=m.resumen(), variante=m.variante))
        return dict(ok=True, **rutas, pasos=m.paso_k)

    def reejecutar(self) -> dict:
        cfg = self.mision_config()
        a, b = Mission(copy.deepcopy(cfg), variante=self.config["variante"]), Mission(copy.deepcopy(cfg), variante=self.config["variante"])
        a.ejecutar()
        b.ejecutar()
        da, db = (x.log.plano().drop(columns=["t_decision_ms"]) for x in (a, b))
        return dict(identicas=bool(da.equals(db)), pasos=a.paso_k, resumen=a.resumen())
