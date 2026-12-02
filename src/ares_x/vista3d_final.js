function __modFinal() {
  function crearPantallaFinal({ contenedor, alCerrar, alRepetir, alOtroPlaneta } = {}) {
    if (!contenedor || typeof document === 'undefined') throw new Error('crearPantallaFinal necesita un contenedor DOM.');
    const h = (tag, cls, texto) => { const e = document.createElement(tag); if (cls) e.className = cls; if (texto !== undefined) e.textContent = texto; return e; };
    const formato = (valor, decimales = 0) => valor == null || !Number.isFinite(Number(valor)) ? '—' : Number(valor).toLocaleString('es-CL', { maximumFractionDigits: decimales });
    const iconos = typeof __modIconos === 'function' ? __modIconos() : null;
    const movimientoReducido = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function simbolo(nombre, clase = 'axf-stat-icon', medalla = false) {
      const e = h('span', clase); e.setAttribute('aria-hidden', 'true');
      if (iconos) e.innerHTML = medalla ? iconos.insignia(nombre, { tam: 28 }) : iconos.icono(nombre);
      else e.append(h('span', 'axf-punto'));
      return e;
    }
    function rotular(e, nombre, texto) { e.replaceChildren(simbolo(nombre, 'axf-section-icon'), document.createTextNode(texto)); }
    const listeners = [];
    let vivo = true, visible = false, timerPuntaje = 0, timerConfeti = 0, datos = null;
    const estiloAnterior = contenedor.style.position;
    if (!estiloAnterior || estiloAnterior === 'static') contenedor.style.position = 'relative';
    const estilo = h('style');
    estilo.textContent = `
      .axf-overlay{position:absolute;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;overflow:auto;padding:clamp(10px,2.5vw,30px);background:rgba(11,21,35,.91);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#edf6fa;font:500 15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;box-sizing:border-box}
      .axf-overlay[hidden]{display:none}.axf-overlay *{box-sizing:border-box}.axf-panel{position:relative;width:min(1080px,100%);max-height:100%;overflow:auto;padding:clamp(18px,3vw,34px);border:1px solid rgba(104,217,202,.34);border-radius:24px;background:linear-gradient(145deg,rgba(17,34,52,.98),rgba(9,20,34,.98));box-shadow:0 24px 90px #0009;animation:axf-enter .55s cubic-bezier(.18,.8,.25,1) both}
      @keyframes axf-enter{from{opacity:0;transform:translateY(22px) scale(.975)}to{opacity:1;transform:translateY(0) scale(1)}}
      .axf-top{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}.axf-kicker{color:#68d9ca;font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}.axf-title{margin:5px 0 0;font-size:clamp(30px,5vw,54px);line-height:1.04;letter-spacing:-.04em}.axf-subtitle{margin:8px 0 0;color:#a9bfcc}.axf-close{border:1px solid #385164;border-radius:50%;width:42px;height:42px;background:#142638;color:#e7f1f5;font-size:21px;cursor:pointer}.axf-stars{display:flex;justify-content:center}.axf-scoreline{text-align:center;margin:0 0 20px;color:#a9bfcc;font-size:12px;letter-spacing:.12em;text-transform:uppercase}.axf-score{display:block;color:#fff;font-size:clamp(34px,5vw,52px);font-weight:850;letter-spacing:-.04em;line-height:1.08;font-variant-numeric:tabular-nums}.axf-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.axf-stat{padding:13px 14px;border:1px solid rgba(129,164,184,.18);border-radius:14px;background:rgba(23,43,62,.72);min-width:0}.axf-stat-icon{font-size:18px}.axf-stat-label{display:block;margin-top:5px;color:#a9bfcc;font-size:11px;text-transform:uppercase;letter-spacing:.07em}.axf-stat-value{display:block;margin-top:2px;font-size:18px;font-weight:750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.axf-section{margin-top:21px}.axf-section-title{margin:0 0 10px;font-size:15px;font-weight:800}.axf-achievements{display:flex;flex-wrap:wrap;gap:9px}.axf-achievement{display:flex;align-items:center;gap:9px;padding:9px 12px;border:1px solid rgba(255,209,102,.3);border-radius:12px;background:rgba(255,209,102,.08)}.axf-ach-icon{font-size:23px}.axf-ach-name{font-size:13px;font-weight:750}.axf-moments{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.axf-moment{position:relative;min-height:128px;overflow:hidden;border:1px solid rgba(104,217,202,.2);border-radius:14px;background:#122437;color:inherit;text-align:left;padding:0;cursor:pointer}.axf-moment img{display:block;width:100%;height:150px;object-fit:cover}.axf-moment-copy{padding:11px 12px}.axf-moment-step{color:#68d9ca;font-size:10px;font-weight:800;letter-spacing:.1em;text-transform:uppercase}.axf-moment-title{display:block;margin:3px 0;font-weight:750}.axf-moment-text{display:block;color:#b5c8d1;font-size:12px}.axf-no-image{min-height:128px;display:flex;flex-direction:column;justify-content:center;padding:14px}.axf-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:24px}.axf-btn{border:1px solid #466174;border-radius:12px;padding:11px 16px;background:#172b3e;color:#ecf5f7;font:700 14px system-ui;cursor:pointer;transition:transform .15s,border-color .15s,background .15s}.axf-btn:hover,.axf-close:hover{transform:translateY(-1px);border-color:#68d9ca}.axf-btn-primary{background:#68d9ca;border-color:#68d9ca;color:#0b1b27}.axf-btn-gold{background:#ffd166;border-color:#ffd166;color:#201a0a}.axf-btn:focus-visible,.axf-close:focus-visible,.axf-moment:focus-visible,.axf-lightbox-close:focus-visible{outline:3px solid #fff;outline-offset:3px}.axf-confetti{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.axf-lightbox{position:fixed;inset:0;z-index:10002;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(1,7,13,.94)}.axf-lightbox[hidden]{display:none}.axf-lightbox img{max-width:min(1100px,95vw);max-height:88vh;border-radius:14px;box-shadow:0 20px 80px #000}.axf-lightbox-close{position:absolute;top:18px;right:20px;width:44px;height:44px;border:1px solid #648092;border-radius:50%;background:#102235;color:white;font-size:24px;cursor:pointer}
      @media(max-width:760px){.axf-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.axf-moments{grid-template-columns:repeat(2,minmax(0,1fr))}.axf-moment img{height:125px}.axf-panel{border-radius:18px}.axf-overlay{align-items:flex-start}}
      @media(max-width:480px){.axf-moments{grid-template-columns:1fr}.axf-moment{display:grid;grid-template-columns:38% 1fr;min-height:100px}.axf-moment img{height:100%;min-height:100px}.axf-no-image{min-height:100px}.axf-panel{padding:18px 14px}.axf-stat{padding:10px}}
      .axf-stars{gap:14px;margin:12px 0 7px;font-size:inherit;line-height:1}
      .axf-star{position:relative;display:inline-flex;width:54px;height:54px;align-items:center;justify-content:center;isolation:isolate;opacity:0;animation:axf-reveal .65s cubic-bezier(.16,.8,.24,1) var(--axf-retardo,0s) both}
      .axf-star svg{position:relative;z-index:1;display:block;overflow:visible}
      .axf-star--llena:before{content:'';position:absolute;inset:-14px;z-index:0;border-radius:50%;background:radial-gradient(circle,#ffe08a55,transparent 64%);opacity:0;animation:axf-destello .9s ease-out calc(var(--axf-retardo,0s) + .2s) both}
      .axf-star--llena .ax-estrella-brillo{animation:axf-barrido 5.4s ease-in-out calc(var(--axf-retardo,0s) + 1.3s) infinite}
      @keyframes axf-reveal{0%{opacity:0;transform:scale(.55) rotate(-13deg)}65%{opacity:1;transform:scale(1.06) rotate(2deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
      @keyframes axf-destello{0%{opacity:0;transform:scale(.4)}35%{opacity:.8}100%{opacity:0;transform:scale(1.4)}}
      @keyframes axf-barrido{0%,65%{transform:translateX(0)}87%,100%{transform:translateX(44px)}}
      .axf-stat-icon,.axf-section-icon,.axf-ach-icon{display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--ax-acento,#68d9ca);background:rgba(104,217,202,.09);background:color-mix(in srgb,var(--ax-acento,#68d9ca) 9%,transparent);border:1px solid rgba(104,217,202,.12);border-color:color-mix(in srgb,var(--ax-acento,#68d9ca) 15%,transparent);border-radius:10px;width:34px;height:34px;vertical-align:middle}
      .axf-stat-icon svg,.axf-section-icon svg,.axf-ach-icon svg{display:block}.axf-section-title{display:flex;align-items:center;gap:9px}.axf-section-icon{width:30px;height:30px;border-radius:9px}.axf-ach-icon{width:36px;height:36px}.axf-achievement{border-color:rgba(104,217,202,.2);background:rgba(104,217,202,.035)}
      .axf-punto{display:block;width:5px;height:5px;border-radius:50%;background:var(--ax-acento,#68d9ca)}.axf-star--vacia .axf-punto{background:#718493}.axf-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px}.axf-btn .axf-section-icon{width:24px;height:24px;border:0;background:none;color:inherit}.axf-close,.axf-lightbox-close{display:flex;align-items:center;justify-content:center}.axf-close .axf-section-icon,.axf-lightbox-close .axf-section-icon{border:0;background:none;color:inherit}
      @media(prefers-reduced-motion:reduce){.axf-panel,.axf-star,.axf-star--llena:before,.axf-star--llena .ax-estrella-brillo{animation:none}.axf-star{opacity:1;transform:none}.axf-star--llena:before{display:none}.axf-confetti{display:none}}
    `;
    const root = h('div', 'axf-overlay'); root.hidden = true; root.setAttribute('aria-label','Resultado de la misión'); root.setAttribute('aria-modal','true'); root.setAttribute('role','dialog');
    const panel = h('section','axf-panel');
    const confeti = h('canvas','axf-confetti'); confeti.setAttribute('aria-hidden','true');
    const top = h('div','axf-top'), heading = h('div'), kicker = h('div','axf-kicker','ARES-X · INFORME DE MISIÓN'), title = h('h1','axf-title'), subtitle = h('p','axf-subtitle'); heading.append(kicker,title,subtitle);
    const close = h('button','axf-close'); close.append(simbolo('cerrar', 'axf-section-icon')); close.type='button'; close.setAttribute('aria-label','Cerrar informe'); top.append(heading,close);
    const stars = h('div','axf-stars'); stars.setAttribute('role','img'); stars.setAttribute('aria-label','Calificación de misión');
    const scoreline = h('div','axf-scoreline'), score = h('span','axf-score','0'); scoreline.append(score);
    const grid = h('div','axf-grid'), logrosSection = h('section','axf-section'), logrosTitle = h('h2','axf-section-title'), logros = h('div','axf-achievements'); rotular(logrosTitle, 'trofeo', 'Logros nuevos'); logrosSection.append(logrosTitle,logros);
    const momentsSection = h('section','axf-section'), momentsTitle = h('h2','axf-section-title'), moments = h('div','axf-moments'); rotular(momentsTitle, 'camara', 'Mejores momentos'); momentsSection.append(momentsTitle,moments);
    const actions = h('div','axf-actions');
    const jugar = h('button','axf-btn axf-btn-primary'), explorar = h('button','axf-btn axf-btn-gold'), cerrar = h('button','axf-btn','Cerrar');
    rotular(jugar, 'reiniciar', 'Volver a jugar'); rotular(explorar, 'planeta', 'Explorar otro cuerpo');
    [jugar,explorar,cerrar].forEach(b => b.type='button'); actions.append(jugar,explorar,cerrar);
    panel.append(confeti,top,stars,scoreline,grid,logrosSection,momentsSection,actions); root.append(panel); contenedor.append(estilo,root);
    const lightbox = h('div','axf-lightbox'); lightbox.hidden=true; lightbox.setAttribute('role','dialog'); lightbox.setAttribute('aria-label','Imagen del momento destacado');
    const lightImage = h('img'); lightImage.alt='Momento destacado ampliado'; const lightClose=h('button','axf-lightbox-close');lightClose.append(simbolo('cerrar', 'axf-section-icon'));lightClose.type='button';lightClose.setAttribute('aria-label','Cerrar imagen');lightbox.append(lightImage,lightClose); document.body.append(lightbox);
    function escuchar(el,evento,fn){el.addEventListener(evento,fn);listeners.push([el,evento,fn]);}
    function llamar(fn){if(typeof fn==='function')fn();}
    function cerrarOverlay(){if(!vivo)return; ocultar(); llamar(alCerrar);}
    escuchar(close,'click',cerrarOverlay);escuchar(cerrar,'click',cerrarOverlay);escuchar(jugar,'click',()=>{ocultar();llamar(alRepetir);});escuchar(explorar,'click',()=>{ocultar();llamar(alOtroPlaneta);});
    escuchar(lightClose,'click',()=>{lightbox.hidden=true;});escuchar(lightbox,'click',e=>{if(e.target===lightbox)lightbox.hidden=true;});
    escuchar(document,'keydown',e=>{if(!visible)return;if(e.key==='Escape'){if(!lightbox.hidden)lightbox.hidden=true;else cerrarOverlay();}});
    function crearEstadistica(nombre,label,valor){const c=h('div','axf-stat');c.append(simbolo(nombre),h('span','axf-stat-label',label),h('strong','axf-stat-value',valor));return c;}
    function render(resumen={},momentos=[]) {
      datos=resumen||{};const estado=String(datos.estado||'').toUpperCase();const exito=estado==='EXITO';const abortada=estado==='ABORTADA';
      title.textContent=exito?'¡Misión cumplida!':abortada?'Misión abortada':'Misión fallida';
      subtitle.textContent=`${datos.planeta??'—'} · ${datos.modo??'—'} · ${datos.motivo_final??'—'}`;
      const frac=Number(datos.frac_ciencia);const ciencia=Number.isFinite(frac)?frac:Number(datos.ciencia);const bateria=Number(datos.bateria_pct);
      // 1 estrella: éxito seguro; 2: ciencia ≥60%; 3: ciencia ≥85% y batería ≥20%.
      const violaciones=Number(datos.violaciones)||0;let cantidad=exito&&violaciones===0?1:0;if(cantidad&&ciencia>=.6)cantidad=2;if(cantidad===2&&ciencia>=.85&&bateria>=20)cantidad=3;
      stars.replaceChildren();
      for(let i=0;i<3;i++){
        const llena=i<cantidad, s=h('span',`axf-star ${llena?'axf-star--llena':'axf-star--vacia'}`);
        s.setAttribute('aria-hidden','true');s.style.setProperty('--axf-retardo',`${i*.28}s`);
        if(iconos)s.innerHTML=iconos.estrella({tam:52,llena});else s.append(h('span','axf-punto'));
        stars.append(s);
      }
      stars.setAttribute('aria-label',`${cantidad} de 3 estrellas`);
      // Puntaje: ciencia*1000 + barrancos evitados*50 + batería*5 − violaciones*500, mínimo 0.
      const scoreFinal=Math.max(0,Math.round((Number.isFinite(ciencia)?ciencia:0)*1000+(Number(datos.barrancos_evitados)||0)*50+(Number.isFinite(bateria)?bateria:0)*5-violaciones*500));
      score.textContent='0';clearInterval(timerPuntaje);timerPuntaje=0;
      if(movimientoReducido())score.textContent=scoreFinal.toLocaleString('es-CL');
      else {const inicio=performance.now(),duracion=900;timerPuntaje=setInterval(()=>{const t=Math.min(1,(performance.now()-inicio)/duracion);score.textContent=Math.round(scoreFinal*(1-Math.pow(1-t,3))).toLocaleString('es-CL');if(t>=1){clearInterval(timerPuntaje);timerPuntaje=0;}},24);}
      grid.replaceChildren(
        crearEstadistica('planeta','Cuerpo',datos.planeta??'—'),crearEstadistica('brujula','Modo',datos.modo??'—'),
        crearEstadistica('microscopio','Ciencia',datos.frac_ciencia==null?formato(datos.ciencia,1):`${formato(Number(datos.frac_ciencia)*100,0)} %`),crearEstadistica('probeta','Objetivos muestreados',datos.objetivos_muestreados==null||datos.objetivos_totales==null?'—':`${formato(datos.objetivos_muestreados)} / ${formato(datos.objetivos_totales)}`),
        crearEstadistica('bateria','Batería final',datos.bateria_pct==null?'—':`${formato(datos.bateria_pct)} %`),crearEstadistica('escudo','Violaciones / vetos',datos.violaciones==null&&datos.vetos==null?'—':`${formato(datos.violaciones)} / ${formato(datos.vetos)}`),
        crearEstadistica('montana','Barrancos evitados',formato(datos.barrancos_evitados)),crearEstadistica('replanificar','Replanificaciones',formato(datos.replanificaciones)),
        crearEstadistica('ubicacion','Distancia recorrida',datos.distancia_m==null?'—':`${formato(datos.distancia_m,1)} m`),crearEstadistica('reloj','Paso final',formato(datos.paso))
      );
      const nuevos=Array.isArray(datos.logros_nuevos)?datos.logros_nuevos:[];logros.replaceChildren(...nuevos.map(a=>{const c=h('div','axf-achievement');c.append(simbolo(a?.iconoId||'medalla','axf-ach-icon',true),h('span','axf-ach-name',a?.nombre??'Logro'));return c;}));logrosSection.hidden=!nuevos.length;
      const lista=Array.isArray(momentos)?momentos.slice(0,6):[];moments.replaceChildren(...lista.map(m=>{const b=h('button','axf-moment');b.type='button';b.setAttribute('aria-label',`${m?.titulo||'Momento destacado'}${m?.imagen?' (ampliar imagen)':''}`);const copy=h('span',m?.imagen?'axf-moment-copy':'axf-no-image');copy.append(h('span','axf-moment-step',`PASO ${m?.paso??'—'}`),h('span','axf-moment-title',m?.titulo??'Momento destacado'),h('span','axf-moment-text',m?.texto??'—'));if(m?.imagen){const img=h('img');img.src=m.imagen;img.alt=m.titulo||'Captura de un momento de la misión';b.append(img,copy);b.addEventListener('click',()=>{lightImage.src=m.imagen;lightImage.alt=m.titulo||'Momento destacado ampliado';lightbox.hidden=false;lightClose.focus();});}else b.append(copy);return b;}));momentsSection.hidden=!lista.length;
      const celebrar=cantidad===3&&!movimientoReducido();confeti.hidden=!celebrar;clearInterval(timerConfeti);timerConfeti=0;if(celebrar)iniciarConfeti();
    }
    function iniciarConfeti(){const ctx=confeti.getContext('2d');if(!ctx)return;const rect=root.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,2);confeti.width=Math.max(1,Math.floor(rect.width*dpr));confeti.height=Math.max(1,Math.floor(rect.height*dpr));ctx.scale(dpr,dpr);const piezas=Array.from({length:85},()=>({x:Math.random()*rect.width,y:-Math.random()*rect.height,v:1+Math.random()*2.2,r:2+Math.random()*3,c:['#68d9ca','#ffd166','#83aaff'][Math.floor(Math.random()*3)],a:Math.random()*6}));const t0=performance.now();timerConfeti=setInterval(()=>{if(!vivo||!visible||performance.now()-t0>2600){clearInterval(timerConfeti);timerConfeti=0;ctx.clearRect(0,0,rect.width,rect.height);return;}ctx.clearRect(0,0,rect.width,rect.height);for(const p of piezas){p.y+=p.v;p.x+=Math.sin(p.y/18+p.a)*.7;ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,p.r,p.r*1.7);}},32);}
    function mostrar(resumen,momentos){if(!vivo)return api;visible=true;root.hidden=false;root.scrollTop=0;panel.scrollTop=0;render(resumen,momentos);return api;}
    function ocultar(){if(!visible)return api;visible=false;root.hidden=true;lightbox.hidden=true;clearInterval(timerPuntaje);clearInterval(timerConfeti);timerPuntaje=timerConfeti=0;return api;}
    function dispose(){if(!vivo)return;ocultar();vivo=false;listeners.forEach(([el,ev,fn])=>el.removeEventListener(ev,fn));listeners.length=0;lightbox.remove();root.remove();estilo.remove();if(contenedor.style.position==='relative'&&(!estiloAnterior||estiloAnterior==='static'))contenedor.style.position=estiloAnterior;}
    const api={mostrar,ocultar,get visible(){return visible;},dispose};
    return api;
  }
  return { crearPantallaFinal };
}
