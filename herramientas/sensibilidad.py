"""Comprobaciones adicionales citadas en el informe. No modifica el simulador.

1. Línea base «sin AG» con distintos tiempos de muestreo (la ablación original usa 0,6 fijo).
2. RNA sobre las celdas de los mapas de prueba SIN sobremuestrear peligro ni barranco.
3. Lecturas de proximidad inválidas en las 80 misiones híbridas.

Uso (desde ares-x):  python herramientas/sensibilidad.py        (≈2-4 min)
Escribe exports/sensibilidad_voraz.csv y exports/sensibilidad.json.
"""
import functools
import json
import math
import os
import sys
from collections import Counter
from multiprocessing import Pool

import numpy as np
import pandas as pd

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)
EXPORTS = os.path.join(RAIZ, "exports")


def mision_voraz(args):
    from ares_x import Mission, MissionConfig, genetic, supervisor
    esc, planeta, modo, escenario, semilla, dwell = args
    supervisor.plan_voraz = functools.partial(genetic.plan_voraz, dwell_fijo=dwell)
    m = Mission(MissionConfig(planeta=planeta, modo=modo, escenario=escenario, semilla=semilla), variante="sin_ag")
    return dict(m.ejecutar(), escenario_exp=esc, dwell=dwell)


def mision_proximidad(args):
    from ares_x import Mission, MissionConfig
    from ares_x.sensors import SensorSuite
    planeta, modo, escenario, semilla = args
    ultimo = {}
    original = getattr(SensorSuite, "_original", SensorSuite._telemetria)
    SensorSuite._original = original

    def espia(self, pos, estado):
        tel = original(self, pos, estado)
        ultimo["crudo"] = tel["proximidad_m"]["crudo"]
        return tel

    SensorSuite._telemetria = espia
    m = Mission(MissionConfig(planeta=planeta, modo=modo, escenario=escenario, semilla=semilla))
    c = Counter()
    while not m.terminada:
        r = m.paso()
        c["pasos"] += 1
        veto = "S14_PROXIMIDAD_INVALIDA" in r["vetos"]
        c["vetos_s14"] += veto
        if not r["telemetria"]["proximidad_m"]["valido"]:
            v = ultimo["crudo"]
            tipo = "fallo_simulado" if (not math.isfinite(v) or v == 0.0) else ("sobre_20_m" if v > 20 else "bajo_0_m")
            c[tipo] += 1
            c["vetos_s14_" + tipo] += veto
    return c


def rna_sin_sobremuestreo(repeticiones=5):
    from ares_x import CLASES, obtener_percepcion
    from ares_x.config import ESCENARIOS
    from ares_x.perception import SEMILLAS, ece, preparar_entrada
    from ares_x.sensors import CAMARA_IDX, LIDAR_IDX, RUIDO_BASE
    from ares_x.world import FEAT_STD_GLOBAL, generar_clases, muestrear_features
    from sklearn.metrics import f1_score
    rna = obtener_percepcion(0)
    escenarios = sorted(ESCENARIOS)
    filas = []
    for rep in range(repeticiones):
        rng = np.random.default_rng(900 + rep)
        Xs, ys = [], []
        for s in SEMILLAS["test"]:
            mapa = np.random.default_rng(s)
            clases = generar_clases(24, escenarios[s % len(escenarios)], mapa)
            f = muestrear_features(clases, mapa).reshape(-1, 7)
            X = f + rng.normal(0, 1, f.shape) * rng.uniform(.5, 2, (len(f), 1)) * RUIDO_BASE * FEAT_STD_GLOBAL
            u = rng.random(len(f))
            X[np.ix_(u < .05, CAMARA_IDX)] = np.nan
            X[np.ix_((u >= .05) & (u < .1), LIDAR_IDX)] = np.nan
            Xs.append(X)
            ys.append(clases.ravel())
        y = np.concatenate(ys)
        P = rna.modelo.predict_proba(preparar_entrada(np.vstack(Xs), rna.media))
        yh = P.argmax(1)
        filas.append(dict(accuracy=float((yh == y).mean()), f1_macro=float(f1_score(y, yh, average="macro")),
                          recall_barranco=float((yh[y == 4] == 4).mean()), recall_veto=float((P[y == 4, 4] >= .2).mean()),
                          ece=ece(P, y)))
    media = {k: float(np.mean([f[k] for f in filas])) for k in filas[0]}
    reparto = np.bincount(y, minlength=5) / len(y)
    return dict(media, repeticiones=repeticiones, distribucion=dict(zip(CLASES, reparto.round(4).tolist())))


def main():
    k = pd.read_csv(os.path.join(EXPORTS, "experimentos_crudos.csv"))
    h = k[k.variante == "hibrido"]
    with Pool(min(8, os.cpu_count() or 1)) as pool:
        df = pd.DataFrame(pool.map(mision_voraz, [(f.escenario_exp, f.planeta, f.modo, f.escenario, int(f.semilla), d)
                                                  for d in (0.6, 0.8, 1.0) for f in h.itertuples()], chunksize=2))
        prox = pool.map(mision_proximidad, [(f.planeta, f.modo, f.escenario, int(f.semilla)) for f in h.itertuples()])
    df.to_csv(os.path.join(EXPORTS, "sensibilidad_voraz.csv"), index=False)

    clave = ["escenario_exp", "semilla"]
    H = h.set_index(clave)
    original = k[k.variante == "sin_ag"].set_index(clave).frac_ciencia
    rng = np.random.default_rng(1)

    def resumen(g):
        return dict(exito_pct=float(g.exito.mean() * 100), frac_ciencia=float(g.frac_ciencia.mean()),
                    sitios=float(g.objetivos_muestreados.mean()), energia_wh=float(g.energia_consumida_wh.mean()),
                    bateria_pct=float(g.bateria_final_pct.mean()), pasos=float(g.pasos.mean()),
                    violaciones=int(g.violaciones_seguridad.sum()))

    voraz = {}
    for dwell, g in df.groupby("dwell"):
        g = g.set_index(clave)
        fila = resumen(g)
        for metrica in ("frac_ciencia", "energia_consumida_wh"):
            d = (g[metrica] - H[metrica].loc[g.index]).to_numpy()
            medias = d[rng.integers(len(d), size=(20000, len(d)))].mean(1)
            fila["dif_" + metrica] = dict(media=float(d.mean()), ic95=[float(v) for v in np.quantile(medias, [.025, .975])])
        voraz[str(dwell)] = fila
    reproduce = bool(np.allclose(df[df.dwell == 0.6].set_index(clave).frac_ciencia.loc[original.index], original))
    total = Counter()
    for c in prox:
        total += c
    # diferencias globales (80 pares) de las ablaciones frente al híbrido en batería final y energía consumida
    ablaciones = {}
    for variante in ("sin_rna", "sin_difuso"):
        s = k[k.variante == variante].set_index(clave)
        ablaciones[variante] = {}
        for metrica in ("bateria_final_pct", "energia_consumida_wh"):
            d = (s[metrica] - H[metrica].loc[s.index]).to_numpy()
            medias = d[rng.integers(len(d), size=(20000, len(d)))].mean(1)
            ablaciones[variante][metrica] = dict(media=float(d.mean()), ic95=[float(v) for v in np.quantile(medias, [.025, .975])])
    salida = dict(voraz=voraz, voraz_06_reproduce_sin_ag=reproduce, hibrido=resumen(H), ablaciones_energia=ablaciones,
                  proximidad=dict(total), rna_sin_sobremuestreo=rna_sin_sobremuestreo())
    with open(os.path.join(EXPORTS, "sensibilidad.json"), "w", encoding="utf-8") as fh:
        json.dump(salida, fh, ensure_ascii=False, indent=1)
    print(json.dumps(salida, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
