"""Contrato navegador/Python y paquete de la aplicación de una sola pantalla."""
import json
import re

import pytest

from ares_x.app import AppAresX
from ares_x.vista3d import construir_esm


@pytest.fixture
def app(rna, tmp_path):
    a = AppAresX(carpeta_exportacion=str(tmp_path))
    a.atender(dict(tipo="configurar", config=dict(pasos_max=12, tam_mapa=12, n_objetivos=3)))
    yield a
    a.vista.close()


def test_configuracion_y_protocolo(app):
    assert app.vista.modo_app and len(app.vista.catalogo) == 3
    app.atender(dict(tipo="configurar", config=dict(planeta="Europa", robot="rover")))
    assert app.vista.config["planeta"] == "Europa" and app.vista.robot == "rover"
    app.atender(dict(tipo="inicializar"))
    assert app.vista.mundo["planeta"] == "Europa" and app.vista.estado["paso"] == 0
    app.atender(dict(tipo="paso"))
    assert app.vista.estado["paso"] == 1
    app.atender(dict(tipo="evento", nombre="sismo"))
    assert "sismo" in app.mision.cola_eventos
    # Busca una celda editable, no una base, un refugio ni un objetivo.
    reservadas = {tuple(app.mision.pos), *map(tuple, app.mision.world.refugios),
                  *(tuple(o.pos) for o in app.mision.world.objetivos)}
    rc = next((r, c) for r in range(12) for c in range(12) if (r, c) not in reservadas)
    app.atender(dict(tipo="barranco", r=rc[0], c=rc[1]))
    assert app.vista.aviso["nivel"] == "info"
    assert app.vista.mundo["clases"][rc[0] * 12 + rc[1]] == 4
    for orden in ("retornar", "pausar", "reanudar"):
        app.atender(dict(tipo="comando", orden=orden))
        assert app.vista.aviso["nivel"] == "info"
    json.dumps(dict(mundo=app.vista.mundo, estado=app.vista.estado), allow_nan=False)


def test_diseno_ares_original_es_el_predeterminado_y_se_incluye_en_la_escena(app):
    assert app.config["robot"] == "ares"
    assert app.vista.robot == "ares"
    esm = construir_esm()
    assert "crearRoverAres" in esm and "ARES-X ESCARABAJO-6" in esm
    assert "No es un punto de destino" in esm


@pytest.mark.parametrize("consulta", ["lab_rna", "lab_difuso", "lab_ag", "comparar", "exportar", "reejecutar"])
def test_consultas_json_finito(app, monkeypatch, consulta):
    app.inicializar()
    app.paso()
    respuestas = []
    monkeypatch.setattr(app.vista, "send", respuestas.append)
    app.atender(dict(tipo="consulta", consulta=consulta, id="prueba-" + consulta, datos={}))
    assert len(respuestas) == 1
    r = respuestas[0]
    assert r["tipo"] == "resultado" and r["id"] == "prueba-" + consulta
    assert r["consulta"] == consulta and "error" not in r, r
    assert r["datos"]
    json.dumps(r, allow_nan=False)


def test_jupiter_ofrece_sonda(app):
    app.atender(dict(tipo="configurar", config=dict(planeta="Júpiter", modo="rover")))
    app.atender(dict(tipo="inicializar"))
    assert app.vista.aviso["nivel"] == "error" and app.vista.aviso["sugerencia"] == "sonda"
    app.atender(dict(tipo="configurar", config=dict(modo="sonda")))
    app.atender(dict(tipo="inicializar"))
    assert app.vista.mundo["modo"] == "sonda"


def test_esm_cuatro_fabricas_y_export_unico():
    esm = construir_esm()
    for nombre in ("Entorno", "Rover", "UI", "Escena"):
        assert re.search(r"function __mod" + nombre + r"\(THREE\)", esm)
    assert esm.count("export default") == 1
    assert "crearInterfaz" in esm and "crearRoverOruga" in esm


def test_notebook_incluye_todos_los_archivos_del_paquete():
    import importlib.util, pathlib
    import pytest
    origen = pathlib.Path(__file__).parents[1] / "build_notebook.py"
    if not origen.exists():   # dentro del notebook/Colab no existe el generador: la prueba es solo del repositorio
        pytest.skip("build_notebook.py no está disponible en este entorno")
    spec = importlib.util.spec_from_file_location("bn", origen)
    src = pathlib.Path(spec.origin).read_text(encoding="utf-8")
    ns = {"__file__": spec.origin}
    exec(src.split("def md(")[0], ns)
    incluidos = {f"ares_x/{m}.py" for m in ns["MODULOS"]} | set(ns["RECURSOS"])
    paquete = {f"ares_x/{p.name}" for p in (pathlib.Path(spec.origin).parent / "ares_x").iterdir()
               if p.suffix in (".py", ".js", ".css", ".json")}
    assert paquete <= incluidos, paquete - incluidos


def test_eco_de_configuracion_lleva_secuencia():
    from ares_x.app import AppAresX
    a = AppAresX()
    a.atender({"tipo": "configurar", "config": {"planeta": "Europa"}, "seq": 4})
    assert a.vista.config["_seq"] == 4 and a.config["planeta"] == "Europa" and "_seq" not in a.config


def test_contacto_ficticio_desactivado_ofrece_activarlo_y_luego_se_acepta(rna):
    from ares_x.app import AppAresX
    a = AppAresX()
    a.inicializar()
    a.atender({"tipo": "evento", "nombre": "contacto_ficticio"})
    assert a.vista.aviso["sugerencia"] == "ficcion" and not a.mision.cola_eventos
    a.atender({"tipo": "configurar", "config": {"ficcion_alienigena": True}, "seq": 1})
    a.atender({"tipo": "evento", "nombre": "contacto_ficticio"})
    reg = a.paso()
    ev = [e for e in reg["eventos"] if e["evento"] == "contacto_ficticio"][0]
    assert ev["aceptado"] and ev["etiqueta"] == "FICCIÓN" and a.mision.world.obstaculos_dinamicos


def test_ataque_ovni_requiere_ficcion_y_lanza_contacto_y_meteorito(rna):
    from ares_x.app import AppAresX
    a = AppAresX()
    a.inicializar()
    a.atender({"tipo": "evento", "nombre": "ataque_ovni"})
    assert a.vista.aviso["sugerencia"] == "ficcion" and a.vista.aviso["evento"] == "ataque_ovni" and not a.mision.cola_eventos
    a.atender({"tipo": "configurar", "config": {"ficcion_alienigena": True}, "seq": 1})
    a.atender({"tipo": "evento", "nombre": "ataque_ovni"})
    reg = a.paso()
    nombres = {e["evento"] for e in reg["eventos"] if e["aceptado"]}
    assert {"contacto_ficticio", "meteorito"} <= nombres
    assert a.mision.world.obstaculos_dinamicos
