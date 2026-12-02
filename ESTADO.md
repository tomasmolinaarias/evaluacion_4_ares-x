# ESTADO — ARES-X

## Objetivo
Prototipo académico de rover con IA híbrida (RNA + difuso + AG + supervisor) ejecutable en Colab CPU, según
«Caso_Uso_Rover_IA_Hibrida_Evaluacion.pdf» v1.0 (copia en ~/.hermes/attachments/).

## Ahora (2026-11-04)
- Ronda 2 cerrada y revisada por Opus: app de una pantalla (`app.py` + `vista3d_ui.js`), robot WALL-E, entorno 3D
  corregido, 18 cuerpos. 179 pruebas OK. Revisión en navegador: Europa, Ío, Encélado, Neptuno, Marte, Júpiter→sonda,
  labs, comparar políticas, barranco por clic, Play/pausa.
- Interfaz de una pantalla en `vista3d_ui.js`, activada solo con `modo_app=True`; dashboard antiguo conserva HUD y protocolo.
- Aplicación verificada con Jupyter real: Europa, Play 10 s y pausa estable 5 s (13→13), barranco por raycast,
  RNA/difuso/AG con deslizadores, comparación de 6 políticas, exportación, Júpiter→sonda, cajones y pantalla completa.
- Aceptación: 23 pruebas OK (59,20 s), paquete ESM con 4 fábricas y un export; `node --check` OK.
  Evidencia: `herramientas/prueba_ui_*.png` y `herramientas/prueba_ui_resultados.json`.
- `app.py` no requirió correcciones. Entorno y robot tienen cambios de otros agentes: esta tarea no los modificó.
- v1.0 académica previa: 123 pruebas OK, `verificar.py` OK (480 misiones, 0 violaciones), notebook ejecutado con
  nbclient; detalle en `INFORME.md` y `TRAZABILIDAD.md`.
- `AGENTS.md` sigue sin crearse: la protección del entorno bloqueó la escritura sin aprobación interactiva.

## Siguiente
- Ejecutar `ARES_X.ipynb` en Colab real y anotar versiones/tiempos; revisar el render de los widgets.
- Cosmético: en `viz.plot_mapa` el marcador del rover tapa el del refugio cuando coinciden.
- Opcional: vibración/radiación como entradas de la RNA; localización con deriva.

## Decisiones
- 2026-11-03: fuente única en `ares_x/`; el notebook se genera con `build_notebook.py` (celdas `%%writefile`).
- 2026-11-03: barranco = caída ≥ 2,0 m; confirmación por lidar con lecturas repetidas; S16 remide peligros vistos < 3 veces.
- 2026-11-03: margen de retorno incluye la energía para sobrevivir una noche (planetas solares con ciclo).

## Lecciones para el próximo plan
- El mundo puede cambiar en el paso 0 sin emitir `change:estado` si el estado serializado es idéntico: escuchar ambos traits.
- No guardar salidas anywidget tras reiniciar el kernel: sus IDs caducados generan «widget model not found» en Jupyter.
- Las pruebas amplias (0 caídas en muchas semillas, 480 misiones) destaparon 4 fallas reales; mantenerlas.
- Revisar la semántica de reglas difusas que entregue otro agente: una regla incondicional puede anular la seguridad.

## Bitácora
- 2026-11-10: pantalla completa automática más firme: el gesto se escucha en toda la página (pointerdown/keydown/
  click en captura, no solo dentro de la app) y reintenta si el navegador rechaza. QA con rechazo simulado del
  primer intento: el primer clic en el texto del notebook la abrió. Ojo: el JS se arma al importar `ares_x`
  (`Vista3D._esm`), así que tras cambiar JS hay que REINICIAR el kernel, no solo re-ejecutar la celda.
- 2026-11-10: laboratorios en vivo. Lab RNA/Difuso/Genético traen «Seguir la misión en vivo» (marcada al abrir): RNA y
  Difuso cargan la lectura real de cada paso (`estado.rna.entrada`, `estado.difuso.entradas`); Genético salta al plan
  nuevo cuando el AG replanifica (`lab_ag` devuelve `plan_id`/`paso_plan`). Mover un control a mano la desmarca.
  `tests/test_labs_en_vivo.py`: el lab con la lectura del paso reproduce las probabilidades y la salida difusa del
  rover. Suite 214 OK; QA Chromium con Play: Difuso sigue pasos, manual desmarca, RNA cambia, AG pasó Plan #3→#4.
- 2026-11-10: eventos con requisito (ráfaga=sonda, corrosión=Venus, erupción=Ío, géiser=Encélado/Tritón): antes se
  «encolaban» y el mundo los rechazaba en silencio; al cambiar de cuerpo no se reaplicaban. Ahora `app.py`
  (`requisito_evento`/`destino_evento`) avisa al instante con botón «Ir a X y lanzarlo» (mensaje `ir_evento`: nueva
  misión + evento en el primer paso); la pestaña Eventos muestra el requisito bajo cada botón. Tutorial paso 11:
  tras el rechazo del rover pasa de verdad a sonda en Júpiter y lanza la ráfaga. `tests/test_eventos_app.py` (7).
  Suite completa 211 OK; QA Chromium: Marte→ráfaga→Júpiter sonda aceptada; paso 11 termina en Júpiter·sonda con ráfaga.
- 2026-11-10: defensa oral sin solaparse: la tarjeta se mueve a `.ax-centro` (esquina inf. izq.); con ≥900 px los
  controles y la explicación se corren a la derecha (`:has`), en angosto la tarjeta va arriba y se oculta la narración.
  «✕ Salir» desechaba la defensa y no se podía reabrir: ahora se recrea (`api.vivo`). Medido en Chromium 1500×950
  (Misión abierta y cerrada) y 412×860: sin cruces de cajas. 29 pruebas OK. Sin commit.
- 2026-11-10: botón «Pantalla completa» movido de «⋯ Más» a la cabecera (junto a Herramientas; solo ícono en móvil;
  alterna a «Salir de pantalla completa»). Entrada automática: intenta al crear la app y, si el navegador la rechaza
  por falta de gesto, al primer clic o tecla dentro de la app. Oculto si el navegador no la permite (iPhone).
  Pruebas: test_vista3d+test_app+test_aceptacion 29 OK; QA en Chromium: 1er clic → fullscreen, salir/entrar OK. Sin commit.
- 2026-11-04: interfaz modo_app terminada sin delegación ni cambios a app.py/entorno/robot. Rojo inicial:
  1 fallo, 22 OK; verde final: 23 OK (59,20 s), ESM válido, QA con Chromium y kernel real sin errores de aplicación.
  Notebook de demo entregado sin salidas ni IDs de widgets caducados. Sin commit/push ni dependencias nuevas.
- 2026-11-03: v1.0 con requisitos del PDF; pytest 123 OK; verificar.py OK (447 s); notebook OK (584 s).
