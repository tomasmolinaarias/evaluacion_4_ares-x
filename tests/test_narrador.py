from ares_x import MissionConfig
from ares_x.narrador import narrar
from ares_x.supervisor import Mission


def test_narra_mision_real_en_limite(rna):
    cfg = MissionConfig(planeta="Marte", semilla=7, escenario="accidentado")
    cfg.params.pasos_max = 60
    m = Mission(cfg, percepcion=rna)
    registros = []
    for _ in range(60):
        if m.terminada:
            break
        registros.append(m.paso())
    assert registros
    for reg in registros:
        salida = narrar(reg)
        assert salida["texto"] and len(salida["texto"]) <= 260
        assert salida["tono"] in {"normal", "alerta", "peligro", "logro"}
        assert isinstance(salida["claves"], list)


def test_veto_de_seguridad_tiene_prioridad_y_menciona_motivo():
    salida = narrar({"paso": 12, "accion": "esperar", "vetos": ["S3_PRECIPICIO"],
                     "rna": {"pred_nombre": "precipicio", "confianza": 0.81},
                     "motivos": ["destino con barranco confirmado por lidar"]})
    assert salida["tono"] == "peligro"
    assert "barranco confirmado por lidar" in salida["texto"]


def test_porcentaje_y_confianza_citados_coinciden_con_registro():
    reg = {"paso": 2, "accion": "mover", "destino": [3, 4], "meta": "T2", "velocidad": 0.84,
           "bateria_pct_medida": 72.4, "rna": {"pred_nombre": "plano", "confianza": 0.813,
           "probs": [0.813, 0.08, 0.04, 0.04, 0.027]},
           "difuso": {"entradas": {"riesgo": 0.1}, "salidas": {"velocidad": 0.84},
                      "reglas_activadas": [{"id": "R12", "grado": 0.9}]}}
    texto = narrar(reg)["texto"]
    assert "72 %" in texto
    assert "81 %" in texto


def test_registro_vacio_y_none_no_fallan():
    assert narrar({})["texto"]
    assert narrar({"paso": None, "accion": None, "rna": None, "difuso": None, "vetos": None})["texto"]


def test_senal_anomala_no_afirma_vida():
    texto = narrar({"paso": 4, "accion": "esperar", "eventos": [{"evento": "senal_anomala"}]})["texto"].lower()
    assert "hay vida" not in texto
    assert "no confirma vida" in texto or "confirma vida" not in texto


def test_misma_entrada_produce_misma_salida():
    reg = {"paso": 9, "accion": "muestrear", "meta": "T3", "codigo": "MUESTREAR"}
    assert narrar(reg) == narrar(reg)
