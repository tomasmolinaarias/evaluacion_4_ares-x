# Guion del video (8 min) — ARES-X

Idea: contar **qué hace cada pieza y mostrarla funcionando**. Sin fórmulas ni detalles de código: si el profesor
pregunta algo más, se responde con `PREGUNTAS_DEFENSA_ESTADISTICA.md`.

Antes de grabar: abre `ARES_X.ipynb` (o el local), ejecuta todo, deja la interfaz lista en **Marte · accidentado ·
semilla 7** y cierra otros programas para que el 3D no se pegue. Habla tranquilo (~130 palabras por minuto).

| Tiempo | Tema | Qué se ve en pantalla |
|---|---|---|
| 0:00–0:40 | Presentación | Interfaz inicial |
| 0:40–1:30 | Cómo funciona | Figura 1 del informe (arquitectura) |
| 1:30–2:30 | Misión en vivo | Iniciar misión → Play |
| 2:30–3:30 | Red neuronal | Lab RNA |
| 3:30–4:30 | Lógica difusa | Lab Difuso |
| 4:30–5:30 | Algoritmo genético | Lab Genético |
| 5:30–6:30 | Seguridad | Eventos → Meteorito, Bitácora |
| 6:30–7:30 | Resultados | Tabla / Figura 17 del informe |
| 7:30–8:00 | Cierre | Interfaz |

---

## 0:00–0:40 · Presentación
«Hola, somos [nombres]. Les presentamos **ARES-X**, un rover explorador en un mapa de Marte simulado. Su trabajo es
recoger muestras científicas sin caerse a un barranco y sin quedarse sin batería. Para decidir usa tres tipos de
inteligencia artificial y un supervisor de seguridad. Usamos IA generativa como asistente para programar; está
declarado en el informe.»

## 0:40–1:30 · Cómo funciona
«Son cuatro piezas. **Uno:** una red neuronal mira los sensores y dice qué terreno hay: seguro, rugoso, blando,
peligroso o barranco. **Dos:** la lógica difusa decide qué tan rápido avanzar, según el riesgo, la distancia y la
batería. **Tres:** un algoritmo genético elige en qué orden visitar los sitios y qué instrumentos llevar. **Cuatro:**
un supervisor con reglas fijas que puede frenar cualquier decisión si hay peligro. Para trazar el camino se usa A*.»

## 1:30–2:30 · Misión en vivo
«Esta es la interfaz. Elegimos Marte, escenario accidentado y semilla 7; la semilla permite repetir exactamente esta
misión. Pulso **Iniciar misión** y **Play**. El rover sigue el plan hacia los sitios científicos. A la izquierda están
los sensores, con su unidad y si la lectura es válida, y abajo la explicación de cada paso.»
*(Deja correr unos 20 segundos y señala telemetría y la línea de explicación.)*

## 2:30–3:30 · Red neuronal
«En **Lab RNA** vemos la red en vivo: en cada paso da una probabilidad por tipo de terreno. La entrenamos con datos
simulados de 60 mapas y la probamos con 15 mapas que nunca vio. Acertó el **94,4 %** y detectó el **95,9 %** de los
barrancos, que es lo más importante, porque un barranco sin detectar es peligro. Una limitación: los datos son
simulados, no terreno real.»

## 3:30–4:30 · Lógica difusa
«En **Lab Difuso** se ve cómo las reglas fijan la velocidad. Por ejemplo, con riesgo alto, si el peligro está a 10
metros la velocidad es 0,30; a 1 metro baja a 0,22. Cambia de forma gradual y se ve qué reglas se activaron, así que
cada decisión se puede explicar.»

## 4:30–5:30 · Algoritmo genético
«En **Lab Genético** el algoritmo prueba muchos planes, combina los mejores y mejora generación a generación: 30
planes y 30 generaciones. Decide el orden de visita, por ejemplo T2, T3, T1, T4, T5, T6, y qué instrumentos usar.
Busca un equilibrio entre ciencia, distancia, energía, riesgo y tiempo.»

## 5:30–6:30 · Seguridad
«Ahora inyecto un **meteorito** desde Eventos. Cae un cráter cerca, el rover frena, vuelve a medir y recalcula la
ruta. El supervisor tiene 16 reglas y cada vez que actúa deja un código en la **Bitácora**, por ejemplo vibración
alta o barranco en la ruta. También lo probamos con batería baja y sensores caídos.»

## 6:30–7:30 · Resultados
«Para comprobarlo repetimos **480 misiones**: 4 escenarios, 20 semillas y 6 variantes, con y sin cada técnica. El
sistema completo terminó el **100 %** de sus misiones sin caídas; una línea base simple, que solo busca el camino
más corto, tuvo 2 caídas. Sin el algoritmo genético se recoge menos ciencia, pero eso depende de cómo muestrea la
versión simple: lo que aporta el genético es un equilibrio entre ciencia y energía. Quitar la red neuronal o el
difuso casi no cambia la ciencia, pero se gasta más energía: 85 y 38 Wh más.»

## 7:30–8:00 · Cierre
«Limitaciones: los datos y la física son simulados y todavía no probamos el notebook en Colab. Todo está en el
informe y se puede repetir con las semillas. Gracias.»

---

## Consejos
- **No uses «Comparar políticas» en vivo:** con la semilla 7 «AG puro» saca un poco más de ciencia que el híbrido y
  se presta a confusión; las 20 semillas del informe son la comparación válida.
- Si el 3D se pega, baja la velocidad con el control «Intervalo» o grábalo por partes y júntalo.
- Ensaya con cronómetro: si te pasas, acorta «Cómo funciona» y «Resultados» (las dos más habladas).
- Cada integrante debe poder explicar una predicción de la red, una regla difusa y una operación del genético.
