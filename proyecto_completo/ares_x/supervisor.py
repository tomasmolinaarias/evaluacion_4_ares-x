"""Supervisor híbrido: seguridad primero, luego RNA + difuso + AG, con registro explicable.

Ciclo por paso (documento §4 y §11): observar() → validar_sensores() → predecir_riesgo_rna() →
inferir_control_difuso() → replanificar_ag_si_corresponde() → aplicar_restricciones() → ejecutar_accion() →
actualizar_mundo() → registrar_traza(). El AG se recalcula al iniciar, al llegar a un objetivo, al detectar un
bloqueo de la ruta planificada o tras un evento grave; no en cada paso.
"""
from __future__ import annotations

import copy
import heapq
import math
import time
from typing import Callable, Dict, List, Optional, Tuple

import numpy as np

from .config import ESCENARIOS, PLANETAS, MissionConfig, validar_config
from .fuzzy import FuzzyController
from .genetic import INSTRUMENTOS, GeneticPlanner, ProblemaPlan, bonus_maximo, plan_voraz, rendimiento
from .logger import MissionLogger
from .perception import (SEMILLAS, generar_dataset, obtener_percepcion, preparar_entrada)
from .sensors import SensorSuite
from .world import (Objetivo, CLASES, CLASES_SONDA, FACTOR_ENERGIA, PELIGROSO, PRECIPICIO, PROB_DESLIZ, RIESGO_CLASE,
                    SEGURO, VECINOS4, World, astar)

VARIANTES = {
    "hibrido": dict(rna=True, difuso=True, ag=True, costo="riesgo", mapa="creencia"),
    "sin_rna": dict(rna=False, difuso=True, ag=True, costo="riesgo", mapa="creencia"),       # ablación
    "sin_difuso": dict(rna=True, difuso=False, ag=True, costo="riesgo", mapa="creencia"),    # ablación
    "sin_ag": dict(rna=True, difuso=True, ag=False, costo="riesgo", mapa="creencia"),        # ablación
    "control_distancia": dict(rna=True, difuso=False, ag=False, costo="distancia", mapa="creencia"),  # baseline
    "ag_puro": dict(rna=False, difuso=False, ag=True, costo="riesgo", mapa="fijo"),          # baseline
}
DESCRIPCION_VARIANTES = {
    "hibrido": "RNA + difuso + AG + supervisor",
    "sin_rna": "ablación: percepción por umbrales manuales en vez de RNA",
    "sin_difuso": "ablación: velocidad/retorno por reglas nítidas en vez de lógica difusa",
    "sin_ag": "ablación: plan voraz (vecino más cercano) en vez de AG",
    "control_distancia": "baseline: ruta de menor distancia sin costo de riesgo, orden voraz, velocidad fija",
    "ag_puro": "baseline: AG sobre mapa de riesgo fijo (a priori), sin RNA ni difuso",
}
PRIOR = np.array([0.62, 0.12, 0.10, 0.11, 0.05])   # supuesto: frecuencia aproximada de clases
ESTADOS = ("CONFIGURACION", "EXPLORACION", "ALERTA", "REPLANIFICACION", "MUESTREO", "REFUGIO", "MODO_SEGURO",
           "PAUSADA", "EXITO", "FRACASO", "ABORTADA")
TERMINALES = ("EXITO", "FRACASO", "ABORTADA")
UMBRAL_RETORNO = 0.6
UMBRAL_ALERTA = 0.6


def percepcion_heuristica(X: np.ndarray) -> Dict[str, np.ndarray]:
    """Ablación sin RNA: umbrales manuales sobre caída de lidar y pendiente."""
    X = np.atleast_2d(X)
    probs = np.tile(PRIOR, (len(X), 1))
    for i, v in enumerate(X):
        caida, pend = v[5], v[0]
        if np.isfinite(caida) and caida > 1.5:
            probs[i] = [.02, .02, .02, .14, .80]
        elif np.isfinite(pend) and pend > 18:
            probs[i] = [.05, .10, .05, .70, .10]
        elif np.isfinite(caida) or np.isfinite(pend):
            probs[i] = [.70, .12, .10, .06, .02]
    ent = -(probs * np.log(probs)).sum(axis=1) / np.log(5)
    return dict(probs=probs, pred=probs.argmax(1), confianza=probs.max(1), entropia=ent, riesgo=probs @ RIESGO_CLASE)


def dijkstra(costo: np.ndarray, energia: np.ndarray, riesgo: np.ndarray, fuentes) -> Tuple[np.ndarray, ...]:
    """Dijkstra multi-fuente 4-conexo: para cada celda, costo/energía/riesgo/longitud hacia la fuente más cercana y
    su índice. Usa listas planas de Python (más rápido que indexar arrays de numpy celda a celda)."""
    n, m = costo.shape
    C, En, Ri = costo.ravel().tolist(), energia.ravel().tolist(), riesgo.ravel().tolist()
    inf = math.inf
    D, E, R, L, O = [inf] * (n * m), [inf] * (n * m), [inf] * (n * m), [inf] * (n * m), [-1] * (n * m)
    pq = []
    for k, (y, x) in enumerate(fuentes):
        u = int(y) * m + int(x)
        D[u] = E[u] = R[u] = L[u] = 0.0
        O[u] = k
        pq.append((0.0, u))
    heapq.heapify(pq)
    while pq:
        d, u = heapq.heappop(pq)
        if d > D[u]:
            continue
        y, x = divmod(u, m)
        for v, ok in ((u + 1, x + 1 < m), (u - 1, x > 0), (u + m, y + 1 < n), (u - m, y > 0)):
            if ok:
                cv = C[v]
                if cv != inf:
                    nd = d + cv
                    if nd < D[v]:
                        D[v], E[v], R[v], L[v], O[v] = nd, E[u] + En[v], R[u] + Ri[v], L[u] + 1, O[u]
                        heapq.heappush(pq, (nd, v))
    forma = (n, m)
    return (np.array(D).reshape(forma), np.array(E).reshape(forma), np.array(R).reshape(forma),
            np.array(L).reshape(forma), np.array(O, dtype=int).reshape(forma))


def en_refugio_actual(m) -> bool:
    return tuple(m.pos) in m.world.refugios


class SafetySupervisor:
    """Reglas duras. Se aplican ANTES de ejecutar cualquier recomendación de los algoritmos (orden fijo)."""

    REGLAS = {
        "S10_TEMPERATURA": "Temperatura interior sobre la tolerancia del hardware: aislar subsistemas y abortar.",
        "S11_DESGASTE": "Estado mecánico bajo el mínimo (exposición/corrosión): aislar y abortar.",
        "S1_BATERIA_CRITICA": "Batería <= umbral crítico: modo seguro (hibernar y cargar hasta la reserva).",
        "S12_VIBRACION": "Vibración sobre el umbral (sismo/impacto): frenar, esperar y remedir.",
        "S2_DIFUSO_SIN_REGLAS": "Ninguna regla difusa activa para la velocidad: salida de respaldo = detenerse.",
        "S3_PRECIPICIO": ("Destino con barranco confirmado por lidar o P(precipicio) >= umbral (a la mitad si el "
                          "lidar no midió esa celda): veto."),
        "S3_BARRANCO_EN_RUTA": "Un barranco/obstáculo bloquea la ruta planificada: detener, zona prohibida y replantear.",
        "S13_COLISION": "Destino ocupado por un obstáculo dinámico detectado: veto.",
        "S16_REMEDIR_PELIGRO": ("Destino con peligro probable (P(peligroso)+P(barranco) >= 0,5) medido por el lidar menos "
                                "de 3 veces: detener y remedir; una sola lectura ruidosa no basta para cruzar."),
        "S4_AVANCE_A_CIEGAS": "Destino sin lectura válida de cámara ni lidar en este paso: no avanzar.",
        "S5_ENERGIA_INSUFICIENTE": ("Energía estimada del movimiento (peor clase plausible, P>=0,05, +20 %) mayor que "
                                    "la disponible: no mover."),
        "S6_INCLINACION": "Inclinómetro sobre el máximo (o inválido): limitar velocidad.",
        "S7_INCERTIDUMBRE": "Entropía de la creencia alta (RNA poco confiable): limitar velocidad a 0,3.",
        "S14_PROXIMIDAD_INVALIDA": "Sensor de proximidad inválido (0/NaN/inf): frenado preventivo a 0,3.",
        "S15_VIENTO": "Ráfagas (modo sonda): velocidad máx. 0,4 y no acercarse a zonas letales conocidas.",
        "S8_VELOCIDAD_MINIMA": "Velocidad recomendada bajo el mínimo: detener y reobservar.",
        "S9_RETORNO_OBLIGADO": "Energía para llegar a un refugio insuficiente tras el movimiento: forzar retorno.",
    }

    def __init__(self, params):
        self.p = params

    def evaluar(self, c: Dict) -> Tuple[str, float, List[str]]:
        """c: contexto con la acción candidata. Devuelve (acción, velocidad, vetos/limitaciones aplicadas)."""
        p, vetos = self.p, []
        accion, v = c["accion"], c["velocidad"]
        t = c.get("temp_int_c", float("nan"))
        if np.isfinite(t) and t > p.temp_max_interior_c:
            return "aislar", 0.0, ["S10_TEMPERATURA"]
        if c.get("mecanico_pct", 100.0) < p.mecanico_min_pct:
            return "aislar", 0.0, ["S11_DESGASTE"]
        if c["bateria_pct"] <= p.critica_frac * 100 or (c.get("hibernando") and c["bateria_pct"] < p.reserva_frac * 100):
            return "modo_seguro", 0.0, ["S1_BATERIA_CRITICA"]
        vib = c.get("vibracion_ms2", 0.0)
        if np.isfinite(vib) and vib > p.umbral_vibracion_ms2 and accion in ("mover", "muestrear"):
            return "esperar", 0.0, ["S12_VIBRACION"]
        if accion == "muestrear":
            if c["energia_muestreo_wh"] >= c["bateria_wh"] - p.critica_frac * p.bateria_wh:
                return "esperar", 0.0, ["S5_ENERGIA_INSUFICIENTE"]
            return accion, 0.0, vetos
        if accion != "mover":
            return accion, 0.0, vetos
        if c.get("ruta_bloqueada"):
            return "esperar", 0.0, ["S3_BARRANCO_EN_RUTA"]
        if c["difuso_sin_reglas"]:
            return "esperar", 0.0, ["S2_DIFUSO_SIN_REGLAS"]
        umbral = p.umbral_veto_precipicio * (1.0 if c.get("lidar_destino_ok", True) else 0.5)
        if c["precipicio_confirmado"] or c["p_precipicio"] >= umbral:
            return "esperar", 0.0, ["S3_PRECIPICIO"]
        if c.get("destino_ocupado"):
            return "esperar", 0.0, ["S13_COLISION"]
        if not c["destino_observado"]:
            return "esperar", 0.0, ["S4_AVANCE_A_CIEGAS"]
        if c.get("peligro_destino", 0.0) >= 0.5 and c.get("lecturas_lidar_destino", 3) < 3:
            return "esperar", 0.0, ["S16_REMEDIR_PELIGRO"]
        if c["energia_mover_peor_wh"] >= c["bateria_wh"] - p.critica_frac * p.bateria_wh * 0.5:
            return "esperar", 0.0, ["S5_ENERGIA_INSUFICIENTE"]
        if c.get("viento") :
            if c.get("junto_a_letal"):
                return "esperar", 0.0, ["S15_VIENTO"]
            if v > 0.4:
                v, vetos = 0.4, vetos + ["S15_VIENTO"]
        imu = c["imu_inclinacion_deg"]
        if not np.isfinite(imu):
            v, vetos = min(v, 0.4), vetos + ["S6_INCLINACION"]
        elif imu > p.inclinacion_max_deg:
            v, vetos = min(v, 0.2), vetos + ["S6_INCLINACION"]
        if not c.get("proximidad_ok", True) and v > 0.3:
            v, vetos = 0.3, vetos + ["S14_PROXIMIDAD_INVALIDA"]
        if c["entropia_destino"] > 0.7 and v > 0.3:
            v, vetos = 0.3, vetos + ["S7_INCERTIDUMBRE"]
        if v < p.vel_min_frac:
            return "esperar", 0.0, vetos + ["S8_VELOCIDAD_MINIMA"]
        return "mover", v, vetos


class Mission:
    """Controlador híbrido + simulación. `intervenciones` permite pruebas causales controladas:
    {'rna': f(celdas, salida)->salida, 'difuso': f(resultado)->resultado, 'ag': f(plan)->plan}."""

    def __init__(self, cfg: MissionConfig, variante: str = "hibrido", percepcion=None,
                 intervenciones: Optional[Dict[str, Callable]] = None, ag_kwargs: Optional[Dict] = None):
        self.advertencias = validar_config(cfg)
        if variante not in VARIANTES:
            raise ValueError(f"variante desconocida {variante!r}; opciones {list(VARIANTES)}")
        self.cfg, self.variante, self.uso = cfg, variante, VARIANTES[variante]
        self.p = cfg.params
        self.pasos_max = self.p.pasos_max
        self.world = World.generar(cfg)
        self.rng_fis = np.random.default_rng(cfg.semilla + 1)
        self.sensores = SensorSuite(self.world, np.random.default_rng(cfg.semilla + 2))
        self.rng_evt = np.random.default_rng(cfg.semilla + 3)
        self.percepcion = percepcion if percepcion is not None else (obtener_percepcion(0) if self.uso["rna"] else None)
        aprendizaje_activo = bool(getattr(cfg, "aprendizaje_en_linea", False))
        if aprendizaje_activo and self.percepcion is not None:
            self.percepcion = copy.deepcopy(self.percepcion)
        self.aprendizaje = dict(activo=aprendizaje_activo, actualizaciones=[], buffer=0)
        self._experiencias = []
        self._experiencia_celdas = set()
        self._repeticion = None
        self._ultima_lectura = {}
        self._resumen_aprendizaje_paso = None
        self.difuso = FuzzyController()
        self.ag = GeneticPlanner(semilla=cfg.semilla, **(ag_kwargs or {}))
        self.supervisor = SafetySupervisor(self.p)
        self.log = MissionLogger()
        self.intervenciones = intervenciones or {}
        n = cfg.tam_mapa
        self.creencia = np.tile(PRIOR, (n, n, 1))
        self.observada = np.zeros((n, n), bool)
        self.precipicios_confirmados = set()
        self.lidar_altas = np.zeros((n, n), int)
        self.lidar_total = np.zeros((n, n), int)
        self.dinamicos_detectados = set()
        self.evitar_temporal: Dict[Tuple[int, int], int] = {}   # celda -> paso hasta el que se evita
        self.detenciones = (None, 0)                             # (destino, detenciones S8 consecutivas)
        self.pos = self.world.base
        self.visitadas = {self.pos}
        self.bateria_wh = self.p.bateria_wh * cfg.bateria_inicial_pct / 100.0
        self.temp_int_c = 20.0
        self.mecanico_pct = 100.0
        self.rumbo_deg = 0.0
        self.estado = "CONFIGURACION"
        self.paso_k = 0
        self.ciencia = 0.0
        self.plan: Dict = {}
        self.plan_id = 0
        self.ultimo_ag = None
        self.replan = True
        self.motivo_replan = "inicio"
        self.descartados = set()
        self.cola_eventos: List[str] = []
        self.cola_comandos: List[Dict] = []
        self.pausada = False
        self.hibernando = False
        self.recargando = False
        self.retorno_operador = False
        self.cautela = 0.5
        self.sin_ruta = 0
        self.motivo_final = ""
        self.cont = dict(distancia=0, caidas=0, vuelcos=0, colisiones=0, deslizamientos=0, vetos=0, vetos_precipicio=0,
                         pasos_modo_seguro=0, pasos_alerta=0, replanificaciones=0, energia_consumida_wh=0.0,
                         energia_cargada_wh=0.0, tiempo_s=0.0, t_ag_ms=0.0, bateria_min_wh=self.bateria_wh,
                         entradas_confirmado=0)
        self.barrancos_vistos = set()
        self.t_decision_ms: List[float] = []
        self.programados = dict(ESCENARIOS[cfg.escenario]["eventos"])
        self.log.eventos.append(dict(paso=0, evento="config", advertencias=self.advertencias,
                                     o2=PLANETAS[cfg.planeta].nota_o2(), variante=variante,
                                     descripcion_variante=DESCRIPCION_VARIANTES[variante]))

    # ------------------------------------------------------------ interfaz pública
    @property
    def terminada(self) -> bool:
        return self.estado in TERMINALES

    def inyectar_evento(self, nombre: str) -> None:
        self.cola_eventos.append(nombre)

    def comando(self, orden: str) -> None:
        if orden not in ("retornar", "pausar", "reanudar"):
            raise ValueError(f"comando desconocido {orden!r}")
        self.cola_comandos.append(dict(orden=orden, recibido=self.paso_k, listo=None))

    def agregar_obstaculo(self, pos, tipo: str = "barranco") -> Dict:
        """Edición manual del entorno por el operador (RF-02): 'barranco' o 'peligro'."""
        pos = tuple(int(v) for v in pos)
        if not self.world.dentro(pos) or pos == self.pos or pos in self.world.refugios:
            rec = dict(evento=f"obstaculo_manual:{tipo}@{pos}", aceptado=False, paso=self.paso_k,
                       efecto="rechazado: fuera del mapa, sobre el rover o sobre un refugio")
        elif tipo not in ("barranco", "peligro"):
            rec = dict(evento=f"obstaculo_manual:{tipo}", aceptado=False, paso=self.paso_k, efecto="tipo desconocido")
        else:
            self.world.set_celda(pos, PRECIPICIO if tipo == "barranco" else PELIGROSO, self.rng_evt)
            rec = dict(evento=f"obstaculo_manual:{tipo}@{pos}", aceptado=True, paso=self.paso_k,
                       efecto=f"{tipo} colocado en {pos}", etiqueta="operador")
        self.log.eventos.append(rec)
        return rec

    def agregar_objetivo(self, pos, valor: float = 5.0) -> Dict:
        """El operador marca un sitio de interés (destino científico). El rover lo incorpora al plan y el AG replanifica."""
        pos = tuple(int(v) for v in pos)
        w = self.world
        if not w.dentro(pos):
            motivo = "fuera del mapa"
        elif pos == self.pos or pos in w.refugios:
            motivo = "esa celda es el rover o un refugio"
        elif any(o.pos == pos for o in w.objetivos):
            motivo = "ya hay un objetivo en esa celda"
        elif w.clases[pos] in (PRECIPICIO, PELIGROSO):
            motivo = "el terreno de esa celda es peligroso: no se acepta como destino"
        else:
            motivo = None
        if motivo:
            rec = dict(evento=f"objetivo_manual@{pos}", aceptado=False, paso=self.paso_k, efecto=f"rechazado: {motivo}")
        else:
            oid = f"U{sum(1 for o in w.objetivos if o.tipo == 'operador') + 1}"
            w.objetivos.append(Objetivo(oid, pos, float(valor), "operador", nota="Sitio marcado por el operador."))
            self.replan, self.motivo_replan = True, f"objetivo {oid} marcado por el operador"
            rec = dict(evento=f"objetivo_manual@{pos}", aceptado=True, paso=self.paso_k, etiqueta="operador",
                       efecto=f"objetivo {oid} colocado en {pos}: el rover lo suma al plan y replanifica")
        self.log.eventos.append(rec)
        return rec

    def mover_obstaculo(self, desde, hacia) -> Dict:
        desde = tuple(int(v) for v in desde)
        if not self.world.dentro(desde) or self.world.clases[desde] != PRECIPICIO:
            rec = dict(evento=f"mover_barranco:{desde}->{hacia}", aceptado=False, paso=self.paso_k,
                       efecto="no hay barranco en la celda de origen")
            self.log.eventos.append(rec)
            return rec
        rec = self.agregar_obstaculo(hacia, "barranco")
        if rec["aceptado"]:
            self.world.set_celda(desde, SEGURO, self.rng_evt)
            rec["efecto"] += f"; {desde} queda libre"
        return rec

    def ejecutar(self, max_pasos: Optional[int] = None) -> Dict:
        k = 0
        while not self.terminada and (max_pasos is None or k < max_pasos):
            self.paso()
            k += 1
        return self.resumen()

    # ------------------------------------------------------------ percepción
    def _percibir(self, obs) -> Dict:
        celdas = obs["celdas"]
        vis = obs["camara_ok"] | obs["lidar_ok"]
        info = {}
        if not vis.any():
            return info
        X = obs["X"][vis]
        cel = [c for c, ok in zip(celdas, vis) if ok]
        out = self.percepcion.predecir(X) if self.uso["rna"] else percepcion_heuristica(X)
        out = {k: np.array(v, copy=True) for k, v in out.items()}
        if "rna" in self.intervenciones:
            out = self.intervenciones["rna"](cel, out)
        for i, c in enumerate(cel):
            p = np.clip(out["probs"][i], 1e-6, 1.0)
            b = np.sqrt(self.creencia[c]) * p        # fusión log-lineal atemperada
            self.creencia[c] = b / b.sum()
            self.observada[c] = True
            j = celdas.index(c)
            confirmacion_previa = c in self.precipicios_confirmados
            if obs["lidar_ok"][j]:
                # confirmación por evidencia repetida del sensor determinista (fusión con la RNA)
                self.lidar_total[c] += 1
                self.lidar_altas[c] += int(obs["X"][j, 5] > self.p.umbral_caida_lidar_m)
                if self.lidar_altas[c] >= 2 and 2 * self.lidar_altas[c] >= self.lidar_total[c]:
                    self.precipicios_confirmados.add(c)
                elif 2 * self.lidar_altas[c] < self.lidar_total[c]:
                    self.precipicios_confirmados.discard(c)
            if (self.aprendizaje["activo"] and not confirmacion_previa and
                    c in self.precipicios_confirmados and obs["lidar_ok"][j]):
                self._registrar_experiencia(c, obs["X"][j], int(out["pred"][i]), float(out["confianza"][i]))
            if self.aprendizaje["activo"]:   # última lectura de cada celda: si luego el rover la pisa sin caer, queda confirmada
                self._ultima_lectura[c] = (np.asarray(obs["X"][j], dtype=float).copy(), np.asarray(out["probs"][i], dtype=float).copy())
            info[c] = dict(probs=out["probs"][i].round(4).tolist(), pred=int(out["pred"][i]),
                           confianza=float(out["confianza"][i]), entropia=float(out["entropia"][i]),
                           riesgo=float(out["riesgo"][i]), camara_ok=bool(obs["camara_ok"][j]),
                           lidar_ok=bool(obs["lidar_ok"][j]), entrada=[None if not np.isfinite(v) else round(float(v), 4)
                                                                       for v in obs["X"][j]])
        # obstáculos dinámicos: visibles si están en el rango de sensores (cámara o proximidad)
        r = self.p.rango_sensor + 1
        self.dinamicos_detectados = {tuple(o["pos"]) for o in self.world.obstaculos_dinamicos
                                     if max(abs(o["pos"][0] - self.pos[0]), abs(o["pos"][1] - self.pos[1])) <= r}
        for y, x in [(self.pos[0] + dy, self.pos[1] + dx) for dy, dx in VECINOS4]:
            if self.world.dentro((y, x)) and self.world.clases[y, x] == PRECIPICIO:
                self.barrancos_vistos.add((y, x))
        return info

    def _confirmar_transitable(self) -> None:
        """La celda que el rover pisó sin caer queda confirmada como NO precipicio (evidencia física directa).

        Etiqueta: la clase transitable más probable según la propia red (seguro/rugoso/blando/peligroso); así se
        corrigen los falsos positivos de barranco sin usar la etiqueta interna del mapa, que el rover no conoce.
        """
        c = tuple(self.pos)
        if c in self._experiencia_celdas or c not in self._ultima_lectura:
            return
        rasgos, probs = self._ultima_lectura[c]
        etiqueta = int(np.argmax(probs[:PRECIPICIO]))
        self._experiencia_celdas.add(c)
        self._experiencias.append((rasgos, etiqueta))
        self.aprendizaje["buffer"] = len(self._experiencias)
        grave = int(np.argmax(probs)) == PRECIPICIO and float(np.max(probs)) > 0.7   # creía barranco y era transitable
        if grave or len(self._experiencias) % 10 == 0:
            self._actualizar_percepcion(grave)

    def _registrar_experiencia(self, celda, rasgos, pred, confianza) -> None:
        """El lidar repetido confirma barranco; no se consulta la etiqueta interna del mapa."""
        if celda in self._experiencia_celdas:
            return
        self._experiencia_celdas.add(celda)
        muestra = (np.asarray(rasgos, dtype=float).copy(), PRECIPICIO)
        self._experiencias.append(muestra)
        self.aprendizaje["buffer"] = len(self._experiencias)
        grave = pred != PRECIPICIO and confianza > 0.7
        if grave or self.paso_k % 10 == 0:
            self._actualizar_percepcion(grave)

    def _exactitud_experiencia(self, X, y) -> float:
        pred = self.percepcion.predecir(X)["pred"]
        return float(np.mean(pred == y))

    def _actualizar_percepcion(self, error_grave: bool) -> None:
        """Ajusta el MLP con observaciones confirmadas y 64 muestras fijas de repaso.

        El StandardScaler del pipeline no se vuelve a ajustar: solo se transforma la entrada.
        El candidato se conserva únicamente si no reduce exactitud en lo ya confirmado.
        """
        if not self._experiencias:
            return
        X_exp = np.vstack([x for x, _ in self._experiencias])
        y_exp = np.asarray([y for _, y in self._experiencias], dtype=int)
        antes = self._exactitud_experiencia(X_exp, y_exp)
        if self._repeticion is None:
            Xtr, ytr, _ = generar_dataset(SEMILLAS["train"], 0)
            rng = np.random.default_rng(self.cfg.semilla)
            idx = rng.choice(len(ytr), size=min(64, len(ytr)), replace=False)
            self._repeticion = (Xtr[idx].copy(), ytr[idx].copy())
        X_rep, y_rep = self._repeticion
        X_fit = np.vstack((X_exp, X_rep))
        y_fit = np.concatenate((y_exp, y_rep))
        pipeline = self.percepcion.modelo
        scaler, mlp = pipeline.named_steps["esc"], pipeline.named_steps["mlp"]
        candidato = copy.deepcopy(mlp)
        candidato.early_stopping = False  # sklearn exige desactivar early_stopping en partial_fit
        if not hasattr(candidato, "_optimizer") or candidato._optimizer is None:
            from sklearn.neural_network._stochastic_optimizers import AdamOptimizer
            candidato._optimizer = AdamOptimizer(candidato.coefs_ + candidato.intercepts_, candidato.learning_rate_init,
                                                 candidato.beta_1, candidato.beta_2, candidato.epsilon)
        candidato.best_loss_ = float("inf")
        candidato.partial_fit(scaler.transform(preparar_entrada(X_fit, self.percepcion.media)), y_fit,
                              classes=mlp.classes_)
        pred_antes = self.percepcion.predecir(X_exp)["pred"]
        pred_despues = candidato.predict(scaler.transform(preparar_entrada(X_exp, self.percepcion.media)))
        exactitud_candidata = float(np.mean(pred_despues == y_exp))
        aceptada = exactitud_candidata >= antes
        if aceptada:
            pipeline.named_steps["mlp"] = candidato
        final = exactitud_candidata if aceptada else antes
        errores_corregidos = int(np.sum((pred_antes != y_exp) & (pred_despues == y_exp))) if aceptada else 0
        entrada = dict(paso=self.paso_k, buffer=len(self._experiencias),
                       exactitud_antes=antes, exactitud_despues=final,
                       errores_corregidos=errores_corregidos, error_grave=bool(error_grave),
                       aceptada=aceptada)
        self.aprendizaje["actualizaciones"].append(entrada)
        self._resumen_aprendizaje_paso = dict(paso=self.paso_k, buffer=len(self._experiencias),
                                              exactitud=final, errores_corregidos=errores_corregidos)

    def _bloqueadas(self) -> np.ndarray:
        bloq = self.creencia[..., PRECIPICIO] >= self.p.umbral_veto_precipicio
        for c in self.precipicios_confirmados | self.dinamicos_detectados | set(self.evitar_temporal):
            bloq[c] = True
        bloq[self.pos] = False
        return bloq

    def _mapas_costo(self, para_plan: bool = False):
        p = self.p
        b = np.tile(PRIOR, (self.cfg.tam_mapa, self.cfg.tam_mapa, 1)) if (para_plan and self.uso["mapa"] == "fijo") \
            else self.creencia
        riesgo = b @ RIESGO_CLASE
        fac = b @ FACTOR_ENERGIA
        v = 0.5
        dur = p.tam_celda_m / (v * p.vel_max_ms)
        e = (p.potencia_base_w + p.potencia_traccion_w * self.world.factor_gravedad() * fac * (0.4 + 0.6 * v)) * dur / 3600
        if self.uso["costo"] == "distancia":
            costo = np.ones_like(e)
        else:
            costo = e * (1 + p.peso_riesgo_ruta * (0.5 + self.cautela) * riesgo)
        costo = np.where(self._bloqueadas(), math.inf, costo)
        return costo, e, riesgo

    # ------------------------------------------------------------ planificación (AG)
    def _pendientes(self):
        return [o for o in self.world.objetivos if not o.muestreado and o.id not in self.descartados]

    def _planificar(self) -> None:
        self.estado = "REPLANIFICACION"
        costo, e, r = self._mapas_costo(para_plan=True)
        objs = self._pendientes()
        nodos = [self.pos] + [o.pos for o in objs]
        k2 = len(objs) + 2
        E, Rm, L = (np.full((k2, k2), math.inf) for _ in range(3))
        _, Eref, Rref, Lref, _ = dijkstra(costo, e, r, self.world.refugios)
        for i, src in enumerate(nodos):
            _, Ei, Ri, Li, _ = dijkstra(costo, e, r, [src])
            for j, dst in enumerate(nodos):
                E[i, j], Rm[i, j], L[i, j] = Ei[dst], Ri[dst], Li[dst]
            E[i, -1], Rm[i, -1], L[i, -1] = Eref[src], Rref[src], Lref[src]   # último nodo = refugio más cercano
        dur_celda = self.p.tam_celda_m / (0.5 * self.p.vel_max_ms)
        reserva = self.p.reserva_frac * self.p.bateria_wh
        kwargs = dict(ids=[o.id for o in objs], valores=np.array([o.valor for o in objs], dtype=float), energia=E,
                      riesgo=Rm, distancia=L, presupuesto_wh=max(0.0, self.bateria_wh - reserva),
                      t_muestreo_s=self.p.t_muestreo_s,
                      potencia_muestreo_w=self.p.potencia_base_w + self.p.potencia_instr_w, tiempo=L * dur_celda)
        if self.cfg.pesos_ag:
            pb0 = ProblemaPlan(**kwargs)
            kwargs["pesos"] = dict(pb0.pesos, **self.cfg.pesos_ag)
        pb = ProblemaPlan(**kwargs)
        t0 = time.perf_counter()
        if self.uso["ag"] and objs:
            res = self.ag.resolver(pb)
            self.ultimo_ag = res
            plan = res.plan()
            plan["generacion_seleccionada"] = res.generacion_seleccionada
        else:
            plan = plan_voraz(pb) if objs else dict(orden=[], dwell={}, instrumentos=[],
                                                    factible=bool(np.isfinite(E[0, -1])),
                                                    nota="misión sin sitios científicos pendientes: solo retorno")
        self.cont["t_ag_ms"] += (time.perf_counter() - t0) * 1000
        if "ag" in self.intervenciones:
            plan = self.intervenciones["ag"](dict(plan))
        self.plan_id += 1
        self.cont["replanificaciones"] += 1
        plan.update(plan_id=self.plan_id, paso=self.paso_k, presupuesto_wh=round(pb.presupuesto_wh, 1),
                    tecnica="AG" if self.uso["ag"] and objs else "voraz", motivo=self.motivo_replan)
        plan["ruta"] = self._decodificar_ruta(plan.get("orden", []), costo)
        self.plan = plan
        self.log.planes.append(plan)
        self.replan = False

    def _decodificar_ruta(self, orden, costo) -> List[List[int]]:
        """Ruta contigua planificada: tramos A* actual → objetivos → refugio más cercano."""
        objs = {o.id: o.pos for o in self.world.objetivos}
        puntos = [self.pos] + [objs[t] for t in orden if t in objs]
        ruta = [list(self.pos)]
        for a, b in zip(puntos[:-1], puntos[1:]):
            tramo, _ = astar(costo, a, b)
            if tramo is None:
                return ruta
            ruta += [list(c) for c in tramo[1:]]
        _, _, _, _, O = dijkstra(costo, np.ones_like(costo), np.zeros_like(costo), self.world.refugios)
        ref = self.world.refugios[O[puntos[-1]]] if O[puntos[-1]] >= 0 else self.world.base
        tramo, _ = astar(costo, puntos[-1], ref) if tuple(puntos[-1]) != tuple(ref) else ([puntos[-1]], 0)
        if tramo:
            ruta += [list(c) for c in tramo[1:]]
        return ruta

    def _orden_pendiente(self) -> List[str]:
        pend = {o.id for o in self._pendientes()}
        return [t for t in self.plan.get("orden", []) if t in pend]

    def _meta_planificada(self):
        objs = {o.id: o for o in self._pendientes()}
        for tid in self.plan.get("orden", []):
            if tid in objs:
                return objs[tid]
        return None

    def _ruta_bloqueada(self) -> Optional[int]:
        """Distancia (en celdas de la ruta planificada pendiente) al primer bloqueo, o None si está libre."""
        bloq = self._bloqueadas()
        pendiente = [tuple(c) for c in self.plan.get("ruta", []) if tuple(c) not in self.visitadas]
        for i, c in enumerate(pendiente):
            if bloq[c]:
                return i + 1
        return None

    # ------------------------------------------------------------ eventos y comandos
    def _procesar_eventos(self) -> List[Dict]:
        nombres = []
        if self.paso_k in self.programados:
            nombres.append(self.programados[self.paso_k])
        nombres += self.cola_eventos
        self.cola_eventos = []
        if self.world.tormenta_espontanea(self.rng_evt):
            nombres.append("tormenta_polvo")
        recs = self.world.aplicar_eventos(nombres, self.rng_evt, self.pos) if nombres else []
        for r in recs:
            r["paso"] = self.paso_k
            if r["aceptado"] and r["evento"] == "bateria_baja":
                self.bateria_wh = min(self.bateria_wh, 0.12 * self.p.bateria_wh)
            if r["aceptado"] and r.get("grave"):
                self.replan, self.motivo_replan = True, f"evento grave: {r['evento']}"
        enlace = self.world.apagon_pasos == 0
        pendientes = []
        for c in self.cola_comandos:
            if not enlace:
                if not c.get("retenido"):
                    recs.append(dict(evento=f"comando:{c['orden']}", aceptado=False, paso=self.paso_k,
                                     etiqueta="operador", efecto="retenido: baja conectividad; se aplicará al recuperar enlace"))
                    c["retenido"] = True
                pendientes.append(c)
                continue
            if c["listo"] is None:
                c["listo"] = self.paso_k + self.p.latencia_enlace_pasos
            if self.paso_k >= c["listo"]:
                self.pausada = {"pausar": True, "reanudar": False}.get(c["orden"], self.pausada)
                self.retorno_operador = self.retorno_operador or c["orden"] == "retornar"
                recs.append(dict(evento=f"comando:{c['orden']}", aceptado=True, paso=self.paso_k, etiqueta="operador",
                                 efecto=f"aplicado (recibido en paso {c['recibido']}, latencia "
                                        f"{self.paso_k - c['recibido']} pasos)"))
            else:
                pendientes.append(c)
        self.cola_comandos = pendientes
        self.log.eventos.extend(recs)
        return recs

    # ------------------------------------------------------------ difuso / reglas nítidas
    def _distancia_riesgo_m(self, destino) -> float:
        b = self.creencia
        peligro = (b[..., PELIGROSO] + b[..., PRECIPICIO]) >= 0.5
        for c in self.precipicios_confirmados | self.dinamicos_detectados:
            peligro[c] = True
        if peligro[destino]:
            return 0.0
        pts = np.argwhere(peligro)
        if len(pts) == 0:
            return 20.0
        d = np.hypot(pts[:, 0] - destino[0], pts[:, 1] - destino[1]).min()
        return float(np.clip(d * self.p.tam_celda_m - self.p.tam_celda_m / 2, 0, 20))

    def _decidir_velocidad(self, x: Dict) -> Dict:
        if self.uso["difuso"]:
            res = self.difuso.inferir(**x)
        else:
            ok = all(np.isfinite(x[k]) for k in ("riesgo", "bateria", "distancia"))
            incl = x["inclinacion"] if np.isfinite(x["inclinacion"]) else 0.0
            # reglas nítidas (ablación): umbrales fijos, sin grados de pertenencia
            vel = 0.0 if not ok else (0.3 if x["riesgo"] > 0.5 or x["distancia"] < 5 or incl > 20 else 0.6)
            res = dict(entradas=dict(x), reglas_activadas=[], membresias={}, sin_reglas=[], nitido=True,
                       salidas=dict(velocidad=vel, cautela=0.5, retorno=1.0 if x["bateria"] < 30 else 0.0))
        if "difuso" in self.intervenciones:
            res = self.intervenciones["difuso"](res)
        return res

    # ------------------------------------------------------------ paso principal
    def paso(self) -> Dict:
        if self.terminada:
            return self.log.registros[-1] if self.log.registros else {}
        t0 = time.perf_counter()
        self.paso_k += 1
        self._resumen_aprendizaje_paso = None
        eventos = self._procesar_eventos()
        en_refugio = self.pos in self.world.refugios
        obs = self.sensores.observar(self.pos, dict(bateria_wh=self.bateria_wh, temp_int_c=self.temp_int_c,
                                                   mecanico_pct=self.mecanico_pct, en_refugio=en_refugio,
                                                   odometro_m=self.cont["distancia"] * self.p.tam_celda_m * 1.02,
                                                   rumbo_deg=self.rumbo_deg))
        tel = obs["telemetria"]
        info = self._percibir(obs)
        if self.aprendizaje["activo"] and self.paso_k > 1:
            self._confirmar_transitable()   # sigue en pie sobre la celda a la que llegó: no era un precipicio
        if (self.aprendizaje["activo"] and self._experiencias and self.paso_k % 10 == 0 and
                not any(u["paso"] == self.paso_k for u in self.aprendizaje["actualizaciones"])):
            self._actualizar_percepcion(False)
        cap = self.p.bateria_wh
        bat_pct = obs["bateria_pct"] if obs["bateria_ok"] else self.bateria_wh / cap * 100  # respaldo: modelo interno
        temp_int = tel["temp_int_c"]["valor"] if tel["temp_int_c"]["valido"] else self.temp_int_c
        motivos, ruta_bloqueada = [], False
        bloqueo = self._ruta_bloqueada() if self.plan and not self.replan else None
        if bloqueo is not None and bloqueo <= 3:
            # barranco/obstáculo inminente en la ruta: detener, zona prohibida y replanificar con el AG
            ruta_bloqueada = True
            self.replan, self.motivo_replan = True, "bloqueo de la ruta planificada"
            motivos.append("BARRANCO/OBSTÁCULO en la ruta planificada: zona prohibida y replanificación")
        elif bloqueo is not None:
            # bloqueo lejano: A* ya rodea en cada paso; solo se redibuja la ruta planificada (sin detener)
            self.plan["ruta"] = self._decodificar_ruta(self._orden_pendiente(), self._mapas_costo(para_plan=True)[0])
            motivos.append(f"ruta planificada redibujada: bloqueo a {bloqueo} celdas")
        if self.recargando and bat_pct >= 90:
            self.recargando = False
            self.replan, self.motivo_replan = True, "recarga completada en refugio"
        if self.replan:
            self._planificar()
        accion, destino, res_fz, nn_dest, meta = "esperar", None, None, None, None
        objetivo_aqui = next((o for o in self._pendientes() if o.pos == self.pos), None)
        meta_plan = self._meta_planificada()
        if bat_pct <= 0.0 or self.bateria_wh <= 0.0:
            accion, motivos = "detenido", motivos + ["batería 0 %: no se mueve"]
        elif self.pausada:
            accion, motivos = "esperar", motivos + ["misión pausada por operador"]
        elif en_refugio and self._pendientes() and bat_pct < 90 and (self.recargando or bat_pct < 60) \
                and not self.retorno_operador:
            # refugio con estación y objetivos pendientes: recargar antes de seguir (el plan se rehace al terminar)
            accion, meta = "recargar", "refugio"
            motivos.append(f"recarga en refugio hasta 90 % (batería {bat_pct:.0f} %)")
        elif objetivo_aqui is not None and meta_plan is objetivo_aqui and not self.retorno_operador:
            accion, meta = "muestrear", objetivo_aqui.id
        else:
            meta_obj = None if self.retorno_operador else meta_plan
            if self.retorno_operador:
                motivos.append("retorno ordenado por operador")
            costo, e_map, _ = self._mapas_costo()
            destino, res_fz, nn_dest, meta, extra = self._elegir_movimiento(meta_obj, costo, e_map, info, obs, bat_pct, temp_int)
            motivos += extra
            accion = "mover" if destino is not None else "esperar"
            if destino is None and meta == "refugio" and en_refugio:
                accion = "en_refugio"
        self.recargando = accion == "recargar"
        salidas = (res_fz or {}).get("salidas", {})
        ctx = dict(accion=accion, velocidad=salidas.get("velocidad", 0.0),
                   bateria_pct=bat_pct, bateria_wh=self.bateria_wh, temp_int_c=temp_int, mecanico_pct=self.mecanico_pct,
                   vibracion_ms2=tel["vibracion_ms2"]["valor"] if tel["vibracion_ms2"]["valido"] else 0.0,
                   ruta_bloqueada=ruta_bloqueada,
                   difuso_sin_reglas=bool(res_fz and "velocidad" in res_fz.get("sin_reglas", [])),
                   precipicio_confirmado=destino in self.precipicios_confirmados if destino else False,
                   p_precipicio=float(self.creencia[destino][PRECIPICIO]) if destino else 0.0,
                   destino_observado=destino in info if destino else False,
                   destino_ocupado=destino in self.dinamicos_detectados if destino else False,
                   lidar_destino_ok=bool(info.get(destino, {}).get("lidar_ok", False)) if destino else False,
                   peligro_destino=float(self.creencia[destino][PELIGROSO] + self.creencia[destino][PRECIPICIO])
                   if destino else 0.0,
                   lecturas_lidar_destino=int(self.lidar_total[destino]) if destino else 0,
                   energia_mover_peor_wh=self._energia_peor(destino, res_fz) if destino else 0.0,
                   energia_muestreo_wh=self._energia_muestreo(meta) if accion == "muestrear" else 0.0,
                   imu_inclinacion_deg=obs["imu_inclinacion_deg"], proximidad_ok=tel["proximidad_m"]["valido"],
                   viento=self.world.viento_pasos > 0,
                   junto_a_letal=bool(destino) and any(self.world.dentro((destino[0] + dy, destino[1] + dx)) and
                                                       self._bloqueadas()[destino[0] + dy, destino[1] + dx]
                                                       for dy, dx in VECINOS4),
                   hibernando=self.hibernando,
                   entropia_destino=float(-(self.creencia[destino] * np.log(self.creencia[destino])).sum() / np.log(5))
                   if destino else 0.0)
        accion_final, v, vetos = self.supervisor.evaluar(ctx)
        self.hibernando = accion_final == "modo_seguro"
        self._antibloqueo(destino, vetos, motivos)
        if accion_final == "modo_seguro":
            motivos += self._diagnostico_energia(bat_pct)
        if vetos and accion_final != accion:
            self.cont["vetos"] += 1
        if "S3_PRECIPICIO" in vetos or "S3_BARRANCO_EN_RUTA" in vetos:
            self.cont["vetos_precipicio"] += 1
        if res_fz:
            self.cautela = float(salidas.get("cautela", self.cautela))
        energia, carga = self._ejecutar(accion_final, destino, v, meta, en_refugio)
        self._actualizar_estado(accion_final, meta, res_fz, obs)
        self.world.mover_obstaculos(self.rng_evt, self.pos)
        self.world.avanzar_reloj()
        self.cont["bateria_min_wh"] = min(self.cont["bateria_min_wh"], self.bateria_wh)
        self._verificar_fin(accion_final, motivos)
        dt = (time.perf_counter() - t0) * 1000
        self.t_decision_ms.append(dt)
        codigo = vetos[0] if vetos else {"mover": "AVANZAR_REFUGIO" if meta == "refugio" else "AVANZAR_PLAN",
                                         "muestrear": "MUESTREAR", "recargar": "RECARGAR", "esperar": "ESPERAR",
                                         "en_refugio": "EN_REFUGIO", "detenido": "BATERIA_AGOTADA"}.get(accion_final,
                                                                                                         accion_final.upper())
        rec = dict(paso=self.paso_k, estado=self.estado, pos=list(self.pos), accion=accion_final, codigo=codigo,
                   accion_propuesta=accion, destino=list(destino) if destino else None, meta=meta,
                   velocidad=round(v, 4), bateria_wh=round(self.bateria_wh, 3),
                   bateria_pct_medida=None if not obs["bateria_ok"] else round(obs["bateria_pct"], 2),
                   temp_int_c=round(self.temp_int_c, 2), mecanico_pct=round(self.mecanico_pct, 2),
                   es_noche=self.world.es_noche,
                   sensores=dict(camara_ok=bool(obs["camara_ok"].any()), lidar_ok=bool(obs["lidar_ok"].any()),
                                 imu_ok=obs["imu_ok"], bateria_ok=obs["bateria_ok"],
                                 comunicaciones_ok=obs["comunicaciones_ok"],
                                 imu_inclinacion_deg=obs["imu_inclinacion_deg"]),
                   telemetria={k: dict(valor=t["valor"], unidad=t["unidad"], valido=t["valido"]) for k, t in tel.items()},
                   rna=nn_dest, creencia_destino=self.creencia[destino].round(4).tolist() if destino else None,
                   difuso={k: res_fz[k] for k in ("entradas", "membresias", "reglas_activadas", "salidas", "sin_reglas")
                           if k in res_fz} if res_fz else None,
                   plan_id=self.plan_id, plan_orden=self.plan.get("orden", []),
                   plan_fitness=self.plan.get("fitness"), plan_instrumentos=self.plan.get("instrumentos", []),
                   vetos=vetos, motivos=motivos, eventos=eventos, ciencia=round(self.ciencia, 4),
                   energia_paso_wh=round(energia, 3), carga_paso_wh=round(carga, 3),
                   aprendizaje=self._resumen_aprendizaje_paso,
                   t_decision_ms=round(dt, 3), intervenciones=sorted(self.intervenciones), variante=self.variante)
        rec["explicacion"] = self._explicar(rec)
        self.log.registrar(rec)
        return rec

    def _antibloqueo(self, destino, vetos, motivos) -> None:
        """Si el difuso/supervisor detiene 5 pasos seguidos ante la misma celda, se evita 20 pasos y se replanifica
        (rodear en vez de esperar indefinidamente; nunca relaja una restricción de seguridad)."""
        self.evitar_temporal = {c: h for c, h in self.evitar_temporal.items() if h > self.paso_k}
        if destino is not None and "S8_VELOCIDAD_MINIMA" in vetos:
            d, k = self.detenciones
            k = k + 1 if d == destino else 1
            self.detenciones = (destino, k)
            if k >= 5:
                self.evitar_temporal[destino] = self.paso_k + 20
                self.detenciones = (None, 0)
                self.replan, self.motivo_replan = True, f"detención repetida ante {destino}"
                motivos.append(f"ANTIBLOQUEO: 5 detenciones ante {destino}; se evita 20 pasos y se busca ruta alternativa")
        else:
            self.detenciones = (None, 0)

    def _diagnostico_energia(self, bat_pct) -> List[str]:
        """Explica formalmente si el refugio es alcanzable o no (evita prometer un rescate imposible)."""
        costo, e_map, r_map = self._mapas_costo()
        _, Eref, _, _, _ = dijkstra(costo, e_map, r_map, self.world.refugios)
        necesita = float(Eref[self.pos])
        disponible = self.bateria_wh - self.p.critica_frac * self.p.bateria_wh
        p, pl = self.p, self.world.planeta
        if pl.fuente_energia == "rtg" or not pl.ciclo_dia_noche:
            gen_media = p.rtg_w if pl.fuente_energia == "rtg" else p.panel_w_1ua * pl.irradiancia_rel * self.world.polvo
            hib = self._potencia_hibernacion_w(False)
        else:
            fd = p.pasos_dia / (p.pasos_dia + p.pasos_noche)
            gen_media = p.panel_w_1ua * pl.irradiancia_rel * self.world.polvo * fd
            hib = fd * self._potencia_hibernacion_w(False) + (1 - fd) * self._potencia_hibernacion_w(True)
        neta = gen_media - hib
        extra = []
        if self.world.es_noche and self.bateria_wh < self._energia_noche_wh() and not en_refugio_actual(self):
            extra = [f"RIESGO NOCTURNO: la batería ({self.bateria_wh:.1f} Wh) no cubre una noche en hibernación "
                     f"(≈{self._energia_noche_wh():.1f} Wh); se hiberna para minimizar consumo"]
        if not np.isfinite(necesita):
            txt = "REFUGIO_INALCANZABLE: no existe ruta segura conocida a ningún refugio"
        elif necesita > disponible:
            txt = f"REFUGIO_INALCANZABLE con la energía actual: requiere ≈{necesita:.1f} Wh, dispone {max(disponible, 0):.1f} Wh"
        else:
            return [f"modo seguro: refugio alcanzable (≈{necesita:.1f} Wh); se recarga hasta la reserva"] + extra
        if neta <= 0:
            self._sin_alternativa = txt + f"; generación media {gen_media:.1f} W ≤ consumo en hibernación {hib:.1f} W"
            return [txt, "SIN ALTERNATIVA SEGURA: no hay recarga neta posible"] + extra
        return [txt, f"se hiberna y se espera recarga (generación media {gen_media:.1f} W > hibernación {hib:.1f} W)"] + extra

    def _potencia_hibernacion_w(self, noche: bool) -> float:
        p, pl = self.p, self.world.planeta
        frio = (pl.temp_noche_c if noche else pl.temp_dia_c) < p.temp_min_interior_c
        return 0.4 * p.potencia_base_w + (p.potencia_calefactor_w if frio else 0.0)

    def _energia_noche_wh(self) -> float:
        """Energía para sobrevivir una noche completa hibernando (solo si la generación es solar y hay noche)."""
        pl, p = self.world.planeta, self.p
        if pl.fuente_energia != "solar" or not pl.ciclo_dia_noche or self.cfg.modo == "sonda":
            return 0.0
        return self._potencia_hibernacion_w(True) * p.pasos_noche * p.t_espera_s / 3600

    def _energia_peor(self, destino, res_fz) -> float:
        v = max((res_fz or {}).get("salidas", {}).get("velocidad", 0.0), self.p.vel_min_frac)
        plausibles = np.flatnonzero(self.creencia[destino] >= 0.05)
        return 1.2 * max(self.world.costo_mover(int(c), v)[0] for c in plausibles)

    def _potencia_muestreo(self) -> float:
        sel = set(self.plan.get("instrumentos", []))
        return self.p.potencia_instr_w + sum(i["potencia_w"] for i in INSTRUMENTOS if i["nombre"] in sel)

    def _energia_muestreo(self, tid) -> float:
        d = self.plan.get("dwell", {}).get(tid, 0.6)
        return (self.p.potencia_base_w + self._potencia_muestreo()) * d * self.p.t_muestreo_s / 3600

    def _elegir_movimiento(self, meta_obj, costo, e_map, info, obs, bat_pct, temp_int):
        motivos = []
        _, Eref, _, _, Oref = dijkstra(costo, e_map, np.zeros_like(e_map), self.world.refugios)

        def refugio_mas_cercano():
            k = Oref[self.pos]
            return self.world.refugios[k] if k >= 0 else self.world.base

        meta_pos = meta_obj.pos if meta_obj else refugio_mas_cercano()
        meta = meta_obj.id if meta_obj else "refugio"
        ruta = self._ruta(costo, meta_pos)
        if ruta is None and meta_obj is not None:
            self.descartados.add(meta_obj.id)
            self.replan, self.motivo_replan = True, f"{meta_obj.id} inalcanzable"
            motivos.append(f"{meta_obj.id} inalcanzable con la creencia actual: se reporta sin solución, descartado")
            meta_pos, meta = refugio_mas_cercano(), "refugio"
            ruta = self._ruta(costo, meta_pos)
        res_fz, nn_dest = None, None
        tel = obs["telemetria"]
        for intento in range(2):
            if ruta is None:
                break
            destino = ruta[1]
            nn_dest = dict(info[destino], pred_nombre=CLASES[info[destino]["pred"]]) if destino in info else None
            b = self.creencia[destino]
            ent = float(-(b * np.log(b)).sum() / np.log(5))
            cam = info.get(destino, {}).get("camara_ok", False)
            lid = info.get(destino, {}).get("lidar_ok", False)
            incert = float(np.clip(ent + 0.3 * (not cam) + 0.3 * (not lid), 0, 1))
            dist = self._distancia_riesgo_m(destino)
            if tel["proximidad_m"]["valido"]:
                dist = min(dist, tel["proximidad_m"]["valor"])
            entradas = dict(distancia=dist, bateria=float(bat_pct), inclinacion=obs["imu_inclinacion_deg"],
                            temperatura=float(temp_int), riesgo=float(b @ RIESGO_CLASE), incertidumbre=incert)
            res_fz = self._decidir_velocidad(entradas)
            if intento == 0 and meta != "refugio":
                retorno = res_fz["salidas"]["retorno"] >= UMBRAL_RETORNO
                e_vuelta = Eref[destino] + e_map[destino]
                margen = max(self.p.reserva_frac * self.p.bateria_wh * 0.5,
                             self._energia_noche_wh() + self.p.critica_frac * self.p.bateria_wh)
                obligado = self.bateria_wh - e_vuelta < margen
                if retorno or obligado:
                    motivos.append("S9_RETORNO_OBLIGADO: energía para llegar a un refugio insuficiente" if obligado else
                                   f"difuso: prioridad de retorno {res_fz['salidas']['retorno']:.2f} >= {UMBRAL_RETORNO}")
                    meta_pos, meta = refugio_mas_cercano(), "refugio"
                    ruta = self._ruta(costo, meta_pos)
                    continue
            break
        if ruta is None:
            if meta == "refugio" and self.pos not in self.world.refugios:
                self.sin_ruta += 1
                motivos.append("RUTA_INVIABLE: sin ruta segura conocida hacia un refugio; se espera y se remide")
            return None, res_fz, nn_dest, meta, motivos
        self.sin_ruta = 0
        return ruta[1], res_fz, nn_dest, meta, motivos

    def _ruta(self, costo, meta_pos):
        if tuple(meta_pos) == tuple(self.pos):
            return None
        ruta, _ = astar(costo, self.pos, meta_pos)
        return ruta

    # ------------------------------------------------------------ física
    def _ejecutar(self, accion, destino, v, meta, en_refugio) -> Tuple[float, float]:
        w, p, cap = self.world, self.p, self.p.bateria_wh
        energia = 0.0
        if accion == "mover":
            if w.viento_pasos > 0 and self.rng_fis.random() < 0.3:   # ráfaga: desvío lateral (modo sonda)
                lat = [(destino[0] + dy, destino[1] + dx) for dy, dx in VECINOS4]
                lat = [c for c in lat if w.dentro(c) and c != self.pos]
                destino = lat[int(self.rng_fis.integers(len(lat)))]
            c = int(w.clases[destino])
            energia, dur = w.costo_mover(c, v)
            self.rumbo_deg = math.degrees(math.atan2(destino[1] - self.pos[1], self.pos[0] - destino[0])) % 360
            if destino in self.precipicios_confirmados:
                self.cont["entradas_confirmado"] += 1
            if w.ocupada_dinamica(destino):
                self.cont["colisiones"] += 1
                self.estado, self.motivo_final = "FRACASO", f"colisión con obstáculo dinámico (FICCIÓN) en {destino}"
            elif c == PRECIPICIO:
                self.cont["caidas"] += 1
                etiqueta = CLASES_SONDA[c] if self.cfg.modo == "sonda" else CLASES[c]
                self.estado, self.motivo_final = "FRACASO", f"caída en {etiqueta} en {destino}"
                self.pos = destino
            elif c == PELIGROSO and v > 0.5 and self.rng_fis.random() < 0.6 * (v - 0.5):
                self.cont["vuelcos"] += 1
                self.estado, self.motivo_final = "FRACASO", f"vuelco en terreno peligroso a v={v:.2f}"
            elif self.rng_fis.random() < PROB_DESLIZ[c] * v:
                self.cont["deslizamientos"] += 1
            else:
                self.pos = destino
                self.visitadas.add(destino)
                self.cont["distancia"] += 1
        elif accion == "muestrear":
            o = next(o for o in w.objetivos if o.id == meta)
            d = float(self.plan.get("dwell", {}).get(meta, 0.6))
            dur = d * p.t_muestreo_s
            energia = w.costo_espera(dur, self._potencia_muestreo())
            sel = set(self.plan.get("instrumentos", []))
            bonus = sum(i["bonus"] for i in INSTRUMENTOS if i["nombre"] in sel)
            o.muestreado = True
            o.ciencia_obtenida = float(o.valor * rendimiento(np.array([d]))[0] * (1 + bonus))
            self.ciencia += o.ciencia_obtenida
            self.replan, self.motivo_replan = True, f"objetivo {o.id} alcanzado"
        else:
            dur = p.t_espera_s
            energia = w.costo_espera(dur) * (0.4 if accion == "modo_seguro" else 1.0)  # hibernación al 40 %
        # modelo térmico (supuesto): relajación exponencial hacia el ambiente + calefactor al mínimo
        t_ext = w.temperatura_ambiente_c()
        self.temp_int_c = t_ext + (self.temp_int_c - t_ext) * math.exp(-dur / (p.tau_termico_h * 3600))
        if self.temp_int_c < p.temp_min_interior_c:
            self.temp_int_c = p.temp_min_interior_c
            energia += p.potencia_calefactor_w * dur / 3600
        desgaste = p.desgaste_por_paso_pct + (p.desgaste_corrosivo_pct * (3 if w.corrosion_extra_pasos else 1)
                                              if w.planeta.corrosivo and self.cfg.modo == "rover" else 0.0)
        self.mecanico_pct = max(0.0, self.mecanico_pct - desgaste)
        carga = w.carga(dur, en_refugio=(self.pos in w.refugios))
        self.bateria_wh = float(np.clip(self.bateria_wh - energia + carga, 0.0, cap))   # nunca negativa
        self.cont["energia_consumida_wh"] += energia
        self.cont["energia_cargada_wh"] += carga
        self.cont["tiempo_s"] += dur
        return energia, carga

    def _actualizar_estado(self, accion, meta, res_fz, obs) -> None:
        if self.estado in TERMINALES:
            return
        cautela = (res_fz or {}).get("salidas", {}).get("cautela", 0.0)
        anomalia = not (obs["camara_ok"].any() and obs["lidar_ok"].any() and obs["imu_ok"])
        if accion in ("modo_seguro", "aislar") or self.sin_ruta:
            self.estado = "MODO_SEGURO"
            self.cont["pasos_modo_seguro"] += accion == "modo_seguro"
        elif accion == "muestrear":
            self.estado = "MUESTREO"
        elif self.pausada:
            self.estado = "PAUSADA"
        elif meta == "refugio" or accion in ("recargar", "en_refugio"):
            self.estado = "REFUGIO"
        elif cautela >= UMBRAL_ALERTA or anomalia:
            self.estado = "ALERTA"
            self.cont["pasos_alerta"] += 1
        else:
            self.estado = "EXPLORACION"

    def _verificar_fin(self, accion, motivos) -> None:
        if self.estado in TERMINALES:
            return
        if self.bateria_wh <= 0.0:
            self.estado, self.motivo_final = "FRACASO", "batería 0 %"
        elif accion == "aislar":
            self.estado = "ABORTADA"
            self.motivo_final = ("temperatura interior sobre la tolerancia del hardware: subsistemas aislados"
                                 if self.temp_int_c > self.p.temp_max_interior_c else
                                 "estado mecánico bajo el límite de exposición: subsistemas aislados")
        elif getattr(self, "_sin_alternativa", None):
            self.estado, self.motivo_final = "ABORTADA", self._sin_alternativa
        elif accion == "en_refugio":
            self.estado = "EXITO"
            self.motivo_final = ("misión sin sitios científicos: solo retorno seguro" if not self.world.objetivos else
                                 "en refugio sin objetivos pendientes en el plan")
        elif self.sin_ruta >= 10:
            self.estado, self.motivo_final = "ABORTADA", "sin ruta viable a un refugio durante 10 pasos (sin solución)"
        elif self.paso_k >= self.pasos_max:
            self.estado = "EXITO" if self.pos in self.world.refugios else "ABORTADA"
            self.motivo_final = "límite de pasos alcanzado"

    def _explicar(self, r: Dict) -> str:
        partes = [f"Paso {r['paso']} [{r['estado']}] {r['codigo']}: {r['accion']}"]
        if r["accion"] == "mover":
            partes.append(f"a {tuple(r['destino'])} hacia {r['meta']} con v={r['velocidad']:.2f}·vmax")
        elif r["accion"] == "muestrear":
            partes.append(f"objetivo {r['meta']} (dwell {self.plan.get('dwell', {}).get(r['meta'], 0.6)}, "
                          f"instrumentos {self.plan.get('instrumentos', [])})")
        if r["rna"]:
            n = r["rna"]
            partes.append(f"RNA: destino '{n['pred_nombre']}' conf {n['confianza']:.2f}, riesgo {n['riesgo']:.2f}")
        if r["difuso"] and r["difuso"].get("reglas_activadas"):
            top = sorted(r["difuso"]["reglas_activadas"], key=lambda a: -a["grado"])[:3]
            s = r["difuso"]["salidas"]
            partes.append("difuso: " + ", ".join(f"{a['id']}({a['grado']:.2f})" for a in top) +
                          f" → vel {s['velocidad']:.2f}, cautela {s.get('cautela', 0):.2f}, retorno {s['retorno']:.2f}")
        partes.append(f"plan#{r['plan_id']} {r['plan_orden']}")
        if r["vetos"]:
            partes.append("SEGURIDAD: " + ", ".join(r["vetos"]))
        if r["motivos"]:
            partes.append("motivos: " + "; ".join(r["motivos"]))
        return " | ".join(partes)

    # ------------------------------------------------------------ métricas
    def resumen(self) -> Dict:
        # máximo teórico: todos los sitios, muestreo completo y la mejor carga de instrumentos que cabe en la masa
        ciencia_max = float(sum(o.valor for o in self.world.objetivos)) * (1 + bonus_maximo())
        t = np.array(self.t_decision_ms) if self.t_decision_ms else np.array([0.0])
        c = self.cont
        visitadas = self.visitadas
        evitados = len([b for b in self.barrancos_vistos if b not in visitadas])
        violaciones = c["caidas"] + c["vuelcos"] + c["colisiones"] + c["entradas_confirmado"]
        return dict(planeta=self.cfg.planeta, modo=self.cfg.modo, escenario=self.cfg.escenario,
                    semilla=self.cfg.semilla, variante=self.variante, estado_final=self.estado,
                    motivo_final=self.motivo_final,
                    exito=self.estado == "EXITO" and violaciones == 0,
                    ciencia=round(self.ciencia, 4),
                    frac_ciencia=round(self.ciencia / ciencia_max, 4) if ciencia_max > 0 else 0.0,
                    objetivos_muestreados=sum(o.muestreado for o in self.world.objetivos),
                    objetivos_totales=len(self.world.objetivos), pasos=self.paso_k, distancia_celdas=c["distancia"],
                    longitud_ruta_m=c["distancia"] * self.p.tam_celda_m,
                    energia_consumida_wh=round(float(c["energia_consumida_wh"]), 2),
                    energia_cargada_wh=round(float(c["energia_cargada_wh"]), 2),
                    bateria_final_pct=round(self.bateria_wh / self.p.bateria_wh * 100, 2),
                    bateria_min_pct=round(c["bateria_min_wh"] / self.p.bateria_wh * 100, 2),
                    caidas=c["caidas"], vuelcos=c["vuelcos"], colisiones=c["colisiones"],
                    violaciones_seguridad=violaciones, barrancos_evitados=evitados,
                    deslizamientos=c["deslizamientos"], vetos_seguridad=c["vetos"],
                    vetos_precipicio=c["vetos_precipicio"], pasos_modo_seguro=c["pasos_modo_seguro"],
                    pasos_alerta=c["pasos_alerta"], replanificaciones=c["replanificaciones"],
                    tiempo_mision_h=round(c["tiempo_s"] / 3600, 2), temp_int_final_c=round(self.temp_int_c, 1),
                    mecanico_final_pct=round(self.mecanico_pct, 1),
                    t_decision_ms_media=round(float(t.mean()), 3), t_decision_ms_p95=round(float(np.percentile(t, 95)), 3),
                    t_planificacion_ms_total=round(c["t_ag_ms"], 1))
