"""Contratos del controlador difuso Mamdani del rover."""
import itertools

import numpy as np
import pytest

from ares_x.fuzzy import (
    ENTRADAS,
    REGLAS,
    SALIDA_SIN_REGLAS,
    SALIDAS,
    FuzzyController,
    Regla,
    trap,
    tri,
)


def test_funciones_pertenencia_bordes_y_nan():
    assert tri(0.5, 0, 0.5, 1) == 1
    assert tri(0.25, 0, 0.5, 1) == pytest.approx(0.5)
    assert tri(0, 0, 0.5, 1) == 0
    assert trap(-1, 0, 0, 1, 2) == 0
    assert trap(0, 0, 0, 1, 2) == 1
    assert trap(1, 0, 0, 1, 2) == 1
    assert trap(1.5, 0, 0, 1, 2) == pytest.approx(0.5)
    assert trap(2, 0, 0, 1, 2) == 0
    assert trap(np.nan, 0, 0, 1, 2) == 0
    assert tri(np.nan, 0, 0.5, 1) == 0


def test_definiciones_de_entradas_y_salidas():
    assert set(ENTRADAS) == {"distancia", "bateria", "inclinacion", "temperatura", "riesgo", "incertidumbre"}
    assert set(SALIDAS) == {"velocidad", "cautela", "retorno"}
    assert ENTRADAS["distancia"].terminos == {
        "cerca": ("trap", (0, 0, 2, 5)), "media": ("tri", (3, 8, 13)), "lejos": ("trap", (10, 15, 20, 20))
    }
    assert ENTRADAS["bateria"].terminos["critica"] == ("trap", (0, 0, 10, 20))
    assert ENTRADAS["inclinacion"].terminos["fuerte"] == ("trap", (20, 30, 45, 45))
    assert ENTRADAS["temperatura"].rango == (-80, 120)
    assert SALIDAS["velocidad"].terminos == {
        "parar": ("trap", (0, 0, .05, .15)), "lenta": ("tri", (.1, .3, .5)),
        "moderada": ("tri", (.35, .55, .75)), "rapida": ("trap", (.65, .85, 1, 1))
    }


def test_inferencia_con_varias_reglas_muestra_membresias_y_centroides():
    r = FuzzyController().inferir(
        distancia=1, bateria=15, inclinacion=25, temperatura=90, riesgo=.8, incertidumbre=.8
    )
    assert r["membresias"]["riesgo"]["alto"] == pytest.approx(1)
    assert r["membresias"]["bateria"]["critica"] == pytest.approx(.5)
    assert len(r["reglas_activadas"]) >= 4
    assert {"velocidad", "cautela", "retorno"} == set(r["salidas"])
    assert all(0 <= valor <= 1 for valor in r["salidas"].values())
    assert r["salidas"]["velocidad"] < .5
    assert r["salidas"]["cautela"] > .6
    assert r["salidas"]["retorno"] > .6
    assert r["sin_reglas"] == []
    assert set(r["agregados"]) == set(SALIDAS)


def test_cobertura_total_en_malla_de_cinco_valores_por_entrada():
    fc = FuzzyController()
    valores = [np.linspace(*variable.rango, 5) for variable in ENTRADAS.values()]
    for combinacion in itertools.product(*valores):
        resultado = fc.inferir(**dict(zip(ENTRADAS, combinacion)))
        assert resultado["sin_reglas"] == []


def test_entradas_ausentes_o_nan_tienen_membresia_cero_y_fallback_seguro():
    r = FuzzyController().inferir(**{nombre: np.nan for nombre in ENTRADAS})
    assert all(all(mu == 0 for mu in variable.values()) for variable in r["membresias"].values())
    assert r["reglas_activadas"] == []
    assert r["salidas"] == SALIDA_SIN_REGLAS
    assert set(r["sin_reglas"]) == set(SALIDAS)

    parcial = FuzzyController().inferir(distancia=1)
    assert all(mu == 0 for mu in parcial["membresias"]["riesgo"].values())


def test_base_reducida_sin_reglas_usa_fallback_solo_en_salida_no_cubierta():
    regla = Regla("X", [("riesgo", ["alto"])], {"velocidad": "lenta"}, "Riesgo alto: limitar la marcha.")
    r = FuzzyController([regla]).inferir(
        distancia=10, bateria=50, inclinacion=10, temperatura=20, riesgo=.1, incertidumbre=.2
    )
    assert r["salidas"]["velocidad"] == SALIDA_SIN_REGLAS["velocidad"]
    assert {"velocidad", "cautela", "retorno"} == set(r["sin_reglas"])
    assert r["salidas"]["cautela"] == 1
    assert r["salidas"]["retorno"] == 1


def test_ca05_acercarse_a_riesgo_reduce_velocidad_y_cambia_reglas():
    fc = FuzzyController()
    comunes = dict(bateria=80, inclinacion=5, temperatura=20, riesgo=.8, incertidumbre=.2)
    lejos = fc.inferir(distancia=10, **comunes)
    cerca = fc.inferir(distancia=1, **comunes)
    assert cerca["salidas"]["velocidad"] < lejos["salidas"]["velocidad"]
    ids_lejos = {r["id"] for r in lejos["reglas_activadas"]}
    ids_cerca = {r["id"] for r in cerca["reglas_activadas"]}
    assert ids_lejos != ids_cerca


def test_monotonias_de_riesgo_inclinacion_bateria_y_temperatura():
    fc = FuzzyController()
    vel_riesgo = [fc.inferir(distancia=10, bateria=80, inclinacion=5, temperatura=20, riesgo=r, incertidumbre=.2)["salidas"]["velocidad"] for r in (.05, .45, .9)]
    assert vel_riesgo[0] > vel_riesgo[1] > vel_riesgo[2]
    vel_inclinacion = [fc.inferir(distancia=10, bateria=80, inclinacion=i, temperatura=20, riesgo=.1, incertidumbre=.2)["salidas"]["velocidad"] for i in (0, 17, 40)]
    assert vel_inclinacion[0] > vel_inclinacion[1] > vel_inclinacion[2]
    retorno = [fc.inferir(distancia=10, bateria=b, inclinacion=5, temperatura=20, riesgo=.1, incertidumbre=.2)["salidas"]["retorno"] for b in (90, 55, 20)]
    assert retorno[0] < retorno[1] < retorno[2]
    caliente = fc.inferir(distancia=10, bateria=80, inclinacion=5, temperatura=90, riesgo=.1, incertidumbre=.2)
    assert caliente["salidas"]["cautela"] > .6


def test_reglas_identificadas_justificadas_y_ejemplos_documentados():
    assert len(REGLAS) >= 16
    assert len({r.id for r in REGLAS}) == len(REGLAS)
    assert {r.id for r in REGLAS} == {f"R{i}" for i in range(1, len(REGLAS) + 1)}
    assert all(r.descripcion.strip() and r.consecuentes for r in REGLAS)
    texto = "\n".join(FuzzyController().describir_regla(r.id) for r in REGLAS)
    for fragmento in ("riesgo alto", "distancia cerca", "batería crítica", "inclinación fuerte", "temperatura caliente", "incertidumbre alta"):
        assert fragmento in texto
    justificaciones = "\\n".join(regla.descripcion for regla in REGLAS)
    assert "barranco cercano" in justificaciones
    assert "velocidad parar" in texto
    assert "retorno alta" in texto
    assert "velocidad rápida" in texto


def test_barrido_devuelve_un_resultado_por_valor():
    valores = [1, 5, 10, 15]
    resultados = FuzzyController().barrido("distancia", valores, bateria=80, inclinacion=5, temperatura=20, riesgo=.2, incertidumbre=.2)
    assert len(resultados) == len(valores)
    assert all(set(resultado["salidas"]) == set(SALIDAS) for resultado in resultados)


def test_describir_regla_rechaza_identificador_desconocido():
    with pytest.raises(KeyError):
        FuzzyController().describir_regla("R999")
