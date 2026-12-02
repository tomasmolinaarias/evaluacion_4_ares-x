// ARES-X · mapa holográfico 3D en miniatura. JavaScript plano, compatible con concatenación.
function __modMaqueta(THREE) {
  function crearMaqueta(THREE, contenedor) {
    const ancho = 220, alto = 170, cian = 0x68d9ca;
    const raiz = document.createElement('div');
    raiz.className = 'ares-maqueta';
    raiz.innerHTML = `<style>
      .ares-maqueta{position:absolute;right:12px;top:74px;width:min(220px,42vw);height:min(170px,35vw);min-width:150px;min-height:118px;z-index:4;pointer-events:none;overflow:hidden;border:1px solid #68d9ca88;border-radius:9px;background:radial-gradient(ellipse at 50% 45%,#0c3337dd,#041219f2 75%);box-shadow:0 0 18px #22d9cf33,inset 0 0 20px #0ee4ce1c;color:#bffcf3;font:700 9px/1 system-ui,sans-serif;letter-spacing:.18em}
      .ares-maqueta canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
      .ares-maqueta:before{content:'';position:absolute;inset:0;z-index:2;pointer-events:none;background:repeating-linear-gradient(to bottom,transparent 0,transparent 5px,#67f5e40c 6px,#67f5e40c 7px);opacity:.75}
      .ares-maqueta:after{content:'';position:absolute;z-index:3;left:0;right:0;height:28%;top:-30%;pointer-events:none;background:linear-gradient(transparent,#68d9ca16,transparent);animation:ares-scan 4.8s linear infinite}
      .ares-maqueta-title{position:absolute;z-index:4;top:9px;left:11px;text-shadow:0 0 8px #68d9ca;pointer-events:none}
      .ares-maqueta-corner{position:absolute;z-index:4;width:10px;height:10px;border-color:#68d9cacc;pointer-events:none}
      .ares-maqueta-corner.a{top:5px;right:5px;border-top:1px solid;border-right:1px solid}.ares-maqueta-corner.b{bottom:5px;left:5px;border-bottom:1px solid;border-left:1px solid}
      @keyframes ares-scan{to{top:110%}}
      @media(max-width:420px){.ares-maqueta{right:7px;top:66px}}
    </style><span class="ares-maqueta-title">MAPA 3D</span><i class="ares-maqueta-corner a"></i><i class="ares-maqueta-corner b"></i>`;
    if (getComputedStyle(contenedor).position === 'static') contenedor.style.position = 'relative';
    contenedor.appendChild(raiz);
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    if ('outputColorSpace' in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    raiz.insertBefore(renderer.domElement, raiz.firstChild);
    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(34, ancho / alto, .1, 100);
    camara.position.set(0, 16, 23); camara.lookAt(0, 0, 0);
    escena.add(new THREE.AmbientLight(0x8ddbd2, 1.5));
    const luz = new THREE.DirectionalLight(0x9afff2, 2.1); luz.position.set(-7, 14, 9); escena.add(luz);
    const giro = new THREE.Group(); escena.add(giro);
    const terreno = new THREE.Group(); giro.add(terreno);
    const elementos = new THREE.Group(); giro.add(elementos);
    const recursos = new Set();
    let mundoActual = null, estadoActual = null, huellaMundo = '', huellaEstado = '', yawActual = 0, alturas=[], nActual=0;
    let vivo = true, raf = 0, inicio = performance.now(), ro = null;
    const material = (props) => { const m = new THREE.MeshBasicMaterial(props); recursos.add(m); return m; };
    const geometria = g => { recursos.add(g); return g; };
    const limpiarGrupo = grupo => {
      grupo.traverse(o => { if (!o.isMesh && !o.isLine && !o.isPoints) return; if (o.geometry) { o.geometry.dispose(); recursos.delete(o.geometry); } const mats=Array.isArray(o.material)?o.material:[o.material]; for(const mat of mats){if(mat){mat.dispose();recursos.delete(mat);}} });
      while (grupo.children.length) grupo.remove(grupo.children[0]);
    };
    const limpiarRecursos = () => { for (const r of recursos) r.dispose(); recursos.clear(); };
    const valor = (a, r, c, n) => Array.isArray(a?.[r]) ? a[r][c] : a?.[r * n + c];
    const clasePeligrosa = v => ['peligroso','precipicio','tormenta','zona_letal','obstaculo','barranco'].includes(String(v).toLowerCase()) || Number(v) >= 3;
    const vec = (r,c,n,y) => new THREE.Vector3(c-(n-1)/2, y, r-(n-1)/2);
    function montarMundo(m) {
      limpiarGrupo(terreno); limpiarGrupo(elementos); limpiarRecursos();
      mundoActual = m; estadoActual = null;
      const n = Math.max(1, Math.min(128, Number(m?.n) || 0));
      nActual=n;
      if (!n) return;
      const elev = m.elevacion || [], clases = m.clases || [], hs = [];
      for (let r=0;r<n;r++) for (let c=0;c<n;c++) hs.push(Number(valor(elev,r,c,n)) || 0);
      const lo = Math.min(...hs), hi = Math.max(...hs), rango = Math.max(1,hi-lo);
      const escalaAltura=Math.min(5.2,Math.max(2.4,n*.12));
      alturas=hs.map(v=>((v-lo)/rango-.5)*escalaAltura);
      const hAt = (r,c) => alturas[Math.min(n-1,r)*n+Math.min(n-1,c)];
      const verts=[], cols=[], faces=[];
      for(let r=0;r<n;r++)for(let c=0;c<n;c++){
        const cl=valor(clases,r,c,n), p=clasePeligrosa(cl), co=p?new THREE.Color(0x9b3e4b):new THREE.Color(0x24756e);
        verts.push(c-(n-1)/2,hAt(r,c),r-(n-1)/2); cols.push(co.r,co.g,co.b);
      }
      for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){const a=r*n+c,b=a+1,d=(r+1)*n+c,e=d+1;faces.push(a,d,b,b,d,e);}
      const geo=geometria(new THREE.BufferGeometry()); geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3)); geo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3)); geo.setIndex(faces); geo.computeVertexNormals();
      terreno.add(new THREE.Mesh(geo,material({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.48,depthWrite:false}))); 
      // Curvas de nivel cian calculadas sobre los triángulos del relieve.
      const levels=7, segs=[];
      const addTri=(a,b,c)=>{const pts=[a,b,c], minY=Math.min(a.y,b.y,c.y),maxY=Math.max(a.y,b.y,c.y);for(let k=1;k<levels;k++){const y=-Math.min(5.2,Math.max(2.4,n*.12))/2+k*Math.min(5.2,Math.max(2.4,n*.12))/levels;if(y<minY||y>maxY)continue;const cross=[];for(let j=0;j<3;j++){const p=pts[j],q=pts[(j+1)%3];if((p.y<=y&&q.y>y)||(q.y<=y&&p.y>y)){const t=(y-p.y)/(q.y-p.y);cross.push(new THREE.Vector3(p.x+(q.x-p.x)*t,y,p.z+(q.z-p.z)*t));}}if(cross.length===2)segs.push(cross[0],cross[1]);}};
      for(let r=0;r<n-1;r++)for(let c=0;c<n-1;c++){const p=vec(r,c,n,hAt(r,c)),q=vec(r,c+1,n,hAt(r,c+1)),s=vec(r+1,c,n,hAt(r+1,c)),t=vec(r+1,c+1,n,hAt(r+1,c+1));addTri(p,s,q);addTri(q,s,t);}
      const cg=geometria(new THREE.BufferGeometry().setFromPoints(segs));
      terreno.add(new THREE.LineSegments(cg,material({color:cian,transparent:true,opacity:.72,depthWrite:false})));
      // Retícula tenue que hace visible la escala celular del terreno.
      const grid=[]; for(let i=0;i<=n;i++){const x=i-n/2,z=i-n/2;grid.push(new THREE.Vector3(x,.015,-n/2),new THREE.Vector3(x,.015,n/2),new THREE.Vector3(-n/2,.015,z),new THREE.Vector3(n/2,.015,z));}
      terreno.add(new THREE.LineSegments(geometria(new THREE.BufferGeometry().setFromPoints(grid)),material({color:0x68d9ca,transparent:true,opacity:.16,depthWrite:false})));
      const marcoPts=[[-n/2,0,-n/2],[n/2,0,-n/2],[n/2,0,n/2],[-n/2,0,n/2],[-n/2,0,-n/2]].map(p=>new THREE.Vector3(...p));
      terreno.add(new THREE.Line(geometria(new THREE.BufferGeometry().setFromPoints(marcoPts)),material({color:cian,transparent:true,opacity:.75})));
      const y=Math.min(5.2,Math.max(2.4,n*.12));
      const suelo=material({color:0x071b20,transparent:true,opacity:.32,side:THREE.DoubleSide,depthWrite:false});
      const baseGeo=geometria(new THREE.PlaneGeometry(n,n));const baseMesh=new THREE.Mesh(baseGeo,suelo);baseMesh.rotation.x=-Math.PI/2;baseMesh.position.y=-y*.5-.05;terreno.add(baseMesh);
      if(m.base)ponerMarcador(vec(Number(m.base[0])||0,Number(m.base[1])||0,n,hAt(Number(m.base[0])||0,Number(m.base[1])||0)+.22),0x68d9ca,.22,'base',terreno);
      for(const p of (m.refugios||[])){const r=Number(p[0])||0,c=Number(p[1])||0;ponerMarcador(vec(r,c,n,hAt(r,c)+.14),0x68d9ca,.12,'refugio',terreno);}
      huellaMundo=JSON.stringify(m);
      if(estadoActual)actualizarEstado(estadoActual);
    }
    function ponerMarcador(pos,color,radio,nombre,padre=elementos){const mesh=new THREE.Mesh(geometria(new THREE.SphereGeometry(radio,12,8)),material({color,emissive:color,emissiveIntensity:.45,transparent:true,opacity:.9}));mesh.position.copy(pos);mesh.name=nombre;padre.add(mesh);return mesh;}
    function actualizarEstado(e){
      estadoActual=e||{}; limpiarGrupo(elementos);
      const n=Number(mundoActual?.n)||0;if(!n)return;
      const obs=estadoActual.observada;
      // Celdas sin explorar: discos oscuros semitransparentes a ras del relieve.
      if(obs){const cells=[];for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(obs[r*n+c]!=='1'){const y=altura(r,c)+.04,x=c-(n-1)/2,z=r-(n-1)/2;cells.push(x-.5,y,z-.5,x+.5,y,z-.5,x-.5,y,z+.5,x+.5,y,z+.5);}
        if(cells.length){const ids=[];for(let i=0;i<cells.length/3;i+=4)ids.push(i,i+2,i+1,i+1,i+2,i+3);const g=geometria(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(cells,3));g.setIndex(ids);g.computeVertexNormals();elementos.add(new THREE.Mesh(g,material({color:0x02090d,transparent:true,opacity:.72,depthWrite:false,side:THREE.DoubleSide})));}}
      const pos=estadoActual.pos;if(pos){const r=Number(pos[0]),c=Number(pos[1]);const y=altura(r,c)+.5;const robot=ponerMarcador(vec(r,c,n,y),0xffffff,.22,'robot');robot.material.color.setHex(cian);}
      for(const o of estadoActual.objetivos||[]){if(!o.pos)continue;const [r,c]=o.pos.map(Number), color=o.muestreado?0x62e69b:0xffd166;const geo=geometria(new THREE.CylinderGeometry(.12,.12,.36,4,1));const m=new THREE.Mesh(geo,material({color,emissive:color,emissiveIntensity:.5,metalness:.2,roughness:.3}));m.position.copy(vec(r,c,n,altura(r,c)+.38));m.rotation.y=Math.PI/4;elementos.add(m);}
      const ruta=(estadoActual.ruta_plan||[]).filter(p=>Array.isArray(p)&&p.length>=2);if(ruta.length>1){const pp=ruta.map(p=>vec(Number(p[0]),Number(p[1]),n,altura(Number(p[0]),Number(p[1]))+.3));const geo=geometria(new THREE.BufferGeometry().setFromPoints(pp));const linea=new THREE.Line(geo,(()=>{const m=new THREE.LineDashedMaterial({color:0xffd166,transparent:true,opacity:.8,depthWrite:false,dashSize:.17,gapSize:.13});recursos.add(m);return m;})());linea.computeLineDistances();elementos.add(linea);}
      huellaEstado=JSON.stringify(estadoActual);
    }
    function altura(r,c){const rr=Math.max(0,Math.min(nActual-1,Number(r)||0)),cc=Math.max(0,Math.min(nActual-1,Number(c)||0));return alturas[rr*nActual+cc]||0;}
    function resize(){if(!vivo)return;const w=Math.max(1,raiz.clientWidth),h=Math.max(1,raiz.clientHeight);renderer.setSize(w,h,false);camara.aspect=w/h;camara.updateProjectionMatrix();}
    let ultimoDibujo=0;function animar(t){if(!vivo)return;raf=requestAnimationFrame(animar);if(t-ultimoDibujo<66)return;ultimoDibujo=t;const secs=(t-inicio)/1000;giro.rotation.y=yawActual+Math.sin(secs*.22)*.025;if(estadoActual?.pos){const robot=elementos.getObjectByName('robot');if(robot){robot.scale.setScalar(1+.12*Math.sin(secs*3.4));robot.material.emissiveIntensity=.35+.55*(.5+.5*Math.sin(secs*3.4));}}renderer.render(escena,camara);}
    ro=new ResizeObserver(resize);ro.observe(raiz);resize();raf=requestAnimationFrame(animar);
    return {
      mundo(m){const h=JSON.stringify(m||{});if(h!==huellaMundo){mundoActual=m||{};montarMundo(mundoActual);}},
      estado(e,yaw){yawActual=Number(yaw)||0;const h=JSON.stringify(e||{});if(h!==huellaEstado){actualizarEstado(e||{});}},
      mostrar(bool){raiz.style.display=bool?'block':'none';},
      dispose(){if(!vivo)return;vivo=false;cancelAnimationFrame(raf);ro?.disconnect();limpiarGrupo(terreno);limpiarGrupo(elementos);limpiarRecursos();renderer.dispose();renderer.domElement.remove();raiz.remove();}
    };
  }
  return { crearMaqueta };
}
