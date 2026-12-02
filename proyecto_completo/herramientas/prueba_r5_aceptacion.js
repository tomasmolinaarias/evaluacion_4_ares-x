// Aceptación R5: geometría exterior, reflejos reales A/B y aurora sin borde de corte.
function pruebaR5(THREE,renderer,escena,camara,mundo,entorno,ctx,t) {
  const checks={},detalles={},n=mundo.n;
  const h=escena.getObjectByName('ARES horizonte'),p=h.geometry.attributes.position;
  const radio=h.userData.radioCurvatura;
  checks.radioSegunCuerpo=Number.isFinite(radio)&&radio>n;
  let errorBorde=0,errorEsfera=0,exteriores=0,curvos=0;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),d=Math.max(Math.abs(x),Math.abs(z))-n/2;
    if(Math.abs(d)<1e-5)errorBorde=Math.max(errorBorde,Math.abs(p.getY(i)-entorno.alturaCont(x,z)));
    if(d>n){exteriores++;if(p.getY(i)<(mundo.modo==='sonda'?.35:0)-.1)curvos++;
      const esfera=Math.sqrt(Math.max(0,radio*radio-x*x-z*z))-radio+(mundo.modo==='sonda'?.35:0);
      errorEsfera=Math.max(errorEsfera,Math.abs(p.getY(i)-esfera));}
  }
  checks.bordeContinuo=errorBorde<1e-5;checks.faldaCurva=exteriores>0&&curvos===exteriores&&errorEsfera<.001;
  detalles.curvatura={radio,errorBorde,errorEsfera,exteriores,curvos};
  const halo=escena.getObjectByName('ARES halo atmosférico');
  const vacio=escena.getObjectByName('ARES cielo').material.uniforms.vacio.value===1;
  checks.haloSegunAtmosfera=vacio?!halo:!!halo?.material.isShaderMaterial;
  const relieve=escena.getObjectByName('ARES relieve lejano');
  checks.relievePropio=!!relieve&&relieve.userData.cuerpo===mundo.planeta;
  if(relieve){let dentro=0;const a=relieve.geometry.attributes.position;
    for(let i=0;i<a.count;i++)if(Math.max(Math.abs(a.getX(i)),Math.abs(a.getZ(i)))<=n/2)dentro++;
    checks.relieveFuera=dentro===0;detalles.relieve={vertices:a.count,tipo:relieve.userData.tipo};}
  const w=renderer.domElement.width,alto=renderer.domElement.height,gl=renderer.getContext();
  const leer=()=>{renderer.render(escena,camara);const a=new Uint8Array(w*alto*4);gl.readPixels(0,0,w,alto,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
  const diff=(a,b)=>{let pixeles=0;for(let i=0;i<a.length;i+=4)if(Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])))>3)pixeles++;return pixeles;};
  const efecto=o=>{if(!o)return 0;const a=leer(),v=o.visible;o.visible=false;const d=diff(a,leer());o.visible=v;return d;};
  detalles.relievePixeles=efecto(relieve);
  checks.relieveVisible=detalles.relievePixeles>40;
  if(mundo.planeta==='Marte') {
    const o=relieve?.userData.olympus;checks.escudoAnchoBajo=!!o&&o.alto/o.diametro<.2;
    if(o){const a=leer();relieve.geometry.setDrawRange(0,o.inicio);detalles.olympusPixeles=diff(a,leer());relieve.geometry.setDrawRange(0,Infinity);
      checks.olympusVisible=detalles.olympusPixeles>25;}
  }
  if(halo&&new URLSearchParams(location.search).get('cam')==='lejos') {
    detalles.haloPixeles=efecto(halo);checks.haloVisible=detalles.haloPixeles>100;
  }
  if(['Titán','Tierra'].includes(mundo.planeta)) {
    const lagos=escena.getObjectsByProperty('name','ARES lago');checks.lagosConEntorno=lagos.length>0&&lagos.every(o=>o.material.envMap?.isTexture);
    const a=leer();for(const o of lagos)o.material.envMapIntensity=0;
    detalles.reflejoPixeles=diff(a,leer());for(const o of lagos)o.material.envMapIntensity=1;
    checks.reflejoRenderizado=detalles.reflejoPixeles>25;
    const antes=leer();for(const o of lagos)o.visible=false;const sinLagos=leer();for(const o of lagos)o.visible=true;
    entorno.actualizar(0,t+3,ctx);const despues=leer();let ondas=0;
    for(let i=0;i<antes.length;i+=4){const cambio=(a,b)=>Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])));
      if(cambio(antes,sinLagos)>3&&cambio(antes,despues)>3)ondas++;}
    detalles.ondasPixeles=ondas;checks.ondasAnimadas=ondas>25;entorno.actualizar(0,t,ctx);
  }
  if(['Europa','Encélado'].includes(mundo.planeta)) {
    const m=escena.getObjectByName('ARES superficie').material;
    checks.hieloSecoConCapa=m.isMeshPhysicalMaterial&&m.clearcoat>0&&m.clearcoatRoughness>.2&&m.roughness>=.8&&m.metalness===0;
    const a=leer(),v=m.clearcoat;m.clearcoat=0;detalles.clearcoatPixeles=diff(a,leer());m.clearcoat=v;
    checks.clearcoatVisible=detalles.clearcoatPixeles>25;
  }
  if(mundo.modo==='sonda') {
    checks.nubesCurvas=escena.getObjectsByProperty('name','ARES capa de nubes').every(o=>o.material.vertexShader.includes('axCurvatura'));
    const aurora=escena.getObjectByName('ARES aurora');
    checks.auroraBaseDifusa=!!aurora?.material.fragmentShader.includes('desvanecerBase');
    detalles.auroraPixeles=efecto(aurora);checks.auroraVisible=detalles.auroraPixeles>1500;
    if(aurora){
      const s=new THREE.Scene(),g=new THREE.PlaneGeometry(2,2),m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
        uniforms:aurora.material.uniforms,fragmentShader:aurora.material.fragmentShader,
        vertexShader:'varying vec2 uvAx;void main(){uvAx=uv;gl_Position=vec4(position.xy,0.,1.);}'});
      s.add(new THREE.Mesh(g,m));const rt=new THREE.WebGLRenderTarget(256,256),anterior=renderer.getRenderTarget();
      const color=renderer.getClearColor(new THREE.Color()),alfa=renderer.getClearAlpha(),a=new Uint8Array(256*256*4);
      renderer.setRenderTarget(rt);renderer.setClearColor(0,0);renderer.render(s,new THREE.Camera());renderer.readRenderTargetPixels(rt,0,0,256,256,a);
      renderer.setRenderTarget(anterior);renderer.setClearColor(color,alfa);rt.dispose();g.dispose();m.dispose();
      let corte=0,suaves=0,maxGradiente=0;const medias=[];
      for(let y=0;y<256;y++){let suma=0;for(let x=0;x<256;x++){const alfa=a[(y*256+x)*4+3];suma+=alfa;if(y<4&&alfa>0)corte++;if(alfa>1&&alfa<100)suaves++;}medias.push(suma/256);}
      for(let y=1;y<100;y++)maxGradiente=Math.max(maxGradiente,Math.abs(medias[y]-medias[y-1]));
      detalles.baseAurora={corte,suaves,maxGradiente};checks.auroraSinCorte=corte===0&&suaves>1000&&maxGradiente<4;
    }
  }
  leer();checks.shadersCompilados=!renderer.info.programs.some(p=>p.diagnostics?.runnable===false);
  detalles.render={...renderer.info.render};
  return {ok:Object.values(checks).every(Boolean),checks,detalles};
}
