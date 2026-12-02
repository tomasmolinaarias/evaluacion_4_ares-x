"""Mapa 2D, terreno latente, elevación, refugios, eventos y física simplificada (supuestos de simulación)."""
from __future__ import annotations

import heapq
import math
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

import numpy as np

from .apariencia import APARIENCIA
from .config import (ESCENARIOS, G_EARTH, PLANETAS, MissionConfig, SimParams,
                    intensidad_estacional, resolver_estacion)

CLASES = ["seguro", "rugoso", "blando", "peligroso", "precipicio"]
CLASES_SONDA = ["calma", "turbulencia", "cizalladura", "tormenta", "zona_letal"]
SEGURO, RUGOSO, BLANDO, PELIGROSO, PRECIPICIO = range(5)
# Agrupación de 3 clases pedida por el documento: libre / obstáculo (peligro) / barranco.
CLASES_3 = ["libre", "obstaculo", "barranco"]
A_3_CLASES = np.array([0, 0, 0, 1, 2])
FEATURES = ["pendiente_deg", "rugosidad", "albedo", "textura", "inercia_termica", "caida_m", "granularidad"]

# Distribuciones condicionadas por clase (media, desviación) por característica.
# Supuesto de simulación: se solapan a propósito para que la clasificación no sea trivial.
FEAT_DIST = np.array([
    # pend      rug          alb          text         inerc        caida        gran
    [[4, 3],   [.15, .08], [.30, .06], [.20, .10], [.50, .12], [.10, .15], [.30, .12]],  # seguro
    [[9, 4],   [.55, .12], [.25, .07], [.60, .15], [.65, .12], [.30, .25], [.70, .15]],  # rugoso
    [[5, 3],   [.20, .10], [.40, .07], [.35, .12], [.25, .10], [.15, .20], [.15, .08]],  # blando
    [[22, 6],  [.45, .15], [.27, .07], [.50, .15], [.55, .15], [.90, .50], [.50, .15]],  # peligroso
    [[35, 10], [.40, .15], [.22, .08], [.45, .15], [.50, .15], [3.0, 1.0], [.45, .15]],  # precipicio
])
FEAT_STD_GLOBAL = FEAT_DIST[:, :, 1].mean(axis=0)
RIESGO_CLASE = np.array([0.05, 0.30, 0.45, 0.75, 1.00])     # supuesto de simulación
FACTOR_ENERGIA = np.array([1.0, 1.6, 1.4, 2.0, 2.0])        # supuesto de simulación
PROB_DESLIZ = np.array([0.0, 0.10, 0.35, 0.20, 0.0])        # multiplicada por la velocidad (supuesto)

# Orden determinista de resolución de eventos simultáneos: primero los que afectan la seguridad física.
PRIORIDAD_EVENTOS = ["fallo_sensor", "sismo", "meteorito", "erupcion_volcanica", "desprendimiento", "geiser", "contacto_ficticio", "rafaga_viento",
                     "corrosion_acida", "bateria_baja", "tormenta_polvo", "forzar_noche", "forzar_dia",
                     "apagon_comunicaciones", "senal_anomala", "restaurar_sensor"]
EVENTOS_GRAVES = {"sismo", "meteorito", "erupcion_volcanica", "desprendimiento", "contacto_ficticio", "senal_anomala"}
VECINOS4 = ((0, 1), (1, 0), (0, -1), (-1, 0))


def _suavizar(a: np.ndarray, it: int = 3) -> np.ndarray:
    for _ in range(it):
        a = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5.0
    return a


def muestrear_features(clases: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Características latentes verdaderas por celda según su clase."""
    clases = np.asarray(clases)
    mu = FEAT_DIST[clases, :, 0]
    sd = FEAT_DIST[clases, :, 1]
    f = rng.normal(mu, sd)
    f[..., 0] = np.clip(f[..., 0], 0, 80)
    f[..., 5] = np.clip(f[..., 5], 0, 20)
    # Definición física de clase (supuesto): un precipicio tiene caída >= 2,0 m; el terreno peligroso
    # (pendiente fuerte) no supera 1,4 m de caída local.
    f[..., 5] = np.where(clases == PRECIPICIO, np.maximum(f[..., 5], 2.0), f[..., 5])
    f[..., 5] = np.where(clases == PELIGROSO, np.minimum(f[..., 5], 1.4), f[..., 5])
    f[..., [1, 2, 3, 4, 6]] = np.clip(f[..., [1, 2, 3, 4, 6]], 0, 1)
    return f


def generar_clases(n: int, escenario: str, rng: np.random.Generator) -> np.ndarray:
    return generar_terreno(n, escenario, rng)[0]


def generar_terreno(n: int, escenario: str, rng: np.random.Generator) -> Tuple[np.ndarray, np.ndarray]:
    """Devuelve (clases, elevación en m). La elevación es coherente con cráteres y barrancos."""
    esc = ESCENARIOS[escenario]
    c = np.zeros((n, n), dtype=int)
    roca = _suavizar(rng.random((n, n)))
    arena = _suavizar(rng.random((n, n)))
    pend = _suavizar(rng.random((n, n)), 2)
    elev = (_suavizar(rng.random((n, n)), 4) - 0.5) * 30.0
    c[roca > np.quantile(roca, 1 - esc["densidad_rocas"])] = RUGOSO
    c[arena > np.quantile(arena, 1 - esc["densidad_arena"])] = BLANDO
    c[pend > np.quantile(pend, 0.95)] = PELIGROSO
    yy, xx = np.mgrid[0:n, 0:n]
    for _ in range(esc["densidad_crateres"]):
        r = rng.uniform(2.0, max(2.5, n / 8))
        cy, cx = rng.uniform(r + 3, n - 1 - r, size=2) if n > 2 * r + 4 else (n / 2, n / 2)
        d = np.hypot(yy - cy, xx - cx)
        c[d < r - 0.6] = PELIGROSO
        elev[d < r - 0.6] -= 3.0
        borde = np.abs(d - r) < 0.6
        ang = np.arctan2(yy - cy, xx - cx)
        brecha = np.abs(((ang - rng.uniform(-np.pi, np.pi)) + np.pi) % (2 * np.pi) - np.pi) < 0.5
        c[borde & ~brecha] = PRECIPICIO
        elev[borde & ~brecha] -= 1.5
    c[0:3, 0:3] = SEGURO
    return c, elev


def alcanzables(clases: np.ndarray, inicio: Tuple[int, int]) -> np.ndarray:
    n = clases.shape[0]
    vis = np.zeros_like(clases, dtype=bool)
    pila = [tuple(inicio)]
    vis[tuple(inicio)] = True
    while pila:
        y, x = pila.pop()
        for dy, dx in VECINOS4:
            v = (y + dy, x + dx)
            if 0 <= v[0] < n and 0 <= v[1] < n and not vis[v] and clases[v] != PRECIPICIO:
                vis[v] = True
                pila.append(v)
    return vis


def astar(costo: np.ndarray, inicio, meta) -> Tuple[Optional[List[Tuple[int, int]]], float]:
    """A* 4-conexo; costo=inf significa celda bloqueada. Devuelve (ruta, costo) o (None, inf)."""
    inicio, meta = tuple(inicio), tuple(meta)
    n, m = costo.shape
    if not np.isfinite(costo[meta]):
        return None, math.inf
    abiertos = [(0.0, 0.0, inicio)]
    g = {inicio: 0.0}
    padre = {}
    minc = float(np.min(costo[np.isfinite(costo)])) if np.isfinite(costo).any() else 1.0
    while abiertos:
        _, gc, u = heapq.heappop(abiertos)
        if u == meta:
            ruta = [u]
            while u in padre:
                u = padre[u]
                ruta.append(u)
            return ruta[::-1], gc
        if gc > g.get(u, math.inf):
            continue
        for dy, dx in VECINOS4:
            v = (u[0] + dy, u[1] + dx)
            if 0 <= v[0] < n and 0 <= v[1] < m and np.isfinite(costo[v]):
                ng = gc + costo[v]
                if ng < g.get(v, math.inf):
                    g[v] = ng
                    padre[v] = u
                    h = (abs(v[0] - meta[0]) + abs(v[1] - meta[1])) * minc
                    heapq.heappush(abiertos, (ng + h, ng, v))
    return None, math.inf


@dataclass
class Objetivo:
    id: str
    pos: Tuple[int, int]
    valor: float
    tipo: str = "muestra"
    muestreado: bool = False
    ciencia_obtenida: float = 0.0
    nota: str = ""


@dataclass
class World:
    """Entorno verdadero. El rover NUNCA lee `clases` ni `features` directamente: solo vía SensorSuite."""
    cfg: MissionConfig
    clases: np.ndarray = None
    features: np.ndarray = None
    elevacion: np.ndarray = None
    base: Tuple[int, int] = (1, 1)
    refugios: List[Tuple[int, int]] = field(default_factory=list)    # incluye la base
    objetivos: List[Objetivo] = field(default_factory=list)
    obstaculos_dinamicos: List[Dict] = field(default_factory=list)  # ficción: obstáculos móviles
    polvo: float = 1.0                 # factor multiplicativo de irradiancia
    ruido_extra: float = 1.0           # multiplicador de ruido de sensores
    visibilidad: float = 1.0           # 0..1
    sensores_fallados: Dict[str, int] = field(default_factory=dict)  # sensor -> pasos restantes
    apagon_pasos: int = 0
    tormenta_pasos: int = 0
    vibracion_ms2: float = 0.0
    vibracion_pasos: int = 0
    viento_pasos: int = 0
    corrosion_extra_pasos: int = 0
    noche_forzada_pasos: int = 0
    dia_forzado_pasos: int = 0
    reloj: int = 0
    historial_eventos: List[dict] = field(default_factory=list)

    @classmethod
    def generar(cls, cfg: MissionConfig) -> "World":
        rng = np.random.default_rng(cfg.semilla)
        n = cfg.tam_mapa
        clases, elev = generar_terreno(n, cfg.escenario, rng)
        w = cls(cfg=cfg, clases=clases, features=muestrear_features(clases, rng), elevacion=elev)
        alc = alcanzables(clases, w.base)
        cand = [(y, x) for y in range(n) for x in range(n)
                if alc[y, x] and clases[y, x] in (SEGURO, RUGOSO, BLANDO) and abs(y - 1) + abs(x - 1) >= 4]
        idx = rng.choice(len(cand), size=min(cfg.n_objetivos, len(cand)), replace=False) if cfg.n_objetivos else []
        for k, i in enumerate(sorted(idx)):
            w.objetivos.append(Objetivo(f"T{k + 1}", tuple(int(v) for v in cand[i]),
                                        float(np.round(rng.uniform(1, 5), 2))))
        w.refugios = [w.base]
        ocupadas = {o.pos for o in w.objetivos} | {w.base}
        cand_ref = [c for c in cand if c not in ocupadas and clases[c] == SEGURO and abs(c[0] - 1) + abs(c[1] - 1) >= n // 2]
        if cfg.n_refugios and cand_ref:
            for i in sorted(rng.choice(len(cand_ref), size=min(cfg.n_refugios, len(cand_ref)), replace=False)):
                w.refugios.append(tuple(int(v) for v in cand_ref[i]))
        return w

    @property
    def n(self) -> int:
        return self.clases.shape[0]

    @property
    def planeta(self):
        return PLANETAS[self.cfg.planeta]

    def etiquetas(self) -> List[str]:
        return CLASES_SONDA if self.cfg.modo == "sonda" else CLASES

    def dentro(self, p) -> bool:
        return 0 <= p[0] < self.n and 0 <= p[1] < self.n

    def set_celda(self, p, clase: int, rng: np.random.Generator) -> None:
        p = tuple(p)
        self.clases[p] = clase
        self.features[p] = muestrear_features(np.array([clase]), rng)[0]
        if clase == PRECIPICIO:
            self.elevacion[p] -= float(self.features[p][5])

    def ocupada_dinamica(self, p) -> bool:
        return any(tuple(o["pos"]) == tuple(p) for o in self.obstaculos_dinamicos)

    # ------------------------------------------------------------------ ambiente
    @property
    def estacion_efectiva(self) -> str:
        return resolver_estacion(getattr(self.cfg, "estacion", "neutra"), self.cfg.semilla)

    @property
    def pasos_dia_efectivos(self) -> int:
        p = self.cfg.params
        factor = intensidad_estacional(self.cfg.planeta) * 0.10
        if self.estacion_efectiva == "verano":
            return p.pasos_dia + round((p.pasos_dia + p.pasos_noche) * factor)
        if self.estacion_efectiva == "invierno":
            return p.pasos_dia - round((p.pasos_dia + p.pasos_noche) * factor)
        return p.pasos_dia

    @property
    def pasos_noche_efectivos(self) -> int:
        return self.cfg.params.pasos_dia + self.cfg.params.pasos_noche - self.pasos_dia_efectivos

    @property
    def es_noche(self) -> bool:
        if self.dia_forzado_pasos > 0:
            return False
        if self.noche_forzada_pasos > 0:
            return True
        if not self.planeta.ciclo_dia_noche or self.cfg.modo == "sonda":
            return False
        return (self.reloj % (self.pasos_dia_efectivos + self.pasos_noche_efectivos)) >= self.pasos_dia_efectivos

    def temperatura_ambiente_c(self) -> float:
        pl = self.planeta
        base = pl.temp_noche_c if self.es_noche else pl.temp_dia_c
        amplitud = 12.0 * intensidad_estacional(self.cfg.planeta)
        factor = {"verano": 1.0, "invierno": -1.0, "primavera": 0.5, "otono": -0.5}.get(
            self.estacion_efectiva, 0.0)
        return float(base + amplitud * factor)

    def tormenta_espontanea(self, rng: np.random.Generator) -> bool:
        """Sortea tormentas de estación; neutra no consume RNG ni altera la traza histórica."""
        estacion = self.estacion_efectiva
        if getattr(self.cfg, "estacion", "neutra") == "neutra" or self.cfg.planeta != "Marte" \
                or estacion not in ("verano", "primavera") or self.tormenta_pasos > 0:
            return False
        probabilidad = 0.06 if estacion == "verano" else 0.04
        return bool(rng.random() < probabilidad)

    # ------------------------------------------------------------------ física
    def factor_gravedad(self) -> float:
        if self.cfg.modo == "sonda":
            return 1.0  # supuesto: la sonda gasta en control de flotación, no en tracción
        return 0.5 + 0.5 * min(self.planeta.gravedad_ms2 / G_EARTH, 2.0)

    def potencia_generacion_w(self, en_refugio: bool = False) -> float:
        p: SimParams = self.cfg.params
        if self.planeta.fuente_energia == "rtg":
            g = p.rtg_w
        else:
            g = 0.0 if self.es_noche else p.panel_w_1ua * self.planeta.irradiancia_rel * self.polvo
        return g + (p.estacion_recarga_w if en_refugio else 0.0)

    def costo_mover(self, clase: int, v_frac: float) -> Tuple[float, float]:
        """(energía consumida Wh, duración s) para cruzar una celda de `clase` a fracción de velocidad v."""
        p = self.cfg.params
        v = max(v_frac, p.vel_min_frac)
        dur = p.tam_celda_m / (v * p.vel_max_ms)
        pot = p.potencia_base_w + p.potencia_traccion_w * self.factor_gravedad() * FACTOR_ENERGIA[clase] * (0.4 + 0.6 * v)
        return pot * dur / 3600.0, dur

    def costo_espera(self, dur_s: float, extra_w: float = 0.0) -> float:
        return (self.cfg.params.potencia_base_w + extra_w) * dur_s / 3600.0

    def carga(self, dur_s: float, en_refugio: bool = False) -> float:
        return self.potencia_generacion_w(en_refugio) * dur_s / 3600.0

    def mover_obstaculos(self, rng: np.random.Generator, pos_rover) -> None:
        for o in self.obstaculos_dinamicos:
            opciones = [(o["pos"][0] + dy, o["pos"][1] + dx) for dy, dx in VECINOS4]
            opciones = [c for c in opciones if self.dentro(c) and self.clases[c] != PRECIPICIO
                        and tuple(c) != tuple(pos_rover) and c not in self.refugios]
            if opciones and rng.random() < 0.5:
                o["pos"] = opciones[int(rng.integers(len(opciones)))]
            o["pasos"] -= 1
        self.obstaculos_dinamicos = [o for o in self.obstaculos_dinamicos if o["pasos"] > 0]

    # ------------------------------------------------------------------ eventos
    def _zona_libre(self, centro, radio):
        prohibidas = set(self.refugios) | {o.pos for o in self.objetivos}
        cand = [(centro[0] + dy, centro[1] + dx) for dy in range(-radio, radio + 1) for dx in range(-radio, radio + 1)]
        return sorted(c for c in cand if self.dentro(c) and c not in prohibidas)

    def aplicar_evento(self, nombre: str, rng: np.random.Generator, pos_rover=(0, 0)) -> dict:
        tipo, _, arg = nombre.partition(":")
        rec = dict(evento=nombre, aceptado=True, efecto="", etiqueta="simulación", grave=tipo in EVENTOS_GRAVES)
        pos_rover = tuple(pos_rover)
        if tipo == "tormenta_polvo":
            duracion = 40 if self.estacion_efectiva in ("verano", "primavera") and self.cfg.planeta == "Marte" else 25
            self.polvo, self.ruido_extra, self.visibilidad, self.tormenta_pasos = 0.3, 2.0, 0.3, duracion
            rec["efecto"] = f"irradiancia x0.3, visibilidad 0.3 y ruido de sensores x2 durante {duracion} pasos"
        elif tipo == "fallo_sensor":
            s = arg or "camara"
            if s not in ("camara", "lidar", "imu", "bateria", "proximidad", "termometro"):
                rec.update(aceptado=False, efecto=f"sensor desconocido {s!r}")
            else:
                self.sensores_fallados[s] = 30
                rec["efecto"] = f"sensor {s} entrega lecturas inválidas (NaN) durante 30 pasos"
        elif tipo == "restaurar_sensor":
            self.sensores_fallados.pop(arg, None)
            rec["efecto"] = f"sensor {arg} restaurado"
        elif tipo == "desprendimiento":
            cand = [c for c in self._zona_libre(pos_rover, 2) if c != pos_rover]
            for i in rng.choice(len(cand), size=min(3, len(cand)), replace=False):
                self.set_celda(cand[i], PELIGROSO, rng)
            rec["efecto"] = "desprendimiento: 3 celdas cercanas pasan a terreno peligroso"
        elif tipo == "sismo":
            self.vibracion_ms2, self.vibracion_pasos = 2.5, 3
            cand = [c for c in self._zona_libre(pos_rover, 3) if c != pos_rover and self.clases[c] in (SEGURO, RUGOSO)]
            for i in rng.choice(len(cand), size=min(4, len(cand)), replace=False):
                self.set_celda(cand[i], PELIGROSO, rng)
            rec["efecto"] = "sismo: vibración 2,5 m/s² durante 3 pasos y 4 celdas cercanas alteradas a peligrosas"
        elif tipo == "meteorito":
            dy, dx = rng.integers(-4, 5, size=2)
            centro = (int(np.clip(pos_rover[0] + dy, 1, self.n - 2)), int(np.clip(pos_rover[1] + dx, 1, self.n - 2)))
            if max(abs(centro[0] - pos_rover[0]), abs(centro[1] - pos_rover[1])) < 2:
                y = int(np.clip(pos_rover[0] + 3, 1, self.n - 2))
                if abs(y - pos_rover[0]) < 2:  # junto al borde inferior el recorte lo acercaría al rover: hacia arriba
                    y = int(pos_rover[0] - 3)
                centro = (y, centro[1])
            for c in self._zona_libre(centro, 1):
                self.set_celda(c, PRECIPICIO if c == centro else PELIGROSO, rng)
            self.vibracion_ms2, self.vibracion_pasos = 1.8, 2
            self.ruido_extra, self.visibilidad, self.tormenta_pasos = max(self.ruido_extra, 1.5), 0.6, max(self.tormenta_pasos, 10)
            rec["efecto"] = f"impacto de meteorito en {centro}: cráter (barranco) y anillo peligroso; polvo y vibración"
        elif tipo == "erupcion_volcanica":
            if "volcanes" not in APARIENCIA[self.cfg.planeta]["rasgos"]:
                rec.update(aceptado=False, efecto="erupción volcánica solo pertinente en cuerpos con volcanes")
            else:
                dy, dx = rng.integers(-5, 6, size=2)
                if max(abs(dy), abs(dx)) < 3:
                    dy = 3 if dy >= 0 else -3
                centro = (int(np.clip(pos_rover[0] + dy, 1, self.n - 2)), int(np.clip(pos_rover[1] + dx, 1, self.n - 2)))
                cand = [c for c in self._zona_libre(centro, 1) if c != pos_rover]
                cantidad = min(len(cand), int(rng.integers(3, 6)))
                for i in rng.choice(len(cand), size=cantidad, replace=False):
                    self.set_celda(cand[i], PELIGROSO, rng)
                self.polvo, self.ruido_extra, self.visibilidad = 0.7, max(self.ruido_extra, 1.5), 0.7
                self.tormenta_pasos = max(self.tormenta_pasos, 10)
                self.vibracion_ms2, self.vibracion_pasos = 0.5, 2
                rec["efecto"] = f"erupción volcánica centrada en {centro}: {cantidad} celdas peligrosas; polvo y ruido durante 10 pasos"
        elif tipo == "geiser":
            if "geiseres" not in APARIENCIA[self.cfg.planeta]["rasgos"]:
                rec.update(aceptado=False, efecto="géiser solo pertinente en cuerpos con geiseres")
            else:
                dy, dx = rng.integers(-3, 4, size=2)
                if dy == 0 and dx == 0:
                    dx = 1
                centro = (int(np.clip(pos_rover[0] + dy, 1, self.n - 2)), int(np.clip(pos_rover[1] + dx, 1, self.n - 2)))
                cand = [c for c in self._zona_libre(centro, 1) if c != pos_rover]
                cantidad = min(len(cand), int(rng.integers(3, 6)))
                for i in rng.choice(len(cand), size=cantidad, replace=False):
                    self.set_celda(cand[i], BLANDO, rng)
                self.visibilidad = min(self.visibilidad, 0.4)
                self.tormenta_pasos = max(self.tormenta_pasos, 5)
                rec["efecto"] = f"géiser centrado en {centro}: {cantidad} celdas de hielo fresco; visibilidad baja durante 5 pasos"
        elif tipo == "rafaga_viento":
            if self.cfg.modo != "sonda":
                rec.update(aceptado=False, efecto="ráfaga de viento solo pertinente en modo sonda")
            else:
                self.viento_pasos = 5
                rec["efecto"] = "ráfagas durante 5 pasos: probabilidad de desvío lateral de trayectoria"
        elif tipo == "corrosion_acida":
            if not self.planeta.corrosivo:
                rec.update(aceptado=False, efecto="corrosión ácida solo pertinente en Venus (hipotético)")
            else:
                self.corrosion_extra_pasos = 20
                rec["efecto"] = "desgaste corrosivo x3 durante 20 pasos"
        elif tipo == "bateria_baja":
            rec["efecto"] = "descenso brusco de energía: la batería queda en 12 % (avería simulada)"
        elif tipo == "forzar_noche":
            self.noche_forzada_pasos, self.dia_forzado_pasos = 30, 0
            rec["efecto"] = "noche forzada 30 pasos: sin generación solar, más error óptico y temperatura nocturna"
        elif tipo == "forzar_dia":
            self.dia_forzado_pasos, self.noche_forzada_pasos = 30, 0
            rec["efecto"] = "día forzado 30 pasos"
        elif tipo == "apagon_comunicaciones":
            self.apagon_pasos = 20
            rec["efecto"] = ("baja conectividad 20 pasos: las órdenes del operador se retrasan hasta recuperar el "
                             "enlace; el rover sigue en autonomía local")
        elif tipo == "senal_anomala":
            alc = alcanzables(self.clases, self.base)
            libres = [(y, x) for y in range(self.n) for x in range(self.n) if alc[y, x]
                      and self.clases[y, x] in (SEGURO, RUGOSO) and (y, x) not in {o.pos for o in self.objetivos}
                      and (y, x) not in self.refugios]
            pos = libres[int(rng.integers(len(libres)))]
            self.objetivos.append(Objetivo(f"S{len(self.objetivos) + 1}", pos, 5.0, "senal_anomala",
                                           nota="Señal anómala/biofirma simulada: candidata a muestreo opcional; "
                                                "NO confirma vida."))
            rec["efecto"] = f"señal anómala en {pos}: nuevo objetivo opcional. Una señal anómala NO confirma vida."
        elif tipo == "contacto_ficticio":
            if not self.cfg.ficcion_alienigena:
                rec.update(aceptado=False, efecto="rechazado: la ficción alienígena está desactivada")
            else:
                cand = [c for c in self._zona_libre(pos_rover, 3) if c != pos_rover and self.clases[c] != PRECIPICIO]
                pos = cand[int(rng.integers(len(cand)))]
                self.obstaculos_dinamicos.append(dict(pos=pos, pasos=40, etiqueta="FICCIÓN"))
                rec.update(etiqueta="FICCIÓN",
                           efecto=f"FICCIÓN narrativa: obstáculo dinámico desconocido en {pos} durante 40 pasos; evitar")
        else:
            rec.update(aceptado=False, efecto=f"evento desconocido {nombre!r}")
        self.historial_eventos.append(rec)
        return rec

    def aplicar_eventos(self, nombres: List[str], rng, pos_rover=(0, 0)) -> List[dict]:
        """Eventos simultáneos: orden determinista por prioridad de seguridad, luego alfabético."""
        orden = sorted(nombres, key=lambda e: (PRIORIDAD_EVENTOS.index(e.split(":")[0])
                                               if e.split(":")[0] in PRIORIDAD_EVENTOS else 99, e))
        return [self.aplicar_evento(e, rng, pos_rover) for e in orden]

    def avanzar_reloj(self) -> None:
        self.reloj += 1
        for s in list(self.sensores_fallados):
            self.sensores_fallados[s] -= 1
            if self.sensores_fallados[s] <= 0:
                del self.sensores_fallados[s]
        self.apagon_pasos = max(0, self.apagon_pasos - 1)
        self.viento_pasos = max(0, self.viento_pasos - 1)
        self.corrosion_extra_pasos = max(0, self.corrosion_extra_pasos - 1)
        self.noche_forzada_pasos = max(0, self.noche_forzada_pasos - 1)
        self.dia_forzado_pasos = max(0, self.dia_forzado_pasos - 1)
        if self.vibracion_pasos > 0:
            self.vibracion_pasos -= 1
            if self.vibracion_pasos == 0:
                self.vibracion_ms2 = 0.0
        if self.tormenta_pasos > 0:
            self.tormenta_pasos -= 1
            if self.tormenta_pasos == 0:
                self.polvo, self.ruido_extra, self.visibilidad = 1.0, 1.0, 1.0
