"""Casos de aceptación CA-01..CA-08 y exportación (RF-08, RF-12)."""
import json

import pandas as pd

from ares_x import Mission, MissionConfig
from ares_x.experiments import correr_experimentos, diferencias_pareadas, resumen_estadistico
from ares_x.fuzzy import FuzzyController


def test_ca01_navegacion_normal_marte(rna, tmp_path):
    m = Mission(MissionConfig(planeta="Marte", semilla=7))
    for _ in range(10):
        m.paso()
    df = m.log.plano()
    assert len(df) == 10 and (df.paso.diff().dropna() == 1).all()
    assert {"bateria_wh", "temp_int_c", "proximidad_m", "rna_pred", "difuso_reglas", "codigo", "explicacion"} <= set(df.columns)
    res = m.ejecutar()
    assert res["estado_final"] == "EXITO" and res["exito"] and res["objetivos_muestreados"] >= 1
    r = next(r for r in m.log.registros if r["accion"] == "mover")
    for k in ("rna", "difuso", "plan_id", "plan_fitness", "vetos", "explicacion", "telemetria", "codigo"):
        assert k in r
    rutas = m.log.exportar(str(tmp_path), "traza", meta=dict(config=m.cfg.to_dict(), resumen=res))
    assert len(pd.read_csv(rutas["csv"])) == res["pasos"]
    txt = open(rutas["json"], encoding="utf-8").read()
    assert "NaN" not in txt and "Infinity" not in txt
    data = json.loads(txt)
    assert data["meta"]["config"]["semilla"] == 7 and data["planes"] and data["planes"][0]["ruta"]


def test_ca04_diagnostico_genetico_generacion_5(rna):
    m = Mission(MissionConfig(semilla=7))
    m.paso()
    r = m.ultimo_ag
    cands = r.candidatos(5, 3)
    assert len(cands) >= 3 and all("genes" in c and "fitness" in c for c in cands)
    ops = r.operaciones_de(5)
    assert ops.get("cruce") or ops.get("mutacion")


def test_ca05_diagnostico_difuso_distancia_10_a_1(rna):
    fc = FuzzyController()
    base = dict(riesgo=0.8, bateria=80, inclinacion=5, temperatura=20, incertidumbre=0.2)
    lejos, cerca = fc.inferir(distancia=10, **base), fc.inferir(distancia=1, **base)
    assert cerca["salidas"]["velocidad"] < lejos["salidas"]["velocidad"]
    assert {a["id"] for a in cerca["reglas_activadas"]} != {a["id"] for a in lejos["reglas_activadas"]}


def test_ca07_jupiter_ruedas_bloqueado():
    import pytest
    from ares_x import ConfigError
    with pytest.raises(ConfigError, match="superficie sólida"):
        Mission(MissionConfig(planeta="Júpiter", modo="rover"))


def test_sonda_en_jupiter_con_rafagas(rna):
    m = Mission(MissionConfig(planeta="Júpiter", modo="sonda", semilla=5))
    m.inyectar_evento("rafaga_viento")
    res = m.ejecutar()
    assert res["modo"] == "sonda" and res["estado_final"] in ("EXITO", "ABORTADA")


def test_ca08_experimento_controlado_misma_semilla(rna, tmp_path):
    esc = [dict(nombre="Marte-llanura", planeta="Marte", modo="rover", escenario="llanura")]
    df = correr_experimentos(esc, semillas=[1, 2, 3], variantes=["hibrido", "sin_ag"])
    assert len(df) == 6
    s = resumen_estadistico(df)
    assert {"frac_ciencia_media", "frac_ciencia_mediana", "frac_ciencia_desv"} <= set(s.columns)
    d = diferencias_pareadas(df, "frac_ciencia")
    assert d.n_pares.iloc[0] == 3
    df.to_csv(tmp_path / "m.csv", index=False)
    assert len(pd.read_csv(tmp_path / "m.csv")) == 6
