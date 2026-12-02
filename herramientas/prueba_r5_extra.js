// Pruebas extendidas R5: 18 apariencias, n=60, radios y recursos GPU tras ciclos reales.
function pruebaR5Extra(THREE,renderer,camara,crearEntorno,verificar,mundo,apariencias) {
  const checks={},cuerpos=[],radios={},memorias=[];
  const registrar=()=>({...renderer.info.memory});
  const antes=registrar();
  for(const [nombre,ap] of Object.entries(apariencias)) {
    const gigante=['Júpiter','Saturno','Urano','Neptuno'].includes(nombre),n=8;
    const datos={...mundo,n,base:[4,4],refugios:[],modo:gigante?'sonda':'rover',planeta:nombre,
      clases:Array(n*n).fill(0),elevacion:Array(n*n).fill(0),apariencia:ap,
      paleta:{terreno:Object.values(ap.terreno),cielo:ap.cielo,noche:ap.noche}};
    const escena=new THREE.Scene(),e=crearEntorno(THREE,escena,datos);
    const h=escena.getObjectByName('ARES horizonte');radios[nombre]=h.userData.radioCurvatura/n;
    e.actualizar(.016,12,{noche:0,fase_dia:.33,polvo:0});renderer.render(escena,camara);
    let finitos=true,fuera=true;const p=escena.getObjectByName('ARES relieve lejano').geometry.attributes.position;
    for(let i=0;i<p.count;i++){finitos&&=Number.isFinite(p.getY(i));fuera&&=Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i)))>n/2;}
    const vacio=escena.getObjectByName('ARES cielo').material.uniforms.vacio.value===1;
    const halo=!!escena.getObjectByName('ARES halo atmosférico');
    cuerpos.push({nombre,finitos,fuera,haloCorrecto:halo!==vacio});
    e.dispose();renderer.render(new THREE.Scene(),camara);
  }
  checks.apariencias=cuerpos.length===Object.keys(apariencias).length&&cuerpos.every(c=>c.finitos&&c.fuera&&c.haloCorrecto);
  checks.radiosOrdenados=radios['Encélado']<radios.Ceres&&radios.Ceres<radios.Marte&&radios.Marte<radios.Tierra&&radios.Tierra<radios['Júpiter'];
  const n=60,datos60={...mundo,n,base:[30,30],refugios:[],clases:Array.from({length:n*n},(_,i)=>i%17===0?4:i%5),elevacion:Array.from({length:n*n},(_,i)=>Math.sin(i*.13)*4)};
  const escena60=new THREE.Scene(),e60=crearEntorno(THREE,escena60,datos60),qa60=verificar(e60,escena60,datos60,240);
  checks.malla60=qa60.maxError<1e-5&&qa60.vertices<250000;e60.dispose();
  // Calentar PMREM y sombras antes de medir: sus auxiliares internos son cachés del renderer.
  const ap=apariencias.Tierra,datos={...mundo,n:8,modo:'rover',planeta:'Tierra',base:[4,4],refugios:[],clases:Array(64).fill(0),elevacion:Array(64).fill(0),apariencia:ap,paleta:{terreno:Object.values(ap.terreno),cielo:ap.cielo,noche:ap.noche}};
  for(let i=0;i<4;i++){
    const escena=new THREE.Scene(),e=crearEntorno(THREE,escena,datos);
    renderer.render(escena,camara);e.actualizar(.016,14,{noche:1,fase_dia:.85});renderer.render(escena,camara);
    e.dispose();e.dispose();e.actualizar(.016,30,{});renderer.render(new THREE.Scene(),camara);memorias.push(registrar());
  }
  checks.gpuSinCrecimiento=memorias.every(m=>m.geometries===memorias[0].geometries&&m.textures===memorias[0].textures);
  checks.shaders=!renderer.info.programs.some(p=>p.diagnostics?.runnable===false);
  return {ok:Object.values(checks).every(Boolean),checks,cuerpos,radios,qa60,antes,memorias};
}
