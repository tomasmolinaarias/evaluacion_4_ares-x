// Aceptación R7: geometría/contrato y diferencias de píxeles reales, no capturas simuladas.
function pruebaR7(THREE, renderer, escena, camara, mundo, entorno, ctx, t) {
  const checks = {}, datos = {}, get = n => escena.getObjectByName('ARES ' + n);
  const sombrasAutomaticas=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
  const render = () => renderer.render(escena, camara);
  const imagen = () => { render(); const gl=renderer.getContext(), a=new Uint8Array(renderer.domElement.width*renderer.domElement.height*4); gl.readPixels(0,0,renderer.domElement.width,renderer.domElement.height,gl.RGBA,gl.UNSIGNED_BYTE,a); return a; };
  const diferencia = (a,b) => { let n=0; for(let i=0;i<a.length;i+=4) if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>4)n++; return n; };
  const visible = o => { if(!o)return 0; const a=imagen(); o.visible=false; const b=imagen(); o.visible=true; return diferencia(a,b); };
  const actualizar = (tiempo, contexto=ctx) => { entorno.actualizar(.016,tiempo,contexto); render(); };
  const sol=get('disco solar'), luz=get('sol'), estrellas=get('estrellas'), via=get('Vía Láctea');
  const ua={Mercurio:.39,Marte:1.52,Europa:5.2,'Ío':5.2,'Ganímedes':5.2,Calisto:5.2,'Encélado':9.6,'Titán':9.6,'Tritón':30,'Plutón':39,Luna:1};
  const radioEsperado=sol.position.length()*Math.tan(.53*Math.PI/360)/(ua[mundo.planeta]||1);
  datos.radioSol=sol.geometry.parameters.radius; datos.ua=sol.userData.distanciaUA;
  checks.solReal=Math.abs(datos.radioSol-radioEsperado)<1e-6;
  datos.luzSolar=luz.intensity;
  if(['Mercurio','Plutón'].includes(mundo.planeta)){
    datos.solPixeles=visible(get('Sol puntual')||sol);checks.solRenderizado=datos.solPixeles>0;
    const a=imagen(),p=sol.position.clone().project(camara),f=get('cielo').material.uniforms.axProyeccion.value;
    const w=renderer.domElement.width,h=renderer.domElement.height,x0=Math.round((p.x*f+1)*w/2),y0=Math.round((p.y*f+1)*h/2);
    let pico=0;for(let y=y0-3;y<=y0+3;y++)for(let x=x0-3;x<=x0+3;x++)if(x>=0&&x<w&&y>=0&&y<h)pico=Math.max(pico,a[(y*w+x)*4]);
    datos.picoSolar=pico;checks.solBrillante=pico>220;
  }
  checks.eclipseContrato=typeof entorno.eclipse==='function' && Number.isFinite(entorno.eclipse()) && entorno.eclipse()>=0 && entorno.eclipse()<=1;
  checks.viaExiste=!!via;
  if(via && ctx.noche>.5) {
    datos.viaPixeles=visible(via); checks.viaVisible=datos.viaPixeles>100;
    const q=estrellas.quaternion.clone(); actualizar(t+50); checks.rotacionPolar=q.angleTo(estrellas.quaternion)>.001; actualizar(t);
  }
  const madres={Europa:'Júpiter','Ío':'Júpiter','Ganímedes':'Júpiter',Calisto:'Júpiter','Encélado':'Saturno','Titán':'Saturno','Tritón':'Neptuno',Luna:'Tierra'};
  if(madres[mundo.planeta]) {
    const madre=get(madres[mundo.planeta]), u=madre?.children[0]?.material.uniforms;
    checks.madreUnica=escena.getObjectsByProperty('name','ARES '+madres[mundo.planeta]).length===1;
    checks.texturaMadre=location.search.includes('sinTextura')?u?.conMapa?.value===0:!!u?.mapa?.value?.isCanvasTexture;
    checks.faseSolar=!!u?.solDir && u.solDir.value.distanceTo(luz.position.clone().normalize())<1e-6;
    datos.madrePixeles=visible(madre); checks.madreVisible=datos.madrePixeles>100;
    if(u?.solDir) { const a=imagen(), dir=u.solDir.value.clone();u.solDir.value.negate();datos.fasePixeles=diferencia(a,imagen());u.solDir.value.copy(dir);checks.faseRenderizada=datos.fasePixeles>50; }
    if(['Saturno'].includes(madres[mundo.planeta])) {datos.anillosPixeles=visible(madre.children[1]);checks.anillos=datos.anillosPixeles>50;}
    if(['Júpiter','Saturno'].includes(madres[mundo.planeta])) {
      const dia={...ctx,noche:0,fase_dia:.12}; actualizar(12,dia); const normal=luz.intensity;
      actualizar(100,dia); datos.eclipse=entorno.eclipse?.(); datos.luzRelativa=luz.intensity/normal;
      checks.eclipseLuz=datos.eclipse>.99 && Math.abs(datos.luzRelativa-.15)<1e-6 && sol.material.opacity===0;
      const p=madre.position.clone().project(camara), s=sol.position.clone().project(camara), pro=get('cielo').material.uniforms.axProyeccion.value;
      checks.eclipseAlineado=Math.hypot(p.x-s.x*pro,p.y-s.y*pro)<.01;
      checks.eclipseBorde=madre.children[0].material.uniforms.eclipse.value>.99;
      if(location.search.includes('t=100')){const a=imagen();u.eclipse.value=0;datos.bordePixeles=diferencia(a,imagen());u.eclipse.value=1;checks.eclipseBordeVisible=datos.bordePixeles>10;}
      let min=1,max=0;for(let i=-10;i<=240;i++){entorno.actualizar(0,i,dia);min=Math.min(min,entorno.eclipse());max=Math.max(max,entorno.eclipse());}
      checks.eclipseRango=min===0&&max===1;
      entorno.actualizar(0,100+({Saturno:116,'Júpiter':108}[madres[mundo.planeta]]),dia);checks.eclipsePeriodico=entorno.eclipse()===1;
      actualizar(t);
    }
  }
  if(mundo.planeta==='Marte') {
    const f=get('Fobos'),d=get('Deimos');checks.lunasMarte=!!f&&!!d;
    if(f&&d){ const a=f.position.clone(),b=d.position.clone();actualizar(t+1);datos.velocidadFobos=a.distanceTo(f.position);datos.velocidadDeimos=b.distanceTo(d.position);checks.fobosRapido=datos.velocidadFobos>datos.velocidadDeimos*3;checks.fobosOesteEste=f.position.x>a.x;actualizar(t);datos.fobosPixeles=visible(f);datos.deimosPixeles=visible(d);checks.fobosVisible=datos.fobosPixeles>2;checks.deimosVisible=datos.deimosPixeles>0; }
  }
  if(['Europa','Encélado','Tritón'].includes(mundo.planeta)) {
    const glints=get('destellos de escarcha'),vapor=get('vapor de grietas');checks.hieloEfectos=!!glints&&!!vapor;
    if(glints&&vapor){datos.destellosPixeles=visible(glints);datos.vaporPixeles=visible(vapor);
      const solar=ctx.noche<.5 && !(entorno.eclipse?.()>.5);
      checks.destellosVisibles=solar?datos.destellosPixeles>2:datos.destellosPixeles===0;checks.vaporVisible=datos.vaporPixeles>10;
      if(solar){const pos=camara.position.clone(),q=camara.quaternion.clone();
        const aporte=()=>{const a=imagen();glints.visible=false;const b=imagen();glints.visible=true;let suma=0;for(let i=0;i<a.length;i+=4)suma+=Math.max(0,a[i]-b[i])+Math.max(0,a[i+1]-b[i+1])+Math.max(0,a[i+2]-b[i+2]);return suma;};
        const a=aporte();camara.position.x+=.7;camara.lookAt(0,0,0);const b=aporte();datos.brilloCamara=[a,b];checks.destellosCamara=Math.abs(a-b)>10;
        camara.position.copy(pos);camara.quaternion.copy(q);}}
  }
  let extras=0;escena.traverse(o=>{if(o.isPoints&&['ARES destellos de escarcha','ARES vapor de grietas','ARES Sol puntual'].includes(o.name))extras+=o.geometry.attributes.position.count;});
  datos.particulasExtra=extras;checks.presupuesto=extras<5000;
  renderer.shadowMap.autoUpdate=sombrasAutomaticas;actualizar(t);return {ok:Object.values(checks).every(Boolean),checks,datos};
}
