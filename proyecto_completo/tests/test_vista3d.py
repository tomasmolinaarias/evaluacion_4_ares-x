"""Vista 3D: serialización JSON del mundo/estado y órdenes enviadas desde la escena."""
import json

from ares_x import MissionConfig
from ares_x.dashboard import Dashboard
from ares_x.supervisor import Mission
from ares_x.vista3d import Vista3D, serializar_estado, serializar_mundo


def test_mundo_y_estado_serializables(rna):
    m = Mission(MissionConfig(semilla=7))
    m.paso()
    mundo, estado = serializar_mundo(m), serializar_estado(m, m.log.registros[-1])
    json.dumps(mundo, allow_nan=False)
    json.dumps(estado, allow_nan=False)
    assert len(mundo["elevacion"]) == len(mundo["clases"]) == m.world.n ** 2
    assert estado["pos"] == list(m.pos) and len(estado["observada"]) == m.world.n ** 2
    assert estado["rna"]["probs"] and estado["difuso"]["salidas"]["velocidad"] is not None


def test_mundo_se_reenvia_solo_si_cambia_el_terreno(rna):
    m = Mission(MissionConfig(semilla=7))
    v = Vista3D()
    v.actualizar(m)
    version = v.mundo["version"]
    m.paso()
    v.actualizar(m)
    assert v.mundo["version"] == version
    m.inyectar_evento("meteorito")
    m.paso()
    v.actualizar(m)
    assert v.mundo["version"] != version and v.estado["impacto"] is not None


def test_cambio_de_planeta_reenvia_mundo(rna):
    v = Vista3D()
    v.actualizar(Mission(MissionConfig(semilla=7)))
    v.actualizar(Mission(MissionConfig(semilla=7, planeta="Júpiter", modo="sonda")))
    assert v.mundo["planeta"] == "Júpiter" and v.mundo["modo"] == "sonda"


def test_ordenes_desde_la_escena_3d(rna):
    d = Dashboard()
    d.pasos_max.value = 60
    d.inicializar()
    d._mensaje_3d({"tipo": "paso"})
    assert d.mision.paso_k == 1
    d._mensaje_3d({"tipo": "evento", "nombre": "sismo"})
    assert "sismo" in d.mision.cola_eventos
    d._mensaje_3d({"tipo": "play"})
    assert d.play.playing and d.vista3d.reproduciendo
    d._mensaje_3d({"tipo": "pausa"})
    assert not d.play.playing
    d._mensaje_3d({"tipo": "reiniciar"})
    assert d.mision.paso_k == 0


def test_paquete_esm_unico_y_sin_exports_intermedios():
    from ares_x.vista3d import construir_esm
    esm = construir_esm()
    assert esm.count("export default") == 1 and esm.rstrip().endswith("export default { render };")
    assert "function __modEntorno(THREE)" in esm and "function __modRover(THREE)" in esm
    assert "crearNave" in esm and "iniciarViaje" in esm   # nave y cinemática de viaje entre cuerpos


def test_paleta_lista_de_cinco_y_ficha(rna):
    for planeta, modo in (("Europa", "rover"), ("Ío", "rover"), ("Neptuno", "sonda")):
        m = Mission(MissionConfig(semilla=3, planeta=planeta, modo=modo, tam_mapa=60))
        mu = serializar_mundo(m)
        assert isinstance(mu["paleta"]["terreno"], list) and len(mu["paleta"]["terreno"]) == 5
        assert mu["ficha"] and mu["ficha"]["resumen"]
        json.dumps(mu, allow_nan=False)


def test_erupcion_y_geiser_llegan_a_la_vista(rna):
    m = Mission(MissionConfig(semilla=3, planeta="Ío"))
    m.paso()
    m.inyectar_evento("erupcion_volcanica")
    r = m.paso()
    assert serializar_estado(m, r)["erupcion"] is not None
    m = Mission(MissionConfig(semilla=3, planeta="Encélado"))
    m.paso()
    m.inyectar_evento("geiser")
    r = m.paso()
    assert serializar_estado(m, r)["geiser"] is not None


def test_paquete_incluye_cada_modulo_visual_una_sola_vez():
    """Cada módulo de la escena queda envuelto en su fábrica exactamente una vez (sin choques de nombres)."""
    import re
    from ares_x.vista3d import construir_esm
    esm = construir_esm()
    for fabrica in ("__modBase", "__modHolo", "__modCine", "__modIntro", "__modFinal", "__modLogros"):
        assert len(re.findall(rf"^function {fabrica}\(", esm, re.M)) == 1, fabrica


def test_fase_del_dia_recorre_el_ciclo_y_coincide_con_la_noche():
    m = Mission(MissionConfig(planeta="Marte", semilla=7), percepcion=None, variante="sin_rna")
    vistas = []
    for _ in range(m.p.pasos_dia + m.p.pasos_noche):
        m.paso()
        if m.terminada:
            break
        e = serializar_estado(m, m.log.registros[-1])
        vistas.append((e["fase_dia"], e["es_noche"]))
    assert all(0 <= f < 1 for f, _ in vistas)
    assert all((f >= 0.667) == noche for f, noche in vistas)   # el arco del sol coincide con el día/noche real


def test_gigante_en_sonda_sin_ciclo_de_dia():
    m = Mission(MissionConfig(planeta="Júpiter", modo="sonda", semilla=7), percepcion=None, variante="sin_rna")
    m.paso()
    assert serializar_estado(m, m.log.registros[-1])["fase_dia"] is None


def test_resumen_final_solo_al_terminar_y_coherente_con_la_mision(rna):
    m = Mission(MissionConfig(semilla=7))
    m.paso()
    assert serializar_estado(m, m.log.registros[-1])["resumen"] is None
    while not m.terminada:
        m.paso()
    r = serializar_estado(m, m.log.registros[-1])["resumen"]
    json.dumps(r, allow_nan=False)
    real = m.resumen()
    assert r["estado"] == m.estado and r["violaciones"] == real["violaciones_seguridad"]
    assert r["objetivos_muestreados"] == real["objetivos_muestreados"] and 0 <= r["frac_ciencia"] <= 1
