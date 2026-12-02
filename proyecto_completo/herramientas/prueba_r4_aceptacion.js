// Aceptación R4: render A/B de los efectos, ciclo, forma y presupuesto de partículas.
function pruebaR4(THREE,renderer,escena,camara,mundo,entorno,ctx,t) {
  const checks={},detalles={},sol=escena.getObjectByName('ARES sol'),cielo=escena.getObjectByName('ARES cielo');
  const w=renderer.domElement.width,h=renderer.domElement.height,gl=renderer.getContext();
  const leer=()=>{renderer.render(escena,camara);const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
  const diferencia=(a,b)=>{let pixeles=0,suma=0;for(let i=0;i<a.length;i+=4){const d=Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])));pixeles+=d>3;suma+=d;}return {pixeles,media:suma/(w*h)};};
  const efecto=nombre=>{const o=escena.getObjectByName(nombre);if(!o)return {pixeles:0,media:0};const a=leer();o.visible=false;const d=diferencia(a,leer());o.visible=true;return d;};
  const muestra=fase=>{entorno.actualizar(0,t,{...ctx,noche:0,fase_dia:fase});return {pos:sol.position.clone().normalize().toArray(),color:sol.color.getHexString(),intensidad:sol.intensity};};
  const amanecer=muestra(.02),medio=muestra(.33),ocaso=muestra(.64);
  detalles.sol={amanecer,medio,ocaso};
  checks.solEnArco=amanecer.pos[0]*ocaso.pos[0]<0&&medio.pos[1]>.8&&amanecer.pos[1]<.2&&ocaso.pos[1]<.2;
  checks.sombrasLargas=ocaso.pos[1]<medio.pos[1]*.3&&sol.castShadow===(mundo.modo!=='sonda');
  checks.luzCalida=amanecer.color!==medio.color&&ocaso.color!==medio.color;
  entorno.actualizar(0,t,{...ctx,fase_dia:null,noche:.4});const e1=escena.getObjectByName('ARES estrellas').material.opacity;
  entorno.actualizar(0,t,{...ctx,fase_dia:null,noche:.6});const e2=escena.getObjectByName('ARES estrellas').material.opacity;
  checks.fallbackNoche=Number.isFinite(sol.intensity)&&Number.isFinite(cielo.material.uniforms.oscuridad.value);
  checks.estrellasGraduales=['Europa','Plutón','Tritón'].includes(mundo.planeta)?e1>.9&&e2>.9:e2>e1&&e1>0;
  entorno.actualizar(0,t,ctx);
  if(mundo.planeta==='Marte') {
    const u=cielo.material.uniforms;detalles.crepusculo=u.crepusculo?.value??0;
    checks.haloMarcianoAzul=u.marte?.value===1&&u.solDir?.value?.isVector3===true;
    const a=leer();if(u.crepusculo){const v=u.crepusculo.value;u.crepusculo.value=0;detalles.cielo=diferencia(a,leer());u.crepusculo.value=v;}
    checks.cieloSegunFase=ctx.fase_dia>.1&&ctx.fase_dia<.5?detalles.crepusculo<.05:(detalles.cielo?.pixeles||0)>1000;
    const imagenCielo=leer();let azules=0,sumaX=0;
    for(let y=Math.floor(h*.6);y<h-45;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(imagenCielo[i+2]>imagenCielo[i]*1.06&&imagenCielo[i+2]>imagenCielo[i+1]*1.03&&imagenCielo[i+2]>50){azules++;sumaX+=x;}}
    detalles.haloAzul={pixeles:azules,centroX:azules?sumaX/azules:null};
    checks.azulLocalEnImagen=ctx.fase_dia>.1&&ctx.fase_dia<.5?azules<500:azules>1000&&(ctx.fase_dia<.1?sumaX/azules<w/2:sumaX/azules>w/2);
  }
  if(['Júpiter','Saturno'].includes(mundo.planeta)) {
    const aurora=escena.getObjectByName('ARES aurora');detalles.aurora=efecto('ARES aurora');
    checks.auroraShader=!!aurora?.material.isShaderMaterial&&aurora.material.blending===THREE.AdditiveBlending;
    checks.auroraRenderizada=detalles.aurora.pixeles>1500;
    const imagenAurora=leer();let verde=0,violeta=0;
    for(let y=Math.floor(h*.5);y<h-45;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,r=imagenAurora[i],g=imagenAurora[i+1],b=imagenAurora[i+2];verde+=g>r*1.2&&g>b*1.05&&g>50;violeta+=b>g*1.12&&r>g*1.08&&b>50;}
    detalles.coloresAurora={verde,violeta};checks.auroraVerdeVioleta=verde>500&&violeta>500;
    if(aurora){const a=leer();entorno.actualizar(0,t+5,ctx);detalles.auroraAnimada=diferencia(a,leer());checks.auroraOndula=detalles.auroraAnimada.pixeles>500;
      entorno.actualizar(0,t,{...ctx,noche:0,fase_dia:null});const dia=aurora.material.uniforms.fuerza.value;entorno.actualizar(0,t,{...ctx,noche:1,fase_dia:null});checks.auroraTenueDeDia=dia>0&&dia<aurora.material.uniforms.fuerza.value;}
  }
  if(mundo.planeta==='Venus') {
    entorno.actualizar(0,18.5,ctx);const antes=leer();entorno.actualizar(0,19,ctx);detalles.relampago=diferencia(antes,leer());
    checks.relampagoLejano=detalles.relampago.pixeles>100;
    entorno.actualizar(0,t,ctx);
  }
  const lluvia=mundo.planeta==='Titán',nieve=['Plutón','Tritón'].includes(mundo.planeta);
  if(lluvia||nieve){
    const nombre=lluvia?'ARES lluvia de metano':mundo.planeta==='Plutón'?'ARES nieve de nitrógeno':'ARES escarcha';
    const o=escena.getObjectByName(nombre);entorno.actualizar(0,12,ctx);detalles.precipitacion=efecto(nombre);
    checks.precipitacionRenderizada=detalles.precipitacion.pixeles>(lluvia?300:100);
    checks.presupuesto=!!o&&o.geometry.attributes.position.count<5000;
    checks.formaSuave=!!o?.material.isShaderMaterial&&o.material.fragmentShader.includes('smoothstep');
    if(o){
      // Un copo/gota aislado en un framebuffer transparente: bordes vacíos y alpha suave reales.
      const g=o.geometry,m=o.material,p=g.attributes.position,aislada=new THREE.Scene(),cam=new THREE.PerspectiveCamera(50,1,.1,20);
      cam.position.set(p.getX(0),p.getY(0),p.getZ(0)+5);cam.lookAt(p.getX(0),p.getY(0),p.getZ(0));
      const target=new THREE.WebGLRenderTarget(128,128),anterior=renderer.getRenderTarget(),clear=renderer.getClearColor(new THREE.Color()),alfaClear=renderer.getClearAlpha();
      const tam=m.uniforms.tam.value,fuerza=m.uniforms.fuerza.value,pixels=new Uint8Array(128*128*4),rango={...g.drawRange};
      g.setDrawRange(0,1);m.uniforms.tam.value=.30;m.uniforms.fuerza.value=1;
      aislada.add(new THREE.Points(g,m));renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.render(aislada,cam);renderer.readRenderTargetPixels(target,0,0,128,128,pixels);
      renderer.setRenderTarget(anterior);renderer.setClearColor(clear,alfaClear);g.setDrawRange(rango.start,rango.count);m.uniforms.tam.value=tam;m.uniforms.fuerza.value=fuerza;target.dispose();aislada.clear();
      let marco=0,suaves=0,cubiertos=0,x0=128,x1=-1,y0=128,y1=-1;
      for(let y=0;y<128;y++)for(let x=0;x<128;x++){const a=pixels[(y*128+x)*4+3];if(a>2){cubiertos++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(x<4||x>123||y<4||y>123)marco++;}if(a>5&&a<200)suaves++;}
      detalles.alpha={marco,suaves,cubiertos,ancho:x1-x0+1,alto:y1-y0+1};
      checks.sinCuadrados=marco===0&&suaves>20&&cubiertos>30;
      checks.gotasAlargadasOCoposRedondos=lluvia?(y1-y0)>(x1-x0)*2.5:Math.abs((y1-y0)-(x1-x0))<=2;
      const a=o.geometry.attributes.position.array.slice();entorno.actualizar(0,12.1,ctx);const b=o.geometry.attributes.position.array;let suma=0,k=0;
      for(let i=1;i<a.length;i+=3)if(a[i]-b[i]>0&&a[i]-b[i]<1){suma+=(a[i]-b[i])/.1;k++;}
      detalles.velocidadCaida=suma/k;checks.caidaLenta=k>100&&suma/k<(lluvia?1:.2);
      const alfa=o.material.uniforms.fuerza.value;entorno.actualizar(0,55,ctx);checks.intermitente=alfa>.05&&o.material.uniforms.fuerza.value===0;
      if(lluvia){entorno.actualizar(0,12,ctx);detalles.salpicaduras=efecto('ARES salpicaduras');checks.salpicadurasEnLagos=detalles.salpicaduras.pixeles>15;checks.neblinaNaranja=escena.fog.density>.02&&escena.fog.color.r>escena.fog.color.b;}
    }
  }
  const inicio=performance.now();let finitos=true,maxSalto=0,anterior=null;
  for(let i=0;i<=120;i++){entorno.actualizar(0,t,{...ctx,noche:0,fase_dia:i/120});const p=sol.position.clone().normalize();finitos&&=Number.isFinite(sol.intensity)&&Number.isFinite(p.y);if(anterior)maxSalto=Math.max(maxSalto,p.distanceTo(anterior));anterior=p;}
  detalles.ciclo={msPorActualizacion:(performance.now()-inicio)/121,maxSalto};checks.cicloContinuo=finitos&&maxSalto<.18;
  entorno.actualizar(0,t,ctx);leer();
  checks.shadersCompilados=!renderer.info.programs.some(p=>p.diagnostics?.runnable===false);
  detalles.render={...renderer.info.render};detalles.gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL||gl.RENDERER);
  return {ok:Object.values(checks).every(Boolean),checks,detalles};
}
