// Casos límite y presupuesto: datos sintéticos explícitos, sin sustituir los mundos reales.
function pruebaFormacionesExtra(THREE, crear, mundo) {
  const exigir=(ok,m)=>{if(!ok)throw Error(m);};
  const creados=[], tipos=['BufferGeometry','RingGeometry','CylinderGeometry','ConeGeometry','BoxGeometry','SphereGeometry','CircleGeometry','IcosahedronGeometry','MeshStandardMaterial','MeshDepthMaterial','MeshDistanceMaterial','DataTexture','InstancedMesh'];
  const vigilado={...THREE};
  for(const tipo of tipos) vigilado[tipo]=class extends THREE[tipo]{constructor(...args){super(...args);const registro={tipo,recurso:this,liberado:0};this.addEventListener('dispose',()=>registro.liberado++);creados.push(registro);}};
  const n=96,grande={...mundo,n,base:[0,0],refugios:[[n-1,n-1]],clases:Array.from({length:n*n},(_,i)=>i%5),elevacion:Array(n*n).fill(0)};
  const escena=new THREE.Scene(),api=crear(vigilado,escena,grande,(x,z)=>Math.sin(x*.3)*.1+Math.cos(z*.2)*.2);
  let total=0;escena.traverse(o=>{if(o.isInstancedMesh)total+=o.count;});exigir(total===3000,'No se ejercitó el límite de 3000');
  api.actualizar(.016,20,{rover:new THREE.Vector3(0,0,0),noche:1});api.dispose();api.dispose();
  exigir(escena.children.length===0,'Quedaron objetos al liberar el mapa grande');
  exigir(creados.every(x=>x.liberado===1),'Recurso creado no liberado exactamente una vez');
  const minusculo={...mundo,n:1,base:[0,0],refugios:[],clases:[0],elevacion:[0]};
  const e=new THREE.Scene(),vacio=crear(THREE,e,minusculo,()=>0);vacio.actualizar(0,NaN,{});vacio.dispose();exigir(e.children.length===0,'Mapa mínimo');
  const io={...mundo,planeta:'Ío',n:8,base:[0,0],refugios:[],clases:Array(64).fill(3),elevacion:Array(64).fill(0)};
  const s=new THREE.Scene(),f=crear(THREE,s,io,()=>0);const lava=s.getObjectByName('ARES formación · fisura naranja de lava enfriada');
  const vapor=s.getObjectByName('ARES formación · fumarola de azufre');exigir(lava&&vapor,'Faltan lava y fumarolas');
  f.actualizar(0,0,{noche:0,viento:0});const a=lava.material.emissiveIntensity,opacidad=vapor.material.opacity;
  f.actualizar(.016,1,{noche:0,viento:0});const b=lava.material.emissiveIntensity;
  exigir(Math.abs(a-b)>.02&&Math.max(a,b)<.4,'No hay pulso tenue');
  f.actualizar(.016,0,{noche:1,viento:1,tormenta:true});exigir(lava.material.emissiveIntensity>a&&vapor.material.opacity<opacidad,'Noche/viento/tormenta no afectan');f.dispose();
  return {instanciasLimite:total,recursosCreadosYLiberados:creados.length,mapaMinimo:true,lava:{a,b},opacidad};
}
