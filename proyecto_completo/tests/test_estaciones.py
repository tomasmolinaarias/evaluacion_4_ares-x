"""Contratos de las estaciones del año (supuestos de simulación)."""
import numpy as np
import pytest

from ares_x.config import ConfigError, MissionConfig, resolver_estacion, validar_config
from ares_x.world import World


def _traza(cfg, pasos=30):
    mundo = World.generar(cfg)
    resultado = []
    for _ in range(pasos):
        resultado.append((mundo.es_noche, mundo.temperatura_ambiente_c()))
        mundo.avanzar_reloj()
    return resultado


def test_neutra_preserva_traza_de_configuracion_sin_campo_estacion():
    actual = MissionConfig(semilla=41)
    anterior = MissionConfig(semilla=41)
    del anterior.estacion
    assert _traza(actual) == _traza(anterior)


def test_invierno_marciano_tiene_noches_mas_largas_y_menor_temperatura():
    verano = World.generar(MissionConfig(planeta="Marte", estacion="verano"))
    invierno = World.generar(MissionConfig(planeta="Marte", estacion="invierno"))
    assert invierno.pasos_noche_efectivos > verano.pasos_noche_efectivos
    assert invierno.temperatura_ambiente_c() < verano.temperatura_ambiente_c()


def test_mercurio_casi_no_cambia_entre_estaciones():
    verano = World.generar(MissionConfig(planeta="Mercurio", estacion="verano"))
    invierno = World.generar(MissionConfig(planeta="Mercurio", estacion="invierno"))
    assert verano.pasos_dia_efectivos == invierno.pasos_dia_efectivos
    assert abs(verano.temperatura_ambiente_c() - invierno.temperatura_ambiente_c()) < 1


def test_estacion_invalida_es_rechazada_con_config_error():
    with pytest.raises(ConfigError, match="estacion"):
        validar_config(MissionConfig(estacion="monzón"))


def test_auto_es_determinista_para_una_semilla():
    assert resolver_estacion("auto", 983) == resolver_estacion("auto", 983)
    assert resolver_estacion("auto", 983) in {"verano", "otono", "invierno", "primavera"}


def test_tormentas_mas_frecuentes_en_verano_marciano_en_20_semillas():
    total_verano = total_neutra = 0
    for semilla in range(20):
        verano = World.generar(MissionConfig(planeta="Marte", estacion="verano", semilla=semilla))
        neutra = World.generar(MissionConfig(planeta="Marte", estacion="neutra", semilla=semilla))
        rng_verano = np.random.default_rng(semilla + 1000)
        rng_neutra = np.random.default_rng(semilla + 1000)
        total_verano += sum(verano.tormenta_espontanea(rng_verano) for _ in range(100))
        total_neutra += sum(neutra.tormenta_espontanea(rng_neutra) for _ in range(100))
    assert total_verano > total_neutra
