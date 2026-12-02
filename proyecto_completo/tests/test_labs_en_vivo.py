"""«Seguir la misión en vivo»: los laboratorios alimentados con la lectura del paso reproducen la decisión del rover."""
import pytest

from ares_x.app import AppAresX


@pytest.fixture
def app(rna, tmp_path):
    a = AppAresX(carpeta_exportacion=str(tmp_path))
    a.atender(dict(tipo="configurar", config=dict(pasos_max=20, tam_mapa=12, n_objetivos=3)))
    a.atender(dict(tipo="inicializar"))
    for _ in range(4):
        a.atender(dict(tipo="paso"))
    yield a
    a.vista.close()


def test_lab_rna_con_la_lectura_del_paso_da_las_probabilidades_del_rover(app):
    s = app.vista.estado
    e = s["rna"]["entrada"]
    lab = app.lab_rna(rasgos=[0 if v is None else v for v in e[:7]],
                      camara=all(v is not None for v in e[:5]), lidar=e[5] is not None)
    assert list(lab["probs"].values()) == pytest.approx(s["rna"]["probs"], abs=1e-3)


def test_lab_difuso_con_las_entradas_del_paso_da_la_salida_del_rover(app):
    s = app.vista.estado
    lab = app.lab_difuso(entradas=s["difuso"]["entradas"])
    for k, v in s["difuso"]["salidas"].items():
        assert lab["salidas"][k] == pytest.approx(v, abs=5e-3)


def test_lab_ag_identifica_el_plan_vigente(app):
    lab = app.lab_ag()
    assert lab["disponible"] and lab["plan_id"] == app.vista.estado["plan"]["id"]
    assert lab["paso_plan"] is not None and lab["paso_plan"] <= app.vista.estado["paso"]
