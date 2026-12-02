"""Cobertura de perfiles, apariencia y eventos del catálogo planetario."""
import re

import numpy as np
import pytest

from ares_x import MissionConfig, PLANETAS, SimParams, compatibilidad
from ares_x.apariencia import APARIENCIA
from ares_x.config import PlanetProfile
from ares_x.supervisor import Mission as MissionSupervisor
from ares_x.vista3d import serializar_mundo
from ares_x.world import World

NUEVOS = ("Ío", "Europa", "Ganímedes", "Calisto", "Encélado", "Tritón", "Plutón", "Ceres")
RASGOS = {"crateres", "rocas", "dunas", "polvo", "hielo", "grietas_hielo", "volcanes", "azufre",
          "geiseres", "lagos", "neblina", "bandas_nubes", "tormentas_nubes"}


@pytest.mark.parametrize("nombre", NUEVOS)
def test_cuerpos_nuevos_tienen_perfil_visual_y_rover(nombre):
    perfil = PLANETAS[nombre]
    assert perfil.superficie_solida
    assert perfil.categoria in {"luna", "planeta_enano"}
    assert compatibilidad(nombre, "rover")["viable"]
    visual = APARIENCIA[nombre]
    assert set(visual["terreno"]) == {"seguro", "rugoso", "blando", "peligroso", "precipicio"}
    assert all(re.fullmatch(r"#[0-9a-fA-F]{6}", color) for color in visual["terreno"].values())
    assert re.fullmatch(r"#[0-9a-fA-F]{6}", visual["cielo"])
    assert re.fullmatch(r"#[0-9a-fA-F]{6}", visual["noche"])
    assert 0 <= visual["niebla"] <= 0.05 and visual["sol_tam"] > 0
    assert visual["rasgos"] and set(visual["rasgos"]) <= RASGOS
    objeto = visual["objeto_cielo"]
    assert objeto is None or (re.fullmatch(r"#[0-9a-fA-F]{6}", objeto["color"]) and objeto["tam_grados"] > 0)


@pytest.mark.parametrize("nombre", APARIENCIA)
def test_todos_los_cuerpos_tienen_apariencia_valida(nombre):
    visual = APARIENCIA[nombre]
    assert nombre in PLANETAS
    assert set(visual["terreno"]) == {"seguro", "rugoso", "blando", "peligroso", "precipicio"}
    colores = [*visual["terreno"].values(), visual["cielo"], visual["noche"]]
    assert all(re.fullmatch(r"#[0-9a-fA-F]{6}", color) for color in colores)
    assert 0 <= visual["niebla"] <= 0.05 and visual["sol_tam"] > 0
    assert set(visual["rasgos"]) <= RASGOS


def test_catalogo_completo_tiene_apariencia_y_paletas():
    assert len(PLANETAS) == len(APARIENCIA) == 18
    assert all(isinstance(perfil, PlanetProfile) for perfil in PLANETAS.values())
    for visual in APARIENCIA.values():
        objeto = visual["objeto_cielo"]
        assert objeto is None or {"nombre", "color", "tam_grados", "bandas", "anillos"} <= objeto.keys()


@pytest.mark.parametrize("nombre", NUEVOS)
def test_mision_corta_no_excepciona_y_bateria_no_es_negativa(nombre):
    cfg = MissionConfig(planeta=nombre, semilla=3, params=SimParams(pasos_max=40))
    mision = MissionSupervisor(cfg, variante="sin_rna")
    while not mision.terminada and mision.paso_k < cfg.params.pasos_max:
        mision.paso()
        assert mision.bateria_wh >= 0


def test_gigantes_sin_superficie_siguen_rechazando_rover():
    for nombre in ("Júpiter", "Saturno", "Urano", "Neptuno"):
        assert not compatibilidad(nombre, "rover")["viable"]


def test_eventos_especificos_por_rasgo():
    io = World.generar(MissionConfig(planeta="Ío", semilla=3))
    rng = np.random.default_rng(3)
    io_rec = io.aplicar_evento("erupcion_volcanica", rng, (8, 8))
    assert io_rec["aceptado"] and io_rec["grave"] and re.search(r"\(\d+, \d+\)", io_rec["efecto"])
    num_cells = int(re.search(r": (\d+) celdas peligrosas", io_rec["efecto"]).group(1))
    assert 3 <= num_cells <= 5 and io.tormenta_pasos == 10 and io.vibracion_ms2 < 1
    marte = World.generar(MissionConfig(planeta="Marte", semilla=3))
    assert not marte.aplicar_evento("erupcion_volcanica", np.random.default_rng(3), (8, 8))["aceptado"]
    encelado = World.generar(MissionConfig(planeta="Encélado", semilla=3))
    geiser = encelado.aplicar_evento("geiser", np.random.default_rng(3), (8, 8))
    assert geiser["aceptado"] and not geiser["grave"] and re.search(r"\(\d+, \d+\)", geiser["efecto"])
    assert encelado.visibilidad == 0.4 and encelado.tormenta_pasos == 5
    luna = World.generar(MissionConfig(planeta="Luna", semilla=3))
    assert not luna.aplicar_evento("geiser", np.random.default_rng(3), (8, 8))["aceptado"]


def test_serializar_mundo_incluye_apariencia():
    m = MissionSupervisor(MissionConfig(planeta="Tritón", semilla=3), variante="sin_rna")
    apariencia = serializar_mundo(m)["apariencia"]
    assert set(apariencia) == {"niebla", "sol_tam", "objeto_cielo", "rasgos"}
