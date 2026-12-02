"""Verificación de extremo a extremo sin interfaz: genera las evidencias en exports/.

Uso:  python verificar.py            (completo: 4 escenarios x 20 semillas x 5 variantes)
      python verificar.py --rapido   (2 semillas, para comprobar que todo corre)
"""
import argparse
import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import os
import platform
import sys
import time

import numpy as np
import pandas as pd
import sklearn

from ares_x import CLASES, Mission, MissionConfig, obtener_percepcion
from ares_x import FuzzyController, viz
from ares_x.experiments import (SEMILLAS_EXPERIMENTO, correr_experimentos, diferencias_pareadas, estabilidad_ag,
                                pruebas_causales, resumen_estadistico)
from ares_x.logger import _limpiar

SEMILLA_DEMO = 7


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rapido", action="store_true")
    ap.add_argument("--salida", default="exports")
    ap.add_argument("--procesos", type=int, default=os.cpu_count() or 1)
    a = ap.parse_args()
    os.makedirs(a.salida, exist_ok=True)
    capt = os.path.join(a.salida, "capturas")
    os.makedirs(capt, exist_ok=True)

    def guardar(fig, nombre):
        fig.savefig(os.path.join(capt, nombre), dpi=90, bbox_inches="tight")
        plt.close(fig)
    t_total = time.perf_counter()
    entorno = dict(python=sys.version.split()[0], numpy=np.__version__, pandas=pd.__version__,
                   sklearn=sklearn.__version__, plataforma=platform.platform())
    print("Entorno:", entorno)

    rna = obtener_percepcion(0)
    m = {k: v for k, v in rna.metricas.items() if k != "reporte"}
    print("RNA:", json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in m.items()
                              if k != "matriz_confusion"}, ensure_ascii=False))
    with open(os.path.join(a.salida, "rna_metricas.json"), "w", encoding="utf-8") as fh:
        json.dump(_limpiar(rna.metricas), fh, ensure_ascii=False, indent=1)

    guardar(viz.plot_rna_entrenamiento(rna.metricas), "rna_entrenamiento.png")
    guardar(viz.plot_matriz_confusion(rna.metricas["matriz_confusion"], CLASES), "rna_matriz_confusion.png")
    expl = rna.explicar([24, .45, .27, .5, .55, 1.0, .5])
    print("RNA explicar (fila → normalización → capas → probabilidades):", json.dumps(
        dict(probs=expl["probs"], capas=[(c["capa"], c["activas"]) for c in expl["capas"]]), ensure_ascii=False))

    fc = FuzzyController()
    caso = dict(riesgo=0.8, bateria=80, inclinacion=5, temperatura=20, incertidumbre=0.2)
    lejos, cerca = fc.inferir(distancia=10, **caso), fc.inferir(distancia=1, **caso)
    print("CA-05 difuso: v(10 m) =", round(lejos["salidas"]["velocidad"], 3), [r["id"] for r in lejos["reglas_activadas"]],
          "| v(1 m) =", round(cerca["salidas"]["velocidad"], 3), [r["id"] for r in cerca["reglas_activadas"]])
    print("Difuso sin reglas (NaN):", fc.inferir()["salidas"], fc.inferir()["sin_reglas"])
    guardar(viz.plot_difuso(cerca), "difuso_distancia_1m.png")
    guardar(viz.plot_barrido_difuso(fc, "distancia", np.linspace(0, 20, 81), **caso), "difuso_continuidad_distancia.png")

    # Misión de demostración con eventos inyectados (incluye eventos simultáneos en el paso 20)
    mis = Mission(MissionConfig(planeta="Marte", escenario="tormenta", semilla=SEMILLA_DEMO))
    for paso in range(1, 400):
        if paso == 10:
            mis.inyectar_evento("senal_anomala")
        if paso == 20:
            mis.inyectar_evento("meteorito")
            mis.inyectar_evento("apagon_comunicaciones")
        if paso == 25:
            mis.comando("retornar")
        mis.paso()
        if mis.terminada:
            break
    res = mis.resumen()
    print("Demo:", res)
    mis.log.exportar(a.salida, "traza_demo", meta=dict(config=mis.cfg.to_dict(), resumen=res, entorno=entorno,
                                                       semilla_demo=SEMILLA_DEMO))
    guardar(viz.plot_mapa(mis), "mapa_demo.png")
    guardar(viz.plot_telemetria(mis.log.plano()), "telemetria_demo.png")
    if mis.ultimo_ag is not None:
        r = mis.ultimo_ag
        with open(os.path.join(a.salida, "ag_ultimo_plan.json"), "w", encoding="utf-8") as fh:
            json.dump(_limpiar(dict(semilla=r.semilla, generacion_seleccionada=r.generacion_seleccionada,
                                    t_s=r.t_s, historia=r.historia,
                                    candidatos_generacion_seleccionada=r.candidatos(n=3),
                                    candidatos_generacion_0=r.candidatos(gen=0, n=3),
                                    candidatos_generacion_5=r.candidatos(gen=5, n=3),
                                    operaciones_generacion_5=r.operaciones_de(5))), fh, ensure_ascii=False, indent=1)
        guardar(viz.plot_ag(r, 5), "ag_generacion_5.png")
    est = estabilidad_ag(MissionConfig(semilla=SEMILLA_DEMO))
    print("Estabilidad del AG (10 semillas del AG, mismo problema):", round(est["media"], 4), "±", round(est["desv"], 4))

    pc = pruebas_causales(MissionConfig(semilla=SEMILLA_DEMO))
    pc.to_csv(os.path.join(a.salida, "pruebas_causales.csv"), index=False)
    print(pc[["intervencion", "accion_base", "accion_interv", "meta_base", "meta_interv", "destino_base",
              "destino_interv", "decision_cambia", "trayectoria_40p_difiere"]].to_string())

    semillas = SEMILLAS_EXPERIMENTO[:2] if a.rapido else SEMILLAS_EXPERIMENTO
    t0 = time.perf_counter()
    df = correr_experimentos(semillas=semillas, n_procesos=a.procesos)
    t_exp = time.perf_counter() - t0
    df.to_csv(os.path.join(a.salida, "experimentos_crudos.csv"), index=False)
    resumen = resumen_estadistico(df)
    resumen.to_csv(os.path.join(a.salida, "experimentos_resumen.csv"), index=False)
    difs = pd.concat([diferencias_pareadas(df, mtr) for mtr in ("frac_ciencia", "exito", "energia_consumida_wh",
                                                                 "violaciones_seguridad", "vuelcos", "pasos")])
    guardar(viz.plot_ablacion(df, "frac_ciencia"), "ablacion_frac_ciencia.png")
    difs.to_csv(os.path.join(a.salida, "diferencias_pareadas.csv"), index=False)
    cols = ["escenario_exp", "variante", "exito_media", "frac_ciencia_media", "frac_ciencia_mediana",
            "frac_ciencia_desv", "violaciones_seguridad_media", "barrancos_evitados_media", "bateria_final_pct_media",
            "longitud_ruta_m_media", "replanificaciones_media", "t_decision_ms_media_media", "frac_ciencia_n"]
    pd.set_option("display.width", 250)
    print(resumen[cols].round(3).to_string())
    print(f"Misiones: {len(df)}  tiempo experimentos: {t_exp:.1f} s  entrenamiento RNA: {rna.t_entrenamiento_s:.1f} s")
    print("Caídas totales por variante:", df.groupby("variante")["caidas"].sum().to_dict())
    print("Violaciones de seguridad por variante:", df.groupby("variante")["violaciones_seguridad"].sum().to_dict())
    print("Estados finales:", df.groupby(["variante", "estado_final"]).size().to_dict())
    print("Batería mínima global (%):", float(df["bateria_min_pct"].min()))
    with open(os.path.join(a.salida, "entorno_verificado.json"), "w", encoding="utf-8") as fh:
        json.dump(dict(entorno, t_total_s=round(time.perf_counter() - t_total, 1), misiones=len(df),
                       semillas=list(semillas), t_entrenamiento_rna_s=round(rna.t_entrenamiento_s, 2)), fh, indent=1)
    print("OK verificación completa en", round(time.perf_counter() - t_total, 1), "s")


if __name__ == "__main__":
    main()
