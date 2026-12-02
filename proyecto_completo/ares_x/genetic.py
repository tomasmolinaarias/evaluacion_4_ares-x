"""Algoritmo genético del plan de misión con tres familias de subproblemas del curso.

- Viajero: orden de visita de los sitios científicos (permutación, cruce OX, intercambio/inversión).
- Mochila de muestras: qué sitios visitar bajo el presupuesto energético con retorno a refugio (máscara binaria).
- Mochila de instrumentos (extensión): qué instrumentos llevar bajo límite de masa, con consumo y valor (bits).
Además, un gen real por sitio asigna el tiempo de muestreo (dwell). La factibilidad del camino (laberinto) la aporta
A*/Dijkstra sobre el mapa de riesgo ESTIMADO: un tramo sin camino seguro vale inf y el candidato es inviable.
La población inicial incluye el plan voraz y el plan vacío (siembra heurística documentada); el resto es aleatoria.
"""
from __future__ import annotations

import math
import time
from dataclasses import dataclass, field
from typing import Dict, List, Optional

import numpy as np

DWELL_MIN, DWELL_MAX = 0.2, 1.0
K_RETORNO = 2.5
MASA_MAX_KG = 12.0
INSTRUMENTOS = [
    {"nombre": "espectrometro", "masa_kg": 4.0, "potencia_w": 15.0, "bonus": 0.35},
    {"nombre": "taladro", "masa_kg": 8.0, "potencia_w": 30.0, "bonus": 0.50},
    {"nombre": "microscopio", "masa_kg": 2.0, "potencia_w": 6.0, "bonus": 0.20},
    {"nombre": "radar_subsuelo", "masa_kg": 6.0, "potencia_w": 20.0, "bonus": 0.30},
    {"nombre": "camara_multiespectral", "masa_kg": 3.0, "potencia_w": 8.0, "bonus": 0.15},
]
PESOS_DEFAULT = {"ciencia": 1.0, "distancia": 0.1, "energia": 0.2, "riesgo": 0.3,
                "tiempo": 0.1, "penal_energia": 5.0, "penal_inalcanzable": 10.0, "penal_masa": 5.0}


def bonus_maximo(instrumentos=None, masa_max_kg: float = MASA_MAX_KG) -> float:
    """Mayor bonus total alcanzable respetando la masa (mochila exacta por enumeración; 5 instrumentos)."""
    import itertools
    inst = INSTRUMENTOS if instrumentos is None else instrumentos
    mejor = 0.0
    for r in range(len(inst) + 1):
        for comb in itertools.combinations(inst, r):
            if sum(i["masa_kg"] for i in comb) <= masa_max_kg:
                mejor = max(mejor, sum(i["bonus"] for i in comb))
    return mejor


def rendimiento(dwell: np.ndarray) -> np.ndarray:
    return (1 - np.exp(-K_RETORNO * dwell)) / (1 - math.exp(-K_RETORNO))


@dataclass
class ProblemaPlan:
    """Matriz nodal: inicio 0, objetivos 1..k y base k+1; pesos normalizados configurables."""
    ids: List[str]
    valores: np.ndarray
    energia: np.ndarray
    riesgo: np.ndarray
    distancia: np.ndarray
    presupuesto_wh: float
    t_muestreo_s: float = 20.0
    potencia_muestreo_w: float = 8.0
    tiempo: Optional[np.ndarray] = None
    instrumentos: Optional[List[dict]] = None
    masa_max_kg: float = MASA_MAX_KG
    pesos: Dict[str, float] = field(default_factory=lambda: dict(PESOS_DEFAULT))

    def __post_init__(self):
        self.valores = np.asarray(self.valores, dtype=float)
        if self.tiempo is None:
            self.tiempo = np.asarray(self.distancia, dtype=float)
        else:
            self.tiempo = np.asarray(self.tiempo, dtype=float)
        if self.instrumentos is None:
            self.instrumentos = [dict(i) for i in INSTRUMENTOS]
        else:
            self.instrumentos = [dict(i) for i in self.instrumentos]
        self.pesos = {**PESOS_DEFAULT, **self.pesos}

    @property
    def k(self) -> int:
        return len(self.ids)


@dataclass
class Individuo:
    perm: np.ndarray
    mask: np.ndarray
    dwell: np.ndarray
    instr: np.ndarray = field(default_factory=lambda: np.array([], dtype=bool))
    fitness: float = -math.inf
    comp: Dict = field(default_factory=dict)

    def copia(self):
        return Individuo(self.perm.copy(), self.mask.copy(), self.dwell.copy(), self.instr.copy(), self.fitness, dict(self.comp))


def _genes(ind: Individuo) -> Dict:
    return {"perm": ind.perm.astype(int).tolist(), "mask": ind.mask.astype(bool).tolist(),
            "dwell": [float(x) for x in ind.dwell], "instr": ind.instr.astype(bool).tolist()}


def evaluar(ind: Individuo, pb: ProblemaPlan) -> Individuo:
    if len(ind.instr) != len(pb.instrumentos):
        ind.instr = np.resize(ind.instr, len(pb.instrumentos)).astype(bool)
    orden = [int(i) for i in ind.perm if ind.mask[i]]
    nodos = [0] + [i + 1 for i in orden] + [pb.k + 1]
    e = r = d = t = 0.0
    inalcanzables = 0
    for a, b in zip(nodos[:-1], nodos[1:]):
        if not (np.isfinite(pb.energia[a, b]) and np.isfinite(pb.riesgo[a, b]) and
                np.isfinite(pb.distancia[a, b]) and np.isfinite(pb.tiempo[a, b])):
            inalcanzables += 1
            continue
        e += float(pb.energia[a, b]); r += float(pb.riesgo[a, b])
        d += float(pb.distancia[a, b]); t += float(pb.tiempo[a, b])
    dw = ind.dwell[orden] if orden else np.array([], dtype=float)
    elegidos = [pb.instrumentos[i] for i, bit in enumerate(ind.instr) if bit]
    masa = sum(float(x["masa_kg"]) for x in elegidos)
    potencia = sum(float(x["potencia_w"]) for x in elegidos)
    bonus = sum(float(x["bonus"]) for x in elegidos)
    e_mues = float(dw.sum() * pb.t_muestreo_s * (pb.potencia_muestreo_w + potencia) / 3600)
    ciencia = float((pb.valores[orden] * rendimiento(dw)).sum() * (1 + bonus)) if orden else 0.0
    t_total = t + float(dw.sum() * pb.t_muestreo_s)
    e_total = e + e_mues
    factible = e_total <= pb.presupuesto_wh + 1e-12 and inalcanzables == 0 and masa <= pb.masa_max_kg + 1e-12
    d_cota, r_cota, t_cota, ci_cota = _cotas(pb)
    norm = {"ciencia": ciencia / ci_cota if ci_cota > 0 else 0.0,
            "distancia": d / max(d_cota, 1e-12), "energia": e_total / max(pb.presupuesto_wh, 1e-12),
            "riesgo": r / r_cota, "tiempo": t_total / max(t_cota, 1e-12)}
    exceso_e = max(0.0, e_total - pb.presupuesto_wh) / max(pb.presupuesto_wh, 1.0)
    exceso_m = max(0.0, masa - pb.masa_max_kg) / max(pb.masa_max_kg, 1.0)
    penal = pb.pesos["penal_energia"] * exceso_e + pb.pesos["penal_inalcanzable"] * inalcanzables + pb.pesos["penal_masa"] * exceso_m
    w = pb.pesos
    ind.fitness = (w["ciencia"] * norm["ciencia"] - w["distancia"] * norm["distancia"] -
                   w["energia"] * norm["energia"] - w["riesgo"] * norm["riesgo"] -
                   w["tiempo"] * norm["tiempo"] - penal)
    ind.comp = {"ciencia": ciencia, "ciencia_normalizada": norm["ciencia"], "riesgo": r,
                "riesgo_normalizado": norm["riesgo"], "energia_wh": e_total, "energia_normalizada": norm["energia"],
                "energia_muestreo_wh": e_mues, "distancia_celdas": d, "distancia_normalizada": norm["distancia"],
                "tiempo_s": t_total, "tiempo_normalizado": norm["tiempo"], "masa_kg": masa,
                "penalizacion": penal, "factible": bool(factible), "orden": [pb.ids[i] for i in orden],
                "dwell": {pb.ids[i]: float(ind.dwell[i]) for i in orden},
                "instrumentos": [x["nombre"] for x in elegidos], "fitness": float(ind.fitness)}
    return ind


def _cotas(pb: ProblemaPlan):
    """Cotas de normalización (se calculan una vez por problema): tour que visita todo en orden por defecto,
    riesgo/tiempo máximos por tramo × (k+1) y ciencia con todos los instrumentos."""
    if getattr(pb, "_cotas_cache", None) is None:
        tour_all = [0] + [i + 1 for i in range(pb.k)] + [pb.k + 1]
        d = sum(float(pb.distancia[a, b]) for a, b in zip(tour_all[:-1], tour_all[1:]) if np.isfinite(pb.distancia[a, b]))
        r = max(float(np.max(pb.riesgo[np.isfinite(pb.riesgo)])) if np.isfinite(pb.riesgo).any() else 0, 1e-12) * (pb.k + 1)
        t = max(float(np.max(pb.tiempo[np.isfinite(pb.tiempo)])) if np.isfinite(pb.tiempo).any() else 0, 1e-12) * (pb.k + 1) + pb.k * pb.t_muestreo_s
        ci = float(np.sum(np.maximum(pb.valores, 0)) * (1 + sum(float(x["bonus"]) for x in pb.instrumentos)))
        pb._cotas_cache = (d, r, t, ci)
    return pb._cotas_cache


def _dos_distintos(k: int, rng):
    a = int(rng.integers(k))
    b = int(rng.integers(k - 1))
    b = b + 1 if b >= a else b
    return (a, b) if a < b else (b, a)


def _muestra_sin_reemplazo(n: int, t: int, rng) -> np.ndarray:
    """Participantes distintos del torneo (equivalente a rng.choice(..., replace=False), más rápido para t pequeño)."""
    elegidos = []
    while len(elegidos) < t:
        i = int(rng.integers(n))
        if i not in elegidos:
            elegidos.append(i)
    return np.array(elegidos)


def cruce_ox(p1: np.ndarray, p2: np.ndarray, rng) -> np.ndarray:
    k = len(p1)
    if k < 2: return p1.copy()
    a, b = _dos_distintos(k, rng)
    hijo = -np.ones(k, dtype=int); hijo[a:b + 1] = p1[a:b + 1]
    resto = [g for g in p2 if g not in set(hijo[a:b + 1])]
    hijo[[i for i in range(k) if hijo[i] < 0]] = resto
    return hijo


@dataclass
class ResultadoAG:
    mejor: Individuo
    historia: List[Dict]
    top_por_generacion: List[List[Dict]]
    generacion_seleccionada: int
    t_s: float
    semilla: int
    operaciones: List[Dict] = field(default_factory=list)
    parada_temprana: Optional[int] = None

    def plan(self) -> Dict:
        c = dict(self.mejor.comp, genes=_genes(self.mejor))
        if not c.get("factible"):   # ningún candidato factible: no se ejecuta un plan que viola restricciones
            c.update(orden=[], dwell={}, instrumentos=[], nota="ningún candidato factible: plan = solo retorno a refugio")
        return c

    def candidatos(self, gen: Optional[int] = None, n: int = 3) -> List[Dict]:
        g = self.generacion_seleccionada if gen is None else gen
        return self.top_por_generacion[g][:n]

    def operaciones_de(self, gen: int) -> Dict:
        return self.operaciones[gen]


class GeneticPlanner:
    def __init__(self, poblacion: int = 30, generaciones: int = 30, p_cruce: float = 0.9,
                 p_mut: float = 0.3, elite: int = 2, torneo: int = 3, semilla: int = 0, paciencia=None):
        if poblacion < 4 or generaciones < 1 or not (0 < elite < poblacion): raise ValueError("parámetros del AG inválidos")
        self.poblacion, self.generaciones = poblacion, generaciones
        self.p_cruce, self.p_mut, self.elite, self.torneo, self.semilla, self.paciencia = p_cruce, p_mut, elite, torneo, semilla, paciencia

    def _aleatorio(self, k, ninst, rng):
        return Individuo(rng.permutation(k), rng.random(k) < 0.7, rng.uniform(DWELL_MIN, DWELL_MAX, k), rng.random(ninst) < .5)

    def _mutar(self, ind, rng, registrar=False):
        antes = _genes(ind) if registrar else None; tipos = []
        k = len(ind.perm)
        if k >= 2 and rng.random() < self.p_mut:
            a, b = _dos_distintos(k, rng)
            if rng.random() < .5: ind.perm[[a, b]] = ind.perm[[b, a]]; tipos.append("intercambio")
            else: ind.perm[a:b + 1] = ind.perm[a:b + 1][::-1]; tipos.append("inversion")
        mask_flip = rng.random(k) < 1.0 / max(k, 1)
        if mask_flip.any(): ind.mask[mask_flip] = ~ind.mask[mask_flip]; tipos.append("bitflip")
        flips = rng.random(len(ind.instr)) < self.p_mut
        if flips.any(): ind.instr[flips] = ~ind.instr[flips]; tipos.append("bitflip")
        gm = rng.random(k) < 1.0 / max(k, 1)
        if gm.any(): ind.dwell[gm] += rng.normal(0, .15, gm.sum()); tipos.append("gauss")
        ind.dwell[:] = np.clip(ind.dwell, DWELL_MIN, DWELL_MAX)
        return antes, (_genes(ind) if registrar else None), tipos

    def resolver(self, pb: ProblemaPlan) -> ResultadoAG:
        t0 = time.perf_counter(); rng = np.random.default_rng(self.semilla); k = pb.k
        pob = [evaluar(self._aleatorio(k, len(pb.instrumentos), rng), pb) for _ in range(self.poblacion)]
        greedy = plan_voraz(pb)
        greedy_perm = np.array([pb.ids.index(name) for name in greedy["orden"]] +
                               [i for i, name in enumerate(pb.ids) if name not in greedy["orden"]], dtype=int)
        greedy_mask = np.array([name in greedy["orden"] for name in pb.ids], dtype=bool)
        greedy_instr = np.array([item["nombre"] in greedy["instrumentos"] for item in pb.instrumentos], dtype=bool)
        pob.append(evaluar(Individuo(greedy_perm, greedy_mask, np.array([greedy["dwell"].get(name, .6) for name in pb.ids]), greedy_instr), pb))
        pob.append(evaluar(Individuo(np.arange(k), np.zeros(k, bool), np.full(k, .5), np.zeros(len(pb.instrumentos), bool)), pb))
        historia, tops, operaciones = [], [], [{}]
        mejor = None; gen_mejor = 0; ultima_mejora = 0; parada = None
        for g in range(self.generaciones + 1):
            pob.sort(key=lambda z: z.fitness, reverse=True)
            factibles = [z for z in pob if z.comp["factible"]]
            if factibles and (mejor is None or factibles[0].fitness > mejor.fitness + 1e-12):
                mejor, gen_mejor, ultima_mejora = factibles[0].copia(), g, g
            mejor_fit = mejor.fitness if mejor else pob[0].fitness
            historia.append(dict(generacion=g, mejor=float(mejor_fit), media=float(np.mean([x.fitness for x in pob])),
                                 peor=float(min(x.fitness for x in pob)), frac_factibles=float(np.mean([x.comp["factible"] for x in pob]))))
            tops.append([dict(z.comp, genes=_genes(z), rango=i + 1) for i, z in enumerate(pob[:5])])
            if g == self.generaciones: break
            if isinstance(self.paciencia, int) and self.paciencia > 0 and g - ultima_mejora >= self.paciencia:
                parada = g; break
            nueva = [z.copia() for z in pob[:self.elite]]; op = {}
            while len(nueva) < self.poblacion:
                ix = _muestra_sin_reemplazo(len(pob), min(self.torneo, len(pob)), rng)
                ganador = max(ix, key=lambda i: pob[i].fitness)
                if "torneo" not in op: op["torneo"] = {"indices": ix.astype(int).tolist(), "fitness": [float(pob[i].fitness) for i in ix], "ganador": int(ganador)}
                ix2 = _muestra_sin_reemplazo(len(pob), min(self.torneo, len(pob)), rng)
                ganador2 = max(ix2, key=lambda i: pob[i].fitness)
                p1, p2 = pob[ganador], pob[int(ganador2)]
                if rng.random() < self.p_cruce:
                    perm = cruce_ox(p1.perm, p2.perm, rng)
                    mask = np.where(rng.random(k) < .5, p1.mask, p2.mask)
                    a = rng.random(k); dwell = a * p1.dwell + (1-a) * p2.dwell
                    instr = np.where(rng.random(len(pb.instrumentos)) < .5, p1.instr, p2.instr)
                    hijo = Individuo(perm, mask, np.clip(dwell, DWELL_MIN, DWELL_MAX), instr)
                    if "cruce" not in op and (_genes(hijo) != _genes(p1) or _genes(hijo) != _genes(p2)):
                        op["cruce"] = {"padre1": _genes(p1), "padre2": _genes(p2), "hijo": _genes(hijo)}
                else: hijo = p1.copia()
                antes, despues, tipos = self._mutar(hijo, rng, registrar="mutacion" not in op)
                if "mutacion" not in op and antes != despues:
                    op["mutacion"] = {"antes": antes, "despues": despues, "tipo": tipos}
                nueva.append(evaluar(hijo, pb))
            operaciones.append(op); pob = nueva
        if mejor is None: mejor = pob[0].copia()
        return ResultadoAG(mejor, historia, tops, gen_mejor, time.perf_counter()-t0, self.semilla, operaciones, parada)


def plan_voraz(pb: ProblemaPlan, dwell_fijo: float = 0.6) -> Dict:
    """Vecino más cercano con muestreo fijo e instrumentos voraces por bonus/masa."""
    elegido = []; masa = 0.0
    for i, instrumento in sorted(enumerate(pb.instrumentos), key=lambda x: x[1]["bonus"] / max(x[1]["masa_kg"], 1e-12), reverse=True):
        if masa + instrumento["masa_kg"] <= pb.masa_max_kg: elegido.append(i); masa += instrumento["masa_kg"]
    k = pb.k; restantes = set(range(k)); orden = []; actual = 0
    while restantes:
        opciones = [i for i in restantes if np.isfinite(pb.energia[actual, i + 1])]
        if not opciones: break
        sig = min(opciones, key=lambda i: pb.distancia[actual, i + 1])
        orden.append(sig); restantes.remove(sig); actual = sig + 1
    perm = np.array(orden + sorted(restantes), dtype=int)
    mask = np.isin(np.arange(k), orden)
    ind = Individuo(perm, mask, np.full(k, np.clip(dwell_fijo, DWELL_MIN, DWELL_MAX)), np.isin(np.arange(len(pb.instrumentos)), elegido))
    while not evaluar(ind, pb).comp["factible"] and orden:
        mask[orden.pop()] = False
        ind = Individuo(perm, mask, ind.dwell, ind.instr)
    return evaluar(ind, pb).comp


def estabilidad_semillas(pb: ProblemaPlan, semillas) -> Dict:
    valores = {int(s): float(GeneticPlanner(semilla=int(s)).resolver(pb).plan()["fitness"]) for s in semillas}
    datos = list(valores.values())
    return {"fitness_por_semilla": valores, "media": float(np.mean(datos)) if datos else 0.0,
            "desv": float(np.std(datos)) if datos else 0.0}
