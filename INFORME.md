# Informe técnico breve — ARES-X v1.0

Simulación académica ficticia. Cifras de la ejecución local del 2026-11-03 (L450, Debian 13, CPU de 4 núcleos,
Python 3.13.5, numpy 2.5.4, pandas 3.1.0, scikit-learn 1.9.1, matplotlib 3.11.2, ipywidgets 8.1.9). Logs crudos en
`evidencias/`; datos en `exports/`.

## 1. Arquitectura y decisiones de diseño
- **Fuente única** en `ares_x/` (9 clases pedidas + `Mission` como controlador). `build_notebook.py` genera
  `ARES_X.ipynb` con celdas `%%writefile`, así el notebook corre en Colab sin subir archivos.
- **Mundo verdadero vs creencia**: el rover nunca lee el terreno real; ve rasgos ruidosos (cámara, lidar) y 20
  lecturas de telemetría con NaN, saturación y lecturas imposibles. La RNA actualiza una creencia por celda (fusión
  log-lineal) y el lidar confirma barrancos solo con lecturas repetidas.
- **RNA**: MLP 9-32-16-5 (ReLU, softmax), 5 clases agregables a libre/obstáculo/barranco; datos de 60/15/15 mapas
  distintos; `explicar()` recalcula a mano el recorrido entrada → normalización → capas → probabilidades.
- **Difuso**: Mamdani con 6 entradas (distancia a riesgo, batería, inclinación, temperatura interior, riesgo RNA,
  incertidumbre), 3 salidas (velocidad, cautela, retorno), 23 reglas justificadas con cobertura total verificada
  (15 625 combinaciones) y salida de respaldo cuando no hay reglas.
- **AG**: cromosoma permutación + máscara + dwell + bits de instrumentos (viajero, mochila de muestras, mochila de
  instrumentos por masa); fitness normalizado y desglosado; operaciones de cada generación registradas.
- **Supervisor**: 16 reglas duras con código de motivo; el AG se recalcula al iniciar, al llegar a un objetivo, ante un
  bloqueo cercano de la ruta o un evento grave.
- **Causalidad**: hooks `intervenciones` alteran solo la salida de una técnica con el mismo mundo y semilla.
- **Escena 3D en vivo** (añadida tras la demostración del profesor): widget anywidget + Three.js que recibe por paso el
  estado serializado desde Python (`vista3d.py`) y dibuja relieve, rover o sonda animados, rutas, barrancos, refugios,
  objetivos, partículas (polvo, tormenta, meteorito, muestreo, recarga, ráfagas), día/noche, cámara orbital con zoom y
  paneles HUD; sus botones envían órdenes a la misma simulación. No contiene lógica de decisión.

## 2. Comandos ejecutados (todos con salida 0)
```bash
cd ~/proyectos/ares-x
.venv/bin/python -m pytest -q -p no:cacheprovider tests      # 188 passed in 158.19s
.venv/bin/python verificar.py                                # "OK verificación completa en 447.0 s"
.venv/bin/python build_notebook.py                           # "ARES_X.ipynb generado con 80 celdas"
# ejecución del notebook completo, sin intervención, con nbclient (kernel python3):
#   NOTEBOOK OK 602.8 s · 0 celdas con error · pytest dentro del notebook: código 0 (1 skipped: la prueba que lee build_notebook.py)
# entorno limpio tipo Colab (venv vacío; la 1.ª celda instala dependencias): NOTEBOOK OK 984.4 s · 0 errores
```

## 3. Resultados observados
**RNA** (`exports/rna_metricas.json`, 4 650 celdas de 15 mapas no vistos): accuracy 0,944; macro-F1 0,914 (3 clases:
0,963); recall de barrancos 0,959 y 0,977 con el umbral de veto (P ≥ 0,20); ECE 0,007. Baselines: clase mayoritaria
macro-F1 0,141; umbrales manuales macro-F1 0,739. Entrenamiento offline 11,5 s.

**Difuso (CA-05)**: con riesgo 0,8, distancia 10 m → velocidad 0,300 (reglas R7, R19); 1 m → 0,217 (R7, R10, R11,
R19). Entradas NaN → velocidad 0, cautela 1, retorno 1 y `sin_reglas` en las tres salidas.

**AG**: generación 5 con ≥3 cromosomas y operaciones efectivas (`exports/ag_ultimo_plan.json`); estabilidad ante la
semilla del AG en el mismo problema: fitness 0,3008 ± 0,0096 (10 semillas).

**Pruebas causales** (`exports/pruebas_causales.csv`, semilla 7): forzar «barranco» en la RNA, velocidad 0,05 o
retorno 1,0 en el difuso, e invertir el orden del AG cambian la decisión y la trayectoria de 40 pasos; el control con
intervenciones identidad no cambia nada.

**Experimentos** (`exports/experimentos_*.csv`; 4 escenarios × 20 semillas × 6 políticas = 480 misiones en 418 s):
- **0 violaciones de seguridad** (caídas, vuelcos, colisiones, entradas a barranco confirmado) en el híbrido y las
  ablaciones; la línea base `control_distancia` tuvo 2 caídas en 80 misiones (semilla 116). Batería mínima observada
  3,2 % (nunca negativa). Cifras repetidas el 2026-12-02 tras corregir la saturación del sensor de proximidad.
- Éxito: híbrido, `sin_rna`, `sin_difuso` y `ag_puro` 80/80; `sin_ag` 78/80; `control_distancia` 74/80. Los 8 no-éxitos:
  6 ABORTADA por límite de 300 pasos y 2 caídas de `control_distancia`.
- Fracción de ciencia media del híbrido: 0,932 (llanura), 0,930 (accidentado), 0,926 (tormenta), 0,899 (Júpiter-sonda).
- Diferencias pareadas vs híbrido con IC 95 % bootstrap: **sin AG** −0,079 a −0,097 en Marte (IC excluyen 0) y −0,102
  en Júpiter; **ruta más corta** −0,079 a −0,110 en Marte. **Sin RNA** y **sin difuso**: en 6 de 8 comparaciones el IC
  cruza 0 (excepciones pequeñas: sin RNA en Marte-llanura −0,012; sin difuso en Júpiter −0,026); el difuso deja más
  batería final (híbrido 50–55 % vs `sin_difuso` 45–48 %) y gasta menos energía; sin RNA se gastan +85 Wh.
- Tiempo de decisión online medio por paso: 36–40 ms con AG (incluye replanificaciones, ~3 s de AG por misión) y
  10–13 ms sin AG; entrenamiento offline aparte (11,5 s).

**Lectura honesta**: en este simulador el supervisor de seguridad evita los accidentes del híbrido y de las ablaciones,
así que el aporte de la RNA y del difuso no aparece como más éxito ni más ciencia, sino como decisiones distintas
(demostradas causalmente) y como menor consumo de energía. El AG aparece con más ciencia solo frente a una línea base de muestreo fijo (ver corrección).

**Corrección del 2026-12-01/02:** esa ventaja del AG depende de que la línea base voraz muestrea con tiempo fijo 0,6.
Con 1,0 la voraz recoge más ciencia que el híbrido (0,990 frente a 0,922) gastando más energía (618 frente a 553 Wh).
El AG equilibra ciencia, energía y tiempo; no maximiza ciencia. Ver `herramientas/sensibilidad.py` y
`exports/sensibilidad.json`.

## 4. Fallas encontradas durante la verificación y corregidas
1. Falsos barrancos confirmados por ruido de lidar en tormenta dejaban al rover sin ruta → confirmación con lecturas
   repetidas y mayoritarias.
2. Oscilación en el umbral de batería crítica → histéresis del modo seguro hasta la reserva.
3. Caída en un barranco observado una sola vez con lidar ruidoso (tormenta, semilla 113) → regla S16 (remedir hasta
   3 lecturas si el peligro es probable); prueba de regresión.
4. Agotamiento de batería en la noche marciana (baseline de ruta más corta) → el margen de retorno incluye la energía
   para sobrevivir una noche; prueba de regresión.
5. CA-03: con 12 % en la base la misión terminaba sin ciencia → recarga en el refugio y replanificación al terminar.
6. Reglas difusas «inclinación plana → rápida» incondicionales (entrega de un subagente) subían la velocidad aun con
   riesgo alto → reemplazadas por reglas condicionadas.

**Escena 3D**: probada en navegador (Chromium) sobre JupyterLab 4.6 por la URL de Tailscale: Marte con rover,
Júpiter con sonda, tormenta y meteorito con veto S12, noche forzada con faros, y Play/Pausa desde los botones 3D
(la simulación avanza en vivo y se detiene al pausar). La verificación numérica (480 misiones) es anterior a la vista
3D, que solo dibuja y no cambia decisiones.

## 5. Limitaciones y pendientes
- **Pendiente en Colab real**: ejecutar `ARES_X.ipynb` en Colab gratuito, anotar versiones/tiempos y comprobar el
  renderizado de los widgets y de la escena 3D (anywidget en Colab requiere el gestor de widgets que activa la primera
  celda y conexión a internet para Three.js) (aquí se verificaron por código y ejecutando el notebook con nbclient, sin navegador).
  Colab tiene 2 núcleos: el experimento tardará más que los 7 min locales.
- Localización exacta (el odómetro informa deriva pero no afecta la navegación); física de cuadrícula 4-conexa.
- Corregido el 2026-12-02: la proximidad saturada en 20 m se marcaba inválida por el ruido y activaba S14 sin necesidad
  (6,8 % de los pasos del híbrido). Los experimentos se repitieron; las cifras de §3 anteriores a esa fecha cambiaron
  (ver `exports/` y el informe Word).
- La RNA no recibe vibración ni radiación (se miden y registran); su desempeño no se transfiere a sensores reales.
- El AG siembra la población con el plan voraz: nunca es peor que el voraz en su propio fitness.
- Video de 6–8 min, defensa oral y registro de prompts por estudiante: actividades humanas pendientes.

## 6. Aportes individuales y uso de IA generativa
- Aportes individuales: *a completar por cada integrante del equipo*.
- Declaración: el código, las pruebas y la documentación se generaron con asistentes de IA (Claude como
  coordinador y revisor; subagentes GPT para el controlador difuso, el AG y la interfaz), con revisión, corrección y
  verificación por ejecución real descritas arriba. Cada estudiante debe poder explicar una predicción RNA, una regla
  difusa y una operación genética (§17 del documento).
