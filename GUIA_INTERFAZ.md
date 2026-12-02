# ARES-X — Guía de la interfaz (qué hace cada cosa y cómo funciona)

## 1. Cómo está hecho
- **Python hace toda la IA** (en el kernel de Jupyter/Colab): mundo, sensores, RNA, lógica difusa, algoritmo genético y
  supervisor. Está en `ares_x/` (`world.py`, `sensors.py`, `perception.py`, `fuzzy.py`, `genetic.py`, `supervisor.py`).
- **El navegador solo dibuja** (Three.js para la escena 3D + HTML para los paneles): `vista3d.js`, `vista3d_ui.js`,
  `vista3d_rover.js`, `vista3d.css`. Es un *widget* (anywidget): Python le manda el estado de la misión y el navegador
  le devuelve los clics (`model.send`). La escena 3D **no decide nada**.
- **Un paso de misión** (`Mission.paso`): sensores ruidosos → RNA estima el riesgo de cada celda → difuso fija
  velocidad/cautela/retorno → AG (re)planifica el orden de los sitios → A\* traza la ruta con esos riesgos →
  **supervisor** (reglas S1–S16) puede vetar → física/energía → bitácora.
- El notebook de Colab (`ARES_X.ipynb`) se genera con `build_notebook.py` a partir de esos mismos archivos.

## 2. Barra superior
| Botón | Qué hace |
|---|---|
| **Misión** | Muestra/oculta el panel de configuración de misión (derecha). |
| **Datos** | Muestra/oculta el panel de telemetría y bitácora (izquierda). |
| **Lab RNA** | Laboratorio: métricas del test, matriz de confusión, probabilidades por entrada. |
| **Lab Difuso** | Curvas de membresía, reglas activas y centroide; puedes mover entradas y ver la salida. |
| **Lab Genético** | Población, fitness desglosado, cromosomas por generación, cruce/mutación. |
| **Comparar políticas** | Corre la misma semilla con híbrido, sin RNA, sin difuso, sin AG, ruta corta y AG puro. |
| **Ficha del cuerpo** | Datos del planeta/luna y por qué se explora. |
| **Reporte** | Genera un HTML descargable de la misión. |
| **Sistema solar** | Vista del sistema para cambiar de cuerpo con una animación de viaje. |
| **Defensa oral** | Recorrido guiado paso a paso (tarjeta + acciones automáticas) para presentar el proyecto. |
| **Logros** | Insignias por hitos (primer barranco, primer veto, etc.). Es solo un extra de motivación. |
| **Pantalla completa** | Maximiza la app. |

## 3. Panel izquierdo (pestañas)
- **Telemetría:** lecturas de cada sensor (proximidad, inclinación, temperatura, presión, gases…) con indicador
  válida/inválida. Si un sensor falla (NaN) aparece como inválido y el sistema lo trata como falla.
- **IA en vivo (oculta):** lo que “piensa” el sistema en este paso.
  - *RNA · percepción:* probabilidades del terreno de destino (seguro, rugoso, blando, peligroso, precipicio).
  - *Control difuso:* velocidad, cautela y prioridad de retorno + las reglas que se activaron (R1, R14…).
  - *Plan genético:* orden de sitios (T = objetivos científicos, U = los que marcas tú), instrumentos, fitness y generación.
  - *Supervisor · vetos:* si bloqueó algo y con qué código (S8, S12…).
- **Eventos:** perturbaciones para probar al sistema. Hay **4 principales** (Meteorito, Tormenta de polvo, Batería
  baja, Contacto alienígena) y el resto en **«Más eventos»**. Abajo, *Órdenes con latencia* (Retornar, Pausar, Reanudar:
  llegan con retraso de enlace) y la bitácora de eventos.
- **Bitácora:** una línea por paso con acción, motivo y código; se puede buscar y exportar a CSV/JSON.

## 4. Panel derecho: Misión (configuración)
- **Cuerpo (planeta/luna):** define gravedad, temperatura, presión, radiación, energía (solar o RTG), si hay ciclo
  día/noche y si es corrosivo. Los gigantes gaseosos (Júpiter, Saturno, Urano, Neptuno) son **solo sonda**.
- **Modo de exploración:** *Rover de superficie* o *Sonda atmosférica* (flota a ~1 bar, hay turbulencia).
- **Robot:** ESCARABAJO-6 (carapacha y 6 ruedas), ARAÑA-6 (caminante de 6 patas) y MANTA-3 (trimóvil con abanico
  solar). Solo cambia el modelo 3D; la IA es la misma.
- **Escenario:** *llanura* (fácil), *accidentado* (más cráteres y rocas), *tormenta* (difícil: tormenta de polvo en
  el paso 15 y falla de cámara en el 40).
- **Semilla reproducible:** número que fija todo el azar (mapa, ruido de sensores, AG). Misma semilla = misma misión,
  y por eso las comparaciones entre políticas son justas. **Aleatoria** elige una nueva.
- **Batería inicial (%):** energía con la que parte. Con poca batería el difuso sube la prioridad de retorno y el
  supervisor puede ordenar volver al refugio.
- **Objetivos:** cuántos sitios científicos (T1, T2…) hay que visitar. Más objetivos = problema más difícil para el AG.
- **Refugios:** puntos seguros para recargar y sobrevivir a la noche/tormentas.
- **Peso ciencia / Peso riesgo:** pesos del fitness del AG y del costo de ruta. Más peso a la ciencia = prefiere sitios
  valiosos aunque sean riesgosos; más peso al riesgo = rutas más conservadoras.
- **Pasos máximos:** tope de la misión (si lo alcanza termina “abortada por límite”).
- **Política de control:** *híbrido* (todo), *sin RNA*, *sin difuso*, *sin AG*, *control por distancia* (ruta corta) y
  *AG puro*. Son las ablaciones/baselines de la rúbrica.
- **Estación del año:** cambia la energía solar disponible.
- **Aprendizaje durante la misión:** la RNA se ajusta con las confirmaciones de terreno que obtiene el lidar.
- **Ficción alienígena:** habilita el contacto/ataque OVNI. Es solo narrativa; **no es evidencia de vida**.
- **Iniciar misión:** crea el mundo con esa configuración y deja todo listo en el paso 0.

## 5. Barra de control (abajo)
| Control | Qué hace |
|---|---|
| **Play / Pausa** | Avanza solo un paso cada *Intervalo (ms)*. |
| **Un paso** | Avanza exactamente una decisión. Útil para explicar. |
| **Cámara** | Seguir, libre, persecución, primera persona, cenital o modo cine. |
| **Reiniciar** | Vuelve al paso 0 con la misma configuración. |
| **Niebla de guerra** | Oscurece lo que los sensores aún no observaron. |
| **Hologramas IA** | Panel flotante con RNA/difuso/AG junto al robot. |
| **Dron** | Dron acompañante (solo visual). |
| **Mapa 3D** | Minimapa. |
| **Mapa de incertidumbre** | Colorea las celdas donde la RNA duda. |
| **El robot me mira** | El robot gira la cabeza hacia la cámara (solo visual). |
| **Efectos de cine** | Bloom y desenfoque; desactivados por defecto para ir más fluido. |
| **Sonido** | Efectos sonoros. |
| **Elegir en el mapa** | Abre un mapa 2D para marcar un **destino** (◆ cian) o agregar/mover un barranco. |
| **Editar terreno · barranco** | Modo antiguo: clic directo sobre la escena 3D para poner un barranco. |

## 6. Cómo funciona “marcar un destino”
Es una sugerencia del operador, no control manual: el sitio entra como objetivo nuevo (`U1`…), se fuerza una
replanificación (motivo en la bitácora), el AG lo ordena junto con los demás, A\* traza la ruta usando el riesgo de
la RNA, el difuso fija la velocidad y el supervisor puede vetar si la zona es peligrosa.

## 7. Qué hace cada misión (cuerpo)
Terrestres con superficie sólida: **Mercurio** (calor y frío extremos, sin atmósfera), **Venus** (460 °C, 92 bar,
corrosivo; usa RTG), **Tierra** (banco de calibración, condiciones suaves), **Luna** (sin atmósfera, noche de −130 °C),
**Marte** (frío y seco, ciclo día/noche, polvo y tormentas), **Titán** (−179 °C, atmósfera densa), **Ío** (radiación
altísima y volcanes), **Europa** (hielo y radiación alta), **Ganímedes**, **Calisto** (poca radiación), **Encélado**
(géiseres de hielo), **Tritón** (−235 °C, géiseres), **Plutón** (muy frío y lejano) y **Ceres** (asteroide con ciclo
día/noche). **Sonda atmosférica** (solo sonda): **Júpiter** (radiación 10 mSv/h), **Saturno**, **Urano** y **Neptuno**
(vientos y turbulencia; no hay suelo donde conducir).

> **Nota:** la interfaz muestra solo 3 cuerpos —**Marte** (rover), **Luna** (sin atmósfera) y **Júpiter** (solo
> sonda, demuestra que un rover no puede conducir sobre un gigante gaseoso)—. El motor (`config.py`) conserva los 18
> perfiles; para mostrar más basta editar `CUERPOS_VISIBLES` en `app.py`. Los eventos que solo ocurren en otros
> cuerpos (erupción volcánica, géiser, corrosión ácida) se quitaron de la lista.
