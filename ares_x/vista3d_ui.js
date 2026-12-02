// Presentación y protocolo únicamente: todas las decisiones y cálculos de IA vienen de Python.
function crearInterfaz({ model, root, viewport, acciones, colores }) {
  const h = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
  const esc = x => String(x ?? '—').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = (x, d = 2) => x == null ? '—' : Number(x).toLocaleString('es-CL', { maximumFractionDigits: d });
  const etiquetas = { accuracy_test:'Precisión en prueba', f1_macro_test:'Macro-F1 (5 clases)', f1_macro_3clases_test:'Macro-F1 (3 clases)', recall_barranco_test:'Sensibilidad a barrancos', recall_barranco_veto_test:'Sensibilidad del veto de barrancos', ece_test:'Error de calibración', baseline_umbral_f1_macro:'Referencia por umbral · macro-F1', baseline_mayoritaria_f1_macro:'Referencia mayoritaria · macro-F1', mapas_train:'Mapas de entrenamiento', mapas_val:'Mapas de validación', mapas_test:'Mapas de prueba', t_entrenamiento_s:'Entrenamiento (s)', arquitectura:'Arquitectura', inercia_termica:'Inercia térmica', caida_m:'Caída (m)', pendiente_deg:'Pendiente (°)', energia_wh:'Energía (Wh)', energia_normalizada:'Energía normalizada', ciencia_normalizada:'Ciencia normalizada', riesgo_normalizado:'Riesgo normalizado', distancia_normalizada:'Distancia normalizada', tiempo_normalizado:'Tiempo normalizado', tiempo_s:'Tiempo (s)', masa_kg:'Masa (kg)', fitness:'Aptitud (fitness)', penalizacion:'Penalización', proximidad_m:'Proximidad', altimetria_m:'Altimetría', gradiente_m:'Gradiente de altura', inclinacion_deg:'Inclinación', vibracion_ms2:'Vibración', temp_ext_c:'Temperatura exterior', temp_int_c:'Temperatura interior', radiacion_msv_h:'Radiación', presion_bar:'Presión', o2_pct:'O₂ ambiental (no respirable)', co2_pct:'CO₂', so2_ppm:'SO₂', visibilidad:'Visibilidad', visibilidad_m:'Visibilidad (m)', bateria_pct:'Batería', potencia_generacion_w:'Potencia generada', odometro_m:'Odómetro', rumbo_deg:'Rumbo', mecanico_pct:'Estado mecánico', latencia_enlace_s:'Latencia de enlace', velocidad:'Velocidad', cautela:'Cautela', retorno:'Prioridad de retorno', distancia:'Distancia a riesgo (m)', bateria:'Batería (%)', inclinacion:'Inclinación (°)', temperatura:'Temperatura interior (°C)', riesgo:'Riesgo (RNA)', incertidumbre:'Incertidumbre' };
  const nombre = x => etiquetas[x] || String(x).replaceAll('_', ' ');
  const paleta = ['#68d9ca', '#7eaaff', '#dda0ff', '#ffca80', '#ff8493'];
  const rgb = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : [104, 217, 202]; };
  const contraste = c => { const l = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126*l[0]+.7152*l[1]+.0722*l[2]; };
  const tonoLegible = hex => { let c = rgb(hex), l = contraste(c); while (l < .30) { c = c.map(v => Math.min(255, Math.round(v + (255-v)*.12))); const siguiente = contraste(c); if (siguiente === l) break; l = siguiente; } return `#${c.map(v => v.toString(16).padStart(2,'0')).join('')}`; };
  const enviar = x => model.send(x);
  const listeners = [], timers = new Set(), pendientes = new Map();
  let config = { ...model.get('config') }, vivo = true, jugando = false, esperando = false, pasoEnviado = -1, reloj = null, intervalo = 200;   // más rápido por defecto (antes 400 ms)
  // la animación del rover dura un poco menos que el intervalo para que el movimiento no se quede atrás
  const ajustarAnim = () => { try { model.set('duracion_ms', Math.max(80, Math.round(intervalo * 0.9))); model.save_changes(); } catch (e) { /* solo visual */ } };
  ajustarAnim();
  let seqConfig = 0, pestana = 'Telemetría', laboratorio = null, revision = 0, secuencia = 0, colocando = false, colocandoDestino = false, masEventosAbierto = false, misionVersion = null;
  const resumenAnterior = { paso: 0, ciencia: 0 };
  const registros = new Map(), eventos = new Map();
  const on = (evento, fn) => { model.on(evento, fn); listeners.push([evento, fn]); };
  const despues = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (vivo) fn(); }, ms); timers.add(t); return t; };
  const boton = (texto, fn, cls = '') => { const b = h('button', cls, texto); b.type = 'button'; b.onclick = fn; return b; };
  const ponerEtiqueta = (b, texto, iconoId) => { b.replaceChildren(); if (iconoId && typeof __modIconos === 'function') { const span = h('span', 'ax-ico'); span.innerHTML = __modIconos().icono(iconoId, {tam:16}); b.append(span); } b.append(document.createTextNode(texto)); };
  const botonIcono = (texto, iconoId, fn, cls = '') => { const b = boton(texto, fn, cls); ponerEtiqueta(b, texto, iconoId); return b; };
  const titulo = (padre, texto) => padre.append(h('h3', '', texto));
  const tarjeta = (padre, texto) => { const c = h('section', 'ax-card'); if (texto) titulo(c, texto); padre.append(c); return c; };
  const barra = (etiqueta, valor, max = 1, color = paleta[0], unidad = '') => `<div class="ax-value"><span>${esc(nombre(etiqueta))}</span><b>${esc(num(valor))}${esc(unidad)}</b></div><div class="ax-meter"><i style="width:${Math.max(0, Math.min(100, (valor ?? 0) / max * 100))}%;background:${color}"></i></div>`;
  const chips = a => (a || []).map(x => `<span class="ax-chip">${esc(x)}</span>`).join('') || '—';
  function rango(padre, etiqueta, min, max, valor, cambio, paso = 0.01) {
    const l = h('label', 'ax-range'), top = h('span', 'ax-value'), out = h('output', '', num(valor));
    top.append(h('span', '', nombre(etiqueta)), out);
    const input = h('input'); input.type = 'range'; input.min = min; input.max = max; input.step = paso; input.value = valor;
    input.setAttribute('aria-label', etiqueta);
    input.oninput = () => { out.textContent = num(+input.value); cambio(+input.value); };
    l.append(top, input); padre.append(l); return input;
  }
  function select(padre, etiqueta, items, valor, cambio) {
    const l = h('label', 'ax-field', etiqueta), s = h('select'); s.setAttribute('aria-label', etiqueta);
    for (const [v, t] of items) s.add(new Option(t, v)); s.value = valor;
    s.onchange = () => cambio(s.value); l.append(s); padre.append(l); return s;
  }
  function casilla(padre, texto, valor, cambio) {
    const l = h('label', 'ax-check'), i = h('input'); i.type = 'checkbox'; i.checked = valor; i.onchange = () => cambio(i.checked);
    l.append(i, h('span', '', texto)); padre.append(l); return i;
  }
  const app = h('div', 'ax-app'), header = h('header', 'ax-header'), izquierda = h('aside', 'ax-mision'), centro = h('main', 'ax-centro'), derecha = h('aside', 'ax-derecha');
  root.classList.add('ax-modo-app'); app.append(header, izquierda, centro, derecha); root.append(app); centro.append(viewport);
  const marca = h('div', 'ax-marca'); marca.append(h('strong', '', 'ARES-X'), h('small', '', 'CENTRO DE CONTROL · IA HÍBRIDA'));
  const resumen = h('div', 'ax-resumen'), labs = h('nav', 'ax-labs');
  const herramientas = h('div', 'ax-herramientas'), herramientasLista = h('div', 'ax-herramientas-lista');
  header.append(marca, resumen, labs);
  function alternarMision() {
    if (root.clientWidth < 900) { app.classList.remove('ax-izq-cerrada'); app.classList.toggle('ax-izq-abierta'); }
    else { app.classList.remove('ax-izq-abierta'); app.classList.toggle('ax-izq-cerrada'); }
  }
  const cerrarPaneles = () => app.classList.remove('ax-izq-abierta', 'ax-der-abierta');
  const fondoCajones = h('button', 'ax-cajones-fondo'); fondoCajones.type = 'button'; fondoCajones.setAttribute('aria-label', 'Cerrar paneles'); fondoCajones.onclick = cerrarPaneles; app.append(fondoCajones);
  labs.append(botonIcono('Misión', 'menu', alternarMision), boton('Datos', () => { app.classList.remove('ax-izq-abierta'); app.classList.toggle('ax-der-abierta'); }));
  const bHerramientas = boton('Herramientas ▾', () => { herramientas.classList.toggle('ax-herramientas-abiertas'); }, 'ax-herramientas-trigger');
  labs.append(bHerramientas); herramientas.append(herramientasLista); labs.append(herramientas);
  // Pantalla completa: botón fijo en la cabecera y entrada automática. El navegador solo la permite tras un gesto
  // del usuario, así que si el primer intento (al crear la app) se rechaza, se pide con el primer clic o tecla.
  const enPantallaCompleta = () => document.fullscreenElement || document.webkitFullscreenElement;
  const pantallaPermitida = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const pedirPantalla = () => new Promise((ok, mal) => { try { Promise.resolve((root.requestFullscreen || root.webkitRequestFullscreen).call(root)).then(ok, mal); } catch (e) { mal(e); } });
  const salirPantalla = () => Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document));
  const bPantalla = botonIcono('Pantalla completa', 'expandir', () => { autoPantallaFin(); (enPantallaCompleta() ? salirPantalla() : pedirPantalla()).catch(e => mensaje(`Pantalla completa no disponible: ${e.message}`)); }, 'ax-pantalla');
  const marcarPantalla = () => { const si = enPantallaCompleta() === root; ponerEtiqueta(bPantalla, si ? 'Salir de pantalla completa' : 'Pantalla completa', si ? 'contraer' : 'expandir'); bPantalla.title = si ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'; bPantalla.classList.toggle('ax-selected', si); };
  bPantalla.title = 'Pantalla completa';
  // El gesto se escucha en TODA la página (no solo dentro de la app): el primer clic, toque o tecla después de que
  // aparece la app la pone en pantalla completa, aunque caiga en el notebook. pointerdown llega antes de que
  // OrbitControls capture el puntero. Si el navegador rechaza ese intento, se reintenta con el gesto siguiente.
  const GESTOS = ['pointerdown', 'keydown', 'click'];
  let autoPantalla = pantallaPermitida, pidiendo = false;
  function autoPantallaFin() { autoPantalla = false; for (const ev of GESTOS) document.removeEventListener(ev, autoPantallaGesto, true); }
  function autoPantallaGesto(e) {
    if (!autoPantalla || pidiendo || !vivo || !root.isConnected) return;
    if (e.type === 'keydown' && (e.key === 'Escape' || e.repeat)) return;
    if (bPantalla.contains(e.target) || enPantallaCompleta()) { autoPantallaFin(); return; }
    pidiendo = true;
    pedirPantalla().then(autoPantallaFin, () => {}).finally(() => { pidiendo = false; });
  }
  if (pantallaPermitida) {
    labs.append(bPantalla);
    for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, marcarPantalla);
    for (const ev of GESTOS) document.addEventListener(ev, autoPantallaGesto, true);
    pedirPantalla().then(autoPantallaFin, () => {});
  }
  const SIMPLE = model.get('modo_simple') !== false;   // oculta extras que no pide la rúbrica
  for (const [id, texto] of [['rna','Lab RNA'], ['difuso','Lab Difuso'], ['ag','Lab Genético'], ['comparar','Comparar políticas']]) herramientasLista.append(boton(texto, () => { herramientas.classList.remove('ax-herramientas-abiertas'); abrirLab(id); }));
  herramientasLista.append(boton('Ficha del cuerpo', () => { herramientas.classList.remove('ax-herramientas-abiertas'); ficha(); }));
  if (acciones.reporte) herramientasLista.append(botonIcono('Reporte', 'documento', () => { herramientas.classList.remove('ax-herramientas-abiertas'); acciones.reporte(); }));
  if (acciones.hayIntro && !SIMPLE) herramientasLista.append(botonIcono('Sistema solar', 'planeta', () => { herramientas.classList.remove('ax-herramientas-abiertas'); reproducir(false); acciones.sistemaSolar(); }));
  if (acciones.defensa && !SIMPLE) herramientasLista.append(botonIcono('Defensa oral', 'birrete', () => { herramientas.classList.remove('ax-herramientas-abiertas'); acciones.defensa(); }, 'ax-primary'));
  if (acciones.listaLogros && !SIMPLE) herramientasLista.append(botonIcono('Logros', 'trofeo', () => { herramientas.classList.remove('ax-herramientas-abiertas'); verLogros(); }));
  function verLogros() {
    laboratorio = 'logros'; revision++; modal.hidden = false; redibujar = verLogros; labControles.replaceChildren(); resultado.replaceChildren(); resultado.setAttribute('aria-busy', 'false');
    const lista = acciones.listaLogros(), hechos = lista.filter(l => l.obtenido).length;
    modalTitulo.textContent = `Logros · ${hechos} de ${lista.length}`;
    const grid = h('div', 'ax-logros'); resultado.append(grid);
    for (const l of lista) {
      const c = h('div', 'ax-logro' + (l.obtenido ? ' ax-logro-ok' : ''));
      const icono = h('div', 'ax-logro-icono');
      if (typeof __modIconos === 'function') icono.innerHTML = __modIconos().insignia(l.iconoId, {tam:64, obtenido:l.obtenido});
      else icono.innerHTML = `<span class="ax-logro-fallback">${esc(String(l.nombre || '?').trim().charAt(0).toUpperCase())}</span>`;
      c.append(icono, h('strong', '', l.nombre), h('p', '', l.descripcion),
        h('small', '', l.obtenido ? `Obtenido${l.fecha ? ' · ' + new Date(l.fecha).toLocaleDateString('es-CL') : ''}` : 'Bloqueado'));
      grid.append(c);
    }
  }
  const aviso = h('div', 'ax-aviso'); centro.append(aviso);
  const controles = h('div', 'ax-controles'), principales = h('div', 'ax-controles-principales'), extras = h('div', 'ax-controles-extras');
  const play = botonIcono('Play', 'play', () => reproducir(!jugando), 'ax-primary');
  const paso = botonIcono('Un paso', 'paso', () => { reproducir(false); pedirPaso(); });
  const mas = boton('⋯ Más', () => { controles.classList.toggle('ax-mas-abierto'); }, 'ax-mas-trigger');
  principales.append(play, paso); controles.append(principales, extras);
  rango(extras, 'Intervalo (ms)', 50, 2000, intervalo, v => { intervalo = v; ajustarAnim(); }, 50);
  const camara = select(principales, 'Cámara', [['seguir','Seguir'],['orbital','Libre'],...(SIMPLE ? [] : [['persecucion','Persecución'],['primera','Primera persona']]),['cenital','Cenital'], ...(acciones.hayCine ? [['cine','Modo cine']] : [])], 'seguir', acciones.camara);
  principales.append(mas);
  extras.append(botonIcono('Reiniciar', 'reiniciar', iniciar));
  casilla(extras, 'Niebla de guerra', true, acciones.niebla);
  if (!acciones.mapa3d) casilla(extras, 'Minimapa', true, acciones.minimapa);
  if (acciones.hayHolo) casilla(extras, 'Hologramas IA', true, acciones.hologramas);
  if (!SIMPLE) casilla(extras, 'Dron', true, acciones.dron);
  if (acciones.mapa3d) casilla(extras, 'Mapa 3D', true, acciones.mapa3d);
  if (acciones.incertidumbre && !SIMPLE) casilla(extras, 'Mapa de incertidumbre', false, acciones.incertidumbre);
  if (acciones.meMira && !SIMPLE) casilla(extras, 'El robot me mira', true, acciones.meMira);
  if (acciones.hayPost && !SIMPLE) casilla(extras, 'Efectos de cine', false, acciones.efectos);
  if (acciones.hayAudio && !SIMPLE) { let sonidoOn = false; const bSonido = botonIcono('Sonido: no', 'sonido', () => { sonidoOn = !sonidoOn; acciones.sonido(sonidoOn); ponerEtiqueta(bSonido, sonidoOn ? 'Sonido: sí' : 'Sonido: no', 'sonido'); bSonido.classList.toggle('ax-selected', sonidoOn); }); extras.append(bSonido); }
  let bDestino = null;
  const bBarranco = botonIcono('Editar terreno · barranco', 'bandera', () => { colocando = !colocando; bBarranco.classList.toggle('ax-selected', colocando); acciones.barranco(colocando); if (colocando && colocandoDestino) { colocandoDestino = false; bDestino.classList.remove('ax-selected'); acciones.objetivo?.(false); } if (colocando) mensaje('Modo edición: haz clic en el terreno para agregar o mover un barranco. No es un punto de destino. Pulsa Un paso o Play para avanzar la misión.'); });
  bDestino = botonIcono('Elegir en el mapa', 'bandera', () => { if (colocando) { colocando = false; bBarranco.classList.remove('ax-selected'); acciones.barranco(false); } acciones.abrirMapa?.('objetivo'); });
  extras.append(bDestino);
  extras.append(bBarranco); centro.append(controles);
  const fin = h('div', 'ax-fin'); fin.hidden = true; centro.append(fin);
  const explicacion = h('div', 'ax-explicacion'); centro.append(explicacion);
  const narracion = h('div', 'ax-narracion'), narracionTexto = h('span'); narracion.hidden = true;
  narracion.append(h('b', '', 'ARES-X · MISIÓN'), narracionTexto); narracion.setAttribute('aria-live', 'polite'); centro.append(narracion);
  const tabs = h('nav', 'ax-tabs'), contenido = h('div', 'ax-datos'), busqueda = h('input'); busqueda.placeholder = 'Buscar en la bitácora…'; busqueda.setAttribute('aria-label', 'Buscar en la bitácora'); busqueda.oninput = pintarDerecha;
  derecha.append(tabs, contenido);
  tabs.append(botonIcono('Cerrar datos', 'cerrar', cerrarPaneles, 'ax-cerrar-panel'));
  for (const t of ['Telemetría', 'Eventos', 'Bitácora']) tabs.append(boton(t, () => { pestana = t; pintarDerecha(); }));
  const iniciarDeslizamiento = e => { e.currentTarget.dataset.axTouchX = e.changedTouches[0].clientX; };
  const cerrarConDeslizamiento = (e, lado) => {
    const inicio = Number(e.currentTarget.dataset.axTouchX), delta = e.changedTouches[0].clientX - inicio;
    if ((lado === 'izq' && delta < -70) || (lado === 'der' && delta > 70)) cerrarPaneles();
  };
  izquierda.addEventListener('touchstart', iniciarDeslizamiento, { passive: true });
  izquierda.addEventListener('touchend', e => cerrarConDeslizamiento(e, 'izq'), { passive: true });
  derecha.addEventListener('touchstart', iniciarDeslizamiento, { passive: true });
  derecha.addEventListener('touchend', e => cerrarConDeslizamiento(e, 'der'), { passive: true });
  const modal = h('div', 'ax-modal'); modal.hidden = true; let redibujar = null;
  const panel = h('section', 'ax-laboratorio ax-enter'), modalHeader = h('header', 'ax-modal-header'), modalTitulo = h('h2'), labControles = h('div', 'ax-lab-controles'), resultado = h('div', 'ax-lab-resultados');
  const modalBotones = h('div', 'ax-modal-botones');
  let ampliado = false, minimizado = false;
  const bMin = boton('—', () => { minimizado = !minimizado; modal.classList.toggle('ax-min', minimizado); bMin.textContent = minimizado ? '▢' : '—'; bMin.title = minimizado ? 'Restaurar' : 'Minimizar'; });
  const bAmp = boton('⤢ Ampliar', () => { ampliado = !ampliado; modal.classList.toggle('ax-compacto', !ampliado); bAmp.textContent = ampliado ? '⤡ Compactar' : '⤢ Ampliar'; revision++; redibujar?.(); });
  bMin.title = 'Minimizar';
  modalBotones.append(bMin, bAmp, botonIcono('Cerrar', 'cerrar', cerrarLab));
  modalHeader.append(modalTitulo, modalBotones);
  modal.classList.add('ax-compacto'); const vivoBox = h('div', 'ax-lab-vivo'); vivoBox.hidden = true; const histVivo = [];
  panel.append(modalHeader, labControles, vivoBox, resultado); modal.append(panel); root.append(modal);
  modal.onclick = e => { if (e.target === modal) cerrarLab(); };
  const teclado = e => { if (e.key === 'Escape') cerrarLab(); }; root.addEventListener('keydown', teclado);
  function mensaje(texto) { aviso.replaceChildren(h('span', '', texto)); aviso.hidden = !texto; }
  function cambiar(c) { config = { ...config, ...c }; enviar({ tipo: 'configurar', config: c, seq: ++seqConfig }); }
  function iniciar() { reproducir(false); if (esperando) return; const { _seq, ...limpia } = config; enviar({ tipo: 'configurar', config: limpia, seq: ++seqConfig }); enviar({ tipo: 'inicializar' }); }
  function irYLanzar(evento, planeta, modo) { reproducir(false); cambiar({ planeta, modo }); pintarMision(); enviar({ tipo: 'ir_evento', nombre: evento }); }
  function pedirPaso() {
    if (esperando || model.get('estado')?.terminada) return;
    esperando = true; pasoEnviado = model.get('estado')?.paso ?? -1; paso.disabled = true; enviar({ tipo: 'paso' });
  }
  function reproducir(si) {
    jugando = si && !model.get('estado')?.terminada;
    clearTimeout(reloj); timers.delete(reloj); reloj = null;
    ponerEtiqueta(play, jugando ? 'Pausa' : 'Play', jugando ? 'pausa' : 'play'); play.classList.toggle('ax-selected', jugando);
    if (jugando && !esperando) pedirPaso();
  }
  function pintarMision() {
    izquierda.replaceChildren();
    const cab = h('div', 'ax-value'); cab.append(h('h2', '', 'Misión'), botonIcono('Cerrar', 'cerrar', cerrarPaneles, 'ax-cerrar-panel')); izquierda.append(cab, boton('▶ Iniciar misión', iniciar, 'ax-primary ax-iniciar'));
    const cuerpos = h('div', 'ax-cuerpos'); izquierda.append(cuerpos);
    for (const p of model.get('catalogo') || []) {
      const b = boton('', () => { cambiar({ planeta: p.nombre }); pintarTema(p.nombre); pintarMision(); }, 'ax-cuerpo' + (config.planeta === p.nombre ? ' ax-selected' : ''));
      const planeta = h('img', 'ax-planeta'); planeta.alt = ''; planeta.style.background = `radial-gradient(circle at 30% 25%, ${p.colores[0]}, ${p.colores[2]} 65%, ${p.colores[4]})`;
      if (typeof __modPlanetas === 'function') {   // miniatura detallada, generada de a una para no congelar la interfaz
        const PL = __modPlanetas(); setTimeout(() => { try { planeta.src = PL.miniatura(p.nombre, 96, p.colores); planeta.style.background = 'none'; } catch (e) { /* queda el degradado */ } }, 0);
      }
      b.append(planeta, h('span', '', p.nombre)); if (p.gigante) b.append(h('small', '', 'solo sonda')); cuerpos.append(b);
    }
    const o = model.get('opciones') || {};
    select(izquierda, 'Modo de exploración', (o.modos || []).map(x => [x, x === 'sonda' ? 'Sonda atmosférica' : 'Rover de superficie']), config.modo, v => { cambiar({ modo: v }); pintarMision(); });
    const robots = h('div', 'ax-robots'); izquierda.append(robots);
    for (const [id, texto] of (o.robots || []).map(r => [r.id, r.nombre])) {
      const b = boton(texto, () => { cambiar({ robot: id }); pintarMision(); }, config.robot === id ? 'ax-selected' : ''); b.disabled = config.modo === 'sonda'; robots.append(b);
    }
    titulo(izquierda, 'Escenario');
    const escenarios = h('div', 'ax-escenarios'); izquierda.append(escenarios);
    for (const e of o.escenarios || []) escenarios.append(boton(`${nombre(e.id)} · ${e.dificultad}`, () => { cambiar({ escenario: e.id }); pintarMision(); }, config.escenario === e.id ? 'ax-selected' : ''));
    const sem = h('label', 'ax-field', 'Semilla reproducible'), entrada = h('input'); entrada.type = 'number'; entrada.min = 0; entrada.max = 2147483647; entrada.value = config.semilla; entrada.setAttribute('aria-label', 'Semilla');
    entrada.onchange = () => { if (entrada.checkValidity()) cambiar({ semilla: +entrada.value }); };
    sem.append(entrada, boton('Aleatoria', () => { const a = new Uint32Array(1); crypto.getRandomValues(a); cambiar({ semilla: a[0] % 2147483647 }); pintarMision(); })); izquierda.append(sem);
    for (const [id, texto, min, max, step] of [['bateria_inicial_pct','Batería inicial (%)',0,100,1],['n_objetivos','Objetivos',0,10,1],['n_refugios','Refugios',0,4,1],['peso_ciencia','Peso ciencia',0,5,.05],['peso_riesgo','Peso riesgo',0,5,.05],['pasos_max','Pasos máximos',10,1000,10]]) rango(izquierda, texto, min, max, config[id], v => cambiar({ [id]: v }), step);
    const descripcion = h('p', 'ax-muted');
    select(izquierda, 'Política de control', (o.politicas || []).map(x => [x.id, nombre(x.id)]), config.variante, v => { cambiar({ variante: v }); descripcion.textContent = o.politicas.find(x => x.id === v)?.descripcion; });
    descripcion.textContent = o.politicas?.find(x => x.id === config.variante)?.descripcion; izquierda.append(descripcion);
    if ((o.estaciones || []).length) select(izquierda, 'Estación del año', o.estaciones.map(x => [x.id, x.nombre]), config.estacion || 'neutra', v => cambiar({ estacion: v }));
    if (!SIMPLE) casilla(izquierda, 'Aprendizaje durante la misión (la RNA se ajusta con lo que confirma)', !!config.aprendizaje_en_linea, v => cambiar({ aprendizaje_en_linea: v }));
    casilla(izquierda, 'Ficción alienígena (no es evidencia de vida)', config.ficcion_alienigena, v => cambiar({ ficcion_alienigena: v }));
    izquierda.append(boton('▶ Iniciar misión', iniciar, 'ax-primary ax-iniciar'));
  }
  function pintarAviso() {
    const a = model.get('aviso') || {}; mensaje(a.texto); aviso.dataset.nivel = a.nivel || 'info';
    const estado = model.get('estado') || {}, vetado = (estado.vetos || []).length > 0 || /VETO|SEGURO/i.test(estado.estado || '');
    const pulso = vetado ? 'veto' : (a.nivel === 'advertencia' ? 'alerta' : '');
    if (pulso) centro.dataset.alerta = pulso; else delete centro.dataset.alerta;
    if (a.sugerencia === 'ficcion') aviso.append(boton('Activar ficción y enviar contacto', () => { cambiar({ ficcion_alienigena: true }); pintarMision(); enviar({ tipo: 'evento', nombre: a.evento || 'contacto_ficticio' }); }));
    if (a.sugerencia === 'ir_evento') aviso.append(boton(`Ir a ${a.planeta} (${a.modo}) y lanzarlo`, () => irYLanzar(a.evento, a.planeta, a.modo), 'ax-primary'));
    if (a.nivel === 'error' && a.sugerencia === 'sonda') aviso.append(boton('Cambiar a modo sonda', () => { cambiar({ modo: 'sonda' }); pintarMision(); iniciar(); }));
    if (a.nivel === 'error') { esperando = false; paso.disabled = false; reproducir(false); }
  }
  function pintarTema(nombrePlaneta) {
    const cuerpo = (model.get('catalogo') || []).find(p => p.nombre === nombrePlaneta);
    const base = tonoLegible(cuerpo?.colores?.[0]);
    const c = rgb(base), suave = `rgba(${c.join(',')},.16)`, tinte = `rgba(${c.join(',')},.055)`;
    app.style.setProperty('--ax-acento', base); app.style.setProperty('--ax-acento-suave', suave); app.style.setProperty('--ax-fondo-tinte', tinte);
  }
  function animarNumero(el, valor, decimales = 0, previo) {
    const destino = Number(valor) || 0, inicio = Number.isFinite(previo) ? previo : Number(el.dataset.valor || 0), t0 = performance.now();
    el.dataset.valor = destino;
    el.textContent = inicio.toLocaleString('es-CL',{maximumFractionDigits:decimales});   // sin parpadeo a 0 al reconstruir el encabezado
    const pintar = t => { const f = Math.min(1, (t-t0)/650); el.textContent = (inicio+(destino-inicio)*(1-Math.pow(1-f,3))).toLocaleString('es-CL',{maximumFractionDigits:decimales}); if(f<1) requestAnimationFrame(pintar); };
    requestAnimationFrame(pintar);
  }

  // Gráficas en vivo: una por paso de misión. Viven fuera de los resultados del laboratorio, así que no se recargan:
  // cada paso añade un punto y la curva avanza suavemente (grafico() anima desde lo que ya se veía).
  function actualizarVivoBox() {
    const util = laboratorio === 'difuso' || laboratorio === 'ag' || laboratorio === 'rna';
    vivoBox.hidden = !util || modal.hidden;
    if (!util || modal.hidden) { return; }
    vivoBox.replaceChildren();
    const h60 = histVivo.slice(-60), x = h60.map(e => e.paso);
    if (!h60.length) { vivoBox.append(h('p', 'ax-muted', 'Pulsa Un paso o ▶ Play: aquí aparece la evolución en vivo.')); return; }
    if (laboratorio === 'rna') {
      const clases = model.get('opciones').rna?.clases || [];
      const hay = h60.some(e => Array.isArray(e.probs));
      if (!hay) { vivoBox.append(h('p', 'ax-muted', 'La RNA aún no ha clasificado ninguna celda: pulsa Un paso o ▶ Play.')); return; }
      grafico(vivoBox, 'RNA en vivo · probabilidad por clase y paso',
        clases.map((n, i) => ({ nombre: nombre(n), x, y: h60.map(e => e.probs?.[i] ?? null) })), { rangoY: [0, 1], ejeX: 'paso', ejeY: 'probabilidad' });
    } else if (laboratorio === 'difuso') {
      grafico(vivoBox, 'Difuso en vivo · salidas por paso', [
        { nombre: 'velocidad', x, y: h60.map(e => e.velocidad) }, { nombre: 'cautela', x, y: h60.map(e => e.cautela) }, { nombre: 'retorno', x, y: h60.map(e => e.retorno) }],
        { rangoY: [0, 1], ejeX: 'paso', ejeY: 'salida (0–1)' });
    } else {
      grafico(vivoBox, 'Fitness en vivo · plan por paso', [{ nombre: 'fitness del plan', x, y: h60.map(e => e.fitness) }], { ejeX: 'paso', ejeY: 'fitness' });
      grafico(vivoBox, 'Ciencia en vivo · acumulada', [{ nombre: 'ciencia', x, y: h60.map(e => e.ciencia) }], { ejeX: 'paso', ejeY: 'ciencia' });
    }
  }
  function pintarEstado() {
    const s = model.get('estado') || {}, m = model.get('mundo') || {};
    pintarTema(m.planeta || config.planeta);
    const vetado = (s.vetos || []).length > 0 || /VETO|SEGURO/i.test(s.estado || '');
      const a = vetado ? 'veto' : (model.get('aviso')?.nivel === 'advertencia' ? 'alerta' : '');
    if (a) centro.dataset.alerta = a; else delete centro.dataset.alerta;
    if (m.version !== misionVersion && s.paso === 0) { registros.clear(); eventos.clear(); misionVersion = m.version; }
    if (s.paso === 0) histVivo.length = 0;
    if (s.paso != null && s.paso > 0 && (!histVivo.length || histVivo[histVivo.length - 1].paso !== s.paso)) {
      const so = s.difuso?.salidas || {};
      histVivo.push({ paso: s.paso, velocidad: so.velocidad ?? s.velocidad ?? null, cautela: so.cautela ?? null, retorno: so.retorno ?? so.prioridad_retorno ?? null,
        fitness: s.plan?.fitness ?? null, ciencia: s.ciencia ?? null, probs: s.rna?.probs || null });
    }
    actualizarVivoBox();
    if (s.paso != null) {
      registros.set(s.paso, { paso: s.paso, texto: (s.narracion?.texto ? `«${s.narracion.texto}» — ` : '') + (s.explicacion || `${s.estado} · ${s.accion}`), codigo: s.codigo });
      for (const [i, e] of (s.eventos || []).entries()) eventos.set(`${s.paso}-${i}`, { ...e, paso: s.paso });
    }
    resumen.innerHTML = `<strong>${esc(m.planeta || config.planeta)} <small>· ${esc(m.modo || config.modo)}</small></strong><span class="ax-estado" style="color:${colores[s.estado] || '#acbbcf'}">● ${esc(s.estado || 'CONFIGURACION')}</span><span>Paso <b data-count="${s.paso ?? 0}" data-count-key="paso">0</b> · Ciencia <b data-count="${Number(s.ciencia) || 0}" data-count-key="ciencia">0</b></span><div class="ax-bateria">${barra('Batería', s.bateria_pct, 100, s.bateria_pct < 20 ? '#ff8493' : 'var(--ax-acento)', ' %')}</div>`;
    for (const el of resumen.querySelectorAll('[data-count]')) {
      const key = el.dataset.countKey, valor = Number(el.dataset.count) || 0;
      animarNumero(el, valor, key === 'ciencia' ? 2 : 0, resumenAnterior[key]); resumenAnterior[key] = valor;
    }
    explicacion.textContent = s.explicacion || 'Configura tu misión y explora el terreno. La IA se ejecuta en Python.';
    if (s.narracion?.texto) { narracion.hidden = false; narracion.dataset.tono = s.narracion.tono || 'normal'; narracionTexto.textContent = s.narracion.texto; }
    else narracion.hidden = true;
    fin.hidden = !s.terminada; fin.replaceChildren(h('strong', '', s.estado), h('p', '', s.motivo_final));
    if (esperando && (s.paso > pasoEnviado || s.terminada)) { esperando = false; paso.disabled = false; if (jugando && !s.terminada) reloj = despues(pedirPaso, intervalo); }
    if (s.terminada) reproducir(false);
    pintarDerecha(); vivoTrasPaso();
  }
  // Rangos físicos del contrato de sensores, solo para la escala visual del medidor (no validan ni deciden).
  const rangosTel = { proximidad_m:[0,20], altimetria_m:[-1000,1000], gradiente_m:[0,50], inclinacion_deg:[0,45], vibracion_ms2:[0,50], temp_ext_c:[-273,600], temp_int_c:[-150,200], radiacion_msv_h:[0,1000], presion_bar:[0,200], o2_pct:[0,100], co2_pct:[0,100], so2_ppm:[0,10000], visibilidad:[0,1], visibilidad_m:[0,1000], bateria_pct:[0,100], potencia_generacion_w:[0,1000], odometro_m:[0,1e6], rumbo_deg:[0,360], mecanico_pct:[0,100], latencia_enlace_s:[0,1e5] };
  // Actualiza el panel EN EL SITIO (sin vaciarlo y redibujarlo): las barras cambian con transición suave y no parpadea.
  const REEMPLAZAR = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'DETAILS', 'CANVAS', 'SVG']);   // llevan manejadores: se renuevan
  function morphHijos(viejo, nuevo) {
    const vh = [...viejo.childNodes], nh = [...nuevo.childNodes];
    for (let i = 0; i < nh.length; i++) {
      const v = vh[i], n = nh[i];
      if (!v) { viejo.appendChild(n); continue; }
      if (v.nodeType !== n.nodeType || v.nodeName !== n.nodeName || REEMPLAZAR.has(n.nodeName.toUpperCase())) { viejo.replaceChild(n, v); continue; }
      if (n.nodeType === 3) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; continue; }
      for (const a of [...v.attributes]) if (!n.hasAttribute(a.name)) v.removeAttribute(a.name);
      for (const a of [...n.attributes]) if (v.getAttribute(a.name) !== a.value) v.setAttribute(a.name, a.value);
      morphHijos(v, n);
    }
    for (let i = vh.length - 1; i >= nh.length; i--) viejo.removeChild(vh[i]);
  }
  function pintarDerecha() {
    for (const b of tabs.children) b.classList.toggle('ax-selected', b.textContent === pestana);
    if (pestana === 'Bitácora') { contenido.dataset.pestana = pestana; pintarDerechaEn(contenido); return; }   // tiene buscador: se redibuja
    const temporal = h('div'); pintarDerechaEn(temporal);
    if (contenido.dataset.pestana !== pestana) { contenido.dataset.pestana = pestana; contenido.replaceChildren(...temporal.childNodes); }
    else morphHijos(contenido, temporal);
  }
  function pintarDerechaEn(contenido) {
    for (const b of tabs.children) b.classList.toggle('ax-selected', b.textContent === pestana);
    const buscando = busqueda.getRootNode().activeElement === busqueda, cursor = busqueda.selectionStart;
    contenido.replaceChildren(); const s = model.get('estado') || {};
    if (pestana === 'Telemetría') {
      if (!Object.keys(s.telemetria || {}).length) contenido.append(h('p', 'ax-muted', 'Da un paso para recibir lecturas de los sensores.'));
      for (const [k, v] of Object.entries(s.telemetria || {})) {
        const c = tarjeta(contenido), [lo, hi] = rangosTel[k] || [0,1];
        c.innerHTML = `<div class="ax-value"><span>${esc(nombre(k))}</span><b class="${v.ok ? '' : 'ax-error'}">${v.ok ? '● válida' : '✕ inválida'}</b></div><strong class="ax-lectura">${num(v.v)} <small>${esc(v.u)}</small></strong><div class="ax-meter"><i style="width:${v.v == null ? 0 : Math.max(0,Math.min(100,(v.v-lo)/(hi-lo)*100))}%;background:${v.ok ? paleta[0] : paleta[4]}"></i></div><small>Rango físico: ${num(lo)} a ${num(hi)} ${esc(v.u)}</small>`;
      }
    } else if (pestana === 'IA en vivo') {
      const r = tarjeta(contenido, 'RNA · percepción'); r.innerHTML += (s.rna?.probs || []).map((p,i) => barra((model.get('opciones').rna?.clases || [])[i],p,1,paleta[i],'')).join('') || 'Sin predicción en este paso';
      if (s.rna?.entrada) r.append(boton('Ver la red pensando esta lectura', () => abrirLab('rna', { entrada: s.rna.entrada }), 'ax-primary'));
      const d = tarjeta(contenido, 'Control difuso'); for (const [k,v] of Object.entries(s.difuso?.salidas || {})) d.innerHTML += barra(k,v);
      d.innerHTML += chips(s.difuso?.reglas?.map(x => `${x.id} · ${num(x.g)}`));
      const p = tarjeta(contenido, 'Plan genético'); p.innerHTML += `<p>${chips(s.plan?.orden)}</p><p>Instrumentos: ${chips(s.plan?.instrumentos)}</p><p>Fitness ${num(s.plan?.fitness)} · Generación ${s.plan?.generacion ?? '—'}</p><p>${esc(s.plan?.tecnica)}</p>`;
      const v = tarjeta(contenido, 'Supervisor · vetos'); v.innerHTML += chips(s.vetos) + (s.motivos || []).map(x => `<p>${esc(x)}</p>`).join('');
    } else if (pestana === 'Eventos') {
      // Cuatro eventos principales a la vista; el resto en un desplegable para no saturar el panel.
      const PRINCIPALES = ['meteorito', 'tormenta_polvo', 'bateria_baja', 'sismo'];
      const grid = h('div', 'ax-eventos ax-eventos-principales'); contenido.append(grid);
      const mas = h('details', 'ax-mas-eventos'); mas.open = masEventosAbierto;
      mas.addEventListener('toggle', () => { masEventosAbierto = mas.open; });
      const resto = h('div', 'ax-eventos'); let nResto = 0;
      for (const e of model.get('opciones').eventos || []) {
        const b = boton(e.nombre, () => enviar({ tipo:'evento', nombre:e.id }));
        if (e.requiere) { b.classList.add('ax-evento-restringido'); b.title = `Ocurre ${e.requiere}`; b.append(h('small', '', e.requiere)); }
        if (PRINCIPALES.includes(e.id)) grid.append(b); else { resto.append(b); nResto++; }
      }
      mas.append(h('summary', '', `Más eventos (${nResto})`), resto); contenido.append(mas);
      const ordenes = tarjeta(contenido, 'Órdenes con latencia'); for (const [id,t] of [['retornar','↩ Retornar'],['pausar','Pausar misión'],['reanudar','Reanudar misión']]) ordenes.append(boton(t, () => enviar({ tipo:'comando', orden:id })));
      titulo(contenido, 'Bitácora de eventos'); for (const e of [...eventos.values()].reverse().slice(0, 60)) contenido.append(h('p', 'ax-log', `[${e.paso}] ${e.aceptado ? '●' : '✕'} ${e.evento}: ${e.efecto}`));
    } else {
      contenido.append(busqueda, boton('Exportar CSV / JSON', async () => { try { const d = await consultar('exportar'); const c = tarjeta(contenido, 'Archivos exportados'); c.append(h('pre', '', JSON.stringify(d,null,2))); } catch (e) { mensaje(e.message); } }));
      if (buscando) { busqueda.focus(); busqueda.setSelectionRange(cursor, cursor); }
      const q = busqueda.value.toLocaleLowerCase('es');
      let mostrados = 0; for (const r of [...registros.values()].reverse()) if (mostrados < (q ? 400 : 60) && `${r.paso} ${r.codigo} ${r.texto}`.toLocaleLowerCase('es').includes(q) && ++mostrados) contenido.append(h('p', 'ax-log', `Paso ${r.paso} · ${r.codigo || ''}\n${r.texto}`));
    }
  }
  function consultar(consulta, datos = {}) {
    const id = `ares-${++secuencia}`;
    return new Promise((resolve, reject) => {
      const timer = despues(() => { pendientes.delete(id); reject(new Error('La consulta está tardando demasiado. Inténtalo otra vez.')); }, 120000);
      pendientes.set(id, { resolve, reject, timer }); enviar({ tipo:'consulta', consulta, id, datos });
    });
  }
  on('msg:custom', msg => {
    if (msg.tipo !== 'resultado') return; const p = pendientes.get(msg.id); if (!p) return;
    clearTimeout(p.timer); timers.delete(p.timer); pendientes.delete(msg.id); msg.error ? p.reject(new Error(msg.error)) : p.resolve(msg.datos);
  });
  let debounce = null;
  function solicitar(consulta, datos, dibujar) {
    clearTimeout(debounce); timers.delete(debounce); const rev = ++revision;
    debounce = despues(async () => {
      resultado.setAttribute('aria-busy','true');
      try { const d = await consultar(consulta, datos()); if (rev === revision && laboratorio) {
        const y = resultado.scrollTop;   // actualización en vivo: no se pierde la posición de lectura
        resultado.replaceChildren(); dibujar(d); resultado.scrollTop = y; } }
      catch (e) { if (rev === revision && laboratorio) resultado.replaceChildren(h('p','ax-error',e.message)); }
      finally { if (rev === revision) { resultado.setAttribute('aria-busy','false'); if (laboratorio === 'comparar') { const b = labControles.querySelector('button'); if (b) b.disabled = false; } } }
    }, 150);
  }
  function cerrarLab() { laboratorio = null; vivoBox.hidden = true; revision++; clearTimeout(debounce); modal.hidden = true; resultado.setAttribute('aria-busy', 'false'); }
  function ficha() {
    laboratorio = 'ficha'; revision++; modal.hidden = false; redibujar = ficha; modalTitulo.textContent = `Ficha · ${config.planeta}`; labControles.replaceChildren(); resultado.replaceChildren();
    const f = model.get('catalogo').find(p => p.nombre === config.planeta)?.ficha;
    if (!f) { resultado.append(h('p','','No hay ficha disponible.')); return; }
    for (const [k,v] of Object.entries(f)) { const c = tarjeta(resultado, nombre(k)); if (Array.isArray(v)) { const ul = h('ul'); v.forEach(x => ul.append(h('li','',x))); c.append(ul); } else c.append(h('p','',typeof v === 'object' ? JSON.stringify(v) : v)); }
  }
  // Gráficos en vivo (Canvas 2D propio; no infiere IA). No se "recargan": la primera vez la curva se dibuja de izquierda a
  // derecha y, cuando llegan datos nuevos con el mismo título base, se desplaza suavemente desde lo que ya se veía.
  const memoriaGrafico = new Map(), cacheGraficos = new WeakMap();
  function grafico(padre, tituloGraf, series, { vertical, rangoX, rangoY, ejeX = 'muestra', ejeY = 'valor' } = {}) {
    // Los laboratorios vacían y reconstruyen su contenido en cada paso. Para que el gráfico no parpadee, la tarjeta y el
    // <canvas> se REUTILIZAN (se vuelven a insertar los mismos elementos) y solo cambia lo que se dibuja dentro.
    let reg = cacheGraficos.get(padre); if (!reg) { reg = new Map(); cacheGraficos.set(padre, reg); }
    const clave0 = String(tituloGraf).split(' · ')[0], ent = reg.get(clave0);
    let c, canvas;
    if (ent && !ent.card.parentNode) {
      c = ent.card; canvas = ent.canvas; const t = c.querySelector('h3'); if (t) t.textContent = tituloGraf;
      [...c.children].forEach(ch => { if (ch !== t && ch !== canvas) ch.remove(); });
      padre.append(c);
    } else {
      c = tarjeta(padre, tituloGraf); canvas = h('canvas', 'ax-grafico'); canvas.setAttribute('role', 'img'); c.append(canvas);
      if (!ent) reg.set(clave0, { card: c, canvas });
    }
    canvas.setAttribute('aria-label', tituloGraf);
    if (!series.some(s => s.y.some(y => y != null && Number.isFinite(y)))) { c.append(h('p','ax-muted','Sin datos disponibles')); return c; }
    const [ctx, w, ht] = lienzo(canvas, c, 210), l = 50, r = 16, t = 26, b = 34;
    const clave = String(tituloGraf).split(' · ')[0], prev = memoriaGrafico.get(clave);
    const acento = (getComputedStyle(app).getPropertyValue('--ax-acento') || '').trim() || '#68d9ca';
    const colores = [acento, '#7eaaff', '#ffca80', '#dda0ff', '#ff8493'];
    const destino = series.map(s => s.y.map(y => (y != null && Number.isFinite(y)) ? y : null));
    const mono = '10px "Cascadia Mono", "JetBrains Mono", Consolas, monospace';
    const reducido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function dibujar(f) {
      const e = 1 - Math.pow(1 - f, 3);   // suavizado de salida
      const ys = destino.map((arr, i) => arr.map((dst, j) => {
        if (dst == null) return null;
        const p = prev?.y[i]; let o = p ? (p[j] ?? p[p.length - 1]) : dst; if (o == null) o = dst;
        return o + (dst - o) * e;
      }));
      const vert = vertical == null ? null : (typeof prev?.vertical === 'number' ? prev.vertical + (vertical - prev.vertical) * e : vertical);
      const revelado = prev ? 1 : e;   // primera vez: se revela de izquierda a derecha
      const pts = []; series.forEach((s, i) => ys[i].forEach((y, j) => { if (y != null) pts.push([s.x?.[j] ?? j, y]); }));
      const xs = pts.map(p => p[0]), yv = pts.map(p => p[1]);
      const [xmin, xmax] = rangoX || [Math.min(...xs), Math.max(...xs)];
      let [ymin, ymax] = rangoY || [Math.min(0, ...yv), Math.max(...yv)];
      const marcasY = rangoY ? [0, 1, 2, 3, 4].map(i => ymin + (ymax - ymin) * i / 4) : marcas(ymin, ymax);
      if (!rangoY) { ymin = marcasY[0]; ymax = marcasY[marcasY.length - 1]; }
      const marcasX = marcas(xmin, xmax).filter(x => x >= xmin - 1e-9 && x <= xmax + 1e-9);
      const px = x => l + (x - xmin) / (xmax - xmin || 1) * (w - l - r), py = y => ht - b - (y - ymin) / (ymax - ymin || 1) * (ht - t - b);
      ctx.clearRect(0, 0, w, ht); ctx.fillStyle = '#0d1014'; ctx.fillRect(0, 0, w, ht);
      ctx.font = mono; ctx.lineWidth = 1; ctx.textAlign = 'right';
      for (const y of marcasY) { ctx.strokeStyle = '#232932'; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(l, py(y)); ctx.lineTo(w - r, py(y)); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#8b95a1'; ctx.fillText(num(y, Math.abs(ymax - ymin) < 5 ? 2 : 1), l - 6, py(y) + 3); }
      ctx.textAlign = 'center'; for (const x of marcasX) { ctx.fillStyle = '#8b95a1'; ctx.fillText(num(x, Math.abs(xmax - xmin) < 5 ? 2 : 0), px(x), ht - b + 15); }
      if (vert != null) {   // marcador de la generación/época elegida: banda + etiqueta
        const ancho = xmax > xmin ? Math.max(8, Math.abs(px(xmin + 1) - px(xmin))) : 8;
        ctx.fillStyle = acento + '22'; ctx.fillRect(px(vert) - ancho / 2, t, ancho, ht - t - b);
        ctx.strokeStyle = acento; ctx.beginPath(); ctx.moveTo(px(vert), t); ctx.lineTo(px(vert), ht - b); ctx.stroke();
        ctx.fillStyle = acento; ctx.textAlign = 'center'; ctx.fillText(num(vert, Math.abs(xmax - xmin) < 5 ? 2 : 0), px(vert), t - 7);
      }
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, l + (w - l - r) * revelado + 1, ht); ctx.clip();
      series.forEach((s, i) => {
        const col = s.color || colores[i % colores.length], seg = []; let cur = [];
        ys[i].forEach((y, j) => { if (y == null) { if (cur.length) seg.push(cur); cur = []; } else cur.push([px(s.x?.[j] ?? j), py(y)]); });
        if (cur.length) seg.push(cur);
        const g = ctx.createLinearGradient(0, t, 0, ht - b); g.addColorStop(0, col + '33'); g.addColorStop(1, col + '00');
        for (const q of seg) {
          if (q.length < 2) continue;
          const trazo = () => { ctx.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length - 1; k++) ctx.quadraticCurveTo(q[k][0], q[k][1], (q[k][0] + q[k + 1][0]) / 2, (q[k][1] + q[k + 1][1]) / 2); ctx.lineTo(q[q.length - 1][0], q[q.length - 1][1]); };
          ctx.beginPath(); trazo(); ctx.lineTo(q[q.length - 1][0], ht - b); ctx.lineTo(q[0][0], ht - b); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
          ctx.beginPath(); trazo(); ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.shadowColor = col; ctx.shadowBlur = 7; ctx.stroke(); ctx.shadowBlur = 0;
        }
        const ult = seg.length ? seg[seg.length - 1] : null;   // punto de la «punta» de la curva
        if (ult && ult.length) { const k = Math.min(ult.length - 1, Math.floor((ult.length - 1) * revelado)), [x, y] = ult[k];
          ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#0d1014'; ctx.lineWidth = 2; ctx.stroke(); }
        if (vert != null) {   // punto de cada serie en el marcador
          let mejor = -1, dmin = Infinity; ys[i].forEach((y, j) => { if (y == null) return; const d = Math.abs((s.x?.[j] ?? j) - vert); if (d < dmin) { dmin = d; mejor = j; } });
          if (mejor >= 0) { ctx.beginPath(); ctx.arc(px(s.x?.[mejor] ?? mejor), py(ys[i][mejor]), 3.6, 0, 7); ctx.fillStyle = '#0d1014'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); }
        }
      });
      ctx.restore();
      ctx.fillStyle = '#6f7a86'; ctx.font = mono; ctx.textAlign = 'center'; ctx.fillText(ejeX, (l + w - r) / 2, ht - 4); ctx.textAlign = 'left'; ctx.fillText(ejeY, l, 13);
      return { ys, vert };
    }
    const dur = (reducido ? 0 : (prev ? 520 : 900)), t0 = performance.now();
    const miId = canvas._animId = (canvas._animId || 0) + 1;   // si llega otro refresco, esta animación se detiene
    const marco = ahora => {
      if (canvas._animId !== miId) return;
      const f = dur ? Math.min(1, (ahora - t0) / dur) : 1, est = dibujar(f);
      memoriaGrafico.set(clave, { y: est.ys, vertical: est.vert });
      if (f < 1 && (canvas.isConnected || ahora - t0 < 250)) requestAnimationFrame(marco);
    };
    marco(t0); if (dur) requestAnimationFrame(marco);
    const leyenda = h('p','ax-leyenda'); series.forEach((s,i)=>{const a=h('span','',s.nombre);a.style.color=s.color||colores[i%colores.length];leyenda.append(a);});c.append(leyenda);return c;
  }
  // Lienzo al tamaño real en pantalla (× densidad de píxeles): texto nítido y sin estirarse.
  function lienzo(cv, contenedor, alto) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), ancho = Math.max(280, Math.floor((contenedor.clientWidth || 640) - 2));
    if (cv.width !== ancho * dpr || cv.height !== alto * dpr) { cv.width = ancho * dpr; cv.height = alto * dpr; cv.style.width = ancho + 'px'; cv.style.height = alto + 'px'; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return [ctx, ancho, alto];
  }
  function marcas(a, b, n = 5) {   // valores redondos para los ejes (1, 2, 2,5 o 5 × 10^k)
    if (!(b > a)) return [a, a + 1];
    const crudo = (b - a) / (n - 1), p = 10 ** Math.floor(Math.log10(crudo)), paso = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= crudo);
    const out = []; for (let v = Math.floor(a / paso) * paso; v <= b + paso * 0.999; v += paso) out.push(+v.toFixed(10));
    return out;
  }
  function calor(padre, texto, filas, etiquetas = []) {
    const c = tarjeta(padre,texto), cv=h('canvas','ax-calor');cv.setAttribute('aria-label',texto);cv.setAttribute('role','img');c.append(cv);
    const altoC = Math.max(75,filas.length*45+35), [ctx, W] = lienzo(cv, c, altoC), x0 = 100, ancho = W - x0 - 4;
    const max=Math.max(1,...filas.flat().map(v=>Math.abs(v??0))), cols=Math.max(1,...filas.map(f=>f.length)), cw = ancho/cols;
    ctx.font='12px system-ui'; filas.forEach((fila,r)=>fila.forEach((v,j)=>{ctx.fillStyle=`rgba(104,217,202,${.08+.92*Math.abs(v??0)/max})`;ctx.fillRect(x0+j*cw,r*45,cw-2,42);if(cols<12){ctx.fillStyle='#fff';ctx.fillText(num(v),x0+4+j*cw,r*45+25);}}));
    filas.forEach((_,r)=>{ctx.fillStyle='#a3b6cb';ctx.fillText(etiquetas[r]||`Capa ${r+1}`,0,r*45+25);});
    if(etiquetas.length) {ctx.fillStyle='#a3b6cb';ctx.fillText('Filas: clase real · columnas: clase predicha (mismo orden)',x0,altoC-8);}
  }
  function barras(padre, texto, valores, max=1) {const c=tarjeta(padre,texto);c.innerHTML+=Object.entries(valores||{}).map(([k,v],i)=>barra(k,v,max,paleta[i%paleta.length])).join('');return c;}

  // Red neuronal «pensando»: dibuja las 4 capas (9 → 32 → 16 → 5) con las conexiones que más aportan a cada neurona.
  // El color es el signo de la contribución (peso × activación): cian excita, magenta inhibe. Un pulso recorre la red.
  function dibujarRed(padre, d) {
    const c = tarjeta(padre, 'La red pensando · entrada → capas ocultas → decisión');
    const cv = h('canvas', 'ax-red'); cv.setAttribute('role', 'img');
    cv.setAttribute('aria-label', 'Diagrama animado de la red neuronal'); c.append(cv);
    const nota = h('p', 'ax-muted', 'Cada círculo es una neurona; su brillo es su activación. Las líneas son las conexiones que más influyen (cian excita, magenta inhibe). La clase con más probabilidad es la decisión.');
    c.append(nota);
    const [ctx, W, H] = lienzo(cv, c, 430);
    const entradas = Object.entries(d.normalizada), probs = Object.entries(d.probs);
    const capas = [entradas.map(([, v]) => v), d.capas[0].valores, d.capas[1].valores, probs.map(([, v]) => v)];
    const x0 = Math.min(190, Math.max(120, W * 0.3)), x3 = W - 112, xs = [x0, x0 + (x3 - x0) * 0.4, x0 + (x3 - x0) * 0.75, x3], crudas = Object.values(d.entrada);
    const pos = capas.map((cap, l) => cap.map((_, i) => [xs[l], 30 + (H - 60) * (cap.length === 1 ? 0.5 : i / (cap.length - 1))]));
    const maxAct = capas.map(cap => Math.max(1e-6, ...cap.map(v => Math.abs(v))));
    const lineas = [];   // [l, i, j, contribución]
    d.pesos.forEach((W1, l) => {
      const destino = capas[l + 1].length;
      for (let j = 0; j < destino; j++) {
        const contrib = capas[l].map((a, i) => [i, (l === 0 ? a : Math.max(0, a)) * W1[i][j]]);
        contrib.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        for (const [i, v] of contrib.slice(0, l === 2 ? 6 : 4)) lineas.push([l, i, j, v]);
      }
    });
    const maxC = Math.max(1e-6, ...lineas.map(x => Math.abs(x[3])));
    const ganadora = probs.reduce((a, b, i) => (b[1] > probs[a][1] ? i : a), 0);
    let t0 = performance.now(), anim = null;
    function cuadro(ahora) {
      if (!cv.isConnected) return;
      const t = (ahora - t0) / 1000, frente = Math.min(4, t / 0.45);   // capa hasta la que llegó el pulso
      ctx.fillStyle = '#081320'; ctx.fillRect(0, 0, W, H);
      for (const [l, i, j, v] of lineas) {
        const vis = Math.max(0, Math.min(1, frente - l));
        if (vis <= 0) continue;
        const [x1, y1] = pos[l][i], [x2, y2] = pos[l + 1][j], k = Math.abs(v) / maxC;
        ctx.strokeStyle = v >= 0 ? `rgba(104,217,202,${0.12 + 0.75 * k * vis})` : `rgba(240,110,200,${0.12 + 0.75 * k * vis})`;
        ctx.lineWidth = 0.5 + 3.2 * k; ctx.beginPath(); ctx.moveTo(x1, y1);
        const xm = x1 + (x2 - x1) * Math.min(1, vis); ctx.lineTo(xm, y1 + (y2 - y1) * Math.min(1, vis)); ctx.stroke();
        if (vis > 0 && vis < 1 && k > 0.35) {   // chispa que viaja por las conexiones fuertes
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(xm, y1 + (y2 - y1) * vis, 2.2, 0, 7); ctx.fill();
        }
      }
      capas.forEach((cap, l) => cap.forEach((a, i) => {
        const [x, y] = pos[l][i], encendida = Math.max(0, Math.min(1, frente - l + 1));
        const brillo = (l === 3 ? a : Math.abs(a) / maxAct[l]) * encendida, r = l === 0 || l === 3 ? 9 : l === 1 ? 5.5 : 7;
        const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 2.6);
        glow.addColorStop(0, `rgba(160,240,255,${0.65 * brillo})`); glow.addColorStop(1, 'rgba(160,240,255,0)');
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill();
        ctx.fillStyle = `rgb(${30 + 120 * brillo},${50 + 190 * brillo},${70 + 185 * brillo})`;
        ctx.strokeStyle = l === 3 && i === ganadora && frente >= 4 ? '#ffe28a' : '#3d5a73'; ctx.lineWidth = l === 3 && i === ganadora && frente >= 4 ? 3 : 1;
        ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
      }));
      ctx.font = '12px system-ui'; ctx.fillStyle = '#a3b6cb'; ctx.textAlign = 'right';
      entradas.forEach(([k], i) => { const [x, y] = pos[0][i], cr = crudas[i];   // valor real leído (el brillo usa el normalizado)
        ctx.font = W < 600 ? '10px system-ui' : '12px system-ui';
        const cabe = (t) => { while (t.length > 4 && ctx.measureText(t).width > x - 22) t = t.slice(0, -2) + '…'; return t; };   // recorta si la ventana es angosta
        ctx.fillText(cabe(k.endsWith('_disponible') ? `${nombre(k)}: ${cr ? 'sí' : 'no'}` : `${nombre(k)} = ${num(cr)}`), x - 16, y + 4); });
      ctx.textAlign = 'left';
      probs.forEach(([k, v], i) => {
        const [x, y] = pos[3][i], ok = i === ganadora && frente >= 4;
        ctx.fillStyle = ok ? '#ffe28a' : '#a3b6cb'; ctx.font = (ok ? 'bold ' : '') + (W < 600 ? '11px' : '13px') + ' system-ui';
        ctx.fillText(`${k} ${num(v * 100, 1)} %`, x + 16, y + 4);
        ctx.fillStyle = ok ? '#ffe28a' : '#3d6f8f'; ctx.fillRect(x + 16, y + 9, 110 * v * Math.min(1, Math.max(0, frente - 3)), 4);
      });
      ctx.textAlign = 'center'; ctx.fillStyle = '#6f88a0'; ctx.font = '12px system-ui';
      ['Entrada (9 valores)', 'Capa oculta 1 · 32 ReLU', 'Capa oculta 2 · 16 ReLU', 'Salida · softmax'].forEach((tx, l) => ctx.fillText(tx, xs[l], H - 6));
      if (frente >= 4) { ctx.fillStyle = '#ffe28a'; ctx.font = 'bold 14px system-ui'; ctx.font = W < 600 ? 'bold 12px system-ui' : 'bold 14px system-ui'; ctx.fillText(`Decisión: ${d.pred} (${num(d.confianza * 100, 1)} %) · riesgo ${num(d.riesgo)}`, W / 2, 16); }
      anim = requestAnimationFrame(cuadro);
    }
    anim = requestAnimationFrame(cuadro);
    const repetir = boton('↺ Ver pensar otra vez', () => { t0 = performance.now(); }); c.append(repetir);
  }
  // «Seguir la misión en vivo»: los laboratorios RNA, Difuso y Genético recargan con la lectura de cada paso.
  // Se desmarca solo cuando el usuario mueve un control a mano, para que el paso siguiente no pise su diagnóstico.
  let seguirVivo = true, actualizarLabVivo = null, casillaVivo = null, pasoVivo = null, planVivo = null;
  function controlVivo(padre) {
    seguirVivo = true;
    const l = h('label', 'ax-check ax-en-vivo'), i = h('input'); i.type = 'checkbox'; i.checked = true;
    i.onchange = () => { seguirVivo = i.checked; if (seguirVivo) { pasoVivo = planVivo = null; actualizarLabVivo?.(); } };
    l.append(i, h('span', '', 'Seguir la misión en vivo')); l.title = 'Usa la lectura real del rover en cada paso'; padre.append(l); casillaVivo = i;
  }
  const manual = () => { if (seguirVivo) { seguirVivo = false; if (casillaVivo) casillaVivo.checked = false; } };
  const ponerRango = (input, v) => { input.value = v; const out = input.closest('label')?.querySelector('output'); if (out) out.textContent = num(+input.value); };
  const acotar = (v, [lo, hi]) => Math.min(hi, Math.max(lo, Number(v)));
  function vivoTrasPaso() {
    if (!['rna', 'difuso', 'ag'].includes(laboratorio) || !seguirVivo || !actualizarLabVivo || modal.hidden) return;
    const s = model.get('estado') || {};
    if (laboratorio === 'ag' ? s.plan?.id === planVivo : s.paso === pasoVivo) return;
    actualizarLabVivo();
  }
  function abrirLab(id, inicial) {
    actualizarLabVivo = null; casillaVivo = null; pasoVivo = planVivo = null;
    laboratorio=id; setTimeout(actualizarVivoBox, 0); revision++; modal.hidden=false; minimizado=false; modal.classList.remove('ax-min'); bMin.textContent='—'; redibujar=()=>abrirLab(id, inicial); acciones.logro?.({ tipo: 'laboratorio', id }); labControles.replaceChildren(); resultado.replaceChildren(h('p','ax-cargando','Calculando en Python…'));
    modalTitulo.textContent = {rna:'Laboratorio · Red neuronal',difuso:'Laboratorio · Lógica difusa',ag:'Laboratorio · Algoritmo genético',comparar:'Comparar políticas · misma semilla'}[id];
    const o=model.get('opciones');
    if(id==='rna') {
      const rasgos=[...o.rna.ejemplo];let camara=true,lidar=true,epoca=null;
      const cargarLectura=entrada=>{entrada.slice(0,7).forEach((v,i)=>{if(v!=null)rasgos[i]=v;});camara=entrada.slice(0,5).every(v=>v!=null);lidar=entrada[5]!=null;};
      const lecturaActual=()=>model.get('estado')?.rna?.entrada;
      if(inicial?.entrada) cargarLectura(inicial.entrada); else if(lecturaActual()) cargarLectura(lecturaActual());
      const pedir=()=>solicitar('lab_rna',()=>({rasgos,camara,lidar}),d=>{
        // 1) decisión de la red en esta lectura
        const pr = Object.entries(d.probs), mejor = pr.reduce((p0, q) => q[1] > p0[1] ? q : p0, pr[0]);
        const dec = h('section', 'ax-card ax-decision');
        dec.innerHTML = `<h3>Decisión de la red en esta lectura</h3><div class="ax-decision-fila"><span class="ax-decision-clase">${esc(nombre(mejor[0]))}</span><b class="ax-decision-conf">${num(mejor[1] * 100, 1)} %</b></div>` +
          `<p class="ax-muted">Probabilidad de la clase más probable. ${mejor[1] < 0.6 ? 'Confianza baja: el sistema trata la celda con cautela.' : 'Esa probabilidad entra como riesgo en el costo de la ruta (A*) y en el veto de barrancos.'}</p>`;
        resultado.append(dec);
        // 2) la red dibujada + probabilidades
        dibujarRed(resultado, d);
        const dos = h('div', 'ax-dos'); resultado.append(dos);
        barras(dos, 'Probabilidades · cinco clases', d.probs); barras(dos, 'Probabilidades · tres clases', d.probs_3clases);
        // 3) desempeño en mapas de prueba (indicadores)
        const m = d.metricas, pct = x => num(x * 100, 1) + ' %', dec3 = x => num(x, 3), kpi = (k, t, f) => m[k] == null ? '' : `<div class="ax-kpi"><span>${t}</span><b>${f(m[k])}</b></div>`;
        const val = tarjeta(resultado, 'Desempeño en mapas de prueba (no vistos al entrenar)');
        val.insertAdjacentHTML('beforeend', `<div class="ax-kpis">${kpi('accuracy_test', 'Precisión', pct)}${kpi('f1_macro_test', 'Macro-F1 · 5 clases', dec3)}${kpi('f1_macro_3clases_test', 'Macro-F1 · 3 clases', dec3)}` +
          `${kpi('recall_barranco_test', 'Sensibilidad a barrancos', pct)}${kpi('recall_barranco_veto_test', 'Sensibilidad del veto', pct)}${kpi('ece_test', 'Error de calibración', x => num(x, 4))}</div>` +
          `<p class="ax-muted">Referencias: umbral manual macro-F1 ${num(m.baseline_umbral_f1_macro, 3)} · clase mayoritaria ${num(m.baseline_mayoritaria_f1_macro, 3)}. Arquitectura ${esc(m.arquitectura)} · ${esc(m.mapas_train)}/${esc(m.mapas_val)}/${esc(m.mapas_test)} mapas (entrenamiento/validación/prueba) · entrenada en ${num(m.t_entrenamiento_s, 1)} s.</p>`);
        // 4) matriz de confusión
        calor(resultado, 'Matriz de confusión', d.matriz_confusion, d.clases);
        const entrenamiento=tarjeta(resultado,'Entrenamiento · inspeccionar época'), curvas=h('div');entrenamiento.append(curvas);
        const dibujar=()=>{curvas.replaceChildren();grafico(curvas,'Pérdida',[{nombre:'Pérdida',y:d.curva_perdida}],{vertical:epoca,ejeX:'época'});grafico(curvas,'Precisión de validación',[{nombre:'Precisión',y:d.curva_val_accuracy}],{vertical:epoca,rangoY:[0,1],ejeX:'época'});};
        epoca=Math.min(epoca??d.curva_perdida.length-1,d.curva_perdida.length-1);rango(entrenamiento,'Época',0,d.curva_perdida.length-1,epoca,v=>{epoca=v;dibujar();},1);dibujar();
        const det = h('details', 'ax-mas-eventos'); det.append(h('summary', '', 'Detalle técnico · vector normalizado y activaciones')); resultado.append(det);
        const vec = tarjeta(det, 'Vector normalizado'); vec.innerHTML += Object.entries(d.normalizada).map(([k, x]) => `<span class="ax-chip">${esc(k)}: ${num(x)}</span>`).join('');
        calor(det, 'Activaciones · dos capas ocultas', d.capas.map(c => c.valores));
      });
      controlVivo(labControles);
      const rangos=Object.entries(o.rna.rangos), deslizadores=rangos.map(([k,r],i)=>rango(labControles,k,...r,rasgos[i],v=>{manual();rasgos[i]=v;pedir();},r[1]>1?.1:.01));
      const cCam=casilla(labControles,'Cámara disponible',camara,v=>{manual();camara=v;pedir();}), cLid=casilla(labControles,'Lidar disponible',lidar,v=>{manual();lidar=v;pedir();});
      actualizarLabVivo=()=>{const s=model.get('estado')||{};pasoVivo=s.paso;if(!s.rna?.entrada)return;cargarLectura(s.rna.entrada);
        deslizadores.forEach((d,i)=>ponerRango(d,acotar(rasgos[i],rangos[i][1])));cCam.checked=camara;cLid.checked=lidar;pedir();};
      pasoVivo=model.get('estado')?.paso;pedir();
    } else if(id==='difuso') {
      const entradas={distancia:10,bateria:75,inclinacion:8,temperatura:25,riesgo:.3,incertidumbre:.2};let barrer='distancia';
      const cargarEntradas=()=>{const e=model.get('estado')?.difuso?.entradas||{};for(const k of Object.keys(entradas))if(e[k]!=null&&isFinite(e[k]))entradas[k]=acotar(e[k],o.difuso.entradas[k].rango);return Object.keys(e).length>0;};
      cargarEntradas();
      const pedir=()=>solicitar('lab_difuso',()=>({entradas,barrer}),d=>{
        for(const [k,def] of Object.entries(o.difuso.entradas)) {
          const [lo,hi]=def.rango, xs=Array.from({length:201},(_,i)=>lo+(hi-lo)*i/200);
          // Evaluación geométrica de las curvas, no de reglas ni decisiones.
          const mu=(x,term)=>{const p=term.params;const [a,b,c,e]=term.tipo==='tri'?[p[0],p[1],p[1],p[2]]:p;if(x<a||x>e)return 0;return Math.max(0,Math.min(1,b>a?(x-a)/(b-a):1,e>c?(e-x)/(e-c):1));};
          const c=grafico(resultado,`${nombre(k)} · entrada ${num(d.entradas[k])}`,Object.entries(def.terminos).map(([n,t])=>({nombre:n,x:xs,y:xs.map(x=>mu(x,t))})),{vertical:d.entradas[k],rangoY:[0,1],ejeX:nombre(k),ejeY:'pertenencia'});
          c.append(h('p','ax-muted',Object.entries(d.membresias[k]).map(([n,g])=>`${n}: ${num(g)}`).join(' · ')));
        }
        for(const [k,ys] of Object.entries(d.agregados)) grafico(resultado,`${nombre(k)} · centroide ${num(d.salidas[k])}`,[{nombre:'Agregado',x:d.universos[k],y:ys}],{vertical:d.salidas[k],rangoY:[0,1],ejeX:nombre(k),ejeY:'pertenencia'});
        const reglas=tarjeta(resultado,'Reglas activadas');tabla(reglas,['Regla','Grado','Consecuentes'],d.reglas_activadas.map(r=>[r.id,num(r.grado),Object.entries(r.consecuentes).map(([k,v])=>`${k}: ${v}`).join(' · ')]));
        const inspeccion=tarjeta(resultado,'Inspeccionar regla'), detalle=h('p');select(inspeccion,'Regla',o.difuso.reglas.map(r=>[r.id,r.id]),o.difuso.reglas[0].id,v=>ver(v));inspeccion.append(detalle);
        function ver(v){const r=o.difuso.reglas.find(r=>r.id===v);detalle.textContent=`${r.texto}\n${r.justificacion}\nGrado: ${num(d.reglas_activadas.find(r=>r.id===v)?.grado??0)}`;}ver(o.difuso.reglas[0].id);
        grafico(resultado,'Continuidad · barrido',Object.entries(d.barrido.salidas).map(([k,y])=>({nombre:k,x:d.barrido.valores,y})),{rangoY:[0,1],ejeX:d.barrido.variable});
      });
      controlVivo(labControles);
      const deslizadores={};for(const [k,def] of Object.entries(o.difuso.entradas)) deslizadores[k]=rango(labControles,k,...def.rango,entradas[k],v=>{manual();entradas[k]=v;pedir();},def.rango[1]>1?.1:.01);
      select(labControles,'Variable del barrido',Object.keys(entradas).map(k=>[k,nombre(k)]),barrer,v=>{barrer=v;pedir();});
      actualizarLabVivo=()=>{pasoVivo=model.get('estado')?.paso;if(!cargarEntradas())return;for(const [k,d] of Object.entries(deslizadores))ponerRango(d,entradas[k]);pedir();};
      pasoVivo=model.get('estado')?.paso;pedir();
    } else if(id==='ag') {
      let gen=null, slider=null;
      controlVivo(labControles);
      actualizarLabVivo=()=>{planVivo=model.get('estado')?.plan?.id;gen=null;pedir();};
      const pedir=()=>solicitar('lab_ag',()=>gen==null?{}:{gen},d=>{
        if(!d.disponible){resultado.append(h('p','ax-muted',d.motivo));return;}
        gen=d.generacion;if(!slider) slider=rango(labControles,'Generación',0,d.generaciones,gen,v=>{manual();gen=v;pedir();},1); else { slider.max=d.generaciones; ponerRango(slider,gen); }
        if(d.plan_id!=null) planVivo=d.plan_id;
        resultado.append(h('p','ax-muted',`Plan #${d.plan_id ?? '—'} · calculado en el paso ${d.paso_plan ?? '—'}${d.generacion===d.seleccionada?' · generación elegida':''}`));
        grafico(resultado,`Evolución · generación ${gen}`,['mejor','media','peor'].map(k=>({nombre:k,y:d.historia.map(g=>g[k])})),{vertical:gen,ejeX:'generación',ejeY:'fitness'});
        grafico(resultado,'Fracción factible',[{nombre:'Factibles',y:d.historia.map(g=>g.frac_factibles)}],{vertical:gen,rangoY:[0,1],ejeX:'generación'});
        const op=d.operaciones||{};
        if(op.torneo){const c=tarjeta(resultado,`Torneo · ganador #${op.torneo.ganador}`);tabla(c,['Participante','Fitness'],op.torneo.indices.map((n,i)=>[n,num(op.torneo.fitness[i],4)]));}
        function genes(padre,texto,g,ref){const c=tarjeta(padre,texto);for(const [k,arr] of Object.entries(g||{})){const fila=h('p');fila.append(h('b','',`${nombre(k)}: `));arr.forEach((v,j)=>{const chip=h('span','ax-chip'+(ref&&v!==ref[k]?.[j]?' ax-gen-cambiado':''),typeof v==='number'?num(v):v?'1':'0');fila.append(chip);});c.append(fila);}}
        if(op.cruce){const c=tarjeta(resultado,'Cruce · padres → hijo (diferencias respecto del padre 1)');genes(c,'Padre 1',op.cruce.padre1);genes(c,'Padre 2',op.cruce.padre2);genes(c,'Hijo',op.cruce.hijo,op.cruce.padre1);}
        if(op.mutacion){const c=tarjeta(resultado,`Mutación · ${(op.mutacion.tipo||[]).join(', ')}`);genes(c,'Antes',op.mutacion.antes);genes(c,'Después · genes cambiados',op.mutacion.despues,op.mutacion.antes);}
        if(!Object.keys(op).length) resultado.append(h('p','ax-muted','Generación final: no hay reproducción posterior.'));
      });pedir();
    } else {
      const ejecutar=boton('Ejecutar comparación',()=>{ejecutar.disabled=true;solicitar('comparar',()=>({}),d=>{ejecutar.disabled=false;tabla(resultado,['Política','Estado','Ciencia (%)','Batería (%)','Pasos','Violaciones'],d.filas.map(f=>[nombre(f.variante),f.estado_final,num(f.frac_ciencia*100),num(f.bateria_final_pct),f.pasos,f.violaciones_seguridad]));barras(resultado,'Fracción de ciencia',Object.fromEntries(d.filas.map(f=>[f.variante,f.frac_ciencia])));barras(resultado,'Batería final (%)',Object.fromEntries(d.filas.map(f=>[f.variante,f.bateria_final_pct])),100);resultado.append(h('p','ax-muted',`CSV: ${d.csv} · ${d.planeta} · semilla ${d.semilla}`));});},'ax-primary');
      const reejecutar=boton('↻ Reejecutar con la misma semilla',()=>{reejecutar.disabled=true;solicitar('reejecutar',()=>({}),d=>{reejecutar.disabled=false;const c=tarjeta(resultado,'Reproducibilidad · dos ejecuciones con la misma semilla y configuración');
        c.append(h('p',d.identicas?'ax-ok':'ax-error',d.identicas?`Trazas idénticas paso a paso (${d.pasos} pasos): la simulación es determinista.`:'Las trazas difieren: revisar fuentes de aleatoriedad.'));
        tabla(c,['Métrica','Valor'],[['Estado final',d.resumen.estado_final],['Ciencia (%)',num(d.resumen.frac_ciencia*100)],['Batería final (%)',num(d.resumen.bateria_final_pct)],['Pasos',d.resumen.pasos],['Violaciones',d.resumen.violaciones_seguridad],['Vetos',d.resumen.vetos_seguridad],['Replanificaciones',d.resumen.replanificaciones]]);});});
      labControles.append(h('p','ax-muted','Se ejecutan todas las políticas en Python con la misma configuración. Puede tardar varios segundos.'),ejecutar,reejecutar);resultado.replaceChildren();ejecutar.click();
    }
  }
  function tabla(padre, cabeceras, filas) {const wrap=h('div','ax-tabla'), t=h('table'), head=h('thead'), tr=h('tr');cabeceras.forEach(x=>tr.append(h('th','',x)));head.append(tr);const body=h('tbody');for(const fila of filas){const r=h('tr');fila.forEach(v=>r.append(h('td','',v)));body.append(r);}t.append(head,body);wrap.append(t);padre.append(wrap);}
  on('change:estado', pintarEstado);on('change:mundo',pintarEstado);on('change:aviso',pintarAviso);
  on('change:config',()=>{const nueva={...model.get('config')};if(nueva._seq==null?seqConfig>0:nueva._seq<seqConfig)return;   // eco atrasado de un cambio anterior: no pisar lo último elegido
const distinta=JSON.stringify(nueva)!==JSON.stringify(config);config=nueva;if(distinta)pintarMision();});on('change:catalogo',pintarMision);on('change:opciones',pintarMision);
  const observarCabecera = new ResizeObserver(() => app.style.setProperty('--ax-cabecera', `${header.offsetHeight}px`));
  observarCabecera.observe(header);
  pintarMision();pintarEstado();pintarAviso();
  function elegirCuerpo(nombre, arrancar) {
    const p = (model.get('catalogo') || []).find(c => c.nombre === nombre);
    if (!p) return;
    cambiar({ planeta: nombre, modo: p.rover_viable ? 'rover' : 'sonda' }); pintarMision();
    if (arrancar) iniciar();
  }
  const interfazDefensa = {
    pedirPaso, reproducir, abrirLab, cerrarLab,
    cambiarModo: m => { cambiar({ modo: m }); pintarMision(); },
    evento: id => enviar({ tipo: 'evento', nombre: id }),
    pestana: p => { pestana = p; pintarDerecha(); },
  };
  return { iniciar, elegirCuerpo, consultar, mensaje, ...interfazDefensa, dispose() {vivo=false;observarCabecera.disconnect();reproducir(false);for(const t of timers)clearTimeout(t);listeners.forEach(([e,f])=>model.off(e,f));pendientes.clear();root.removeEventListener('keydown',teclado);autoPantallaFin();for(const ev of ['fullscreenchange','webkitfullscreenchange'])document.removeEventListener(ev,marcarPantalla);app.remove();modal.remove();} };
}
