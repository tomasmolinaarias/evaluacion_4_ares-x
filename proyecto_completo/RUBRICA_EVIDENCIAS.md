# ARES-X — Dónde se evidencia cada indicador de la rúbrica

Mapa hecho contra «ARES_X_Rubrica_Detallada_Mejorada.pdf» (26 indicadores, 100 puntos). Es una guía de dónde mirar,
**no una autocalificación**: la nota la asigna el docente. Detalle de requisitos: `TRAZABILIDAD.md`; cifras: `INFORME.md`.

| Criterio / indicador | Pts | Evidencia |
|---|---|---|
| **1. Arquitectura y conexión** | 8 | `ares_x/supervisor.py` (`Mission.paso`: sensores → RNA → difuso/AG → supervisor → física → bitácora); notebook §3–§8 |
| **1. Influencia causal** | 9 | `exports/pruebas_causales.csv`; `tests/test_causalidad.py`; hooks `intervenciones` |
| **1. Supervisor y auditoría** | 8 | `SafetySupervisor` S1–S16 con código de motivo; `ares_x/logger.py`; `tests/test_seguridad.py` |
| **2. Datos y partición** | 4 | `perception.py`: datos sintéticos, partición 60/15/15 **por mapa**; `exports/rna_metricas.json` |
| **2. Modelo y entrenamiento** | 5 | MLP 32-16 (2 capas ocultas), CPU, baselines (mayoritaria y umbrales); `exports/capturas/rna_entrenamiento.png` |
| **2. Métricas y diagnóstico** | 4 | macro-F1, recall de barrancos, ECE, matriz: `rna_metricas.json`, `capturas/rna_matriz_confusion.png` |
| **2. Predicción conectada** | 2 | probabilidades → creencia del mapa → costos A*, entradas del difuso, veto S3; Laboratorio RNA |
| **3. Variables y membresías** | 4 | `fuzzy.py`: 9 variables, 3–4 conjuntos cada una; curvas en Laboratorio Difuso |
| **3. Base de reglas** | 4 | 23 reglas justificadas (`describir_regla`), cobertura verificada; `tests/test_fuzzy.py` |
| **3. Inferencia y salida** | 4 | Mamdani min–max + centroide; `capturas/difuso_distancia_1m.png` |
| **3. Casos límite** | 3 | NaN → velocidad 0 / `sin_reglas`; CA-05 (10 m → 1 m) |
| **4. Codificación y factibilidad** | 3 | `genetic.py`: permutación + máscara + dwell + instrumentos, reparación/penalización |
| **4. Operadores evolutivos** | 4 | pob. 30, 30 gen., torneo, cruce, mutación, elitismo; `exports/ag_ultimo_plan.json` |
| **4. Fitness y restricciones** | 4 | desglose ciencia/distancia/energía/riesgo/tiempo, pesos configurables |
| **4. Rutas y evolución** | 4 | curva de fitness, ≥3 cromosomas en gen. 5 (CA-04), viajero + mochila; `capturas/ag_generacion_5.png` |
| **5. Mundo y física** | 3 | `world.py`, `sensors.py`, 18 perfiles en `config.py` |
| **5. Seguridad y estados** | 4 | máquina de estados, S1–S16, modo seguro con histéresis |
| **5. Fallos y bordes** | 3 | `tests/test_seguridad.py`, `test_config.py`: NaN, 0 % batería, sin ruta, barranco, eventos simultáneos, sonda |
| **6. Mapa y telemetría** | 4 | `app.py` + escena 3D; ruta planificada vs ejecutada; `capturas/mapa_demo.png`, `telemetria_demo.png` |
| **6. Control operativo** | 3 | Play/pausa/paso/reiniciar, eventos, barranco por clic; `tests/test_app.py` |
| **6. Inspección** | 3 | Laboratorios RNA/Difuso/AG «en vivo», comparación de políticas, bitácora exportable |
| **7. Experimentos con semillas** | 2 | 20 semillas × 4 escenarios × 6 políticas: `exports/experimentos_resumen.csv` (media, mediana, desv., IQR) |
| **7. Baselines y ablaciones** | 2 | `control_distancia`, `ag_puro`, `sin_rna`, `sin_difuso`, `sin_ag`: `diferencias_pareadas.csv` |
| **7. Registros y exportación** | 1 | CSV + JSON por misión, ahora con `meta.entorno` (versiones de Python y librerías) y semilla en `config` |
| **8. Defensa individual** | 3 | **Pendiente (humano)**: video/demo 6–8 min. El Centro de Control trae modo «defensa» con tarjeta guía |
| **8. Uso crítico de IA** | 2 | **Pendiente (humano)**: completar aportes y registro de prompts (`INFORME.md` §6) |

## Casos de aceptación
CA-01…CA-08: pruebas nombradas en `TRAZABILIDAD.md` (todas «Cumplido»).

## Lo que la rúbrica pide y el código no puede dar
1. Registro de prompts y aportes por integrante.
2. Video o demostración en vivo de 6–8 min y defensa con perturbación del docente.
3. Prueba en Google Colab real (solo verificado con Jupyter local).
