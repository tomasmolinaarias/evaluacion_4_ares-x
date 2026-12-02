"""Contratos del aprendizaje en línea, aislado por misión."""
import copy

import numpy as np

from ares_x import Mission, MissionConfig
from ares_x.perception import obtener_percepcion


def _pesos(percepcion):
    mlp = percepcion.modelo.named_steps["mlp"]
    return [a.copy() for a in mlp.coefs_ + mlp.intercepts_]


def _traza(mision):
    return [{k: v for k, v in registro.items() if k != "t_decision_ms"}
            for registro in mision.log.registros]


def test_aprendizaje_desactivado_preserva_traza_legacy():
    cfg_actual = MissionConfig(semilla=7, n_objetivos=0, aprendizaje_en_linea=False)
    cfg_legacy = copy.deepcopy(cfg_actual)
    del cfg_legacy.aprendizaje_en_linea
    a, b = Mission(cfg_actual), Mission(cfg_legacy)
    a.ejecutar(40)
    b.ejecutar(40)
    assert _traza(a) == _traza(b)
    assert a.aprendizaje == {"activo": False, "actualizaciones": [], "buffer": 0}


def test_aprendizaje_copia_red_compartida():
    compartida = obtener_percepcion(0)
    antes = _pesos(compartida)
    m = Mission(MissionConfig(semilla=7, aprendizaje_en_linea=True), percepcion=compartida)
    assert m.percepcion is not compartida
    m.ejecutar(60)
    assert all(np.array_equal(x, y) for x, y in zip(antes, _pesos(compartida)))


def test_aprendizaje_determinista_y_sin_confirmaciones():
    cfg = MissionConfig(semilla=7, n_objetivos=0, aprendizaje_en_linea=True)
    a, b = Mission(copy.deepcopy(cfg)), Mission(copy.deepcopy(cfg))
    a.ejecutar(20)
    b.ejecutar(20)
    assert a.aprendizaje == b.aprendizaje
    assert a.aprendizaje["buffer"] == 0
    assert not a.aprendizaje["actualizaciones"]


def test_curva_experiencia_no_empeora_en_promedio():
    scores = []
    for semilla in range(5):
        m = Mission(MissionConfig(semilla=semilla, escenario="accidentado", aprendizaje_en_linea=True))
        m.ejecutar(100)
        scores.extend(u["exactitud_despues"] - u["exactitud_antes"] for u in m.aprendizaje["actualizaciones"])
    assert scores
    assert np.mean(scores) >= 0
