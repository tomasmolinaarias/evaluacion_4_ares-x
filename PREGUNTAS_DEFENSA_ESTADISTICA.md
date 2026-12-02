# ARES-X — Preguntas de defensa (estadística y evaluación) con respuestas

Todas las cifras salen de `exports/` (`rna_metricas.json`, `experimentos_resumen.csv`, `diferencias_pareadas.csv`,
`pruebas_causales.csv`) y de `INFORME.md`. Léelas con tus palabras; no las memorices textual.

**Regla de oro:** si no sabes algo, di qué mide la cifra, de dónde sale y cuál es su límite. Reconocer una limitación
suma más que inventar.

---

## A. Red neuronal (RNA)

**1. ¿Por qué separaron train/val/test por mapa y no al azar?**
Las celdas de un mismo mapa están correlacionadas (vecinas, mismo terreno, mismo ruido). Si mezclo celdas del mismo mapa
entre train y test, la red "ya vio" ese terreno y el test sale inflado (fuga de datos). Con 60 mapas en train, 15 en val
y 15 en test (18.600 / 4.650 / 4.650 muestras), el test son mapas que la red nunca vio.

**2. ¿Para qué sirve la validación y para qué el test?**
La validación sirve para elegir hiperparámetros (se eligió `alpha = 0,0001`, la regularización). El test se toca una sola
vez al final para informar el desempeño. Si eligiera con el test, estaría sobreajustando a él.

**3. ¿Por qué macro-F1 y no solo accuracy?**
Las clases están desbalanceadas: "seguro" es ~54 % del test. Un clasificador que siempre dice "seguro" tendría accuracy
0,54 pero macro-F1 0,14 (es el baseline de mayoría). El macro-F1 promedia el F1 de cada clase por igual, así que castiga
ignorar las clases raras. Resultado en test: accuracy 0,944, macro-F1 0,914, accuracy balanceada 0,903.

**4. ¿Qué es el recall de barrancos y por qué es la métrica crítica?**
Es, de todos los barrancos reales, qué fracción detectó la red: 0,959 en test (489 de 510). Un falso negativo (barranco
clasificado como seguro) es el error peligroso para el rover; un falso positivo solo hace un rodeo. Por eso se prioriza
el recall. Además hay un umbral de veto más conservador que lo sube a 0,976.

**5. ¿Qué es la matriz de confusión y qué muestra la de ustedes?**
Filas = clase real, columnas = predicha. La diagonal son aciertos. Lo que más se confunde es "blando" con "seguro"
(77 de 321 blandos van a seguro; recall de blando 0,76), que es la clase más débil. Los barrancos casi nunca se
confunden con clases lejanas: sus errores caen en la clase vecina "peligroso" (21 casos).

**6. ¿Qué es la calibración y qué es el ECE?**
Una red está calibrada si cuando dice "90 % de confianza" acierta el 90 % de las veces. El ECE (Expected Calibration
Error) agrupa las predicciones en 10 tramos de confianza y promedia la diferencia entre confianza y acierto real. Aquí
ECE = 0,007 (muy bajo): las probabilidades son confiables, y eso importa porque el sistema las usa como riesgo, no solo
como etiqueta.

**7. ¿Qué es el Brier score / log-loss?**
Son errores de las probabilidades (no solo de la etiqueta). Brier test 0,084; log-loss 0,149; Brier solo para barranco
0,005. Más bajo es mejor.

**8. ¿Sobreajustó la red?**
No hay señal: el F1 en validación (0,920) y en test (0,914) son casi iguales, y hay regularización (`alpha`). Se
muestran las curvas de pérdida y accuracy de validación (`capturas/rna_entrenamiento.png`).

**9. ¿Contra qué se comparó la red?**
Dos baselines: clase mayoritaria (macro-F1 0,14) y reglas de umbral (macro-F1 0,74, recall de barranco 0,94). La red
sube el macro-F1 de 0,74 a 0,91. Reconozco que el recall de barranco del umbral ya era alto: la ganancia de la RNA está
sobre todo en distinguir las clases intermedias.

**10. Los datos son sintéticos, ¿qué validez tiene eso?**
Valida el pipeline y el comportamiento relativo, no el desempeño en terreno real. Las etiquetas salen de reglas del
simulador más ruido, así que una accuracy alta puede reflejar que la red aprendió esas reglas. Es una limitación
declarada en el informe.

---

## B. Experimentos (semillas, medias, dispersión)

**11. ¿Por qué 20 semillas por escenario?**
Un solo run puede ser suerte: el ruido de sensores, la posición de peligros y el AG son aleatorios. Con 20 semillas
tengo una distribución, no un punto. Son 4 escenarios × 20 semillas × 6 políticas = 480 misiones. La rúbrica pide ≥ 20.

**12. ¿Qué es una semilla y por qué importa?**
Fija el generador pseudoaleatorio. La misma semilla produce el mismo mundo y la misma traza, así que cualquiera puede
repetir el resultado (hay una prueba `test_reproducibilidad_misma_semilla`). Además, **todas las políticas corren sobre
las mismas 20 semillas**, o sea, los mismos 20 mundos.

**13. ¿Por qué reportan media, mediana, desviación e IQR?**
- **Media**: valor típico, sensible a valores extremos.
- **Mediana**: valor central, robusta a extremos.
- **Desviación estándar**: dispersión alrededor de la media.
- **IQR** (rango entre cuartiles 25–75): dispersión robusta.
Si media y mediana difieren (ej. Júpiter-sonda híbrido: media 0,899, mediana 0,926), hay una cola de misiones malas y la
distribución es asimétrica; por eso doy las dos.

**14. ¿Qué mide `frac_ciencia`?**
La fracción de la ciencia posible que se recolectó (muestras ponderadas por valor). El híbrido saca ≈ 0,93 en Marte y
0,899 en Júpiter-sonda; la ruta más corta ≈ 0,84.

**15. ¿Qué es un IC 95 % bootstrap y cómo se calculó?**
Es un rango plausible para la diferencia verdadera. Procedimiento (`experiments.py`, `diferencias_pareadas`): para cada
semilla calculo diferencia = variante − híbrido; remuestreo esas 20 diferencias **con reposición** 2.000 veces; en cada
remuestreo saco la media; los percentiles 2,5 y 97,5 de esas 2.000 medias son los extremos del IC. Sirve porque no
asume distribución normal, útil con n = 20.

**16. ¿Cómo se interpreta un IC?**
- Si el IC **no contiene 0** → la diferencia es consistente (ej. sin AG en Marte-accidentado: −0,097, IC [−0,130,
  −0,075], 0 victorias en 20).
- Si el IC **contiene 0** → no puedo afirmar diferencia (ej. sin RNA en Marte-accidentado: +0,006, IC [−0,007, +0,018]).
No dice "95 % de probabilidad de que el valor esté ahí"; dice que el procedimiento captura el valor verdadero en el 95 %
de las repeticiones.

**17. ¿Por qué comparación pareada y no media contra media?**
Porque la misma semilla es el mismo mundo para ambas políticas. Restar por semilla elimina la variación del mapa y deja
solo el efecto de la política. Aumenta la potencia con pocas muestras.

**18. ¿Qué son victorias / empates / derrotas?**
Conteo por semilla de en cuántos mundos la variante fue mejor, igual o peor que el híbrido. "Sin AG": 0 victorias y 20
derrotas en Marte-accidentado.

**19. ¿Cuál es el aporte de cada técnica según los datos?**
- **AG:** quitarlo baja la ciencia ≈ 0,079–0,097 en Marte y 0,102 en Júpiter; IC excluyen 0. **Ojo:** esa ventaja
  depende del tiempo de muestreo fijo (0,6) de la línea base; lee la pregunta 29 antes de afirmar nada.
- **Ruta corta vs híbrido:** −0,079 a −0,110 en Marte.
- **RNA y difuso:** en ciencia, diferencias pequeñas: en 6 de 8 comparaciones el IC cruza 0; las excepciones son sin RNA en
  Marte-llanura (−0,012) y sin difuso en Júpiter (−0,026). El difuso deja más batería final (50–55 % vs 45–48 % sin difuso)
  y gasta menos energía (−38 Wh, IC [+3; +71] sin difuso); sin RNA se gastan +85 Wh (IC [+42; +131]). Su aporte se demuestra
  causalmente (pregunta 23) y en energía, no con más ciencia.

**20. ¿Entonces la RNA y el difuso no sirven?**
No puedo decir que mejoren el resultado agregado, y lo informamos así. El supervisor evita los accidentes del híbrido y de
las ablaciones, y eso tapa parte del beneficio. Su aporte demostrado es que cambian decisiones (con prueba controlada)
y que gastan menos energía (RNA y difuso). Es una limitación honesta del simulador.

**21. ¿Es significativo estadísticamente?**
No hicimos una prueba de hipótesis con p-valor; usamos intervalos de confianza pareados, que informan magnitud e
incertidumbre. Con 20 pares y 4 escenarios, y comparando varias variantes, hay riesgo de comparaciones múltiples: los IC
que apenas excluyen cero (por ejemplo sin difuso en Júpiter, IC [−0,059; −0,001]) no deben sobreinterpretarse.
Un Wilcoxon pareado sería el complemento natural, pero no lo implementamos.

**22. ¿Por qué éxito de 100 % o 90 % si hay 20 corridas?**
Cada misión es éxito/no éxito, así que con n = 20 cada misión vale 5 puntos porcentuales (19/20 = 0,95). Con tan pocas
corridas, 1,00 vs 0,95 es una misión; no es una diferencia fuerte. De los 8 no-éxitos, 6 fueron "ABORTADA por límite de
300 pasos" y 2 fueron caídas de la línea base de distancia (semilla 116); ninguno del híbrido.

---

## C. Causalidad y seguridad

**23. ¿Cómo prueban que cada técnica influye de verdad y no es decorativa?**
Con intervenciones controladas (`pruebas_causales.csv`): mismo mundo y misma semilla, cambio **una** cosa y comparo la
decisión del paso 1:
- RNA: destino clasificado como precipicio → velocidad 0,87→0,655 y cambia el destino.
- Difuso: velocidad forzada a 0,05 → el supervisor responde `S8_VELOCIDAD_MINIMA` y el rover espera.
- Difuso: prioridad de retorno 1,0 → el rover va al refugio.
- AG: orden del plan invertido → el rover va a T6 en vez de T2.
- **Control:** intervención identidad → nada cambia. Demuestra que la diferencia es por la intervención y no por azar.

**24. ¿Cuántos eventos de seguridad hubo?**
0 violaciones (caídas, vuelcos, colisiones, entrada a barranco confirmado) en el híbrido y en las ablaciones. La línea
base de distancia (sin costo de riesgo ni difuso) tuvo 2 caídas en 80 misiones (semilla 116). Batería mínima de todas
las misiones: 3,2 %. Es un resultado del simulador, no una garantía física.

---

## D. Preguntas trampa

**25. "Sacaron 100 %, ¿no es sospechoso?"**
Es razonable preguntarlo. Tres matices: el éxito en sí tiene poca resolución con n = 20; el supervisor evita daños en
el híbrido y las ablaciones, así que el éxito sube parejo; y las diferencias reales están en ciencia y energía, donde sí hay
variación. Además, durante la verificación encontramos y corregimos 6 fallas reales, lo que muestra que las pruebas no
eran triviales.

**26. "¿Qué cambiarías para tener más confianza estadística?"**
Más semillas (100+), una prueba de hipótesis pareada con corrección por comparaciones múltiples, y variar los
escenarios (más ruido, más peligros), porque el supervisor hoy satura los resultados.

**27. "¿La RNA generaliza a otros planetas?"**
Se entrenó con mapas sintéticos y se evaluó en mapas no vistos del mismo generador. No probé cambio de distribución
(otro planeta o ruido distinto); eso sería lo siguiente.

**28. "¿Qué significa que el AG siembra con el plan voraz?"**
Que nunca es peor que el voraz según su propio fitness (queda como individuo élite). Eso vale para el fitness, que
mezcla ciencia, distancia, energía, riesgo y tiempo; **no** garantiza más ciencia (pregunta 29).

**29. "¿La mejora del AG en ciencia es mérito del algoritmo?"** (la pregunta más delicada)
Solo en parte. La ablación «sin AG» y `control_distancia` muestrean cada sitio con un tiempo fijo de 0,6, así que no
pasan del 84,6 % de la ciencia. Recogen casi los mismos sitios que el híbrido (5,89 frente a 5,94) con la mejor carga
de instrumentos: la diferencia viene del tiempo de muestreo. Lo comprobamos (`herramientas/sensibilidad.py`):

| Política (80 misiones) | Éxito | Ciencia | Energía | Pasos |
|---|---|---|---|---|
| Voraz, muestreo 0,6 | 97,5 % | 0,831 | 548 Wh | 123 |
| Voraz, muestreo 0,8 | 95,0 % | 0,926 | 584 Wh | 126 |
| Voraz, muestreo 1,0 | 98,8 % | 0,990 | 618 Wh | 129 |
| Híbrido (con AG) | 100 % | 0,922 | 553 Wh | 120 |

Con muestreo 1,0 la voraz gana en ciencia (+0,069, IC 95 % [+0,054; +0,084]) pero gasta más energía (+65 Wh, IC
[+19; +114]). Respuesta honesta: «el AG no maximiza ciencia; equilibra ciencia, energía y tiempo según los pesos del
fitness. Comparado con una voraz de muestreo 0,6 recoge más ciencia; comparado con una de 1,0, recoge menos y gasta
menos».

**30. "¿El conjunto de prueba refleja el terreno real del mapa?"**
No exactamente: también en prueba se sobremuestrean peligro y barranco («seguro» ≈54 % frente a 67 % natural). Sin
sobremuestreo, sobre todas las celdas de los 15 mapas de prueba: accuracy 0,948, macro-F1 0,918, recall de barrancos
0,970. Las conclusiones no empeoran, pero hay que decir sobre qué reparto se mide cada cifra.

**31. "¿Encontraron errores en los sensores?"**
Sí, y se corrigió el 2026-12-02. Cuando no había peligro cerca, la proximidad saturaba en 20 m, el ruido la sacaba del
rango, se marcaba inválida y el supervisor frenaba sin necesidad (6,8 % de los pasos del híbrido, 524 de 596 frenados
S14). Ahora la lectura satura en el borde del rango (como un sensor real) y los frenados S14 vienen solo de fallos
simulados (74 de 9.617 pasos). Se repitieron los 480 experimentos y cambiaron algunas cifras (por eso la línea base de
distancia pasó de 0 a 2 caídas). Prueba de regresión: `test_proximidad_saturada_en_20_m_sigue_siendo_valida`.

**32. "Si lo ejecuto yo, ¿salen las mismas cifras?"**
En el mismo computador, mismas versiones y semillas: sí (se repitió varias veces y solo cambian los tiempos). En Colab u otras
versiones de las librerías puede haber diferencias; no se ha probado. En una sola semilla el orden entre políticas
puede cambiar (con la semilla 7, «AG puro» saca algo más de ciencia que el híbrido): por eso se informan 20 semillas.

---

## Fórmulas rápidas

- Precisión = VP/(VP+FP); Recall = VP/(VP+FN); F1 = 2·P·R/(P+R); macro-F1 = promedio de F1 por clase.
- Diferencia pareada por semilla *i*: dᵢ = métrica(variante, i) − métrica(híbrido, i).
- IC bootstrap: remuestrear d con reposición 2.000 veces → percentiles 2,5 y 97,5 de las medias.
- ECE = Σ (n_tramo/N)·|acierto_tramo − confianza_tramo|, con 10 tramos.

## Para ensayar en voz alta
Elige 5 preguntas (por ejemplo 3, 4, 15, 16 y 23), respóndelas sin mirar el archivo y verifica con las cifras. Si el
profesor pregunta algo que no está aquí, vuelve a esta estructura: qué mide, de dónde sale el número, qué limitación tiene.
