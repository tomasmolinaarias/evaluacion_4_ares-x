function __modLogros() {
  const CLAVE = 'aresx.logros.v1';
  const definiciones = [
    ['primera_muestra','🧪','probeta','Primera muestra','Recolectaste tu primera muestra científica.'],
    ['cientifico','🔬','microscopio','Científico','Muestreaste todos los objetivos de una misión.'],
    ['mision_cumplida','🏁','bandera','Misión cumplida','Terminaste una misión con éxito.'],
    ['tormenta','🌪️','tormenta','Ojo de la tormenta','Sobreviviste 10 pasos durante una tormenta de polvo.'],
    ['noctambulo','🌙','noche','Noctámbulo','Sobreviviste una noche completa en el planeta.'],
    ['geiser','♨️','geiser','Géiser a la vista','Presenciaste la actividad de un géiser.'],
    ['volcan','🌋','volcan','Bajo el volcán','Sobreviviste a una erupción volcánica en Ío.'],
    ['impacto','☄️','meteorito','Impacto','Presenciaste el impacto de un meteorito.'],
    ['primer_contacto','👽','alien','Primer contacto','Aceptaste un contacto ficticio. ¡Es ficción, no evidencia de vida!'],
    ['senal_anomala','📡','senal','Señal anómala investigada','Muestreaste una señal anómala; esto no confirma vida.'],
    ['viajero','🚀','nave','Viajero','Realizaste tu primer viaje entre cuerpos celestes.'],
    ['trotamundos','🪐','planeta','Trotamundos','Visitaste cinco cuerpos celestes distintos.'],
    ['gran_explorador','🌌','satelite','Gran explorador','Visitaste los 18 cuerpos celestes disponibles.'],
    ['aeronauta','🛸','cohete','Aeronauta','Completaste con éxito una misión en modo sonda.'],
    ['ingeniero_cauto','🛡️','escudo','Ingeniero cauto','Acumulaste cinco vetos de seguridad y terminaste sin fracasar.'],
    ['limite','🔋','bateria','Al límite','Terminaste con éxito con menos de 15 % de batería.'],
    ['cientifico_datos','📊','grafico','Científico de datos','Abriste los tres laboratorios de análisis.'],
    ['comparador','⚖️','balanza','Comparador','Comparaste políticas en el laboratorio.'],
    ['arquitecto','🧱','bloque','Arquitecto del terreno','Colocaste un barranco en el terreno.'],
    ['ojos_robot','📷','camara','Ojos del robot','Activaste la cámara en primera persona.'],
    ['frio_extremo','🧊','frio','Frío extremo','Iniciaste una misión en Plutón o Tritón.'],
    ['explorador','🧭','huella','Primer despliegue','Iniciaste tu primera misión en un cuerpo celeste.']
  ];
  function crearLogros({ contenedor, almacen, alDesbloquear } = {}) {
    almacen = almacen || { get() { return null; }, set() {} };
    let datos = almacen.get(CLAVE), obtenidos = Object.create(null), visitados = new Set();
    try {
      if (typeof datos === 'string') datos = JSON.parse(datos);
      if (datos && typeof datos === 'object') {
        if (datos.obtenidos && typeof datos.obtenidos === 'object') { obtenidos = Object.assign(Object.create(null), datos.obtenidos); visitados = new Set(Array.isArray(datos.visitados) ? datos.visitados : []); }
        else obtenidos = Object.assign(Object.create(null), datos);
      }
    } catch (_) { obtenidos = Object.create(null); }
    let vivos = true, mision = estadoMision(), toasts = new Set(), estilo = null, root = null;
    if (contenedor && typeof document !== 'undefined') {
      if (!contenedor.style.position || contenedor.style.position === 'static') contenedor.style.position = 'relative';
      estilo = document.createElement('style'); estilo.textContent = '.axl-toast-stack{position:absolute;z-index:9999;right:14px;top:14px;display:flex;flex-direction:column;gap:10px;pointer-events:none;width:min(340px,calc(100% - 28px));font-family:system-ui,sans-serif}.axl-toast{pointer-events:auto;display:grid;grid-template-columns:52px 1fr;gap:10px;align-items:center;padding:13px 15px;border:1px solid #68d9ca;border-radius:13px;background:#0e1928;color:#eaf8f5;box-shadow:0 10px 30px #0009;transform:translateX(115%);opacity:0;animation:axl-in .42s cubic-bezier(.2,.8,.2,1) forwards,axl-out .35s ease 4.15s forwards}.axl-icon{display:grid;place-items:center;filter:drop-shadow(0 0 0 transparent);animation:axl-badge-in .7s cubic-bezier(.2,.8,.2,1) both}.axl-icon svg{width:52px;height:52px;filter:drop-shadow(0 0 10px #68d9ca99)}.axl-fallback{width:44px;height:44px;display:grid;place-items:center;border:1px solid #68d9ca;border-radius:50%;color:#68d9ca;font-size:19px;font-weight:800}@keyframes axl-badge-in{from{transform:scale(.55);opacity:0;filter:brightness(.6)}60%{transform:scale(1.12);filter:brightness(1.6)}to{transform:scale(1);opacity:1;filter:brightness(1)}}.axl-kicker{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#68d9ca;font-weight:800}.axl-name{font-size:16px;font-weight:800;margin:2px 0}.axl-desc{font-size:12px;line-height:1.35;color:#c2d5df}@keyframes axl-in{to{transform:translateX(0);opacity:1}}@keyframes axl-out{to{transform:translateX(115%);opacity:0}}';
      root = document.createElement('div'); root.className = 'axl-toast-stack'; root.setAttribute('aria-live','polite'); contenedor.appendChild(estilo); contenedor.appendChild(root);
    }
    function estadoMision() { return { planeta: '', modo: '', muestras: new Set(), objetivos: new Set(), tormenta: 0, vetos: 0, noche: false, nocheCompleta: false, fallo: false, visitados: new Set(), labs: new Set() }; }
    function persistir() { almacen.set(CLAVE, JSON.stringify({ obtenidos, visitados: Array.from(visitados) })); }
    function toast(logro) {
      if (!root || !vivos) return;
      const el = document.createElement('div'); el.className = 'axl-toast'; el.innerHTML = '<div class="axl-icon"></div><div><div class="axl-kicker">¡Logro desbloqueado!</div><div class="axl-name"></div><div class="axl-desc"></div></div>';
      const insignia = el.querySelector('.axl-icon');
      if (typeof __modIconos === 'function') insignia.innerHTML = __modIconos().insignia(logro.iconoId, {tam:52});
      else insignia.innerHTML = '<span class="axl-fallback">' + String(logro.nombre || '?').trim().charAt(0).toUpperCase() + '</span>';  el.querySelector('.axl-name').textContent = logro.nombre; el.querySelector('.axl-desc').textContent = logro.descripcion;
      root.appendChild(el); toasts.add(el); setTimeout(() => { toasts.delete(el); if (el.parentNode) el.parentNode.removeChild(el); }, 4600);
    }
    function desbloquear(id) {
      if (!vivos || obtenidos[id]) return;
      const def = definiciones.find(x => x[0] === id); if (!def) return;
      const dato = { fecha: new Date().toISOString() }; obtenidos[id] = dato; persistir();
      const logro = { id: def[0], icono: def[1], iconoId: def[2], nombre: def[3], descripcion: def[4], obtenido: true, fecha: dato.fecha };
      toast(logro); if (typeof alDesbloquear === 'function') alDesbloquear(logro);
    }
    function lista() { return definiciones.map(([id,icono,iconoId,nombre,descripcion]) => ({ id,icono,iconoId,nombre,descripcion,obtenido:!!obtenidos[id],fecha:obtenidos[id] && obtenidos[id].fecha || null })); }
    function revisar(evento) {
      if (!vivos || !evento || typeof evento !== 'object') return;
      if (evento.tipo === 'mundo') {
        mision = estadoMision(); mision.planeta = String(evento.planeta || ''); mision.modo = String(evento.modo || '');
        if (mision.planeta) mision.visitados.add(mision.planeta);
        desbloquear('explorador'); if (mision.planeta === 'Plutón' || mision.planeta === 'Tritón') desbloquear('frio_extremo');
        visitar(evento.planeta);
      } else if (evento.tipo === 'viaje') {
        desbloquear('viajero'); visitar(evento.desde); visitar(evento.hacia);
      } else if (evento.tipo === 'laboratorio') {
        if (['rna','difuso','ag'].includes(evento.id)) mision.labs.add(evento.id);
        if (evento.id === 'comparar') { desbloquear('comparador'); mision.labs.add('rna'); mision.labs.add('difuso'); mision.labs.add('ag'); }
        if (mision.labs.size >= 3) desbloquear('cientifico_datos');
      } else if (evento.tipo === 'camara') {
        if (/primera|first|fpv/i.test(String(evento.modo || ''))) desbloquear('ojos_robot');
      } else if (evento.tipo === 'barranco') desbloquear('arquitecto');
      else if (evento.tipo === 'paso') procesarPaso(evento.estado || {});
    }
    function visitar(nombre) {
      if (nombre) { visitados.add(String(nombre)); persistir(); }
      if (visitados.size >= 5) desbloquear('trotamundos');
      if (visitados.size >= 18) desbloquear('gran_explorador');
    }
    function procesarPaso(e) {
      if (Number(e.paso) === 0) mision = estadoMision();
      const objs = Array.isArray(e.objetivos) ? e.objetivos : [];
      for (const o of objs) if (o && o.id != null) { mision.objetivos.add(String(o.id)); if (o.muestreado) { mision.muestras.add(String(o.id)); desbloquear('primera_muestra'); if (o.tipo === 'senal_anomala' || o.tipo === 'señal_anómala') desbloquear('senal_anomala'); } }
      if (objs.length && objs.every(o => o && o.muestreado)) desbloquear('cientifico');
      if (e.es_noche && !mision.noche) mision.noche = true;
      if (!e.es_noche && mision.noche && !mision.fallo) { mision.nocheCompleta = true; desbloquear('noctambulo'); }
      if (e.tormenta) mision.tormenta++; else mision.tormenta = 0;
      if (mision.tormenta >= 10) desbloquear('tormenta');
      for (const v of e.vetos || []) mision.vetos++;
      const eventos = Array.isArray(e.eventos) ? e.eventos : [];
      for (const v of eventos) {
        const nombre = String(v && (v.evento || v.tipo) || '').toLowerCase(), aceptado = !v || v.aceptado !== false;
        if (!aceptado) continue;
        if (/géiser|geiser/.test(nombre)) desbloquear('geiser');
        if (/erup|volcan/.test(nombre) && /io|ío/i.test(mision.planeta + ' ' + nombre)) desbloquear('volcan');
        if (/meteor|impacto/.test(nombre)) desbloquear('impacto');
        if (/contacto_ficticio|contacto ficticio/.test(nombre)) desbloquear('primer_contacto');
      }
      const exito = String(e.estado || e.motivo_final || '').toUpperCase() === 'EXITO' || (e.terminada && /exito|éxito/i.test(String(e.motivo_final || '')));
      if (e.terminada && !exito) mision.fallo = true;
      if (exito) {
        desbloquear('mision_cumplida'); if (mision.modo.toLowerCase() === 'sonda' || e.modo === 'sonda') desbloquear('aeronauta');
        if (Number(e.bateria_pct) < 15) desbloquear('limite');
        if (mision.vetos >= 5 && !mision.fallo) desbloquear('ingeniero_cauto');
      }
    }
    function reiniciar() { obtenidos = Object.create(null); visitados = new Set(); mision = estadoMision(); persistir(); }
    function dispose() { if (!vivos) return; vivos = false; toasts.forEach(el => el.remove()); toasts.clear(); if (root) root.remove(); if (estilo) estilo.remove(); }
    return { revisar, lista, reiniciar, dispose };
  }
  return { crearLogros };
}
