# ARES-X: rover autónomo de exploración planetaria con IA híbrida (prototipo académico)

> **Simulación académica ficticia con parámetros astronómicos de referencia.** No representa una misión real ni
> especificaciones de NASA. Los datos planetarios marcados como *referencia* son aproximaciones divulgativas (NASA
> Science, Planetary Fact Sheet). Todo parámetro operativo del rover es un **supuesto de simulación** (`SimParams` en
> `ares_x/config.py`). Especificación: «Caso_Uso_Rover_IA_Hibrida_Evaluacion.pdf» v1.0; trazabilidad en
> `TRAZABILIDAD.md`.

ARES-X simula un rover (o una sonda atmosférica en los gigantes gaseosos) en un mapa 2D con sensores imperfectos.
Cada paso sigue el flujo del documento: mundo → sensores y ruido → validación → **RNA** → **lógica difusa** + **AG**
→ **supervisor de seguridad** → acción → física → bitácora.

| Técnica | Entrada | Salida | Cómo cambia la conducta |
|---|---|---|---|
| RNA (MLP 32-16, ReLU, softmax; scikit-learn) | 7 rasgos ruidosos por celda + disponibilidad de cámara/lidar | probabilidades de 5 clases (agregables a libre/obstáculo/barranco), confianza, riesgo | creencia del mapa → costos de A*, entradas riesgo/incertidumbre/distancia del difuso, veto S3 |
| Lógica difusa (Mamdani, 23 reglas) | distancia a riesgo, batería, inclinación, temperatura interior, riesgo, incertidumbre | velocidad, cautela, prioridad de retorno | velocidad ejecutada o detención (S8); cautela pondera el riesgo en A* y activa ALERTA; retorno cambia la meta al refugio |
| Algoritmo genético (pob. 30, 30 gen.) | objetivos pendientes, matrices de energía/riesgo/distancia/tiempo sobre la creencia, presupuesto | orden y selección de sitios (viajero + mochila de muestras), tiempo de muestreo, instrumentos (mochila por masa) | meta siguiente, duración/energía del muestreo y bonus científico |
| SafetySupervisor (S1–S16) | acción candidata, sensores, creencia | acción final, veto o límite de velocidad con código de motivo | se aplica antes de ejecutar cualquier recomendación |

## Cuerpos disponibles (18)
Mercurio, Venus, Tierra, Luna, Marte, Titán, Júpiter, Saturno, Urano, Neptuno (los cuatro gigantes solo en modo
sonda), Ío, Europa, Ganímedes, Calisto, Encélado, Tritón, Plutón y Ceres. Cada uno trae perfil físico de referencia
(`config.py`), apariencia 3D (`apariencia.py`: colores, cielo, astro visible, rasgos como hielo, volcanes, géiseres,
lagos o bandas de nubes) y una ficha educativa (`fichas_planetas.json`, botón «Ficha del cuerpo»). Eventos propios:
`erupcion_volcanica` (cuerpos con volcanes, p. ej. Ío) y `geiser` (Encélado, Tritón).

## Centro de control de una sola pantalla
`ARES_X_demo.ipynb` (y la sección 10 del notebook principal) abre `AppAresX` (`ares_x/app.py` + `vista3d_ui.js`):
cabecera con estado y batería; panel izquierdo con tarjetas de los 18 cuerpos, modo rover/sonda, robot (orugas estilo
REC-BOT 700 de orugas o 6 ruedas estilo Perseverance), escenario, semilla, batería, pesos y política; escena 3D al centro con Play/pausa,
velocidad, cámara, pantalla completa y «Colocar barranco» con clic; panel derecho con telemetría, IA en vivo, eventos y
bitácora exportable; laboratorios de RNA, difuso y AG y comparación de políticas en paneles superpuestos. Toda la
simulación y la IA corren en Python; el navegador solo dibuja y envía órdenes.

## Escena 3D en vivo
Módulos: `vista3d_entorno.js` (relieve suave de alta resolución, texturas procedurales, rocas, cráteres, cielo con
sol, estrellas, astro en el cielo, rasgos por cuerpo), `vista3d_rover.js` (REC-BOT 700, explorador de orugas de diseño del autor, rover tipo Perseverance con
suspensión rocker-bogie y sonda aerostática con hélices) y `vista3d.js` (rover animado, rutas,
partículas, cámara, HUD). `vista3d.py` los empaqueta en un solo módulo para anywidget.
El Centro de Control (`Dashboard`, sección 10 del notebook y `ARES_X_demo.ipynb`) muestra arriba una escena 3D
(Three.js embebido con anywidget): relieve del terreno, rover animado con ruedas, mástil, faros y luz de estado (o
sonda aerostática en los gigantes), rutas planificada y ejecutada, barrancos confirmados, refugios, objetivos,
obstáculos de ficción, partículas (polvo de ruedas, tormenta, meteorito con impacto, chispas de muestreo, energía de
recarga, ráfagas), ciclo día/noche, temblor de cámara en sismos, cámara orbital con zoom (rueda o pellizco), modos
seguir/persecución/cenital, pantalla completa y paneles HUD (estado y telemetría, RNA, difuso, plan del AG,
supervisor y eventos). Los botones de la escena controlan la misma simulación Python. Necesita internet en el
navegador para descargar Three.js (CDN gratuito); sin internet, el resto del panel funciona en 2D.

## Instalación desde cero

### Google Colab (CPU gratis)
1. Abrir `ARES_X.ipynb` en Colab (Archivo → Subir notebook).
2. Entorno de ejecución → Ejecutar todo. La primera celda instala solo lo que falte; las celdas `%%writefile`
   recrean `ares_x/` y `tests/`, así que **no hace falta subir otros archivos**.
3. Tiempos medidos en local (4 núcleos): notebook completo ≈ 10 min, de los cuales ≈ 7 min son el experimento de 480
   misiones. Colab gratuito tiene 2 núcleos: esperar más. `N_SEMILLAS` (sección 11) permite una corrida corta, pero
   el requisito RF-15 exige 20.

### Local (Linux/macOS/Windows, Python ≥ 3.10)
```bash
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip install -r requirements.txt
.venv/bin/python -m pytest -q -p no:cacheprovider tests     # pruebas automatizadas
.venv/bin/python verificar.py                     # evidencias completas en exports/ (≈7–8 min con 4 núcleos)
.venv/bin/python verificar.py --rapido            # 2 semillas, ≈1 min
.venv/bin/python build_notebook.py                # regenera ARES_X.ipynb desde el código
```
Interfaz local: `.venv/bin/jupyter lab` y abrir `ARES_X_demo.ipynb` (o la sección 10 del notebook principal).

## Uso rápido (código)
```python
from ares_x import Mission, MissionConfig
m = Mission(MissionConfig(planeta="Marte", escenario="tormenta", semilla=7))   # semilla de demostración: 7
m.inyectar_evento("meteorito"); m.inyectar_evento("bateria_baja")  # simultáneos: orden determinista por seguridad
r = m.paso()                       # dict con telemetría, RNA, difuso, plan, vetos, código de motivo y explicación
print(r["codigo"], r["explicacion"])
m.agregar_obstaculo((5, 6), "barranco")   # edición manual del mapa por el operador
print(m.ejecutar())                # hasta EXITO / FRACASO / ABORTADA; devuelve métricas
m.log.exportar("exports", "mi_traza", meta=m.resumen())   # CSV plano + JSON completo
```
- Eventos: `tormenta_polvo`, `sismo`, `meteorito`, `desprendimiento`, `forzar_noche`, `forzar_dia`, `bateria_baja`,
  `apagon_comunicaciones`, `senal_anomala`, `contacto_ficticio` (solo con `ficcion_alienigena=True`),
  `rafaga_viento` (modo sonda), `corrosion_acida` (Venus), `fallo_sensor:{camara|lidar|imu|bateria|proximidad|termometro}`,
  `restaurar_sensor:<s>`.
- Órdenes del operador: `m.comando("retornar"|"pausar"|"reanudar")`, con latencia; durante baja conectividad se
  retienen y se aplican al recuperar el enlace.
- Políticas: `hibrido`; ablaciones `sin_rna`, `sin_difuso`, `sin_ag`; baselines `control_distancia` (ruta de menor
  distancia sin riesgo) y `ag_puro` (AG sobre mapa de riesgo fijo, sin RNA ni difuso).

## Estructura
```
ARES_X.ipynb           notebook principal (generado por build_notebook.py)
ares_x/config.py       PlanetProfile, catálogo planetario, MissionConfig, SimParams, validación y compatibilidad
ares_x/world.py        World: terreno, elevación, refugios, eventos, física simplificada, A*
ares_x/sensors.py      SensorSuite: cámara, lidar y 20 lecturas de telemetría con ruido, fallos y validación
ares_x/perception.py   NeuralPerception: datos sintéticos por mapa, MLP, métricas, baselines, recorrido explicable
ares_x/fuzzy.py        FuzzyController: 6 entradas, 3 salidas, 23 reglas justificadas, centroide, salida de respaldo
ares_x/genetic.py      GeneticPlanner: viajero + mochila de muestras + mochila de instrumentos + dwell
ares_x/supervisor.py   SafetySupervisor (S1–S16) y Mission (controlador híbrido + simulación + máquina de estados)
ares_x/logger.py       MissionLogger: registro explicable y exportación CSV/JSON
ares_x/experiments.py  experimentos multi-semilla (paralelos), estadística, diferencias pareadas, pruebas causales
ares_x/viz.py          gráficos matplotlib        ares_x/dashboard.py  Centro de Control ipywidgets y laboratorios
ares_x/vista3d.py/.js/.css  escena 3D en vivo (anywidget + Three.js)
ARES_X_demo.ipynb      demo rápida: solo el Centro de Control con la escena 3D
tests/                 pytest: requisitos, aceptación CA-01..08, bordes §12, causalidad, interfaz
verificar.py           verificación de extremo a extremo sin interfaz → exports/ (incluye capturas PNG)
exports/               evidencias reales generadas por verificar.py
TRAZABILIDAD.md        matriz requisito → implementación → prueba → estado
INFORME.md             informe técnico breve, comandos, resultados y limitaciones
```

## Registro de supuestos de simulación (principales)
- Celda 5 m; vmax 0,05 m/s; batería 500 Wh; reserva 15 %; crítico 5 % (modo seguro con histéresis hasta la reserva);
  potencia base 25 W, tracción 90 W × (0,5 + 0,5·g/9,81) × factor de terreno; muestreo 25 W + instrumentos.
- Energía: panel 70 W a 1 UA solo de día (ciclo 60 pasos día / 30 noche donde aplica); RTG 45 W en Venus, Titán y
  gigantes; estación de recarga de 60 W en cada refugio; hibernación al 40 % de la potencia base + calefactor 10 W si
  la noche es más fría que −30 °C. El margen de retorno incluye la energía para sobrevivir una noche.
- Térmica: relajación exponencial hacia la temperatura ambiente (τ = 20 h); tolerancia del hardware 85 °C (S10).
  Venus: desgaste corrosivo 0,6 %/paso; aborto bajo 30 % de estado mecánico (S11).
- Barranco: caída ≥ 2,0 m por definición; el lidar lo confirma con ≥ 2 lecturas > 1,5 m que sean mayoría; veto con
  P(barranco) ≥ 0,20 (0,10 sin lidar); un destino con peligro probable se remide hasta tener 3 lecturas (S16).
- Vuelco: terreno peligroso a v > 0,5·vmax con probabilidad 0,6·(v − 0,5); deslizamiento por clase × v.
- Modo sonda: el mismo motor 2D con clases atmosféricas (calma, turbulencia, cizalladura, tormenta, zona letal),
  sin efecto de la gravedad en el gasto; ráfagas desvían la trayectoria.
- Pesos del fitness (ciencia 1,0; distancia 0,1; energía 0,2; riesgo 0,3; tiempo 0,1), reglas difusas, riesgos y
  factores de energía por clase, catálogo de instrumentos y límite de masa (12 kg): valores pedagógicos.

## Límites del modelo
- Física de cuadrícula 4-conexa; sin dinámica continua. La posición usada para navegar es exacta: el odómetro
  informa una deriva del 2 % pero no hay localización con error acumulado.
- La RNA usa rasgos sintéticos del mismo generador que el simulador: su desempeño no se transfiere a sensores reales.
  Vibración y radiación se miden y registran, pero no son entradas de la RNA.
- El AG siembra su población con el plan voraz y el plan vacío (además de individuos aleatorios); por eso nunca es
  peor que el voraz en su propio fitness, lo que se declara al comparar con la ablación `sin_ag`.
- Interfaz verificada programáticamente (callbacks, Play, exportación) y ejecutando el notebook con nbclient; el
  renderizado visual de los widgets en Colab real queda por comprobar (ver `INFORME.md`).
