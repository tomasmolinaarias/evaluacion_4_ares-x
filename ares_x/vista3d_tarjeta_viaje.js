function __modTarjetaViaje() {
  const h = (tag, clase, texto) => { const e = document.createElement(tag); if (clase) e.className = clase; if (texto != null) e.textContent = texto; return e; };
  const distanciaSol = { Mercurio: '57,9 millones km', Venus: '108,2 millones km', Tierra: '149,6 millones km', Marte: '227,9 millones km', Júpiter: '778,6 millones km', Saturno: '1.434 millones km', Urano: '2.871 millones km', Neptuno: '4.495 millones km', Europa: '778,6 millones km' };
  const formato = (x, unidad) => x == null ? 'Sin dato' : `${Number(x).toLocaleString('es-CL', { maximumFractionDigits: 2 })} ${unidad}`;
  function crearTarjetaViaje(contenedor) {
    const tarjeta = h('section', 'axv-tarjeta'); tarjeta.hidden = true;
    const titulo = h('strong', 'axv-titulo'), vista = h('div', 'axv-datos'), progreso = h('div', 'axv-progreso'), relleno = h('i', 'axv-relleno');
    progreso.setAttribute('role', 'progressbar'); progreso.setAttribute('aria-label', 'Progreso del viaje'); progreso.setAttribute('aria-valuemin', '0'); progreso.setAttribute('aria-valuemax', '100'); progreso.append(relleno);
    tarjeta.append(titulo, vista, progreso); contenedor.append(tarjeta);
    let raf = 0, activo = false;
    function mostrar(desde, hacia, catalogo = []) {
      const cuerpo = (catalogo || []).find(p => p.nombre === hacia) || {};
      titulo.textContent = `Viajando de ${desde || 'origen desconocido'} a ${hacia || 'destino desconocido'}`;
      vista.replaceChildren();
      if (typeof __modPlanetas === 'function' && hacia) {
        const img = h('img', 'axv-miniatura'); img.alt = `Miniatura de ${hacia}`;
        try { img.src = __modPlanetas().miniatura(hacia, 96, cuerpo.colores); vista.append(img); } catch (_) { /* Datos disponibles aunque no exista miniatura. */ }
      }
      const f = cuerpo.ficha || {};
      const temperaturas = cuerpo.temp_dia != null || cuerpo.temp_noche != null ? `${formato(cuerpo.temp_dia, '°C')} día · ${formato(cuerpo.temp_noche, '°C')} noche` : 'Sin dato';
      const datos = [['Gravedad', formato(cuerpo.gravedad, 'm/s²')], ['Temperatura', temperaturas], ['Presión', formato(cuerpo.presion, 'bar')], ['Distancia media al Sol (aprox.)', distanciaSol[hacia] || 'Sin dato']];
      const dl = h('dl', 'axv-lista'); for (const [etiqueta, valor] of datos) { dl.append(h('dt', '', etiqueta), h('dd', '', valor)); }
      vista.append(dl);
      const curioso = f.dato_curioso || f.dato_curioso_resumen;
      if (curioso) vista.append(h('p', 'axv-curioso', `Dato curioso: ${curioso}`));
      tarjeta.hidden = false; activo = true; cancelAnimationFrame(raf); relleno.style.width = '0%';
      const t0 = performance.now(), duracion = 12000;
      const avanzar = ahora => { if (!activo) return; const p = Math.min(100, (ahora-t0)/duracion*100); relleno.style.width = `${p}%`; progreso.setAttribute('aria-valuenow', String(Math.round(p))); if (p < 100) raf = requestAnimationFrame(avanzar); };
      raf = requestAnimationFrame(avanzar);
    }
    function ocultar() { activo = false; cancelAnimationFrame(raf); tarjeta.hidden = true; }
    function dispose() { ocultar(); tarjeta.remove(); }
    return { mostrar, ocultar, dispose };
  }
  return { crearTarjetaViaje };
}
