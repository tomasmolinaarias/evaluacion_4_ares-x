// Pruebas de contrato y DOM en Chromium; ejecutar prueba_iconos.html?pruebas=1.
(async function () {
  const salida = document.createElement('pre'); salida.id = 'resultados'; document.body.append(salida);
  const resultados = [];
  function comprobar(nombre, condicion) { resultados.push({nombre, ok:!!condicion}); if(!condicion) console.error('FALLO:', nombre); }
  function svg(texto) { return new DOMParser().parseFromString(texto, 'image/svg+xml'); }
  try {
    const m = moduloIconos;
    const esperados = 'planeta brujula microscopio probeta bateria escudo montana replanificar ubicacion reloj trofeo camara medalla estrella cohete satelite volcan geiser meteorito noche tormenta nave alien senal laboratorio grafico regla adn documento birrete menu bandera cerrar play pausa paso reiniciar sonido ojo red hielo frio bloque balanza huella objetivo rayo'.split(' ');
    comprobar('Caché de instancia', m === __modIconos.instancia);
    comprobar('Todos los nombres exactos y sin duplicados', esperados.length === m.nombres.length && esperados.every(n => m.nombres.includes(n)) && new Set(m.nombres).size === esperados.length);
    for (const n of m.nombres) {
      const doc = svg(m.icono(n)), raiz = doc.documentElement;
      comprobar(`Icono ${n}: SVG válido y contrato`, !doc.querySelector('parsererror') && raiz.tagName === 'svg' && raiz.getAttribute('viewBox') === '0 0 24 24' && raiz.getAttribute('stroke-width') === '1.75' && raiz.getAttribute('aria-hidden') === 'true' && raiz.getAttribute('width') === '20');
      for (const obtenido of [true,false]) {
        const docMedalla = svg(m.insignia(n,{obtenido}));
        comprobar(`Insignia ${n} ${obtenido?'obtenida':'pendiente'}`, !docMedalla.querySelector('parsererror') && docMedalla.querySelectorAll('path,circle,rect,ellipse').length > 2 && (obtenido || docMedalla.querySelector('g').getAttribute('stroke') === '#7b8995'));
      }
    }
    const titulo = '<Misión & "seguridad">';
    const titulado = svg(m.icono('planeta',{tam:32,color:'#abc',trazo:2,titulo}));
    comprobar('Accesibilidad y título escapado', titulado.documentElement.getAttribute('role') === 'img' && !titulado.documentElement.hasAttribute('aria-hidden') && titulado.querySelector('title').textContent === titulo);
    comprobar('Opciones de tamaño, color y trazo', titulado.documentElement.getAttribute('width') === '32' && titulado.documentElement.getAttribute('stroke') === '#abc' && titulado.documentElement.getAttribute('stroke-width') === '2');
    comprobar('Nombre desconocido: círculo neutro', svg(m.icono('desconocido')).querySelectorAll('circle').length === 1);
    comprobar('Nombre heredado: círculo neutro', svg(m.icono('toString')).querySelectorAll('circle').length === 1);
    comprobar('Valores de tamaño inválidos: respaldo', svg(m.icono('planeta',{tam:-1,trazo:NaN})).documentElement.getAttribute('width') === '20');
    comprobar('Color escapado sin inyección', !svg(m.icono('planeta',{color:'red" onload="alert(1)'})).documentElement.hasAttribute('onload'));
    const repetidas = document.createElement('div'); repetidas.innerHTML = m.estrella({id:'mismo id <>'}) + m.estrella({id:'mismo id <>'}) + m.insignia('probeta') + m.insignia('probeta');
    const ids = [...repetidas.querySelectorAll('[id]')].map(e=>e.id);
    comprobar('Identificadores SVG únicos con id repetido', ids.length === new Set(ids).size && ids.every(id=>/^[a-zA-Z0-9_-]+$/.test(id)));
    comprobar('Todas las referencias de gradientes, filtros y recortes resueltas', [...repetidas.querySelectorAll('*')].every(e=>[...e.attributes].every(a=>![...a.value.matchAll(/url\(#([^)]*)\)/g)].some(r=>!ids.includes(r[1])))));
    comprobar('Estrella llena: tres tonos dorados', ['#ffe08a','#f5b53d','#c9821e'].every(color=>m.estrella({}).includes(color)));
    comprobar('Estrella vacía: contorno sin degradado dorado', !m.estrella({llena:false}).includes('linearGradient') && svg(m.estrella({llena:false})).querySelector('path').getAttribute('stroke') === '#718493');
    document.body.classList.add('final'); document.querySelector('#catalogo').hidden=true;
    for (const n of [0,1,2,3]) {
      mostrarDemo(n);
      comprobar(`Resultado ${n}: siempre tres posiciones`, document.querySelectorAll('.axf-stars > .axf-star').length === 3);
      comprobar(`Resultado ${n}: estrellas llenas correctas`, document.querySelectorAll('.axf-star--llena').length === n);
      comprobar(`Resultado ${n}: estrellas vacías correctas`, document.querySelectorAll('.axf-star--vacia').length === 3-n);
      comprobar(`Resultado ${n}: etiqueta accesible`, document.querySelector('.axf-stars').getAttribute('aria-label') === `${n} de 3 estrellas`);
    }
    comprobar('Diez tarjetas con SVG', document.querySelectorAll('.axf-stat-icon svg').length === 10);
    comprobar('Títulos de sección con SVG', document.querySelectorAll('.axf-section-title svg').length === 2);
    const forma = raiz => JSON.stringify([...raiz.children].map(e => [e.localName,[...e.attributes].filter(a=>a.name!=='xmlns').map(a=>[a.name,a.value]).sort()]));
    comprobar('Logros: iconoId y respaldo de emoji a medalla', [...document.querySelectorAll('.axf-ach-icon svg')].every((e,i)=>forma(e.querySelector('g g')) === forma(svg(m.icono(i===0?'probeta':i===1?'escudo':'medalla')).documentElement)) && document.querySelectorAll('.axf-ach-icon svg').length === 3);
    comprobar('Sin emojis en pantalla final', !/\p{Extended_Pictographic}/u.test(document.querySelector('.axf-overlay').textContent));
    const reducida = matchMedia('(prefers-reduced-motion: reduce)').matches;
    comprobar('Preferencia de movimiento aplicada', reducida ? getComputedStyle(document.querySelector('.axf-star')).animationName === 'none' && document.querySelector('.axf-confetti').hidden : getComputedStyle(document.querySelector('.axf-star')).animationName === 'axf-reveal');
    comprobar('Tres retardos de aparición sucesivos', [...document.querySelectorAll('.axf-star')].every((e,i)=>e.style.getPropertyValue('--axf-retardo') === `${i*.28}s`));
    comprobar('Brillo periódico solo en ganadas', document.querySelectorAll('.axf-star--llena .ax-estrella-brillo').length === 3 && (reducida || getComputedStyle(document.querySelector('.axf-star--llena .ax-estrella-brillo')).animationIterationCount === 'infinite'));
    await new Promise(r=>setTimeout(r,1200));
    comprobar('Puntaje preservado: 1395', document.querySelector('.axf-score').textContent.replace(/\D/g,'') === '1395');
    let repetido=false,otro=false,cerrado=false;
    pantallaDemo.dispose();pantallaDemo=null;
    comprobar('Dispose elimina pantalla y visor de imagen', !document.querySelector('.axf-overlay') && !document.querySelector('.axf-lightbox'));
    const contenedor=document.querySelector('#escena');
    const api=__modFinal().crearPantallaFinal({contenedor,alRepetir:()=>repetido=true,alOtroPlaneta:()=>otro=true,alCerrar:()=>cerrado=true});
    api.mostrar(resumenDemo);document.querySelector('.axf-btn-primary').click();comprobar('Volver a jugar funciona', repetido&&!api.visible);
    api.mostrar(resumenDemo);document.querySelector('.axf-btn-gold').click();comprobar('Explorar otro cuerpo funciona', otro&&!api.visible);
    api.mostrar(resumenDemo);document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));comprobar('Escape cierra informe', cerrado&&!api.visible);
    api.dispose();
    const guardar=window.__modIconos;window.__modIconos=undefined;
    const respaldo=__modFinal().crearPantallaFinal({contenedor});respaldo.mostrar(resumenDemo,momentosDemo);
    comprobar('Sin módulo: diez puntos, ninguna excepción ni emoji', document.querySelectorAll('.axf-stat-icon .axf-punto').length === 10 && !document.querySelector('.axf-overlay svg') && !/\p{Extended_Pictographic}/u.test(document.querySelector('.axf-overlay').textContent));
    comprobar('Sin módulo: conserva tres posiciones', document.querySelectorAll('.axf-stars .axf-punto').length===3);
    respaldo.dispose();window.__modIconos=guardar;
  } catch (error) { resultados.push({nombre:error.stack || String(error),ok:false}); }
  const fallos=resultados.filter(r=>!r.ok);
  const resumen={total:resultados.length,correctas:resultados.length-fallos.length,fallos:fallos.length,movimientoReducido:matchMedia('(prefers-reduced-motion: reduce)').matches,resultados};
  salida.textContent=JSON.stringify(resumen,null,2);salida.dataset.estado=fallos.length?'FALLO':'OK';document.title=`${salida.dataset.estado} · ${resumen.correctas}/${resumen.total} pruebas SVG`;
})();
