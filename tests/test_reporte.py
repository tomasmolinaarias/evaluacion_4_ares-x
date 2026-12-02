import re

from ares_x.config import MissionConfig, SimParams
from ares_x.supervisor import Mission
from ares_x.reporte import generar_reporte


def crear_mision(rna, pasos=8):
    cfg = MissionConfig(planeta="Marte", semilla=7, tam_mapa=16, n_objetivos=2,
                        n_refugios=0, params=SimParams(pasos_max=pasos))
    return Mission(cfg, percepcion=rna, ag_kwargs={"poblacion": 6, "generaciones": 2})


def test_reporte_mision_terminada_incluye_secciones_y_metricas_reales(rna):
    mision = crear_mision(rna)
    mision.ejecutar()
    reporte = generar_reporte(mision)

    for seccion in ("ARES-X · Reporte de misión", "Resumen de métricas", "Mapa",
                    "Telemetría", "RNA", "Difuso", "Algoritmo genético", "Seguridad",
                    "Bitácora resumida", "Nota de supuestos"):
        assert seccion in reporte
    resumen = mision.resumen()
    assert f">{resumen['ciencia']}<" in reporte
    assert f">{resumen['pasos']}<" in reporte
    assert f">{resumen['bateria_final_pct']}%<" in reporte
    assert "data:image/png;base64," in reporte
    assert "Cambios y estados registrados" in reporte


def test_reporte_admite_log_vacio(rna):
    mision = crear_mision(rna)
    mision.log.registros.clear()
    mision.log.eventos.clear()
    mision.log.planes.clear()
    reporte = generar_reporte(mision)
    assert "sin datos" in reporte.lower()
    assert "ARES-X · Reporte de misión" in reporte


def test_reporte_no_depende_de_recursos_externos(rna):
    reporte = generar_reporte(crear_mision(rna))
    assert not re.search(r"https?://", reporte, flags=re.IGNORECASE)


def test_reporte_escapa_motivo_final(rna):
    mision = crear_mision(rna)
    mision.motivo_final = '<script>alert("x")</script>'
    reporte = generar_reporte(mision)
    assert "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;" in reporte
    assert '<script>alert("x")</script>' not in reporte
