"""Eventos que solo existen en ciertos cuerpos o modos: aviso inmediato y «ir y lanzar»."""
import pytest

from ares_x.app import EVENTOS_APP, AppAresX, destino_evento, evento_aplicable, opciones


@pytest.fixture
def app(rna, tmp_path):
    a = AppAresX(carpeta_exportacion=str(tmp_path))
    a.atender(dict(tipo="configurar", config=dict(pasos_max=12, tam_mapa=12, n_objetivos=3)))
    a.atender(dict(tipo="inicializar"))
    yield a
    a.vista.close()


@pytest.mark.parametrize("evento", ["rafaga_viento", "corrosion_acida", "erupcion_volcanica", "geiser"])
def test_destino_propuesto_acepta_el_evento_en_el_mundo(app, evento):
    """El destino sugerido debe ser uno donde World.aplicar_evento lo acepte de verdad."""
    planeta, modo = destino_evento(evento, "Marte", "rover")
    assert evento_aplicable(evento, planeta, modo) and not evento_aplicable(evento, "Marte", "rover")
    app.atender(dict(tipo="configurar", config=dict(planeta=planeta, modo=modo), seq=1))
    app.atender(dict(tipo="ir_evento", nombre=evento))
    assert app.mision.cfg.planeta == planeta and app.mision.cfg.modo == modo
    aplicado = [e for e in app.mision.world.historial_eventos if e["evento"] == evento]
    assert aplicado and aplicado[-1]["aceptado"], aplicado
    assert app.vista.aviso["nivel"] == "info" and planeta in app.vista.aviso["texto"]


def test_evento_fuera_de_lugar_no_se_encola_y_propone_viaje(app):
    app.atender(dict(tipo="evento", nombre="rafaga_viento"))
    assert "rafaga_viento" not in app.mision.cola_eventos
    a = app.vista.aviso
    assert a["sugerencia"] == "ir_evento" and a["evento"] == "rafaga_viento"
    assert a["modo"] == "sonda" and evento_aplicable("rafaga_viento", a["planeta"], a["modo"])


def test_eventos_generales_siguen_encolandose(app):
    app.atender(dict(tipo="evento", nombre="tormenta_polvo"))
    assert "tormenta_polvo" in app.mision.cola_eventos and app.vista.aviso.get("sugerencia") is None


def test_opciones_marcan_solo_los_eventos_restringidos():
    requiere = {e["id"]: e["requiere"] for e in opciones()["eventos"]}
    assert set(requiere) == {i for i, _ in EVENTOS_APP}
    # la interfaz solo muestra Marte, Luna y Júpiter: quedan fuera los eventos de volcanes, géiseres y Venus
    assert {i for i, t in requiere.items() if t} == {"rafaga_viento"}
