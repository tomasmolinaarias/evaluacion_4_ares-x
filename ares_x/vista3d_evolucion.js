// ARES-X · visualización de la población y convergencia genética en 3D.
function __modEvolucion(THREE) {
  function crearEvolucion(THREE, escena, { n, alturaCont, contenedor } = {}) {
    n=Math.max(1,Math.floor(n||1)); const mitad=n/2, root=new THREE.Group();
    root.name='ARES-X evolución genética'; root.renderOrder=3; escena.add(root);
    const recursosGeo=new Set(), recursosMat=new Set(); let datos={generaciones:[],seleccionada:0}, indice=0, tGeneracion=0, reproduciendo=false, vivo=true, etiqueta=null, resplandor=0;
    if(contenedor && typeof document!=='undefined') {
      etiqueta=document.createElement('div'); etiqueta.style.cssText='font:600 12px/1.3 system-ui,sans-serif;color:#fff;background:#111c2add;border:1px solid #597188;border-radius:7px;padding:6px 9px;display:none'; contenedor.appendChild(etiqueta);
    }
    const clamp=x=>Math.max(0,Math.min(1,Number(x)||0));
    function liberar() {
      for(const o of [...root.children]) { root.remove(o); o.geometry?.dispose(); o.material?.dispose(); }
      recursosGeo.clear(); recursosMat.clear();
    }
    function coordenada(p) { const r=Number(p?.[0])||0,c=Number(p?.[1])||0,x=c+.5-mitad,z=r+.5-mitad; return new THREE.Vector3(x,(Number(alturaCont?.(x,z))||0)+.25,z); }
    function rutaPuntos(candidato, interpolado) {
      const base=Array.isArray(candidato?.puntos)?candidato.puntos:[];
      if(!interpolado || !base.length)return base.map(coordenada);
      const otro=Array.isArray(interpolado.puntos)?interpolado.puntos:[];
      const cantidad=Math.max(base.length,otro.length,2), puntos=[];
      for(let i=0;i<cantidad;i++) {
        const u=i/(cantidad-1), a=base[Math.min(base.length-1,Math.round(u*(base.length-1)))], b=otro[Math.min(otro.length-1,Math.round(u*(otro.length-1)))];
        if(!a||!b){puntos.push(coordenada(a||b));continue;}
        const va=coordenada(a),vb=coordenada(b); puntos.push(va.lerp(vb,tGeneracion));
      }
      return puntos;
    }
    function etiquetaGen(gen, ganadora=false) {
      if(!etiqueta)return;
      const g=datos.generaciones[gen]; etiqueta.textContent=`Generación ${g?.generacion??gen} · mejor fitness ${Number(g?.mejor||0).toFixed(2)}`;
      etiqueta.style.display='block'; etiqueta.style.borderColor=ganadora?'#f8ca63':'#597188';
    }
    function dibujar(gen, morphGen=null, final=false) {
      liberar(); const actual=datos.generaciones[gen]; if(!actual)return;
      const siguiente=morphGen==null?null:datos.generaciones[morphGen];
      const otros=siguiente?.candidatos||[], candidatos=actual.candidatos||[];
      candidatos.forEach((c,i)=>{
        const next=otros[i]||null, pts=rutaPuntos(c,next); if(pts.length<2)return;
        const curva=new THREE.CatmullRomCurve3(pts,false,'centripetal');
        const op=final?(i===0?.98:.11):Math.max(.23,1-clamp((Number(c.rango)||i)/(Math.max(1,candidatos.length-1)))*.68);
        let geo,mat,m;
        if(c.factible===false) {
          geo=new THREE.BufferGeometry().setFromPoints(curva.getPoints(Math.max(36,pts.length*16)));
          mat=new THREE.LineDashedMaterial({color:0xff514d,transparent:true,opacity:Math.max(.4,op),dashSize:.14,gapSize:.1,depthWrite:false});
          m=new THREE.Line(geo,mat); m.computeLineDistances();
        } else {
          geo=new THREE.TubeGeometry(curva,Math.max(18,pts.length*10),i===0?.045:.018,6,false);
          mat=new THREE.MeshBasicMaterial({color:i===0?0xffcf63:0x42d9f2,transparent:true,opacity:op,depthWrite:false}); m=new THREE.Mesh(geo,mat);
        }
        m.name=i===0?'Ruta ganadora':`Candidato ${i+1}`; m.renderOrder=4; root.add(m);
        recursosGeo.add(geo); recursosMat.add(mat);
      });
      etiquetaGen(gen,final);
    }
    function cargar(nuevos={}) { detener(); liberar(); datos={generaciones:Array.isArray(nuevos.generaciones)?nuevos.generaciones:[],seleccionada:Math.max(0,Math.floor(Number(nuevos.seleccionada)||0))}; indice=Math.min(datos.seleccionada,Math.max(0,datos.generaciones.length-1)); tGeneracion=0; if(datos.generaciones.length)dibujar(indice,null,true); else if(etiqueta)etiqueta.style.display='none'; }
    function reproducir() {
      if(!vivo||!datos.generaciones.length)return;
      detener(); indice=0; tGeneracion=0; reproduciendo=true; resplandor=0;
      if(indice>=datos.seleccionada){reproduciendo=false;dibujar(datos.seleccionada,null,true);return;}
      dibujar(0,1,false);
    }
    function detener() { reproduciendo=false; tGeneracion=0; }
    function irA(generacion) { detener(); indice=Math.max(0,Math.min(datos.generaciones.length-1,Math.floor(Number(generacion)||0))); dibujar(indice,null,indice===datos.seleccionada); }
    function animar(dt=0) {
      if(!vivo)return;
      if(reproduciendo) {
        tGeneracion+=Math.max(0,dt)/.35;
        if(tGeneracion>=1) { indice++; tGeneracion-=1; if(indice>=datos.seleccionada){indice=datos.seleccionada;reproduciendo=false;tGeneracion=0;resplandor=1;dibujar(indice,null,true);} else dibujar(indice,indice+1,false); }
        else dibujar(indice,indice+1,false);
      } else if(resplandor>0) {
        resplandor=Math.max(0,resplandor-Math.max(0,dt)*1.7);
        for(const m of root.children)if(m.name==='Ruta ganadora')m.material.opacity=.76+.22*(.5+.5*Math.sin((1-resplandor)*18));
      }
    }
    function mostrar(bool) { root.visible=!!bool; if(etiqueta && !bool)etiqueta.style.display='none'; }
    function dispose() { if(!vivo)return; vivo=false; detener(); liberar(); escena.remove(root); etiqueta?.remove(); }
    const api={cargar,reproducir,detener,irA,animar,mostrar,dispose};
    Object.defineProperty(api,'activo',{enumerable:true,get:()=>reproduciendo});
    return api;
  }
  return { crearEvolucion };
}
