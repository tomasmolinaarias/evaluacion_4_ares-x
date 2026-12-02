"""El operador puede marcar un destino científico; el rover lo suma al plan y replanifica."""
import numpy as np

from ares_x.config import MissionConfig
from ares_x.supervisor import Mission
from ares_x.world import PRECIPICIO, PELIGROSO


def _libre(m):
    w = m.world
    for y in range(w.n):
        for x in range(w.n):
            if w.clases[y, x] not in (PRECIPICIO, PELIGROSO) and (y, x) != m.pos and (y, x) not in w.refugios \
                    and all(o.pos != (y, x) for o in w.objetivos):
                return (y, x)


def test_objetivo_manual_se_agrega_y_fuerza_replan(rna):
    m = Mission(MissionConfig(semilla=7), percepcion=rna)
    n0 = len(m.world.objetivos)
    pos = _libre(m)
    rec = m.agregar_objetivo(pos)
    assert rec["aceptado"] and len(m.world.objetivos) == n0 + 1
    assert m.world.objetivos[-1].tipo == "operador" and m.replan
    m.paso()
    assert any(o.pos == pos for o in m.world.objetivos)


def test_objetivo_manual_rechaza_celdas_invalidas(rna):
    m = Mission(MissionConfig(semilla=7), percepcion=rna)
    n0 = len(m.world.objetivos)
    assert not m.agregar_objetivo((-1, 3))["aceptado"]
    assert not m.agregar_objetivo(m.pos)["aceptado"]
    assert not m.agregar_objetivo(m.world.objetivos[0].pos)["aceptado"]
    assert len(m.world.objetivos) == n0
