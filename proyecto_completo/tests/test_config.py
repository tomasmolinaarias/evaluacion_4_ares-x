"""RF-01 / CA-07: compatibilidad planeta-modo y configuraciones inválidas (incluye NaN de sliders)."""
import math

import pytest

from ares_x import ConfigError, Mission, MissionConfig, PLANETAS, SimParams, compatibilidad, validar_config

GIGANTES = ["Júpiter", "Saturno", "Urano", "Neptuno"]


@pytest.mark.parametrize("planeta", GIGANTES)
def test_rover_de_ruedas_rechazado_en_gigantes(planeta):
    c = compatibilidad(planeta, "rover")
    assert not c["viable"] and c["sugerencia"] == "sonda"
    assert "superficie sólida" in c["mensaje"]
    with pytest.raises(ConfigError, match="sonda"):
        validar_config(MissionConfig(planeta=planeta, modo="rover"))


@pytest.mark.parametrize("planeta", GIGANTES)
def test_modo_sonda_aceptado_en_gigantes(planeta):
    assert compatibilidad(planeta, "sonda")["viable"]
    validar_config(MissionConfig(planeta=planeta, modo="sonda"))


@pytest.mark.parametrize("planeta", ["Mercurio", "Venus", "Tierra", "Marte"])
def test_rover_viable_en_planetas_rocosos(planeta):
    assert PLANETAS[planeta].superficie_solida and compatibilidad(planeta, "rover")["viable"]


@pytest.mark.parametrize("cambio", [
    dict(semilla=-1), dict(semilla=1.5), dict(semilla=True), dict(tam_mapa=5), dict(tam_mapa=200),
    dict(n_objetivos=-1), dict(n_objetivos=50), dict(n_refugios=9), dict(escenario="volcan"), dict(planeta="Planeta X"),
    dict(modo="tanque"), dict(bateria_inicial_pct=math.nan), dict(bateria_inicial_pct=150), dict(bateria_inicial_pct=-5),
    dict(pesos_ag={"riesgo": math.nan}),
    dict(params=SimParams(bateria_wh=0)), dict(params=SimParams(bateria_wh=math.nan)),
    dict(params=SimParams(critica_frac=0.3, reserva_frac=0.2)), dict(params=SimParams(pasos_max=0)),
    dict(params=SimParams(potencia_base_w=-1)), dict(params=SimParams(umbral_veto_precipicio=1.5)),
    dict(params=SimParams(t_espera_s=math.inf)),
])
def test_configuraciones_invalidas_rechazadas_con_mensaje(cambio):
    with pytest.raises(ConfigError) as e:
        validar_config(MissionConfig(**cambio))
    assert len(str(e.value)) > 10
    with pytest.raises(ConfigError):
        Mission(MissionConfig(**cambio))


def test_variante_invalida():
    with pytest.raises(ValueError):
        Mission(MissionConfig(), variante="magia")


def test_oxigeno_ambiental_no_es_respirable():
    nota = PLANETAS["Marte"].nota_o2()
    assert "NO es oxígeno respirable" in nota and "AMBIENTAL" in nota
