// ARES-X · recorrido guiado para la defensa oral. No interviene en la simulación.
function __modDefensa() {
  const pasos = [
    { titulo: 'Presentación de ARES-X', requisito: 'Propósito, alcance y supuestos de simulación', segundos: 24,
      texto: 'ARES-X es un prototipo académico de rover que combina aprendizaje automático, lógica difusa, planificación evolutiva y un supervisor de seguridad. La simulación es ficticia: sus parámetros son supuestos de trabajo y no especificaciones de la NASA.', resaltar: '.ax-header' },
    { titulo: 'Preparar Marte y el rover', requisito: 'Escenario y configuración de misión', segundos: 22,
      texto: 'Selecciono Marte y el modo rover para mostrar una misión sobre terreno sólido. Luego inicio la simulación; la escena 3D representa el estado que calcula el motor en Python.', resaltar: '.ax-controles', acciones: [['elegirCuerpo', 'Marte', true], ['modo', 'rover'], ['iniciar']] },
    { titulo: 'El ciclo de decisión', requisito: 'Integración de los componentes de IA', segundos: 32,
      texto: 'El ciclo es observar, percibir con la RNA, decidir con lógica difusa, planificar con el algoritmo genético y pasar por el supervisor de seguridad antes de actuar. Avanzo tres pasos para mostrar que las decisiones se vuelven a evaluar con el estado actualizado.', resaltar: '.ax-controles', acciones: [['paso'], ['paso'], ['paso']] },
    { titulo: 'IA en vivo y hologramas', requisito: 'Predicción e interpretación de la RNA', segundos: 26,
      texto: 'En IA en vivo se pueden relacionar las lecturas de sensores con las predicciones de riesgo e incertidumbre de la red. Los hologramas son una ayuda visual para interpretar la información; no son una segunda fuente de datos.', resaltar: '.ax-derecha', acciones: [['pestana', 'IA en vivo']] },
    { titulo: 'Laboratorio RNA', requisito: 'Evaluación, matriz de confusión y partición por mapas', segundos: 30,
      texto: 'El laboratorio presenta las métricas y la matriz de confusión para revisar los aciertos y los errores por clase. La partición por mapas reduce la fuga de datos: entrenamiento, validación y prueba no deben compartir sectores del terreno.', resaltar: '.ax-labs', acciones: [['abrirLab', 'rna']] },
    { titulo: 'Laboratorio de lógica difusa', requisito: 'Membresías, reglas y defuzzificación Mamdani', segundos: 28,
      texto: 'Aquí se observan las funciones de membresía, las reglas que se activan y la salida obtenida por centroide. Si ninguna regla se activa, el sistema debe usar una salida segura definida explícitamente, en vez de inventar una decisión.', resaltar: '.ax-modal', acciones: [['abrirLab', 'difuso']] },
    { titulo: 'Laboratorio genético', requisito: 'Población, fitness y evolución', segundos: 28,
      texto: 'El algoritmo genético explora una población de rutas y compara su aptitud con componentes desglosados, como distancia, energía, riesgo y tiempo. La generación seleccionada es la que ofrece el mejor compromiso según esos criterios y restricciones.', resaltar: '.ax-modal', acciones: [['abrirLab', 'ag']] },
    { titulo: 'Tormenta y modo seguro', requisito: 'Supervisor de seguridad y gestión de eventos', segundos: 30,
      texto: 'Activo una tormenta de polvo y dejo correr la misión. El supervisor debe priorizar el modo seguro cuando la visibilidad o el riesgo superan los límites; la planificación no puede anular ese veto.', resaltar: '.ax-controles', acciones: [['cerrarLab'], ['evento', 'tormenta_polvo'], ['play', true]] },
    { titulo: 'Prueba sorpresa: lidar', requisito: 'Respuesta segura ante fallo de sensor', segundos: 32,
      texto: 'Provoco un fallo del lidar como prueba de tolerancia a fallos. El rover no debe avanzar a ciegas: el supervisor limita o detiene la acción; después restauro el sensor y verifico la recuperación.', resaltar: '.ax-controles', acciones: [['play', false], ['evento', 'fallo_sensor:lidar'], ['paso'], ['paso'], ['pestana', 'Bitácora']] },
    { titulo: 'Prueba sorpresa: batería', requisito: 'Retorno seguro y límites físicos', segundos: 30,
      texto: 'La batería baja debe disparar el retorno al refugio antes de agotar la energía. La restricción física impide que la batería quede en un valor negativo, incluso si la misión ya no puede continuar.', resaltar: '.ax-controles', acciones: [['evento', 'restaurar_sensor:lidar'], ['paso'], ['evento', 'bateria_baja'], ['paso'], ['paso'], ['pestana', 'Telemetría']] },
    { titulo: 'Prueba sorpresa: Júpiter', requisito: 'Validación del cuerpo y selección del modo', segundos: 40,
      texto: 'Intento seleccionar Júpiter como destino de un rover. Como no tiene una superficie sólida donde conducir, se rechaza esa combinación y se ofrece el modo sonda. Acepto la sonda y lanzo una ráfaga de viento, un evento que solo existe para ella: el supervisor limita la velocidad mientras dura.', resaltar: '.ax-aviso', acciones: [['play', false], ['elegirCuerpo', 'Júpiter', false], ['modo', 'rover'], ['esperar', 400], ['iniciar'], ['esperar', 4000], ['modo', 'sonda'], ['esperar', 300], ['iniciar'], ['esperar', 1500], ['evento', 'rafaga_viento'], ['play', true]] },
    { titulo: 'Comparar políticas', requisito: 'Ablaciones controladas y efecto causal', segundos: 30,
      texto: 'Comparo las políticas con la misma semilla para mantener constantes las condiciones iniciales. Al retirar cada técnica cambia la decisión o el resultado medible; esa comparación permite argumentar que los componentes aportan y no son decorativos.', resaltar: '.ax-labs', acciones: [['play', false], ['elegirCuerpo', 'Marte', false], ['modo', 'rover'], ['esperar', 400], ['iniciar'], ['esperar', 2500], ['abrirLab', 'comparar']] },
    { titulo: 'Señal anómala: límites de interpretación', requisito: 'Interpretación científica responsable', segundos: 28,
      texto: 'Una señal anómala es una observación que requiere análisis, no una confirmación de vida. Los alienígenas, si aparecen, son ficción opcional del prototipo; además, el oxígeno ambiental no equivale a oxígeno respirable.', resaltar: '.ax-controles', acciones: [['cerrarLab'], ['evento', 'senal_anomala'], ['paso'], ['paso'], ['pestana', 'Eventos']] },
    { titulo: 'Cierre y limitaciones', requisito: 'Pruebas, trazabilidad, reproducibilidad y limitaciones', segundos: 32,
      texto: 'Cierro destacando las pruebas automatizadas, la trazabilidad de decisiones y la reproducibilidad mediante una semilla. También reconozco las limitaciones del prototipo, incluido el rendimiento sin GPU y el carácter académico de los modelos.', resaltar: '.ax-controles', acciones: [['play', false], ['pestana', 'Bitácora']] }
  ];
  const estilo = `
.axd-tarjeta{position:absolute;z-index:2147483000;left:16px;bottom:16px;width:min(380px,calc(100% - 32px));max-height:min(76vh,680px);overflow:auto;padding:16px;border:1px solid #31516a;border-radius:12px;background:#0d1828;color:#e9f4fb;box-shadow:0 12px 42px #0009;font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
.axd-tarjeta *{box-sizing:border-box}.axd-tarjeta h2{font-size:17px;line-height:1.25;margin:7px 0 8px;color:#fff}.axd-tarjeta p{margin:0 0 11px;color:#d5e2ee}.axd-contador{color:#68d9ca;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.axd-requisito{display:block;margin:0 0 13px;color:#a9c4d8;font-size:12px}.axd-botones{display:flex;flex-wrap:wrap;gap:7px}.axd-botones button{border:1px solid #42627a;border-radius:7px;padding:7px 10px;background:#172b40;color:#f1f7fb;font:600 12px system-ui;cursor:pointer}.axd-botones button:hover,.axd-botones button:focus-visible{border-color:#68d9ca;outline:2px solid #68d9ca55}.axd-botones .axd-siguiente{background:#16584f;border-color:#68d9ca}.axd-halo{position:fixed;z-index:2147482999;border:2px solid #68d9ca;border-radius:10px;box-shadow:0 0 0 4px #68d9ca20,0 0 28px #68d9ca9c;pointer-events:none;animation:axd-pulso 1.6s ease-in-out infinite;transition:all .22s ease}.axd-halo[hidden]{display:none}@keyframes axd-pulso{50%{box-shadow:0 0 0 9px #68d9ca10,0 0 38px #68d9cae0}}@media(max-width:520px){.axd-tarjeta{left:8px;bottom:8px;width:calc(100% - 16px);padding:12px}.axd-tarjeta h2{font-size:16px}}`;
  function crearDefensa({ contenedor, acciones = {}, alTerminar, esperaAccionMs = 180, duracionAutoMs } = {}) {
    let indice = 0, vivo = true, corriendo = false, token = 0, elementoResaltado = null, timerAuto = null;
    const timers = new Set();
    let tarjeta, contador, titulo, texto, requisito, halo, botonAnterior, botonSiguiente, botonAuto, botonSalir;
    const limpiarTimer = id => { if (id != null) { clearTimeout(id); timers.delete(id); } };
    const programar = (fn, ms, idToken) => {
      const id = setTimeout(() => { timers.delete(id); if (!vivo || idToken !== token) return; seguro(fn); }, Math.max(0, Number(ms) || 0));
      timers.add(id); return id;
    };
    const seguro = fn => { try { fn(); } catch (_) { /* callbacks de la app son opcionales */ } };
    function llamar(nombre, ...args) { const fn = acciones?.[nombre]; if (typeof fn === 'function') seguro(() => fn(...args)); }
    function actualizarHalo() {
      if (!halo || !elementoResaltado?.isConnected) { if (halo) halo.hidden = true; return; }
      // Coordenadas relativas al padre del halo: el área de salida de Jupyter puede tener transform,
      // y entonces position:fixed deja de ser relativo a la ventana (el halo quedaba corrido).
      const r = elementoResaltado.getBoundingClientRect(), base = (halo.offsetParent || halo.parentElement || document.body).getBoundingClientRect();
      halo.style.position = 'absolute';
      halo.hidden = false; halo.style.left = `${Math.max(0, r.left - base.left - 7)}px`; halo.style.top = `${Math.max(0, r.top - base.top - 7)}px`;
      halo.style.width = `${Math.max(0, r.width + 14)}px`; halo.style.height = `${Math.max(0, r.height + 14)}px`;
    }
    function resaltar(selector) {
      elementoResaltado = null;
      if (typeof acciones?.resaltar === 'function') {
        try { elementoResaltado = acciones.resaltar(selector) || null; } catch (_) { elementoResaltado = null; }
      } else if (contenedor?.querySelector) { try { elementoResaltado = contenedor.querySelector(selector); } catch (_) {} }
      actualizarHalo();
    }
    function render() {
      const p = pasos[indice];
      contador.textContent = `${indice + 1} / ${pasos.length}`; titulo.textContent = p.titulo;
      texto.textContent = p.texto; requisito.textContent = `Demuestra: ${p.requisito}`;
      botonAnterior.disabled = indice === 0; botonSiguiente.textContent = indice === pasos.length - 1 ? 'Terminar ▶' : 'Siguiente ▶';
      resaltar(p.resaltar || '');
    }
    function avanzarAcciones(p, idToken, pos = 0) {
      if (!vivo || idToken !== token) return;
      const lista = p.acciones || [];
      if (pos >= lista.length) {
        corriendo = false;
        if (indice === pasos.length - 1) seguro(() => alTerminar?.());
        if (autoActivo) timerAuto = programar(() => cambiar(indice + 1, true), duracionAutoMs ?? p.segundos * 1000, idToken);
        return;
      }
      const [nombre, ...args] = lista[pos];
      // 'esperar' da tiempo a que Python procese un paso o un evento antes de la siguiente acción
      if (nombre !== 'esperar') llamar(nombre, ...args);
      const espera = nombre === 'esperar' ? Number(args[0]) || 0 : nombre === 'paso' ? Math.max(esperaAccionMs, 2200) : esperaAccionMs;
      programar(() => avanzarAcciones(p, idToken, pos + 1), espera, idToken);
    }
    function cancelarPendientes() {
      token++; for (const id of timers) clearTimeout(id); timers.clear(); timerAuto = null; corriendo = false;
    }
    let autoActivo = false;
    function cambiar(nuevo, desdeAuto = false) {
      if (!vivo) return;
      cancelarPendientes(); autoActivo = desdeAuto ? autoActivo : false;
      if (nuevo >= pasos.length) { autoActivo = false; indice = pasos.length - 1; render(); llamar('play', false); return; }
      indice = Math.max(0, Math.min(pasos.length - 1, nuevo)); render(); corriendo = true;
      const p = pasos[indice], idToken = token;
      programar(() => avanzarAcciones(p, idToken), 0, idToken);
    }
    function iniciar() { if (!vivo) return api; autoActivo = false; cambiar(0); return api; }
    function detener() {
      cancelarPendientes(); autoActivo = false;
      if (halo) halo.hidden = true;
      llamar('play', false); return api;
    }
    function siguiente() { if (indice === pasos.length - 1) { detener(); seguro(() => alTerminar?.()); } else cambiar(indice + 1); return api; }
    function anterior() { cambiar(indice - 1); return api; }
    function alternarAuto() {
      if (!vivo) return;
      autoActivo = !autoActivo;
      botonAuto.textContent = autoActivo ? 'Pausar auto' : 'Auto';
      if (autoActivo) { if (!corriendo) cambiar(indice, true); }
      else if (timerAuto != null) { limpiarTimer(timerAuto); timerAuto = null; }
    }
    function tecla(e) {
      if (!vivo || !contenedor?.contains(document.activeElement) && document.activeElement !== document.body) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); siguiente(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); anterior(); }
    }
    function dispose() {
      if (!vivo) return;
      detener(); vivo = false;
      document.removeEventListener('keydown', tecla); window.removeEventListener('resize', actualizarHalo); window.removeEventListener('scroll', actualizarHalo, true);
      tarjeta?.remove(); halo?.remove(); estiloEl?.remove(); elementoResaltado = null;
    }
    let estiloEl;
    const api = { iniciar, detener, siguiente, anterior, irA: n => cambiar(Number(n) - 1), dispose,
      get activo() { return vivo && (corriendo || timers.size > 0 || autoActivo); }, get pasoActual() { return indice + 1; }, get vivo() { return vivo; } };
    try {
      if (!contenedor || !contenedor.appendChild || typeof document === 'undefined') return api;
      if (getComputedStyle(contenedor).position === 'static') contenedor.style.position = 'relative';
      estiloEl = document.createElement('style'); estiloEl.textContent = estilo; document.head.appendChild(estiloEl);
      tarjeta = document.createElement('section'); tarjeta.className = 'axd-tarjeta'; tarjeta.setAttribute('aria-live', 'polite'); tarjeta.setAttribute('aria-label', 'Modo defensa oral');
      const cabecera = document.createElement('div'); cabecera.className = 'axd-contador';
      contador = cabecera; titulo = document.createElement('h2'); texto = document.createElement('p'); requisito = document.createElement('small'); requisito.className = 'axd-requisito';
      const botones = document.createElement('div'); botones.className = 'axd-botones';
      botonAnterior = document.createElement('button'); botonAnterior.type = 'button'; botonAnterior.textContent = '◀ Anterior'; botonAnterior.onclick = anterior;
      botonSiguiente = document.createElement('button'); botonSiguiente.type = 'button'; botonSiguiente.className = 'axd-siguiente'; botonSiguiente.textContent = 'Siguiente ▶'; botonSiguiente.onclick = siguiente;
      botonAuto = document.createElement('button'); botonAuto.type = 'button'; botonAuto.textContent = 'Auto'; botonAuto.onclick = alternarAuto;
      botonSalir = document.createElement('button'); botonSalir.type = 'button'; botonSalir.textContent = '✕ Salir'; botonSalir.onclick = () => { detener(); dispose(); };
      botones.append(botonAnterior, botonSiguiente, botonAuto, botonSalir); tarjeta.append(cabecera, titulo, texto, requisito, botones);
      halo = document.createElement('div'); halo.className = 'axd-halo'; halo.setAttribute('aria-hidden', 'true'); halo.hidden = true;
      contenedor.append(tarjeta, halo); document.addEventListener('keydown', tecla); window.addEventListener('resize', actualizarHalo); window.addEventListener('scroll', actualizarHalo, true);
      render();
    } catch (_) { dispose(); }
    return api;
  }
  return { crearDefensa };
}
