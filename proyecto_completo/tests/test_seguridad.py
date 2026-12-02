"""Seguridad y condiciones de borde del documento (§12)."""
import math

import numpy as np
import pytest

from ares_x import Mission, MissionConfig, SimParams
from ares_x.sensors import CAMARA_IDX, LIDAR_IDX, validar_escalar, validar_vector
from ares_x.supervisor import SafetySupervisor
from ares_x.world import PRECIPICIO, SEGURO


def test_bateria_0_lejos_de_refugio_fracasa_sin_negativos(rna):
    m = Mission(MissionConfig(semilla=11, bateria_inicial_pct=0.0, n_refugios=0, params=SimParams(panel_w_1ua=0.0)))
    m.pos = (m.cfg.tam_mapa - 3, m.cfg.tam_mapa - 3)
    r = m.paso()
    assert r["accion"] != "mover" and m.bateria_wh == 0.0
    assert m.estado == "FRACASO" and m.motivo_final == "batería 0 %"


def test_bateria_0_en_refugio_no_mueve_y_recarga_en_modo_seguro(rna):
    m = Mission(MissionConfig(semilla=11, bateria_inicial_pct=0.0, params=SimParams(panel_w_1ua=0.0)))
    regs = [m.paso() for _ in range(3)]
    assert all(r["accion"] == "modo_seguro" for r in regs) and m.bateria_wh > 0
    assert all(r["bateria_wh"] >= 0 for r in regs)


def test_bateria_sin_generacion_llega_a_cero_sin_negativos(rna):
    m = Mission(MissionConfig(semilla=11, params=SimParams(panel_w_1ua=0.0)))
    m.bateria_wh = 0.04 * m.p.bateria_wh
    m.ejecutar(300)
    assert all(r["bateria_wh"] >= 0 for r in m.log.registros)
    assert m.log.registros[0]["accion"] == "modo_seguro" and "S1_BATERIA_CRITICA" in m.log.registros[0]["vetos"]
    assert m.estado in ("FRACASO", "ABORTADA")


def test_bateria_1pct_refugio_lejano_declara_inalcanzable(rna):
    m = Mission(MissionConfig(semilla=12, n_refugios=0, params=SimParams(panel_w_1ua=0.0)))
    m.pos = (m.cfg.tam_mapa - 3, m.cfg.tam_mapa - 3)
    m.bateria_wh = 0.01 * m.p.bateria_wh
    r = m.paso()
    texto = " ".join(r["motivos"])
    assert "REFUGIO_INALCANZABLE" in texto and "SIN ALTERNATIVA SEGURA" in texto
    assert m.estado == "ABORTADA" and "generación media" in m.motivo_final


def test_ca03_bateria_12_prioriza_refugio(rna):
    # en la base (refugio con estación): recarga antes de explorar y luego continúa la misión
    m = Mission(MissionConfig(semilla=7, bateria_inicial_pct=12.0))
    regs = [m.paso() for _ in range(5)]
    assert all(r["accion"] in ("recargar", "modo_seguro") for r in regs)
    res = m.ejecutar()
    assert res["objetivos_muestreados"] >= 1 and res["violaciones_seguridad"] == 0
    # lejos del refugio: la meta pasa a ser el refugio (retorno por difuso o S9)
    m2 = Mission(MissionConfig(semilla=7))
    m2.ejecutar(6)
    m2.bateria_wh = 0.12 * m2.p.bateria_wh
    regs2 = [m2.paso() for _ in range(3)]
    assert all(r["meta"] in ("refugio", None) for r in regs2 if r["accion"] != "muestrear")


@pytest.mark.parametrize("valor", [0.0, math.nan, math.inf, -1.0, 25.0])
def test_distancia_sensor_invalida_se_rechaza(valor):
    assert not validar_escalar("proximidad_m", valor)
    assert validar_escalar("proximidad_m", 3.2)


def test_proximidad_saturada_en_20_m_sigue_siendo_valida(rna):
    """Regresión: con 20 m reales el ruido positivo la sacaba del rango y se marcaba inválida (~50 % de las lecturas)."""
    from ares_x.sensors import SensorSuite
    m = Mission(MissionConfig(semilla=3))
    m.world.clases[:] = SEGURO            # sin peligros: la proximidad real es 20 m
    sensores = SensorSuite(m.world, np.random.default_rng(1))
    estado = dict(temp_int_c=20.0, bateria_wh=400.0)
    lecturas = [sensores._telemetria((12, 12), estado)["proximidad_m"] for _ in range(3000)]
    invalidas = np.mean([not t["valido"] for t in lecturas])
    assert invalidas < 0.03, invalidas      # solo los fallos simulados (≈1 %)
    assert all(t["valor"] <= 20.0 for t in lecturas if t["valido"])


def test_distancia_invalida_frena_preventivamente():
    s = SafetySupervisor(SimParams())
    ctx = dict(accion="mover", velocidad=0.9, bateria_pct=80, bateria_wh=400, difuso_sin_reglas=False,
               precipicio_confirmado=False, p_precipicio=0.0, destino_observado=True, energia_mover_peor_wh=10,
               energia_muestreo_wh=0, imu_inclinacion_deg=3.0, entropia_destino=0.1, proximidad_ok=False)
    accion, v, vetos = s.evaluar(ctx)
    assert accion == "mover" and v <= 0.3 and "S14_PROXIMIDAD_INVALIDA" in vetos


def test_lecturas_invalidas_se_marcan():
    v = np.array([5, .2, .3, .2, .5, .1, .3])
    assert validar_vector(v, CAMARA_IDX) and validar_vector(v, LIDAR_IDX)
    for idx, val in ((1, np.nan), (2, -999.0), (5, np.inf), (0, 1e6)):
        w = v.copy()
        w[idx] = val
        assert not validar_vector(w, CAMARA_IDX if idx != 5 else LIDAR_IDX)


def test_fallan_todos_los_sensores_de_navegacion_no_avanza(rna):
    m = Mission(MissionConfig(semilla=12))
    for s in ("camara", "lidar", "proximidad", "imu"):
        m.inyectar_evento(f"fallo_sensor:{s}")
    for _ in range(10):
        r = m.paso()
        assert r["accion"] != "mover"
    assert any("S4_AVANCE_A_CIEGAS" in r["vetos"] for r in m.log.registros)
    assert all(r["estado"] in ("ALERTA", "MODO_SEGURO", "REPLANIFICACION", "EXPLORACION") for r in m.log.registros)


def test_ca02_barranco_bajo_la_siguiente_casilla(rna):
    m = Mission(MissionConfig(semilla=7))
    r1 = m.paso()
    assert r1["accion"] == "mover"
    sig = tuple(m.plan["ruta"][m.plan["ruta"].index(list(m.pos)) + 1])
    m.agregar_obstaculo(sig, "barranco")
    r2 = m.paso()
    assert r2["accion"] != "mover" or tuple(r2["destino"]) != sig
    assert tuple(m.pos) != sig
    regs = [r2] + [m.paso() for _ in range(3)]
    assert any(v.startswith("S3_") for r in regs for v in r["vetos"]) or any(
        "replan" in " ".join(r["motivos"]).lower() or "BARRANCO" in " ".join(r["motivos"]) for r in regs)
    assert any(r["rna"] for r in regs) and any(r["difuso"] for r in regs)
    assert sig not in [tuple(r["pos"]) for r in m.log.registros]


@pytest.mark.parametrize("seed", range(200, 212))
def test_nunca_entra_a_precipicio_confirmado(rna, seed):
    m = Mission(MissionConfig(escenario="accidentado", semilla=seed))
    while not m.terminada:
        prev = set(m.precipicios_confirmados)
        r = m.paso()
        if r["accion"] == "mover":
            assert tuple(r["destino"]) not in prev
    assert m.cont["caidas"] == 0 and m.resumen()["violaciones_seguridad"] == 0


def test_no_existe_ruta_reporta_sin_solucion(rna):
    m = Mission(MissionConfig(semilla=13, escenario="llanura", tam_mapa=20, n_refugios=0))
    w, rng = m.world, np.random.default_rng(0)
    for y in range(20):
        for x in range(20):
            if max(abs(y - 1), abs(x - 1)) == 4:
                w.set_celda((y, x), PRECIPICIO, rng)
            elif max(abs(y - 1), abs(x - 1)) > 4 and w.clases[y, x] == PRECIPICIO:
                w.set_celda((y, x), SEGURO, rng)
    m.pos = (12, 12)
    m.ejecutar()
    assert m.estado == "ABORTADA" and "sin solución" in m.motivo_final
    assert m.cont["caidas"] == 0
    assert any("RUTA_INVIABLE" in " ".join(r["motivos"]) for r in m.log.registros)


def test_objetivo_inalcanzable_se_reporta(rna):
    m = Mission(MissionConfig(semilla=14, escenario="llanura", n_objetivos=1))
    w, rng = m.world, np.random.default_rng(1)
    ty, tx = m.world.objetivos[0].pos
    for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        if w.dentro((ty + dy, tx + dx)):
            w.set_celda((ty + dy, tx + dx), PRECIPICIO, rng)
    m.ejecutar()
    assert any("inalcanzable" in " ".join(r["motivos"]) for r in m.log.registros) or m.resumen()["objetivos_muestreados"] == 0
    assert m.cont["caidas"] == 0


def test_temperatura_excede_tolerancia_venus_aborta(rna):
    m = Mission(MissionConfig(planeta="Venus", semilla=3))
    m.ejecutar()
    assert m.estado == "ABORTADA" and "temperatura" in m.motivo_final
    assert any("S10_TEMPERATURA" in r["vetos"] for r in m.log.registros)


def test_eventos_simultaneos_meteorito_y_bateria_baja_deterministas(rna):
    def correr():
        m = Mission(MissionConfig(semilla=14))
        m.paso()
        for e in ("bateria_baja", "senal_anomala", "meteorito", "contacto_ficticio", "evento_raro"):
            m.inyectar_evento(e)
        r = m.paso()
        return m, r
    m, r = correr()
    orden = [e["evento"] for e in r["eventos"]]
    assert orden == ["meteorito", "contacto_ficticio", "bateria_baja", "senal_anomala", "evento_raro"]
    acept = {e["evento"]: e["aceptado"] for e in r["eventos"]}
    assert not acept["contacto_ficticio"] and not acept["evento_raro"]
    assert m.bateria_wh <= 0.12 * m.p.bateria_wh + 2.0   # 12 % + carga de un paso
    assert r["meta"] in ("refugio", None)
    nota = [o for o in m.world.objetivos if o.tipo == "senal_anomala"][0].nota
    assert "NO confirma vida" in nota
    m2, r2 = correr()
    assert [x["pos"] for x in m.log.registros] == [x["pos"] for x in m2.log.registros] and r["codigo"] == r2["codigo"]


@pytest.mark.parametrize("tam", [10, 24])
def test_meteorito_nunca_alcanza_la_celda_del_rover(rna, tam):
    """Regresión: junto al borde, el recorte al mapa dejaba el cráter o su anillo sobre el rover."""
    mundo = Mission(MissionConfig(semilla=14, tam_mapa=tam)).world
    tocadas = []
    mundo.set_celda = lambda celda, clase, rng: tocadas.append(tuple(celda))

    class DesvioFijo:
        def __init__(self, desvio):
            self.desvio = np.array(desvio)

        def integers(self, *args, **kwargs):
            return self.desvio

    for y in range(tam):
        for x in range(tam):
            for dy in range(-4, 5):
                for dx in range(-4, 5):
                    tocadas.clear()
                    mundo.aplicar_evento("meteorito", DesvioFijo((dy, dx)), (y, x))
                    assert (y, x) not in tocadas, (y, x, dy, dx)


def test_ficcion_alienigena_obstaculo_dinamico_etiquetado(rna):
    m = Mission(MissionConfig(semilla=14, ficcion_alienigena=True))
    m.inyectar_evento("contacto_ficticio")
    r = m.paso()
    assert r["eventos"][0]["aceptado"] and r["eventos"][0]["etiqueta"] == "FICCIÓN"
    assert m.world.obstaculos_dinamicos
    m.ejecutar()
    assert m.cont["colisiones"] == 0


def test_sismo_frena_espera_y_remide(rna):
    m = Mission(MissionConfig(semilla=15))
    m.paso()
    m.inyectar_evento("sismo")
    r = m.paso()
    assert "S12_VIBRACION" in r["vetos"] and r["accion"] == "esperar"


def test_baja_conectividad_retiene_y_luego_aplica_ordenes(rna):
    m = Mission(MissionConfig(semilla=15))
    m.inyectar_evento("apagon_comunicaciones")
    m.paso()
    m.comando("retornar")
    r = m.paso()
    cmd = [e for e in r["eventos"] if e["evento"] == "comando:retornar"][0]
    assert not cmd["aceptado"] and "retenido" in cmd["efecto"] and not m.retorno_operador
    while m.world.apagon_pasos and not m.terminada:
        m.paso()
    for _ in range(3):
        m.paso()
    assert m.retorno_operador or m.terminada


def test_reproducibilidad_misma_semilla(rna):
    a = Mission(MissionConfig(semilla=21, escenario="tormenta"))
    b = Mission(MissionConfig(semilla=21, escenario="tormenta"))
    a.ejecutar()
    b.ejecutar()
    claves = ("pos", "accion", "codigo", "velocidad", "bateria_wh", "vetos", "plan_orden")
    assert [[r[k] for k in claves] for r in a.log.registros] == [[r[k] for k in claves] for r in b.log.registros]
    c = Mission(MissionConfig(semilla=22, escenario="tormenta"))
    c.ejecutar()
    assert [r["pos"] for r in c.log.registros] != [r["pos"] for r in a.log.registros]


def test_mapa_sin_sitios_cientificos(rna):
    m = Mission(MissionConfig(semilla=16, n_objetivos=0))
    res = m.ejecutar()
    assert res["estado_final"] == "EXITO" and res["frac_ciencia"] == 0.0 and "solo retorno" in res["motivo_final"]


def test_fallo_de_sensor_de_bateria_usa_modelo_interno(rna):
    m = Mission(MissionConfig(semilla=16))
    m.inyectar_evento("fallo_sensor:bateria")
    r = m.paso()
    assert r["bateria_pct_medida"] is None and not r["sensores"]["bateria_ok"]
    assert r["difuso"]["entradas"]["bateria"] == pytest.approx(r["bateria_wh"] / m.p.bateria_wh * 100, abs=2)


def test_rna_baja_confianza_modo_conservador(rna):
    m = Mission(MissionConfig(semilla=7), intervenciones={
        "rna": lambda c, o: dict(o, probs=np.full_like(o["probs"], 0.2), confianza=np.full_like(o["confianza"], 0.2),
                                 entropia=np.ones_like(o["entropia"]))})
    regs = [m.paso() for _ in range(4)]
    movs = [r for r in regs if r["accion"] == "mover"]
    assert all(r["velocidad"] <= 0.3 + 1e-9 for r in movs)
    assert any(r["difuso"] and r["difuso"]["entradas"]["incertidumbre"] > 0.6 for r in regs)


def test_regresion_barranco_visto_una_vez_en_tormenta(rna):
    """Regresión: tormenta/semilla 113 caía en un barranco observado una sola vez con lidar ruidoso (S16)."""
    for v in ("hibrido", "sin_ag", "sin_difuso"):
        m = Mission(MissionConfig(escenario="tormenta", semilla=113), variante=v)
        m.ejecutar()
        assert m.cont["caidas"] == 0, v
    assert any("S16_REMEDIR_PELIGRO" in r["vetos"] for r in m.log.registros)


def test_regresion_margen_nocturno_evita_bateria_cero(rna):
    """Regresión: el baseline de ruta más corta agotaba la batería en la noche marciana (accidentado/103)."""
    m = Mission(MissionConfig(escenario="accidentado", semilla=103), variante="control_distancia")
    res = m.ejecutar()
    assert res["bateria_min_pct"] > 0 and res["estado_final"] != "FRACASO"
