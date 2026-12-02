"""Contratos del algoritmo genético y sus dos familias de decisiones."""
import math

import numpy as np
import pytest

from ares_x.genetic import (
    DWELL_MAX, DWELL_MIN, GeneticPlanner, ProblemaPlan, cruce_ox,
    estabilidad_semillas, plan_voraz,
)


def problema(k=5, seed=0, presupuesto=300.0, inalcanzable=None, **kwargs):
    rng = np.random.default_rng(seed)
    pts = rng.uniform(0, 12, size=(k + 2, 2))
    pts[0] = pts[-1] = [0, 0]
    distancia = np.abs(pts[:, None, :] - pts[None, :, :]).sum(-1)
    energia = distancia * 1.5
    riesgo = distancia * 0.02
    tiempo = distancia * 3.0
    if inalcanzable is not None:
        energia[inalcanzable + 1, :] = energia[:, inalcanzable + 1] = math.inf
        tiempo[inalcanzable + 1, :] = tiempo[:, inalcanzable + 1] = math.inf
    return ProblemaPlan(
        [f"T{i + 1}" for i in range(k)], rng.uniform(1, 5, k), energia,
        riesgo, distancia, presupuesto, t_muestreo_s=20,
        potencia_muestreo_w=8, tiempo=tiempo, **kwargs,
    )


def test_reproducible_y_elitismo_con_historia_de_31_generaciones():
    a = GeneticPlanner(semilla=3).resolver(problema())
    b = GeneticPlanner(semilla=3).resolver(problema())
    assert a.plan() == b.plan() and a.historia == b.historia
    mejores = [h["mejor"] for h in a.historia]
    assert len(mejores) == 31 and all(y >= x - 1e-9 for x, y in zip(mejores, mejores[1:]))


def test_candidatos_generacion_5_incluyen_genes_y_desglose():
    r = GeneticPlanner(semilla=2).resolver(problema())
    cs = r.candidatos(gen=5, n=3)
    assert len(cs) >= 3
    assert all("genes" in c and "ciencia_normalizada" in c and "fitness" in c for c in cs)
    assert set(cs[0]["genes"]) == {"perm", "mask", "dwell", "instr"}


def test_registro_operacion_generacion_5_tiene_operacion_efectiva():
    ops = GeneticPlanner(semilla=2).resolver(problema()).operaciones_de(5)
    assert "torneo" in ops
    assert any(op in ops for op in ("cruce", "mutacion"))
    if "cruce" in ops:
        assert ops["cruce"]["hijo"] != ops["cruce"]["padre1"] or ops["cruce"]["hijo"] != ops["cruce"]["padre2"]
    if "mutacion" in ops:
        assert ops["mutacion"]["antes"] != ops["mutacion"]["despues"]


def test_restricciones_masa_energia_y_dominio_dwell():
    pb = problema(presupuesto=250)
    p = GeneticPlanner(semilla=4).resolver(pb).plan()
    assert p["factible"] and p["energia_wh"] <= 250 and p["masa_kg"] <= pb.masa_max_kg
    assert all(DWELL_MIN <= v <= DWELL_MAX for v in p["dwell"].values())


def test_presupuesto_cero_plan_vacio_factible():
    p = GeneticPlanner(semilla=0).resolver(problema(presupuesto=0)).plan()
    assert p["orden"] == [] and p["factible"]


def test_problema_sin_objetivos_no_divide_por_cero():
    p = GeneticPlanner(semilla=0).resolver(problema(k=0)).plan()
    assert p["factible"] and p["orden"] == [] and p["fitness"] == pytest.approx(0)


def test_objetivo_inalcanzable_excluido():
    p = GeneticPlanner(semilla=0).resolver(problema(inalcanzable=2, presupuesto=1e4)).plan()
    assert "T3" not in p["orden"] and p["factible"]


@pytest.mark.parametrize("seed", range(5))
def test_ag_no_peor_que_voraz(seed):
    pb = problema(k=7, seed=seed, presupuesto=260)
    ag = GeneticPlanner(semilla=seed, poblacion=40, generaciones=40).resolver(pb).plan()
    assert ag["fitness"] >= plan_voraz(pb)["fitness"] - 1e-9


def test_paciencia_detiene_y_conserva_mejor_factible():
    r = GeneticPlanner(semilla=1, paciencia=3).resolver(problema())
    assert r.parada_temprana is not None
    assert r.plan()["factible"]


def test_masa_maxima_cero_impide_seleccionar_instrumentos():
    p = GeneticPlanner(semilla=5).resolver(problema(masa_max_kg=0)).plan()
    assert p["instrumentos"] == [] and p["masa_kg"] == 0


def test_pesos_de_riesgo_cambian_plan_en_instancia_de_tradeoff():
    k = 3
    distancia = np.array([[0, 1, 5, 2, 0], [1, 0, 1, 2, 1], [5, 1, 0, 5, 5], [2, 2, 5, 0, 2], [0, 1, 5, 2, 0]], float)
    energia = distancia.copy()
    riesgo = np.zeros_like(distancia)
    riesgo[0, 1] = riesgo[1, 4] = 10
    riesgo[0, 2] = riesgo[2, 4] = 0
    riesgo[1, :] += 5
    riesgo[:, 1] += 5
    tiempo = distancia.copy()
    pb0 = ProblemaPlan(["A", "B", "C"], np.array([4., 1., 3.]), energia, riesgo, distancia, 100,
                       t_muestreo_s=10, potencia_muestreo_w=1, tiempo=tiempo,
                       instrumentos=[], masa_max_kg=0,
                       pesos={"ciencia": 1, "distancia": 0, "energia": 0, "riesgo": 0,
                              "tiempo": 0, "penal_energia": 5, "penal_inalcanzable": 10, "penal_masa": 5})
    pb1 = ProblemaPlan(**{**pb0.__dict__, "pesos": {**pb0.pesos, "riesgo": 100}})
    p0 = GeneticPlanner(semilla=7, generaciones=50).resolver(pb0).plan()
    p1 = GeneticPlanner(semilla=7, generaciones=50).resolver(pb1).plan()
    assert p0["orden"] != p1["orden"]


def test_cruce_ox_produce_permutacion_valida():
    rng = np.random.default_rng(0)
    for _ in range(50):
        assert sorted(cruce_ox(rng.permutation(8), rng.permutation(8), rng)) == list(range(8))


def test_estabilidad_semillas_incluye_media_y_desviacion():
    out = estabilidad_semillas(problema(k=3), [0, 1, 2])
    assert len(out["fitness_por_semilla"]) == 3
    assert out["media"] == pytest.approx(np.mean(list(out["fitness_por_semilla"].values())))
    assert out["desv"] == pytest.approx(np.std(list(out["fitness_por_semilla"].values())))
