"""Pruebas funcionales del dashboard y los laboratorios ARES-X."""
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import pytest
from ares_x.config import MissionConfig
from ares_x.dashboard import Dashboard
from ares_x.fuzzy import FuzzyController
from ares_x.supervisor import VARIANTES
from ares_x.viz import (plot_ag, plot_ablacion, plot_barrido_difuso, plot_difuso, plot_mapa,
                        plot_matriz_confusion, plot_rna, plot_rna_entrenamiento, plot_telemetria,
                        tabla_candidatos, tabla_operaciones, tabla_telemetria)


def nuevo_dashboard():
    d=Dashboard();d.n_refugios.value=0;d.pasos_max.value=60;return d


def test_dashboard_mision_pasos_eventos_y_exportacion(tmp_path):
    d=nuevo_dashboard();d.inicializar();assert d.mision is not None
    d.inyectar("tormenta_polvo");d.inyectar("fallo_sensor:camara");r=d.paso();assert len(r["eventos"])>=2
    d.ejecutar(5);assert d.mision.paso_k>=1
    d.carpeta_exportacion=str(tmp_path);rutas=d.exportar();assert set(rutas)=={"csv","json"};assert all(Path(p).is_file() for p in rutas.values())
    assert Path(d.exportar_historia()).is_file();assert not d._actualizar_historia().empty


def test_jupiter_rover_advierte_superficie_y_play_avanza():
    d=nuevo_dashboard();d.planeta.value="Júpiter";d.modo.value="rover";assert d.inicializar() is None
    assert d.mision is None and "superficie sólida" in d.estado_html.value
    d.planeta.value="Marte";d.inicializar();antes=d.mision.paso_k;d.play.value+=1;assert d.mision.paso_k==antes+1
    viejo=d.play.interval;d.velocidad.value=750;assert d.play.interval==750


def test_widgets_controles_de_mapa_y_planeta_sonda():
    d=nuevo_dashboard();assert d.bateria_inicial.value==100;d.bateria_inicial.value=75;d.inicializar();assert d.mision.cfg.bateria_inicial_pct==75
    assert d.agregar_barranco(2,2) is not None
    d.agregar_barranco(3,3);assert d.mover_barranco((3,3),(4,4)) is not None
    d.planeta.value="Júpiter";d.modo.value="sonda";assert d.inicializar() is not None


def test_visualizaciones_tablas_y_metricas_de_lab():
    d=nuevo_dashboard();d.inicializar();reg=d.paso();m=d.mision;res=reg["difuso"]
    figuras=[plot_mapa(m),plot_telemetria(m.log.plano()),plot_rna(reg),plot_difuso(res),plot_ag(m.ultimo_ag),plot_rna_entrenamiento(d.mision.percepcion.metricas,1),plot_matriz_confusion([[2,0],[0,3]],["a","b"]),plot_barrido_difuso(FuzzyController(),"distancia",np.arange(1,10),bateria=60,inclinacion=5,temperatura=20,riesgo=.2,incertidumbre=.2)]
    assert all(isinstance(f,plt.Figure) for f in figuras)
    assert isinstance(tabla_candidatos(m.ultimo_ag,n=3),pd.DataFrame) and len(tabla_candidatos(m.ultimo_ag,n=3))>=3
    assert "genes" in tabla_candidatos(m.ultimo_ag).columns;assert isinstance(tabla_operaciones(m.ultimo_ag,0),pd.DataFrame)
    assert isinstance(tabla_telemetria(reg),pd.DataFrame);assert {"sensor","valor","unidad","rango","válido"}<=set(tabla_telemetria(reg))
    caida=d.lab_sliders["caida_m"];caida.value=0;p0=d.actualizar_lab_rna()["probs"]["precipicio"];caida.value=20;p1=d.actualizar_lab_rna()["probs"]["precipicio"];assert p1!=p0
    dist=d.lab_fuzzy_sliders["distancia"];dist.value=10;v10=d.actualizar_lab_difuso()["salidas"]["velocidad"];dist.value=1;v1=d.actualizar_lab_difuso()["salidas"]["velocidad"];assert v1<v10
    for f in figuras:plt.close(f)


def test_reejecucion_igual_semilla_y_comparacion_de_politicas(tmp_path):
    d=nuevo_dashboard();d.pasos_max.value=60;d.carpeta_exportacion=str(tmp_path);d.inicializar()
    assert d.reejecutar_misma_semilla()["identicas"] is True
    df=d.comparar_ablaciones();assert set(df["variante"])==set(VARIANTES)
    assert (df["semilla"]==d.semilla.value).all();assert Path(d.carpeta_exportacion,"comparacion_politicas.csv").is_file()
    figs=[plot_ablacion(pd.DataFrame({"variante":["a","a","b"],"escenario_exp":["X","Y","X"],"m":[1,2,3]}),"m"),plot_ablacion(pd.DataFrame({"variante":["a","b"],"m":[1,2]}),"m")]
    assert all(isinstance(f,plt.Figure) for f in figs)
    for f in figs:plt.close(f)


def test_nombres_de_vistas_y_filtros():
    d=Dashboard();assert [d.tabs.get_title(i) for i in range(len(d.tabs.children))]==["Mapa","Telemetría","Explicación","Historia","Laboratorio RNA","Laboratorio Difuso","Laboratorio Genético","Comparación de políticas"]
    assert isinstance(d.play,__import__("ipywidgets").Play)


def test_laboratorio_genetico_generacion_5_y_mostrar():
    d = nuevo_dashboard()
    d.inicializar()
    d.paso()
    datos = d.actualizar_lab_ag(5)
    assert len(datos["candidatos"]) >= 3 and not datos["operaciones"].empty
    d.mostrar()   # dibuja laboratorios sin error fuera de un notebook
