function __modIconos() {
  if (__modIconos.instancia) return __modIconos.instancia;
  // Trazos originales sobre una retícula de 24 unidades: instrumental de misión.
  const p = d => `<path d="${d}"/>`;
  const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const dibujos = {
    planeta: c(12, 12, 6) + '<ellipse cx="12" cy="12" rx="10" ry="3.2" transform="rotate(-28 12 12)"/>' + p('M10 7.5l2 1M14 15l1.5 1'),
    brujula: c(12, 12, 9) + p('M15.5 8.5l-2 5-5 2 2-5zM12 3v2M21 12h-2M12 21v-2M3 12h2'),
    microscopio: p('M10 3l5 2-3.5 8-5-2zM13.5 9.5a6 6 0 0 1 2 10.5M5 21h15M8 16v5M4 15h8M10 5l3 1.2'),
    probeta: p('M8 3h8M10 3v6l-5.5 9a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9V3M8 14h8M10 17h.01M14 18h.01'),
    bateria: '<rect x="3" y="7" width="16" height="10" rx="2"/>' + p('M21 10v4M6 10v4M10 10v4M14 10v4'),
    escudo: p('M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6zM8 12l3 3 5-6'),
    montana: p('M2 20L9 5l5 9 3-5 5 11zM6.5 10.5L9 12l2.5-1.5M15 13l2 2 2-2'),
    replanificar: p('M4 9a8 8 0 0 1 13-4l3 3M20 3v5h-5M20 15A8 8 0 0 1 7 19l-3-3M4 21v-5h5M9 12h6'),
    ubicacion: p('M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z') + c(12, 10, 2.5),
    reloj: c(12, 12, 9) + p('M12 6v6l4 2M9 1h6'),
    trofeo: p('M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4M17 5h4v3a4 4 0 0 1-4 4M12 14v5M8 21h8M10 19h4'),
    camara: p('M3 7h4l2-3h6l2 3h4v13H3zM17.5 10h.01') + c(12, 13, 4),
    medalla: c(12, 9, 6) + p('M7.5 13.5L5 22l7-3 7 3-2.5-8.5M10 9l1.5 1.5L14 7.5'),
    estrella: p('M12 2.5l2.9 6 6.6.9-4.8 4.7 1.1 6.6-5.8-3.1-5.8 3.1 1.1-6.6-4.8-4.7 6.6-.9z'),
    cohete: p('M9 15l-3-3C8 6 13 3 20 3c0 7-3 12-9 14zM7 10H4l-2 6 6-1M13 17v3l-6 2 1-6M5 19l-2 2') + c(15, 8, 2),
    satelite: p('M9 8l7 7-4 4-7-7zM7 6l4-4 4 4-4 4M14 13l4-4 4 4-4 4M5 15l-2 2M3 13a6 6 0 0 0 6 6M2 17v5h5'),
    volcan: p('M3 21l6-12h6l6 12zM7 13l3 2 2-3 2 3 3-2M10 6L9 3M14 6l2-4M12 5V2M7 21l3-4'),
    geiser: p('M3 21h18M7 21l3-6h4l3 6M10 12V8c0-2-2-3-3-2M14 12V6c0-2 2-3 3-2M12 10V3M5 10v1M19 8v1'),
    meteorito: p('M6 10l4-2 5 2 2 5-4 5-6 1-4-5zM11 5l3-3M15 7l5-5M18 11l4-4') + c(8, 14, 1.5) + p('M12 17h.01'),
    noche: p('M20 14.5A9 9 0 0 1 9.5 4 8.7 8.7 0 1 0 20 14.5M17 3v4M15 5h4M21 8v2M20 9h2'),
    tormenta: p('M5 14a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 2 9M12 11l-4 6h4l-2 5 7-8h-5zM4 18l-1 2M20 18l-1 2'),
    nave: p('M2 14l7-3 3-8 3 8 7 3-7 3-3 4-3-4zM9 11l3 3 3-3M9 17h6M7 20l-1 2M17 20l1 2'),
    alien: p('M12 3c-6 0-9 4-8 9 1 4 6 9 8 9s7-5 8-9c1-5-2-9-8-9zM7 10l3 2-1 2-2-1zM17 10l-3 2 1 2 2-1zM10 17h4'),
    senal: p('M3 8a14 14 0 0 1 18 0M6 11a9 9 0 0 1 12 0M9 14a4.5 4.5 0 0 1 6 0M12 18v3') + c(12, 17, 1),
    laboratorio: p('M3 21V8l9-5 9 5v13zM9 21v-6h6v6M7 9h.01M17 9h.01M7 12h.01M17 12h.01M10 9h4M12 7v4'),
    grafico: p('M3 3v18h18M7 17v-5M12 17V8M17 17V5M6 8l5-4 5 1 4-3'),
    regla: p('M3 8l5-5 13 13-5 5zM7 7l2 2M10 10l3-3M13 13l2 2M16 16l3-3'),
    adn: p('M7 2c0 8 10 12 10 20M17 2c0 8-10 12-10 20M7.5 5h9M9.5 9h5M9.5 15h5M7.5 19h9'),
    documento: p('M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h8M8 19h4'),
    birrete: p('M2 8l10-5 10 5-10 5zM6 10v7c4 3 8 3 12 0v-7M22 8v9M21 19h2'),
    menu: p('M4 6h16M4 12h16M4 18h16'),
    expandir: p('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5'),
    contraer: p('M9 4v5H4M15 4v5h5M20 15h-5v5M4 15h5v5'),
    bandera: p('M5 22V3c5-3 9 3 14 0v10c-5 3-9-3-14 0M3 22h4'),
    cerrar: p('M6 6l12 12M18 6L6 18'),
    play: p('M7 3l14 9-14 9z'),
    pausa: p('M7 4v16M17 4v16'),
    paso: p('M4 4l12 8-12 8zM20 4v16'),
    reiniciar: p('M4 10a8 8 0 1 1 1 7M4 4v6h6M12 8v4l3 2'),
    sonido: p('M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14'),
    ojo: p('M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z') + c(12, 12, 3),
    red: p('M6 6l12 1M6 6l5 12M18 7l-7 11M6 6l-2 9M18 7l3 11M11 18l10 0') + c(6, 6, 2) + c(18, 7, 2) + c(11, 18, 2) + c(4, 15, 1.5) + c(21, 18, 1.5),
    hielo: p('M4 9l8-6 8 6v10l-8 3-8-3zM4 9l8 4 8-4M12 13v9M8 6l8 5M8 15v3'),
    frio: p('M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l4-1-1-4M17 19l-1-4 4-1M4 14l4 1-1 4M17 5l-1 4 4 1'),
    bloque: p('M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10'),
    balanza: p('M12 3v18M7 21h10M4 7h16M6 7l-4 8h8zM18 7l-4 8h8zM2 15c1 4 7 4 8 0M14 15c1 4 7 4 8 0'),
    huella: '<ellipse cx="9" cy="16" rx="3" ry="5" transform="rotate(-20 9 16)"/>' + c(6, 7, 1.4) + c(10, 5, 1.4) + c(14, 6, 1.4) + c(17, 9, 1.4),
    objetivo: c(12, 12, 9) + c(12, 12, 5) + c(12, 12, 1) + p('M16 8l6-6M18 2v4h4'),
    rayo: p('M13 2L4 14h7l-1 8L21 9h-8z')
  };
  const nombres = Object.freeze(Object.keys(dibujos));
  let secuencia = 0;
  const escapar = valor => String(valor).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const medida = (valor, defecto) => Number.isFinite(Number(valor)) && Number(valor) > 0 ? Number(valor) : defecto;
  const identificador = prefijo => `ax-${String(prefijo || 'svg').replace(/[^a-zA-Z0-9_-]/g, '-')}-${++secuencia}`;
  const dibujo = nombre => Object.prototype.hasOwnProperty.call(dibujos, nombre) ? dibujos[nombre] : c(12, 12, 7);
  function icono(nombre, { tam = 20, color = 'currentColor', trazo = 1.75, titulo } = {}) {
    const accesible = titulo != null ? `role="img"><title>${escapar(titulo)}</title>` : 'aria-hidden="true">';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${medida(tam, 20)}" height="${medida(tam, 20)}" viewBox="0 0 24 24" fill="none" stroke="${escapar(color)}" stroke-width="${medida(trazo, 1.75)}" stroke-linecap="round" stroke-linejoin="round" focusable="false" ${accesible}${dibujo(nombre)}</svg>`;
  }
  function insignia(nombre, { tam = 56, color = '#68d9ca', obtenido = true } = {}) {
    const id = identificador('insignia'), tono = obtenido ? escapar(color) : '#7b8995';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${medida(tam, 56)}" height="${medida(tam, 56)}" viewBox="0 0 64 64" fill="none" aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" x1="8" y1="4" x2="54" y2="60" gradientUnits="userSpaceOnUse"><stop stop-color="${tono}" stop-opacity=".24"/><stop offset="1" stop-color="${tono}" stop-opacity=".035"/></linearGradient></defs><g stroke="${tono}" stroke-linecap="round" stroke-linejoin="round" opacity="${obtenido ? 1 : .55}"><path d="M32 3L57 17V47L32 61 7 47V17Z" fill="url(#${id})" stroke-width="1.25"/><path d="M32 8L52.5 19.5V44.5L32 56 11.5 44.5V19.5Z" stroke-width=".75" opacity=".5"/><path d="M27 8l5-3 5 3M27 56l5 3 5-3" stroke-width="1.25"/><g transform="translate(18 18) scale(1.166667)" stroke-width="1.75">${dibujo(nombre)}</g></g></svg>`;
  }
  function estrella({ tam = 44, llena = true, id } = {}) {
    const uid = identificador(id || 'estrella');
    const silueta = 'M12 2.5l2.9 6 6.6.9-4.8 4.7 1.1 6.6-5.8-3.1-5.8 3.1 1.1-6.6-4.8-4.7 6.6-.9z';
    const inicio = `<svg xmlns="http://www.w3.org/2000/svg" class="ax-estrella-svg" width="${medida(tam, 44)}" height="${medida(tam, 44)}" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">`;
    if (!llena) return `${inicio}<path d="${silueta}" stroke="#718493" stroke-width=".8" stroke-linejoin="round" fill="#8ca6b6" fill-opacity=".035"/></svg>`;
    return `${inicio}<defs><linearGradient id="${uid}-oro" x1="7" y1="3" x2="17" y2="22" gradientUnits="userSpaceOnUse"><stop stop-color="#ffe08a"/><stop offset=".5" stop-color="#f5b53d"/><stop offset="1" stop-color="#c9821e"/></linearGradient><linearGradient id="${uid}-luz" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff9df" stop-opacity=".8"/><stop offset="1" stop-color="#fff9df" stop-opacity="0"/></linearGradient><filter id="${uid}-sombra" x="-50%" y="-50%" width="200%" height="210%"><feDropShadow dx="0" dy="1" stdDeviation=".9" flood-color="#a66a18" flood-opacity=".35"/></filter><clipPath id="${uid}-recorte"><path d="${silueta}"/></clipPath></defs><path d="${silueta}" fill="url(#${uid}-oro)" stroke="#fff0ba" stroke-width=".65" stroke-linejoin="round" filter="url(#${uid}-sombra)"/><g clip-path="url(#${uid}-recorte)"><path d="M3 9l9-6-2 8-7 2z" fill="url(#${uid}-luz)"/><path d="M12 3l2.7 6.1 6 .7M6.7 19.8l5.3-3" stroke="#fff8dc" stroke-opacity=".6" stroke-width=".4" stroke-linecap="round"/><path class="ax-estrella-brillo" d="M-8 0h3l-9 24h-3z" fill="#fffbea" fill-opacity=".65"/></g></svg>`;
  }
  __modIconos.instancia = { icono, insignia, estrella, nombres };
  return __modIconos.instancia;
}
