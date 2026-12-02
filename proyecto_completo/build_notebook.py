"""Genera ARES_X.ipynb a partir del código fuente (fuente única: ares_x/ y tests/).

Las celdas %%writefile recrean el paquete dentro de Colab, así el notebook no depende de archivos subidos.
Uso: python build_notebook.py
"""
import glob
import os

import nbformat as nbf

RAIZ = os.path.dirname(os.path.abspath(__file__))
MODULOS = ["config", "world", "sensors", "perception", "fuzzy", "genetic", "logger", "supervisor", "experiments",
           "viz", "apariencia", "vista3d", "dashboard", "app", "__init__"]
RECURSOS = ["ares_x/vista3d_entorno.js", "ares_x/vista3d_rover.js", "ares_x/vista3d_ui.js", "ares_x/vista3d_audio.js", "ares_x/vista3d_extras.js", "ares_x/vista3d_logros.js", "ares_x/vista3d_base.js", "ares_x/vista3d_holo.js", "ares_x/vista3d_cine.js", "ares_x/vista3d_intro.js", "ares_x/vista3d_final.js", "ares_x/vista3d_companero.js", "ares_x/vista3d_defensa.js", "ares_x/vista3d_planetas.js", "ares_x/vista3d_iconos.js", "ares_x/vista3d_marcas.js", "ares_x/vista3d_senales.js", "ares_x/vista3d_maqueta.js", "ares_x/vista3d_tarjeta_viaje.js", "ares_x/vista3d_formaciones.js", "ares_x/reporte.py", "ares_x/narrador.py", "ares_x/vista3d_incertidumbre.js", "ares_x/vista3d_evolucion.js", "ares_x/vista3d.js", "ares_x/vista3d.css",
            "ares_x/fichas_planetas.json"]   # escena 3D (Three.js) que dibuja el navegador


def md(t):
    return nbf.v4.new_markdown_cell(t.strip())


def code(t):
    return nbf.v4.new_code_cell(t.strip())


def writefile(ruta_rel):
    with open(os.path.join(RAIZ, ruta_rel), encoding="utf-8") as fh:
        return code(f"%%writefile {ruta_rel}\n" + fh.read())


celdas = [md("""
# ARES-X: rover autónomo de exploración planetaria con IA híbrida (prototipo académico)

**Simulación académica ficticia con parámetros astronómicos de referencia.** No representa una misión real ni
certifica condiciones operacionales; los valores planetarios marcados como *referencia* son aproximaciones
divulgativas (NASA Science / Planetary Fact Sheet) y todo parámetro operativo del rover es un **supuesto de
simulación** (`SimParams`), nunca una especificación de NASA.

Distinciones científicas que respeta el prototipo:
- Júpiter, Saturno, Urano y Neptuno **no tienen superficie sólida accesible**: el rover de ruedas se bloquea con
  explicación y se ofrece el modo *sonda atmosférica*.
- El detector de «vida» solo produce una **señal anómala / biofirma simulada: nunca confirma vida**.
- Los alienígenas son un evento narrativo **opcional y ficticio** (desactivado por defecto, etiquetado «FICCIÓN»).
- El **oxígeno ambiental** medido por el sensor de gases no es oxígeno respirable: un rover no tripulado no respira.

Flujo por paso: mundo → sensores y ruido → validación → **RNA** (probabilidades) → **difuso** (velocidad, cautela,
retorno) + **AG** (plan y rutas candidatas, solo al iniciar, llegar a un objetivo, bloqueo o evento grave) →
**supervisor de seguridad** → acción → física → bitácora y paneles.

Orden del notebook: 1) instalación · 2) código del paquete · 3) configuración y planetas · 4) datos sintéticos ·
5) RNA · 6) lógica difusa · 7) algoritmo genético · 8) misión y casos de aceptación · 9) pruebas causales ·
10) interfaz (Centro de Control y laboratorios) · 11) experimentos · 12) pruebas automatizadas · 13) conclusiones.

Semilla de demostración: **7**. En CPU de Colab: ~2 min sin el experimento; el experimento completo
(4 escenarios × 20 semillas × 6 políticas = 480 misiones) tarda del orden de 10–20 min (ver `N_SEMILLAS`).
"""),
    md("## 1. Instalación y entorno"),
    code("""
import importlib.util, subprocess, sys
faltan = [p for p in ("numpy", "pandas", "matplotlib", "sklearn", "ipywidgets", "anywidget", "pytest")
          if importlib.util.find_spec(p) is None]
if faltan:
    nombres = {"sklearn": "scikit-learn"}
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q"] + [nombres.get(p, p) for p in faltan])
try:  # Colab: habilita el gestor de widgets de terceros
    from google.colab import output
    output.enable_custom_widget_manager()
    EN_COLAB = True
except ImportError:
    EN_COLAB = False
import os, platform
os.makedirs("ares_x", exist_ok=True); os.makedirs("tests", exist_ok=True); os.makedirs("exports", exist_ok=True)
import numpy, pandas, matplotlib, sklearn, ipywidgets
VERSIONES = dict(colab=EN_COLAB, python=platform.python_version(), numpy=numpy.__version__, pandas=pandas.__version__,
                 matplotlib=matplotlib.__version__, sklearn=sklearn.__version__, ipywidgets=ipywidgets.__version__,
                 cpus=os.cpu_count())
print(VERSIONES)
"""),
    md("""
## 2. Código del paquete `ares_x`
Cada celda escribe un módulo: `PlanetProfile`/`MissionConfig` (config) · `World` (mapa, elevación, refugios, eventos,
física) · `SensorSuite` (ruido, fallos, validación) · `NeuralPerception` (MLP) · `FuzzyController` (Mamdani) ·
`GeneticPlanner` (AG) · `SafetySupervisor` + `Mission` (supervisor híbrido) · `MissionLogger` · `Dashboard`.
"""),
]
celdas += [writefile(r) for r in RECURSOS if os.path.exists(os.path.join(RAIZ, r))]
celdas += [writefile(f"ares_x/{m}.py") for m in MODULOS]
celdas += [md("Pruebas automatizadas (se ejecutan en la sección 12).")]
celdas += [writefile(os.path.relpath(p, RAIZ)) for p in sorted(glob.glob(os.path.join(RAIZ, "tests", "*.py")))]
celdas += [
    md("## 3. Configuración, perfiles planetarios y supuestos de simulación"),
    code("""
import sys
for k in [k for k in sys.modules if k.startswith("ares_x")]:
    del sys.modules[k]
import dataclasses, json, math, time
import numpy as np, pandas as pd
import matplotlib.pyplot as plt
from IPython.display import display
from ares_x import *
from ares_x import viz
from ares_x.dashboard import Dashboard
pd.set_option("display.width", 220); pd.set_option("display.max_columns", 40)
SEMILLA_DEMO = 7
display(pd.DataFrame([dict(dataclasses.asdict(p), compat_rover=compatibilidad(n, "rover")["nivel"])
                      for n, p in PLANETAS.items()]).drop(columns=["advertencias"]))
print("Supuestos de simulación (SimParams):")
display(pd.Series(dataclasses.asdict(SimParams())).to_frame("valor"))
for planeta, modo in [("Júpiter", "rover"), ("Júpiter", "sonda"), ("Marte", "rover"), ("Venus", "rover")]:
    print(planeta, modo, "→", compatibilidad(planeta, modo))
for cfg in (MissionConfig(planeta="Júpiter", modo="rover"), MissionConfig(bateria_inicial_pct=float("nan"))):
    try:
        validar_config(cfg)
    except ConfigError as e:
        print("ConfigError controlado:", e)
print(PLANETAS["Marte"].nota_o2())
"""),
    md("""
## 4. Datos sintéticos para la RNA
Verdad de terreno = clase del generador de mapas, definida por la geometría (p. ej. barranco = borde de cráter con
caída ≥ 2 m, supuesto). Entrada = observación ruidosa de 7 rasgos con el **mismo modelo de ruido** de los sensores
(ruido ×0,5–2 para día/noche/tormenta) y 10 % de muestras con cámara o lidar ausentes: la red no recibe la etiqueta ni
una variable que la determine sin ruido. **Particiones por mapa**: 60 mapas de entrenamiento, 15 de validación y 15 de
prueba con semillas disjuntas.
"""),
    code("""
from ares_x.perception import SEMILLAS, generar_dataset
from ares_x.world import FEATURES, FEAT_DIST
Xtr, ytr, gtr = generar_dataset(SEMILLAS["train"], 0)
print("entrenamiento:", Xtr.shape, "| mapas:", len(set(gtr)), "| clases:", dict(zip(CLASES, np.bincount(ytr, minlength=5))))
print("Medias por clase (supuesto de simulación):")
display(pd.DataFrame(FEAT_DIST[:, :, 0], index=CLASES, columns=FEATURES).round(2))
fig, ax = plt.subplots(1, 2, figsize=(11, 3.5))
for c in range(5):
    ax[0].hist(Xtr[ytr == c, 5][np.isfinite(Xtr[ytr == c, 5])], bins=40, alpha=.5, label=CLASES[c])
    ax[1].hist(Xtr[ytr == c, 0][np.isfinite(Xtr[ytr == c, 0])], bins=40, alpha=.5, label=CLASES[c])
ax[0].set_title("caída medida (m)"); ax[1].set_title("pendiente (°)"); ax[0].legend(); plt.show()
"""),
    md("## 5. RNA: entrenamiento, evaluación y recorrido explicable (CA-06)"),
    code("""
rna = obtener_percepcion(0)
m = rna.metricas
print(m["arquitectura"], f"| entrenamiento offline: {m['t_entrenamiento_s']:.1f} s")
display(pd.Series({k: v for k, v in m.items() if k not in ("reporte", "matriz_confusion", "matriz_confusion_3clases",
                                                           "curva_perdida", "curva_val_accuracy")}).to_frame("valor"))
display(pd.DataFrame(m["reporte"]).T.round(3))
viz.plot_rna_entrenamiento(m); plt.show()
viz.plot_matriz_confusion(m["matriz_confusion"], CLASES); plt.show()
viz.plot_matriz_confusion(m["matriz_confusion_3clases"], ["libre", "obstaculo", "barranco"]); plt.show()
fila = [24, .45, .27, .5, .55, 1.0, .5]
e = rna.explicar(fila)
print("Entrada:", e["entrada"]); print("Normalizada:", e["normalizada"])
for c in e["capas"]:
    print(f"Capa {c['capa']}: {c['activas']}/{c['neuronas']} neuronas activas; top {c['top']}")
print("Probabilidades:", e["probs"], "| 3 clases:", e["probs_3clases"], "| riesgo:", round(e["riesgo"], 3))
fila2 = list(fila); fila2[5] = 3.0
print("CA-06: subir la caída medida a 3 m →", rna.explicar(fila2)["probs"])
"""),
    md("""
## 6. Lógica difusa Mamdani (CA-05)
Entradas: distancia a riesgo [0,20] m, batería [0,100] %, inclinación [0,45] °, temperatura interior, riesgo (RNA) e
incertidumbre. Salidas: velocidad, cautela y prioridad de retorno. AND = mín, OR = máx, agregación = máx,
desdifusificación = centroide discreto. **Sin reglas activas** (entradas NaN) la salida de respaldo es velocidad 0,
cautela 1 y retorno 1, y el supervisor detiene el rover (S2).
"""),
    code("""
fc = FuzzyController()
display(pd.DataFrame([dict(id=r.id, regla=fc.describir_regla(r.id), justificacion=r.descripcion) for r in REGLAS]))
caso = dict(riesgo=0.8, bateria=80, inclinacion=5, temperatura=20, incertidumbre=0.2)
for d in (10, 1):
    res = fc.inferir(distancia=d, **caso)
    print(f"distancia {d} m → salidas {res['salidas']} | reglas {[(a['id'], a['grado']) for a in res['reglas_activadas']]}")
    viz.plot_difuso(res); plt.show()
viz.plot_barrido_difuso(fc, "distancia", np.linspace(0, 20, 81), **caso); plt.show()
print("Sin reglas (todas NaN):", fc.inferir()["salidas"], fc.inferir()["sin_reglas"])
"""),
    md("""
## 7. Algoritmo genético (CA-04)
Cromosoma = permutación (viajero: orden de visitas) + máscara (mochila de muestras bajo energía con retorno a
refugio) + dwell (tiempo de muestreo) + bits de instrumentos (mochila bajo límite de masa). Población 30,
30 generaciones, torneo k=3, cruce OX/uniforme/aritmético, mutación intercambio/inversión/bit-flip/gauss, elitismo 2,
semilla fija. Fitness normalizado: + ciencia − distancia − energía − riesgo − tiempo − penalizaciones. Rutas evaluadas
contra el mapa de riesgo **estimado** por la RNA, no contra el terreno verdadero.
"""),
    code("""
from ares_x.experiments import estabilidad_ag
mis_ag = Mission(MissionConfig(semilla=SEMILLA_DEMO))
mis_ag.paso()
r_ag = mis_ag.ultimo_ag
print(f"AG: {len(r_ag.historia) - 1} generaciones en {r_ag.t_s * 1000:.0f} ms; generación seleccionada {r_ag.generacion_seleccionada}")
viz.plot_ag(r_ag, 5); plt.show()
print("Generación 5 — tres cromosomas con fitness desglosado:"); display(viz.tabla_candidatos(r_ag, 5, 3))
print("Generación 5 — operaciones efectivas:"); display(viz.tabla_operaciones(r_ag, 5))
print("Plan elegido:", {k: mis_ag.plan[k] for k in ("orden", "dwell", "instrumentos", "fitness", "factible")})
est = estabilidad_ag(MissionConfig(semilla=SEMILLA_DEMO))
print(f"Estabilidad ante la semilla del AG (10 semillas): {est['media']:.4f} ± {est['desv']:.4f}")
"""),
    md("""
## 8. Misión con supervisor híbrido y casos de aceptación
Reglas duras S1–S15 se aplican antes de ejecutar. Se inyecta una señal anómala (paso 10), un meteorito y baja
conectividad simultáneos (paso 20) y una orden de retorno durante el apagón (paso 25).
"""),
    code("""
display(pd.Series(SafetySupervisor.REGLAS).to_frame("regla de seguridad"))
mis = Mission(MissionConfig(planeta="Marte", escenario="tormenta", semilla=SEMILLA_DEMO))
while not mis.terminada:
    k = mis.paso_k + 1
    if k == 10: mis.inyectar_evento("senal_anomala")
    if k == 20: mis.inyectar_evento("meteorito"); mis.inyectar_evento("apagon_comunicaciones")
    if k == 25: mis.comando("retornar")
    mis.paso()
display(pd.Series(mis.resumen()).to_frame("resumen"))
viz.plot_mapa(mis); plt.show()
df_traza = mis.log.plano()
viz.plot_telemetria(df_traza); plt.show()
display(viz.tabla_telemetria(mis.log.registros[-1]))
for r in [r for r in mis.log.registros if r["eventos"]][:4] + mis.log.registros[-2:]:
    print(r["explicacion"])
rutas = mis.log.exportar("exports", "traza_demo_notebook", meta=dict(resumen=mis.resumen(), config=mis.cfg.to_dict(),
                                                                     versiones=VERSIONES, semilla_demo=SEMILLA_DEMO))
print("Exportado:", rutas)
"""),
    code("""
# CA-02: precipicio colocado frente al rover
m2 = Mission(MissionConfig(semilla=SEMILLA_DEMO)); m2.paso()
sig = tuple(m2.plan["ruta"][m2.plan["ruta"].index(list(m2.pos)) + 1])
print(m2.agregar_obstaculo(sig, "barranco"))
for _ in range(3):
    print(m2.paso()["explicacion"])
# CA-03: batería inicial 12 %
m3 = Mission(MissionConfig(semilla=SEMILLA_DEMO, bateria_inicial_pct=12.0))
for _ in range(3):
    print(m3.paso()["explicacion"])
# CA-07: Júpiter con ruedas
try:
    Mission(MissionConfig(planeta="Júpiter", modo="rover"))
except ConfigError as e:
    print("CA-07 bloqueado:", e)
print("Sonda en Júpiter:", Mission(MissionConfig(planeta="Júpiter", modo="sonda", semilla=5)).ejecutar()["estado_final"])
"""),
    md("""
## 9. Pruebas causales controladas
Misma semilla y mismo mundo; solo se altera la salida de **una** técnica. Si la decisión (acción, destino o meta) o la
trayectoria de 40 pasos cambian, la técnica participa causalmente. El control con intervenciones identidad no debe
cambiar nada (descarta aleatoriedad oculta o una política secreta).
"""),
    code("""
from ares_x.experiments import pruebas_causales
pc = pruebas_causales(MissionConfig(semilla=SEMILLA_DEMO))
pc.to_csv("exports/pruebas_causales_notebook.csv", index=False)
display(pc.drop(columns=["explicacion_interv"]))
"""),
    md("""
## 10. Centro de Control interactivo de una sola pantalla (escena 3D + paneles + laboratorios)
Arriba, la **escena 3D en vivo** (Three.js vía anywidget; necesita internet en el navegador para descargar Three.js):
relieve del terreno, rover animado (o sonda aerostática en gigantes), rutas planificada/ejecutada, barrancos
confirmados, refugios, objetivos, partículas (polvo de ruedas, tormenta, meteorito, muestreo, recarga), día/noche,
cámara orbital con zoom (rueda o pellizco), modos seguir/persecución/cenital, pantalla completa y paneles HUD con
telemetría, RNA, difuso, plan del AG y eventos. Sus botones (Play, Un paso, Inyectar evento) controlan la misma
simulación Python. Debajo, paneles 2D: mapa (ruta planificada vs ejecutada), telemetría con unidades y validez, explicación por algoritmo, historia
filtrable/exportable y controles (Play/pausa con velocidad, paso, reiniciar, eventos, barrancos manuales, batería
inicial, prioridades científicas). Pestañas de **Laboratorio RNA**, **Laboratorio Difuso**, **Laboratorio Genético** y
**Comparación de políticas**. Probar «Júpiter + rover»: se bloquea con explicación y se propone «sonda».
"""),
    code("""
from ares_x.app import AppAresX
app = AppAresX()     # centro de control de una sola pantalla (3D + paneles + laboratorios)
app.mostrar();
"""),
    md("## 11. Experimentos: baselines, ablaciones y 20 semillas por escenario"),
    code("""
from ares_x.experiments import (ESCENARIOS_EXPERIMENTO, SEMILLAS_EXPERIMENTO, correr_experimentos,
                                diferencias_pareadas, resumen_estadistico)
from ares_x.supervisor import DESCRIPCION_VARIANTES
display(pd.Series(DESCRIPCION_VARIANTES).to_frame("política"))
N_SEMILLAS = 20      # requisito RF-15: >= 20 semillas por escenario (bajar solo para una prueba rápida)
t0 = time.perf_counter()
df_exp = correr_experimentos(semillas=SEMILLAS_EXPERIMENTO[:N_SEMILLAS], n_procesos=os.cpu_count() or 1)
print(f"{len(df_exp)} misiones en {time.perf_counter() - t0:.0f} s (online); entrenamiento RNA offline: {rna.t_entrenamiento_s:.1f} s")
res_exp = resumen_estadistico(df_exp)
df_exp.to_csv("exports/experimentos_crudos_notebook.csv", index=False)
res_exp.to_csv("exports/experimentos_resumen_notebook.csv", index=False)
cols = ["escenario_exp", "variante", "exito_media", "frac_ciencia_media", "frac_ciencia_mediana", "frac_ciencia_desv",
        "violaciones_seguridad_media", "barrancos_evitados_media", "bateria_final_pct_media", "longitud_ruta_m_media",
        "replanificaciones_media", "t_decision_ms_media_media", "frac_ciencia_n"]
display(res_exp[cols].round(3))
for met in ("frac_ciencia", "bateria_final_pct"):
    viz.plot_ablacion(df_exp, met); plt.show()
difs = pd.concat([diferencias_pareadas(df_exp, mt) for mt in ("frac_ciencia", "exito", "violaciones_seguridad")])
display(difs.round(3))
"""),
    md("## 12. Pruebas automatizadas (pytest)"),
    code("""
r = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests"], capture_output=True, text=True)
print(r.stdout[-3000:]); print(r.stderr[-2000:])
print("código de salida:", r.returncode)
"""),
    md("## 13. Conclusiones (calculadas sobre los resultados de esta ejecución)"),
    code("""
piv = res_exp.pivot(index="escenario_exp", columns="variante", values="frac_ciencia_media").round(3)
print("Fracción de ciencia media por escenario y política:"); display(piv)
d = difs[difs.metrica == "frac_ciencia"]
for _, f in d.iterrows():
    signo = "mayor" if f.ic95_inf > 0 else ("menor" if f.ic95_sup < 0 else "sin diferencia concluyente")
    print(f"{f.escenario_exp:18s} {f.variante:18s} vs híbrido: Δ={f.dif_media:+.3f} IC95 [{f.ic95_inf:+.3f}, {f.ic95_sup:+.3f}] → {signo}")
print("Violaciones de seguridad por política:", df_exp.groupby("variante")["violaciones_seguridad"].sum().to_dict())
print("Éxito (%) por política:", (df_exp.groupby("variante")["exito"].mean() * 100).round(1).to_dict())
"""),
    md("""
**Lectura de los resultados.** Las comparaciones son pareadas (misma semilla = mismo mapa, objetivos y eventos para
todas las políticas) y se reportan con IC 95 % bootstrap; solo se interpreta como efecto lo que tiene un IC que no
cruza 0. La causalidad de cada técnica sobre la decisión se demuestra con las intervenciones controladas de la sección
9, no con estas medias.

**Limitaciones:** cuadrícula 4-conexa sin dinámica continua; localización sin deriva acumulada (el odómetro solo se
informa); modo sonda = mismo motor 2D con clases atmosféricas (simplificación); la RNA usa rasgos sintéticos del mismo
generador del simulador y no se transfiere a sensores reales; pesos del fitness, reglas, potencias y umbrales son
supuestos de simulación. Detalle en `TRAZABILIDAD.md` e `INFORME.md`.
"""),
]

nb = nbf.v4.new_notebook()
nb["cells"] = celdas
nb["metadata"] = {"kernelspec": {"name": "python3", "display_name": "Python 3", "language": "python"},
                  "language_info": {"name": "python"}, "colab": {"provenance": []}}
nbf.write(nb, os.path.join(RAIZ, "ARES_X.ipynb"))
print("ARES_X.ipynb generado con", len(celdas), "celdas")
