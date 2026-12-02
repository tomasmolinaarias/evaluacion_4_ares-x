"""Cada técnica cambia la decisión cuando se modifica su salida (control identidad no cambia nada)."""
from ares_x import MissionConfig
from ares_x.experiments import pruebas_causales


def test_intervenciones_cambian_decisiones(rna):
    for seed in (7, 31):
        df = pruebas_causales(MissionConfig(semilla=seed))
        tecnicas = df[~df.intervencion.str.startswith("Control")]
        assert tecnicas.decision_cambia.all(), df[["intervencion", "decision_cambia"]]
        assert tecnicas.trayectoria_40p_difiere.all()
        control = df[df.intervencion.str.startswith("Control")].iloc[0]
        assert not control.decision_cambia and not control.trayectoria_40p_difiere
