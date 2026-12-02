// ARES-X · mapa visual de incertidumbre de la creencia del rover.
function __modIncertidumbre(THREE) {
  function crearIncertidumbre(THREE, escena, { n, alturaCont, contenedor } = {}) {
    n = Math.max(1, Math.floor(n || 1));
    const mitad = n / 2, grupo = new THREE.Group();
    grupo.name = 'ARES-X mapa de incertidumbre'; grupo.renderOrder = 2; escena.add(grupo);
    const geometria = new THREE.BufferGeometry(), posiciones = [], colores = [];
    const estados = new Float32Array(n * n * 3), origen = new Float32Array(n * n * 3), destino = new Float32Array(n * n * 3);
    const indices = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x0 = c - mitad, x1 = c + 1 - mitad, z0 = r - mitad, z1 = r + 1 - mitad;
      const base = posiciones.length / 3;
      for (const [x,z] of [[x0,z0],[x1,z0],[x1,z1],[x0,z1]]) {
        posiciones.push(x, (Number(alturaCont?.(x,z)) || 0) + 0.032, z);
        colores.push(0,0,0);
      }
      indices.push(base,base+2,base+1,base,base+3,base+2);
    }
    geometria.setAttribute('position', new THREE.Float32BufferAttribute(posiciones,3));
    geometria.setAttribute('color', new THREE.Float32BufferAttribute(colores,3)); geometria.setIndex(indices);
    geometria.computeVertexNormals();
    const material = new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, opacity:.72, depthWrite:false, side:THREE.DoubleSide, polygonOffset:true, polygonOffsetFactor:-1 });
    const malla = new THREE.Mesh(geometria, material); malla.name='Capa de incertidumbre'; malla.frustumCulled=false; grupo.add(malla);
    let visible = true, mezcla = 1, fase = 0, vivo = true, leyenda = null;
    if (contenedor && typeof document !== 'undefined') {
      leyenda = document.createElement('div'); leyenda.setAttribute('aria-label','Leyenda de incertidumbre');
      leyenda.style.cssText='font:11px/1.35 system-ui,sans-serif;color:#eaf6ff;background:#0b1724dd;border:1px solid #38566c;border-radius:7px;padding:6px 8px;display:flex;gap:9px;flex-wrap:wrap';
      leyenda.innerHTML='<span style="color:#a78bfa">● Duda</span><span style="color:#64e7a2">● Transitable</span><span style="color:#ff625b">● Peligro</span>';
      contenedor.appendChild(leyenda);
    }
    const clamp = x => Math.max(0,Math.min(1,Number(x)||0));
    function actualizar(datos = {}) {
      const ent=datos.entropia||[], pel=datos.peligro||[], obs=String(datos.observada||'');
      origen.set(estados);
      for(let i=0;i<n*n;i++) { destino[i*3]=clamp(ent[i]); destino[i*3+1]=clamp(pel[i]); destino[i*3+2]=obs[i]==='1'?1:0; }
      mezcla=0;
    }
    function animar(dt=0,t) {
      if(!vivo)return;
      fase=Number.isFinite(t)?t:fase+Math.max(0,dt);
      mezcla=Math.min(1,mezcla+Math.max(0,dt)/.5);
      const k=mezcla*mezcla*(3-2*mezcla), attr=geometria.attributes.color;
      for(let i=0;i<n*n;i++) {
        const e=origen[i*3]+(destino[i*3]-origen[i*3])*k, p=origen[i*3+1]+(destino[i*3+1]-origen[i*3+1])*k, o=origen[i*3+2]+(destino[i*3+2]-origen[i*3+2])*k;
        estados[i*3]=e; estados[i*3+1]=p; estados[i*3+2]=o;
        const pulso=1+Math.max(0,Math.sin(fase*3.2))*.12*e;
        const seguro=Math.max(0,1-e)*o*(1-p), duda=e*(.3+.7*o), riesgo=p*(.4+.6*o);   // sin observar: tenue (aún no hay evidencia)
        const col=new THREE.Color(0x213447);
        col.lerp(new THREE.Color(0x39d98a),seguro*.9).lerp(new THREE.Color(0x7864ff),duda*.88).lerp(new THREE.Color(0xff3e42),riesgo*.94);
        col.multiplyScalar(pulso);
        for(let v=0;v<4;v++) attr.setXYZ(i*4+v,col.r,col.g,col.b);
      }
      attr.needsUpdate=true; material.opacity=.55+Math.max(0,Math.sin(fase*2.4))*.045;
    }
    function mostrar(bool) { visible=!!bool; grupo.visible=visible; if(leyenda)leyenda.style.display=visible?'flex':'none'; }
    function dispose() { if(!vivo)return; vivo=false; escena.remove(grupo); geometria.dispose(); material.dispose(); leyenda?.remove(); }
    return { actualizar, mostrar, animar, dispose };
  }
  return { crearIncertidumbre };
}
