# Informe de revisión y mejoras — ARES-X

**Proyecto revisado:** `ares-x/`  
**Base de contraste:** proyecto inicial `rovert/`, copia de referencia ARES-X y los dos PDF del docente (caso de uso y rúbrica analítica).  
**Fecha de revisión:** 16 de noviembre de 2026.

## Resumen ejecutivo

La versión revisada es una entrega mucho más completa y auditable que el prototipo inicial de `rovert/`. Pasa de un programa Python monolítico y un notebook a una aplicación modular con centro de control, laboratorios de IA, ejecución reproducible, resultados exportados, documentación para el docente y una copia del notebook ya ejecutado.

La mejora más importante para la pauta no es solo visual: hay pruebas automatizadas de la integración y ensayos controlados que intervienen por separado la RNA, el controlador difuso y el AG. La evidencia del informe muestra que esas intervenciones pueden cambiar decisiones o trayectorias. Esto responde directamente al requisito de causalidad del caso y a los 9 puntos de influencia causal de la rúbrica.

## Diferencias principales respecto del proyecto inicial `rovert/`

| Área | Proyecto inicial `rovert/` | Versión revisada `ares-x/` | Por qué mejora |
|---|---|---|---|
| Organización | Implementación principalmente concentrada en `ares_x.py`, con notebook y pruebas. | Paquete `ares_x/` separado por configuración, mundo, sensores, percepción, difuso, genética, supervisor, registro, interfaz y visualización. | Facilita encontrar, explicar, probar y mantener cada módulo durante la defensa. |
| Presentación | Notebook con centro de control y laboratorios. | Aplicación de una pantalla con paneles, controles, laboratorios en vivo y escena 3D, además de notebooks de ejecución y demostración. | Hace más observable la decisión y ofrece evidencia visual más cercana a la maqueta de la pauta. |
| Identidad del robot | Modelos iniciales de orugas y rover de seis ruedas con referencias visuales reconocibles. | Modelo original **ARES-X TALOS-6** seleccionado por defecto: chasis hexagonal bajo, seis ruedas independientes, alas solares laterales y corona de sensores. | Da identidad visual propia al proyecto y evita presentar el rover como réplica de un vehículo real. |
| Alcance del escenario | Simulación principal en cuadrícula, centrada en la misión marciana. | Catálogo ampliado a 18 cuerpos y validación explícita de los modos rover/sonda; se documentan eventos específicos de algunos cuerpos. | Refuerza RF-01 y la fidelidad planetaria solicitada, evitando presentar gigantes gaseosos como superficies transitables. |
| Explicabilidad | Predicción, acción y bitácora disponibles en el prototipo. | La documentación y los laboratorios describen entradas, probabilidades, reglas, rutas candidatas, operaciones genéticas, supervisor y trazas por paso. | Permite inspeccionar el razonamiento y defender la conexión entre módulos, no solo mostrar una animación. |
| Pruebas | 32 pruebas unitarias en `pruebas_ares_x.py`, incluidos casos de aceptación y bordes. | 214 pruebas en `tests/`, cubriendo además configuración, seguridad, app, vista 3D, planetas, eventos, reporte y laboratorios. | Aumenta la cobertura de regresión y da evidencia sobre componentes que antes no estaban separados. |
| Experimentos | CSV con comparación de políticas de 20 semillas. | Evidencias organizadas en `exports/`: comparación de seis políticas, varios escenarios, pruebas causales, métricas RNA, trazas y reporte HTML. | Ayuda a respaldar resultados con registros reutilizables y comparaciones bajo semillas controladas. |
| Entrega | README y notebook ejecutado. | Añade `LEEME_PROFESOR.md`, `TRAZABILIDAD.md`, `INFORME.md`, `ARES_X_ejecutado.ipynb`, logs y capturas. | Reduce el tiempo para abrir, evaluar y localizar la evidencia. |

## Mejoras contrastadas con los PDF

- **Integración y causalidad:** `tests/test_causalidad.py` y `exports/pruebas_causales.csv` documentan intervenciones controladas. El informe registra cambios en decisión o trayectoria al intervenir la RNA, la velocidad/prioridad de retorno difusa y el orden del plan genético, junto a un control de identidad.
- **RNA:** `perception.py` implementa un MLP y métricas de test; el informe registra particiones por mapas, matriz de confusión, macro-F1 y recall de barrancos. Las cifras reportadas en la evidencia son `macro-F1 = 0,9144` y `recall de barranco = 0,9588` (test), con el umbral de veto `0,9765`.
- **Lógica difusa:** `fuzzy.py` describe seis entradas, tres salidas y 23 reglas. Se documentan inferencia Mamdani, centroide, reglas activadas y un caso de ausencia de reglas/entradas inválidas. En la evidencia CA-05, reducir distancia de 10 m a 1 m cambia la velocidad de 0,300 a 0,217.
- **AG:** `genetic.py` combina orden/selección de sitios y mochilas de muestras e instrumentos. La documentación indica población de 30, 30 generaciones, desglose de fitness y operaciones registradas; los experimentos comparan el híbrido con baselines y ablaciones.
- **Seguridad y bordes:** la máquina de estados y el supervisor registran motivos de veto. Las pruebas incluyen batería 0/1 %, barranco próximo, NaN, sensores críticos caídos, falta de ruta, temperatura, modo incompatible y eventos simultáneos.
- **Reproducibilidad:** hay semillas, trazas CSV/JSON, versiones y comparación de 4 escenarios × 20 semillas × 6 políticas (480 misiones) en el informe/logs. La evidencia reporta cero violaciones de seguridad en ese conjunto; es un resultado del simulador y no una garantía física.
- **Colab:** el notebook es autocontenido y la guía indica ejecución CPU. La ejecución limpia se documenta con `nbclient`; queda pendiente comprobar el renderizado en una sesión real de Google Colab, especialmente los widgets/escena 3D.

## Ajustes de esta revisión (17 de noviembre de 2026)

- Se añadió el modelo 3D original **TALOS-6** y se estableció como opción predeterminada. Se conservan los modelos anteriores como alternativas seleccionables.
- Se cambió la etiqueta del modo de mapa a **Editar terreno · barranco**. La interfaz ahora aclara que un clic agrega/mueve un barranco, no fija un destino; indica avanzar con **Un paso** o **Play** para que la IA perciba el cambio y replanifique.
- Se regeneró `ARES_X.ipynb` desde los módulos actualizados. `ARES_X_ejecutado.ipynb` es una ejecución guardada previa al diseño TALOS-6; usar el notebook principal para probar la versión actual.

## Verificación realizada en esta revisión

Se ejecutó localmente desde `ares-x/`:

```text
python -m pytest -q -p no:cacheprovider tests
215 passed in 155.62s
```

También se ejecutó la suite del prototipo inicial para disponer de una referencia:

```text
python -m unittest pruebas_ares_x -v
Ran 32 tests in 48.492s — OK
```

Las cifras de experimentos completos y la ejecución integral del notebook se citan desde sus archivos de evidencia del proyecto; no se volvieron a ejecutar durante esta revisión. La compatibilidad visual en Colab real tampoco se verificó aquí.

## Pendientes antes de entregar

1. Completar en `LEEME_PROFESOR.md` los nombres del equipo, aportes individuales y cualquier declaración de uso de IA que corresponda. No inventar contribuciones.
2. Abrir `ARES_X.ipynb` en Google Colab y ejecutar todo; revisar que el widget 3D se renderice. El archivo ejecutado sirve como evidencia, pero no sustituye la comprobación en Colab real.
3. Preparar el video/demo de 6–8 minutos y ensayar una perturbación en vivo (por ejemplo NaN en LIDAR, bajar batería o cambiar a Júpiter-sonda).
4. Asegurarse de que cada integrante pueda explicar una predicción RNA, una regla difusa, un operador del AG y una prueba causal. La pauta evalúa la defensa individual, no se puede resolver solo con más código.

## Conclusión

La versión revisada mejora notablemente la cobertura observable de la pauta y la facilidad de evaluación: está modularizada, trae evidencia y supera las suites automatizadas disponibles. La mejora está respaldada por pruebas locales, pero la nota no se puede garantizar: la ejecución en Colab real, la defensa oral, el video y los aportes individuales siguen siendo responsabilidad del equipo.
