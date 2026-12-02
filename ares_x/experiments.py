"""Experimentos multi-semilla, ablaciones, estadística y pruebas causales controladas."""
from __future__ import annotations

import copy
import time
from typing import Dict, Iterable, List, Optional

import numpy as np
import pandas as pd

from .config import MissionConfig, SimParams
from .supervisor import Mission, VARIANTES

ESCENARIOS_EXPERIMENTO = [
    dict(nombre="Marte-llanura", planeta="Marte", modo="rover", escenario="llanura"),
    dict(nombre="Marte-accidentado", planeta="Marte", modo="rover", escenario="accidentado"),
    dict(nombre="Marte-tormenta", planeta="Marte", modo="rover", escenario="tormenta"),
    dict(nombre="Jupiter-sonda", planeta="Júpiter", modo="sonda", escenario="accidentado"),
]
METRICAS = ["exito", "frac_ciencia", "objetivos_muestreados", "pasos", "longitud_ruta_m", "energia_consumida_wh",
            "bateria_final_pct", "bateria_min_pct", "caidas", "vuelcos", "colisiones", "violaciones_seguridad",
            "barrancos_evitados", "vetos_seguridad", "replanificaciones", "pasos_modo_seguro", "tiempo_mision_h",
            "t_decision_ms_media", "t_planificacion_ms_total"]
SEMILLAS_EXPERIMENTO = list(range(100, 120))   # 20 semillas independientes por escenario


def _una_mision(tarea) -> Dict:
    esc, s, v, params = tarea
    cfg = MissionConfig(planeta=esc["planeta"], modo=esc["modo"], escenario=esc["escenario"], semilla=int(s),
                        params=copy.deepcopy(params) if params else SimParams())
    t0 = time.perf_counter()
    r = Mission(cfg, variante=v).ejecutar()
    r.update(escenario_exp=esc["nombre"], t_mision_s=round(time.perf_counter() - t0, 3))
    return r


def correr_experimentos(escenarios: Optional[List[Dict]] = None, semillas: Iterable[int] = SEMILLAS_EXPERIMENTO,
                        variantes: Iterable[str] = tuple(VARIANTES), params: Optional[SimParams] = None,
                        progreso=None, n_procesos: int = 1) -> pd.DataFrame:
    """Mismas semillas (mismo mapa, objetivos y eventos) para todas las variantes: comparación pareada.
    `n_procesos` > 1 reparte las misiones entre procesos (cada proceso entrena la RNA una vez, misma semilla 0,
    así que los resultados son idénticos a la corrida secuencial)."""
    escenarios = escenarios or ESCENARIOS_EXPERIMENTO
    tareas = [(esc, s, v, params) for esc in escenarios for s in semillas for v in variantes]
    filas = []
    if n_procesos and n_procesos > 1:
        import multiprocessing as mp
        from concurrent.futures import ProcessPoolExecutor
        ctx = mp.get_context("fork") if "fork" in mp.get_all_start_methods() else None
        with ProcessPoolExecutor(max_workers=n_procesos, mp_context=ctx) as ex:
            for r in ex.map(_una_mision, tareas, chunksize=4):
                filas.append(r)
                if progreso:
                    progreso(len(filas))
    else:
        for t in tareas:
            filas.append(_una_mision(t))
            if progreso:
                progreso(len(filas))
    return pd.DataFrame(filas)


def estabilidad_ag(cfg: Optional[MissionConfig] = None, semillas_ag: Iterable[int] = range(10)) -> Dict:
    """Estabilidad del AG ante la semilla: mismo problema (primer plan de la misión), distintas semillas del AG."""
    from .genetic import estabilidad_semillas
    m = Mission(copy.deepcopy(cfg or MissionConfig(semilla=7)))
    capturado = {}
    original = m.ag.resolver

    def capturar(pb):
        capturado["pb"] = pb
        return original(pb)
    m.ag.resolver = capturar
    m.paso()
    return estabilidad_semillas(capturado["pb"], semillas_ag)


def resumen_estadistico(df: pd.DataFrame, metricas: Iterable[str] = METRICAS) -> pd.DataFrame:
    df = df.copy()
    for m in metricas:
        df[m] = df[m].astype(float)
    g = df.groupby(["escenario_exp", "variante"])
    partes = []
    for m in metricas:
        x = g[m].agg(["mean", "median", "std", lambda s: s.quantile(.75) - s.quantile(.25), "min", "max", "count"])
        x.columns = [f"{m}_{c}" for c in ["media", "mediana", "desv", "iqr", "min", "max", "n"]]
        partes.append(x)
    return pd.concat(partes, axis=1).reset_index()


def diferencias_pareadas(df: pd.DataFrame, metrica: str, referencia: str = "hibrido", n_boot: int = 2000,
                         semilla: int = 0) -> pd.DataFrame:
    """Diferencia (variante - referencia) por semilla con IC 95 % bootstrap. Misma semilla = mismo mundo."""
    rng = np.random.default_rng(semilla)
    filas = []
    for esc, d in df.groupby("escenario_exp"):
        piv = d.pivot_table(index="semilla", columns="variante", values=metrica, aggfunc="first").astype(float)
        for v in piv.columns:
            if v == referencia:
                continue
            diff = (piv[v] - piv[referencia]).dropna().to_numpy()
            boots = rng.choice(diff, size=(n_boot, len(diff)), replace=True).mean(axis=1)
            filas.append(dict(escenario_exp=esc, variante=v, metrica=metrica, n_pares=len(diff),
                              dif_media=float(diff.mean()), ic95_inf=float(np.percentile(boots, 2.5)),
                              ic95_sup=float(np.percentile(boots, 97.5)),
                              victorias=int((diff > 0).sum()), empates=int((diff == 0).sum()),
                              derrotas=int((diff < 0).sum())))
    return pd.DataFrame(filas)


# ------------------------------------------------------------------ pruebas causales controladas
def _primer_movimiento(cfg: MissionConfig, intervenciones=None, pasos: int = 1) -> Dict:
    m = Mission(copy.deepcopy(cfg), intervenciones=intervenciones)
    for _ in range(pasos):
        r = m.paso()
    return dict(accion=r["accion"], destino=r["destino"], meta=r["meta"], velocidad=r["velocidad"],
                vetos=r["vetos"], plan=r["plan_orden"], explicacion=r["explicacion"])


def _traza(cfg, intervenciones=None, pasos=40):
    m = Mission(copy.deepcopy(cfg), intervenciones=intervenciones)
    m.ejecutar(pasos)
    return [tuple(r["pos"]) for r in m.log.registros], m.resumen()


def pruebas_causales(cfg: Optional[MissionConfig] = None) -> pd.DataFrame:
    """Para cada técnica se modifica SOLO su salida (misma semilla y mundo) y se compara la decisión."""
    cfg = cfg or MissionConfig(semilla=7)
    base = _primer_movimiento(cfg)
    d0 = tuple(base["destino"]) if base["destino"] else None
    casos = {
        "RNA: destino planificado clasificado como precipicio":
            {"rna": lambda cel, out: _forzar_clase(cel, out, d0, 4)},
        "Difuso: velocidad forzada a 0.05":
            {"difuso": lambda res: _forzar_salida(res, velocidad=0.05)},
        "Difuso: prioridad de retorno forzada a 1.0":
            {"difuso": lambda res: _forzar_salida(res, retorno=1.0)},
        "AG: orden del plan invertido":
            {"ag": lambda plan: dict(plan, orden=list(reversed(plan.get("orden", []))))},
    }
    filas = []
    tray_base, _ = _traza(cfg)
    for nombre, interv in casos.items():
        alt = _primer_movimiento(cfg, interv)
        tray_alt, _ = _traza(cfg, interv)
        filas.append(dict(intervencion=nombre, accion_base=base["accion"], destino_base=base["destino"],
                          meta_base=base["meta"], v_base=base["velocidad"], accion_interv=alt["accion"],
                          destino_interv=alt["destino"], meta_interv=alt["meta"], v_interv=alt["velocidad"],
                          vetos_interv=";".join(alt["vetos"]),
                          decision_cambia=(alt["accion"], alt["destino"], alt["meta"]) !=
                                          (base["accion"], base["destino"], base["meta"]),
                          trayectoria_40p_difiere=tray_alt != tray_base,
                          explicacion_interv=alt["explicacion"]))
    # control negativo: una intervención identidad no debe cambiar nada (descarta aleatoriedad oculta)
    ident = _primer_movimiento(cfg, {"rna": lambda c, o: o, "difuso": lambda r: r, "ag": lambda p: p})
    filas.append(dict(intervencion="Control: intervenciones identidad", accion_base=base["accion"],
                      destino_base=base["destino"], meta_base=base["meta"], v_base=base["velocidad"],
                      accion_interv=ident["accion"], destino_interv=ident["destino"], meta_interv=ident["meta"],
                      v_interv=ident["velocidad"], vetos_interv=";".join(ident["vetos"]),
                      decision_cambia=(ident["accion"], ident["destino"], ident["meta"], ident["velocidad"]) !=
                                      (base["accion"], base["destino"], base["meta"], base["velocidad"]),
                      trayectoria_40p_difiere=_traza(cfg, {"rna": lambda c, o: o})[0] != tray_base,
                      explicacion_interv=ident["explicacion"]))
    return pd.DataFrame(filas)


def _forzar_clase(celdas, out, celda, clase):
    if celda in celdas:
        i = celdas.index(celda)
        p = np.zeros(out["probs"].shape[1])
        p[clase] = 1.0
        out["probs"][i] = p
        out["pred"][i], out["confianza"][i], out["entropia"][i] = clase, 1.0, 0.0
        out["riesgo"][i] = 1.0
    return out


def _forzar_salida(res, **valores):
    res = dict(res)
    res["salidas"] = dict(res["salidas"], **valores)
    res["sin_reglas"] = [s for s in res.get("sin_reglas", []) if s not in valores]
    return res
