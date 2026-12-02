# Matriz de trazabilidad — ARES-X vs «Caso_Uso_Rover_IA_Hibrida_Evaluacion.pdf» (v1.0, 30-10-2026)

Estados: **Cumplido** = implementado y cubierto por una prueba o evidencia ejecutada · **Adaptado** = cumplido con una
decisión de diseño distinta a la sugerida (se explica) · **Parcial** = cubierto en parte · **Pendiente** = no
implementado o fuera del alcance del software (requiere acción humana o ejecución en Colab).
Pruebas: `tests/<archivo>::<prueba>`. Evidencias: archivos en `exports/` generados por `verificar.py`.
Cifras de la última ejecución: ver `INFORME.md`.

## 1. Requisitos funcionales (§7)

| ID | Requisito | Implementación | Prueba / evidencia | Estado |
|---|---|---|---|---|
| RF-01 | Configurar planeta, modo, mapa, dificultad y semilla; validar rover/sonda | `config.py`: `MissionConfig`, `ESCENARIOS` (dificultad fácil/media/difícil), `compatibilidad`, `validar_config`; `Dashboard` | `test_config.py` (todas), `test_aceptacion::test_ca07_jupiter_ruedas_bloqueado` | Cumplido |
| RF-02 | Mapas 2D con elevación, obstáculos, recursos, refugios y sitios científicos; obstáculos manuales | `world.py`: `generar_terreno` (clases + elevación), refugios con estación de recarga, objetivos; `Mission.agregar_obstaculo` / `mover_obstaculo`; botones del Dashboard | `test_seguridad::test_ca02_barranco_bajo_la_siguiente_casilla`, `test_dashboard::test_widgets_controles_de_mapa_y_planeta_sonda` | Cumplido («recursos» = estaciones de recarga en refugios) |
| RF-03 | Ciclos observación/decisión/acción, duración de paso configurable, sensores ruidosos | `Mission.paso` (orden §11), `SimParams.t_espera_s`, duración física por velocidad; `SensorSuite` | `test_aceptacion::test_ca01_navegacion_normal_marte`, `test_seguridad::test_lecturas_invalidas_se_marcan` | Cumplido (duración configurable por código/`SimParams`, sin widget propio) |
| RF-04 | RNA real con prueba separada, datos sintéticos sin fuga | `perception.py`: 60/15/15 mapas con semillas disjuntas, MLP 32-16 ReLU/softmax | `test_rna.py` (6 pruebas), `exports/rna_metricas.json` | Cumplido |
| RF-05 | ≥3 conjuntos por variable difusa y ≥8 reglas documentadas | `fuzzy.py`: 6 entradas (3–4 términos), 3 salidas, 23 reglas con justificación | `test_fuzzy::test_reglas_identificadas_justificadas_y_ejemplos_documentados` | Cumplido |
| RF-06 | Desdifusificación numérica y activación de reglas | Centroide discreto (201 puntos); `reglas_activadas` con grados | `test_fuzzy.py`, `test_aceptacion::test_ca05_diagnostico_difuso_distancia_10_a_1` | Cumplido |
| RF-07 | AG con selección, cruce, mutación, elitismo, restricciones; ≥3 rutas candidatas | `genetic.py`: torneo, OX/uniforme/aritmético, intercambio/inversión/bit-flip/gauss, elitismo 2, penalizaciones; `candidatos(gen, n)` + ruta decodificada del plan | `test_genetic.py` (17), `test_aceptacion::test_ca04_diagnostico_genetico_generacion_5` | Cumplido |
| RF-08 | Registro por paso: señales, probabilidades RNA, grados difusos, salida crisp, fitness, ruta, acción, explicación | `Mission.paso` → registro con `telemetria`, `rna`, `difuso`, `plan_fitness`, `plan_orden`, `codigo`, `vetos`, `motivos`, `explicacion`; `MissionLogger` | `test_aceptacion::test_ca01_navegacion_normal_marte`, `exports/traza_demo.json` | Cumplido |
| RF-09 | Iniciar, pausar, paso a paso, reiniciar, modificar velocidad, inyectar eventos | `Dashboard`: `widgets.Play` (play/pausa) + slider de intervalo, «Un paso», «Ejecutar N», «Reiniciar», eventos encolables | `test_dashboard::test_jupiter_rover_advierte_superficie_y_play_avanza` y demás | Cumplido (verificado sin navegador; ver Pendientes Colab) |
| RF-10 | Ruta ejecutada vs planificada, estado y eventos en el mismo mapa | `viz.plot_mapa` y escena 3D `vista3d` (planificada en puntos naranjos, ejecutada como tubo cian, barrancos, refugios, obstáculos FICCIÓN, destino) | `exports/capturas/mapa_demo.png`, `test_dashboard::test_visualizaciones_tablas_y_metricas_de_lab` | Cumplido |
| RF-11 | Evolución del fitness y pérdida/precisión de RNA con control de iteraciones | `viz.plot_ag(res, gen)` + slider de generación; `viz.plot_rna_entrenamiento(metricas, epoca)` + slider de época | `exports/capturas/ag_generacion_5.png`, `rna_entrenamiento.png` | Cumplido |
| RF-12 | Exportar trazas CSV y configuración/resultados JSON; guardar semillas y versiones | `MissionLogger.exportar` (CSV + JSON sin NaN), `verificar.py` (`entorno_verificado.json`) | `exports/traza_demo.csv/.json`, `exports/entorno_verificado.json` | Cumplido |
| RF-13 | Fallos de sensores, pérdida de enlace y modo seguro sin excepción | `SensorSuite` (NaN, -999, 0, inf), S1/S4/S14, enlace con órdenes retenidas | `test_seguridad::test_fallan_todos_los_sensores_de_navegacion_no_avanza`, `::test_baja_conectividad_retiene_y_luego_aplica_ordenes`, `::test_fallo_de_sensor_de_bateria_usa_modelo_interno` | Cumplido |
| RF-14 | Híbrido vs ≥2 ablaciones | `VARIANTES`: `sin_rna`, `sin_difuso`, `sin_ag` | `exports/experimentos_resumen.csv`, `diferencias_pareadas.csv` | Cumplido |
| RF-15 | ≥20 semillas por escenario con dispersión | `experiments.py`: 4 escenarios × 20 semillas × 6 políticas; media, mediana, desv, IQR, min, max; IC 95 % bootstrap pareado | `exports/experimentos_crudos.csv` (480 filas) | Cumplido |
| RF-16 | Colab gratuito CPU, dependencias sin pago ni claves | numpy, pandas, matplotlib, scikit-learn, ipywidgets; notebook autocontenido (`%%writefile`) | Ejecución local de punta a punta con nbclient (ver INFORME) | Parcial: verificado en local; **pendiente ejecutar en Colab real** |

## 2. Casos de aceptación (§13)

| ID | Caso | Prueba | Estado |
|---|---|---|---|
| CA-01 | Marte reproducible, ≥10 pasos con telemetría e historial | `test_aceptacion::test_ca01_navegacion_normal_marte` | Cumplido |
| CA-02 | Precipicio frente al rover: detener antes, RNA, difuso, supervisor, replanificar | `test_seguridad::test_ca02_barranco_bajo_la_siguiente_casilla`; notebook §8 | Cumplido |
| CA-03 | Batería inicial 12 %: refugio alcanzable o explicación formal | `test_seguridad::test_ca03_bateria_12_prioriza_refugio`, `::test_bateria_1pct_refugio_lejano_declara_inalcanzable` | Cumplido |
| CA-04 | Generación 5: ≥3 cromosomas, fitness y cruce/mutación efectiva | `test_aceptacion::test_ca04_diagnostico_genetico_generacion_5`, `test_dashboard::test_laboratorio_genetico_generacion_5_y_mostrar`, `exports/ag_ultimo_plan.json` | Cumplido |
| CA-05 | Distancia 10 m → 1 m: curvas, reglas y velocidad cambian | `test_aceptacion::test_ca05_diagnostico_difuso_distancia_10_a_1`, `test_fuzzy` (CA-05), `exports/capturas/difuso_distancia_1m.png` | Cumplido |
| CA-06 | Modificar rasgos actualiza probabilidades; prueba y recall de barrancos consultables | `test_rna::test_modificar_rasgos_actualiza_probabilidades_y_recorrido_manual`, Laboratorio RNA | Cumplido |
| CA-07 | Júpiter + ruedas bloqueado con explicación y propuesta de sonda | `test_config::test_rover_de_ruedas_rechazado_en_gigantes`, `test_dashboard` | Cumplido |
| CA-08 | Misma semilla, técnica desactivada, exportar métricas y trazas | `test_aceptacion::test_ca08_experimento_controlado_misma_semilla`, `Dashboard.comparar_ablaciones` | Cumplido |

## 3. Condiciones de borde y pruebas obligatorias (§12)

| ID | Condición | Prueba | Estado |
|---|---|---|---|
| B-01 | Batería 0 %: no mover, fin o modo seguro, nunca negativa | `test_bateria_0_lejos_de_refugio_fracasa_sin_negativos`, `test_bateria_0_en_refugio_no_mueve_y_recarga_en_modo_seguro`, `test_bateria_sin_generacion_llega_a_cero_sin_negativos` | Cumplido |
| B-02 | Batería 1 % y refugio lejano: declarar inalcanzable | `test_bateria_1pct_refugio_lejano_declara_inalcanzable` | Cumplido |
| B-03 | Distancia sensor = 0 / NaN / inf: validación, frenado si crítico | `test_distancia_sensor_invalida_se_rechaza`, `test_distancia_invalida_frena_preventivamente` | Cumplido |
| B-04 | Todos los sensores de navegación fallan: no avanzar a ciegas | `test_fallan_todos_los_sensores_de_navegacion_no_avanza` | Cumplido |
| B-05 | Barranco debajo de la siguiente casilla | `test_ca02_barranco_bajo_la_siguiente_casilla`, `test_regresion_barranco_visto_una_vez_en_tormenta` | Cumplido |
| B-06 | No existe ruta al objetivo: reportar, ofrecer retorno/espera | `test_no_existe_ruta_reporta_sin_solucion`, `test_objetivo_inalcanzable_se_reporta` | Cumplido |
| B-07 | Mutación produce coordenada inválida | El genoma no usa coordenadas (permutación/máscara/dwell/bits); dwell se repara por recorte, tramos inviables se penalizan; `test_genetic` (OX válido, dominio de dwell) | Adaptado |
| B-08 | AG sin mejora en 10 generaciones: parada temprana opcional, mejor factible | `GeneticPlanner(paciencia=...)`; `test_genetic` (paciencia) | Cumplido (desactivada por defecto para cumplir ≥30 generaciones) |
| B-09 | RNA con baja confianza: fusión con sensor determinista y modo conservador | Fusión log-lineal + confirmación por lidar repetida; S7/S16; `test_rna_baja_confianza_modo_conservador` | Cumplido |
| B-10 | Reglas difusas sin activación: fallback documentado | `SALIDA_SIN_REGLAS` + S2; `test_fuzzy` (NaN y base reducida) | Cumplido |
| B-11 | Temperatura sobre tolerancia del hardware: abortar/aislar | Modelo térmico + S10; `test_temperatura_excede_tolerancia_venus_aborta` | Cumplido |
| B-12 | Modo rover en Júpiter impide la simulación | `test_config`, `test_dashboard` | Cumplido |
| B-13 | Eventos simultáneos (meteorito y batería baja) deterministas | `test_eventos_simultaneos_meteorito_y_bateria_baja_deterministas` | Cumplido |
| B-14 | Misma semilla y configuración → traza equivalente | `test_reproducibilidad_misma_semilla`, `Dashboard.reejecutar_misma_semilla` | Cumplido |
| B-15 | Configuración imposible o NaN en slider: mensaje legible | `test_configuraciones_invalidas_rechazadas_con_mensaje` (incluye NaN/inf) | Cumplido |
| B-16 | Mapa sin sitios científicos: solo retorno, sin dividir por cero | `test_mapa_sin_sitios_cientificos`, `test_genetic` (k=0) | Cumplido |

## 4. Alcance planetario y reglas científicas (§3)

| ID | Requisito | Implementación / prueba | Estado |
|---|---|---|---|
| P-01 | Perfiles de los 8 planetas (más 10 cuerpos extra: Luna, Titán, Ío, Europa, Ganímedes, Calisto, Encélado, Tritón, Plutón, Ceres) con valores de referencia | `PLANETAS`, `apariencia.py`, `fichas_planetas.json`; `tests/test_planetas.py` | Cumplido |
| P-02 | Gigantes: modo sonda o no factible para ruedas | `compatibilidad`; `test_rover_de_ruedas_rechazado_en_gigantes`, `test_sonda_en_jupiter_con_rafagas` | Cumplido |
| P-03 | Venus: solo misión breve, corrosión, temperatura | Modelo térmico + `desgaste_corrosivo_pct` + evento `corrosion_acida`; `test_temperatura_excede_tolerancia_venus_aborta` | Cumplido |
| P-04 | Valores operacionales etiquetados «supuesto de simulación» | `SimParams`, comentarios, README | Cumplido |
| P-05 | Señal anómala nunca confirma vida | Nota del objetivo y del evento; `test_eventos_simultaneos_meteorito_y_bateria_baja_deterministas` | Cumplido |
| P-06 | Alienígenas solo ficción opcional | `ficcion_alienigena` (desactivada), etiqueta FICCIÓN, obstáculo dinámico; `test_ficcion_alienigena_obstaculo_dinamico_etiquetado` | Cumplido |
| P-07 | O2 ambiental vs almacenado / no respiración | `nota_o2`; sensor de gases; `test_oxigeno_ambiental_no_es_respirable` | Cumplido |

## 5. Arquitectura, sensores, eventos y estados (§4, §5, §6, §11)

| ID | Requisito | Implementación / prueba | Estado |
|---|---|---|---|
| A-01 | Flujo obligatorio por paso; AG solo al llegar, bloqueo o evento grave | `Mission.paso`; replan por inicio, objetivo alcanzado, bloqueo cercano y eventos graves (`exports/traza_demo.json` → `planes[].motivo`) | Cumplido |
| A-02 | Condición de auditoría: alterar una salida cambia la decisión | `experiments.pruebas_causales` (+ control identidad); `test_causalidad.py` | Cumplido |
| A-03 | RNA: entradas distancias, pendiente, vibración, textura, temperatura, radiación; salida libre/obstáculo/barranco | 7 rasgos (pendiente, rugosidad, albedo, textura, inercia térmica, caída, granularidad) + máscaras; 5 clases agregables a 3 (`probs_3clases`, F1 3 clases) | Adaptado: vibración y radiación se miden y registran pero no entran a la RNA |
| A-04 | Difuso: batería, distancia, pendiente, temperatura → velocidad y cautela | Entradas + riesgo e incertidumbre; salidas velocidad, cautela (pondera el riesgo en A* y dispara ALERTA) y retorno | Cumplido |
| A-05 | AG: mapa estimado, puntos científicos, batería, costos/riesgo → rutas | Matrices sobre la creencia de la RNA; ruta decodificada por A*; `ag_puro` usa mapa fijo | Cumplido |
| A-06 | Supervisor: avanzar, detener, recargar, volver, replanificar con restricción que bloqueó | Acciones `mover`, `esperar`, `recargar`, `modo_seguro`, meta `refugio`; `codigo` y `vetos` por paso | Cumplido |
| S-01…S-13 | Sensores §5 | Proximidad, lidar/altimetría, inclinómetro, acelerómetro, termómetro ext/int, radiación, presión, gases, visibilidad, cámara, batería/potencia, odómetro/rumbo, estado mecánico/enlace (`sensors.TELEMETRIA`) | Parcial: el odómetro informa deriva (2 %) pero la posición usada para navegar es exacta (sin localización con error) |
| E-01…E-13 | Eventos §6 (barranco, batería baja, día/noche, sismo, meteorito, tormenta, corrosión, señal, alienígena, fallo, baja conectividad, ráfaga) | `World.aplicar_evento` + efectos en `Mission`; pruebas de sismo, meteorito, baja conectividad, ficción, señal | Cumplido |
| M-01 | Máquina de estados §11 | Estados CONFIGURACION, EXPLORACION, ALERTA, REPLANIFICACION, REFUGIO, MODO_SEGURO, EXITO, FRACASO (+ MUESTREO, PAUSADA, ABORTADA) | Cumplido |

## 6. Algoritmos (§10) y experimentación (§14)

| ID | Requisito | Implementación / evidencia | Estado |
|---|---|---|---|
| N-01 | MLP dos capas ocultas 32/16, ReLU, softmax; baseline, matriz de confusión, macro-F1, recall de barrancos, calibración | `rna_metricas.json` (baseline mayoritaria y por umbrales, ECE, Brier) | Cumplido |
| N-02 | Evidencia: entrada → normalización → activaciones → probabilidades → acción | `NeuralPerception.explicar` (verificado contra `predict_proba`), Laboratorio RNA | Cumplido |
| F-01 | Triangulares/trapezoidales, Mamdani min–max, centroide, universo y punto de entrada visibles, caso con varias reglas | `viz.plot_difuso`, `test_fuzzy` | Cumplido |
| G-01 | Población ≥30, generaciones ≥30, torneo, cruce, mutación, elitismo, semilla | `GeneticPlanner(30, 30)`; `test_genetic` | Cumplido |
| G-02 | Fitness normalizado con pesos configurables y desglose por candidato | `PESOS_DEFAULT`, `MissionConfig.pesos_ag`, sliders del Dashboard; `comp` con crudos y normalizados | Cumplido |
| G-03 | Restricciones duras: precipicio confirmado, límite térmico, batería para zona segura, salir del mapa, colisión | Tramos por A*/Dijkstra con celdas bloqueadas (inf) y presupuesto con retorno a refugio; límite térmico y colisión los aplica el supervisor (S10/S13) | Adaptado (térmico/colisión en el supervisor, no en el fitness) |
| G-04 | Al menos dos familias (laberinto, viajero, mochila) | Viajero (orden), mochila de muestras (energía) y de instrumentos (masa); laberinto vía factibilidad de camino | Cumplido |
| X-01 | ≥20 semillas, métricas con promedio/mediana/dispersión | `experimentos_resumen.csv` | Cumplido |
| X-02 | Métricas: éxito, colisiones, barrancos evitados, energía restante, distancia, ciencia, replanteamientos, tiempo, violaciones | `Mission.resumen` | Cumplido |
| X-03 | Baselines: ruta de menor distancia sin riesgos, AG puro con riesgos fijos, híbrido, dos ablaciones | `control_distancia`, `ag_puro`, `hibrido`, `sin_rna`, `sin_difuso`, `sin_ag` | Cumplido |
| X-04 | RNA recall/macro-F1; difuso continuidad; AG mejor fitness por generación y estabilidad de semilla | `rna_metricas.json`, `difuso_continuidad_distancia.png`, `ag_ultimo_plan.json`, `estabilidad_ag` | Cumplido |
| X-05 | Separar tiempos de entrenamiento (offline) y decisión (online) | `t_entrenamiento_s` vs `t_decision_ms_*`, `t_planificacion_ms_total` | Cumplido |

## 7. Entregables, interacción y defensa (§8, §9, §15, §17)

| ID | Requisito | Estado |
|---|---|---|
| D-01 | Notebook principal Colab | Cumplido en local (`ARES_X.ipynb`, ejecutado de punta a punta); **pendiente Colab real** |
| D-02 | Código modular con las 9 clases | Cumplido (`PlanetProfile`, `World`, `SensorSuite`, `NeuralPerception`, `FuzzyController`, `GeneticPlanner`, `SafetySupervisor`, `MissionLogger`, `Dashboard`) |
| D-03 | README con instalación, semilla de demostración, uso, límites y supuestos | Cumplido (`README.md`) |
| D-04 | Dataset generado por el notebook y métricas RNA | Cumplido |
| D-05 | Exportación de una misión CSV/JSON con configuración, pasos y motivos; capturas de vistas | Cumplido (`exports/traza_demo.*`, `exports/ares_x_*.csv/json`, `exports/reporte_ejemplo.html`, `exports/capturas/*.png`) |
| D-06 | Informe técnico breve (incluye uso de IA generativa) | Cumplido (`INFORME.md`); «aportes individuales» debe completarlo cada estudiante |
| D-07 | Video/demostración 6–8 min y defensa oral individual | **Pendiente** (actividad humana, fuera del software) |
| I-01 | Paneles A–E y laboratorios RNA/Difuso/Genético/Comparación | Cumplido: `Dashboard` (8 pestañas) y app de una sola pantalla `AppAresX` (escena 3D al centro; misión a la izquierda; telemetría, IA en vivo, eventos y bitácora filtrable/exportable a la derecha; laboratorios en ventana compacta). `tests/test_app.py`, `tests/test_vista3d.py` |
| I-03 | Visualización 3D en vivo como la demostrada en clase (relieve, rover, movimiento, partículas, cámara y zoom) | Cumplido en JupyterLab local, verificado en navegador (18 cuerpos, rover REC-BOT 700 y sonda; cámaras seguir/persecución/primera persona/cine); **pendiente probar en Colab** |
| I-04 | Reporte de misión para el informe (§15) | Cumplido: botón «📄 Reporte» → HTML autocontenido imprimible a PDF con métricas reales, mapa, telemetría, RNA, difuso, AG, vetos y supuestos (`ares_x/reporte.py`, `tests/test_reporte.py`) |
| I-05 | Apoyo a la demostración 6–8 min (§15, §17) | Cumplido como herramienta: «🎓 Defensa oral» recorre 14 pasos con evento inyectado, las tres técnicas y las pruebas sorpresa (NaN/fallo de lidar, Marte → Júpiter, ablación). La exposición sigue siendo del estudiante (D-07) |
| I-02 | Interacciones mínimas §9 (planeta/sonda, batería inicial, barranco, eventos, noche, prioridades, un paso, iteración AG, regla difusa, reejecutar) | Cumplido en `Dashboard` (`test_dashboard.py`) y en la app: tarjetas de 18 cuerpos con validación rover/sonda, sliders de batería y pesos de ciencia/riesgo, «Colocar / mover barranco» con clic en el terreno (agregar y desplazar), eventos (tormenta, sismo, fallo de sensor, noche…), «Un paso», generación del AG en Lab Genético, reglas en Lab Difuso, «Reejecutar con la misma semilla» en Comparar políticas (trazas idénticas). Verificado en navegador local; **pendiente en Colab** |
| R-01 | Registro de prompts relevantes y modificaciones propias (§17) | **Pendiente** (lo aporta cada estudiante) |
