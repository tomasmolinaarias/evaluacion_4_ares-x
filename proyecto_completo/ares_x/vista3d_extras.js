// Componentes visuales auxiliares para ARES-X (sin módulos ES).
function crearHuellas(THREE, escena, alturaCont) {
  const MAX = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 64);
  ctx.fillStyle = 'rgba(20,14,10,0.42)';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = 'rgba(18,13,10,0.72)'; ctx.lineWidth = 3;
  for (let x = -12; x < 140; x += 18) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 16, 32); ctx.lineTo(x, 64); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 9, 0); ctx.lineTo(x + 25, 32); ctx.lineTo(x + 9, 64); ctx.stroke();
  }
  const textura = new THREE.CanvasTexture(canvas);
  textura.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.MeshBasicMaterial({ map: textura, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;   // la esfera envolvente se calcula con las instancias ocultas iniciales: sin esto se descarta todo
  mesh.count = 0;
  escena.add(mesh);
  const dummy = new THREE.Object3D();
  const items = new Array(MAX); let cursor = 0, used = 0;
  const up = new THREE.Vector3(0, 1, 0);
  function agregar(x, z, rumbo, tipo) {
    if (tipo === 'sonda') return;
    const oruga = tipo === 'oruga';
    const indices = oruga ? [-0.34, 0.34] : [-0.38, -0.23, -0.08, 0.08, 0.23, 0.38];
    for (const offset of indices) {
      const i = cursor;
      const px = x + Math.cos(rumbo) * offset, pz = z - Math.sin(rumbo) * offset;
      const y = Number(alturaCont(px, pz) || 0) + 0.035;
      dummy.position.set(px, y, pz);
      const direccion = new THREE.Vector3(Math.sin(rumbo), 0, Math.cos(rumbo));   // misma convención que el robot (rotation.y)
      const lateral = new THREE.Vector3().crossVectors(direccion, up).normalize();
      dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lateral, direccion, up));
      dummy.scale.set(oruga ? 0.24 : 0.11, oruga ? 0.3 : 0.3, 1);
      items[i] = null;
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new THREE.Color(1, 1, 1));
      items[i] = { age: 0, life: 120, escala: [dummy.scale.x, dummy.scale.y], m: dummy.matrix.clone() };
      cursor = (cursor + 1) % MAX; used = Math.min(MAX, used + 1);
    }
    mesh.count = MAX; mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  function actualizar(dt) {
    let alive = 0;
    for (let k = 0; k < used; k++) {
      const i = (cursor - used + k + MAX) % MAX, item = items[i];
      if (!item) continue;
      item.age += Math.max(0, dt || 0);
      if (item.age >= item.life) {
        dummy.position.set(0, -10000, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(0, 0, 0); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix); items[i] = null;
      } else {
        const f = item.age / item.life;   // se desvanece achicándose en el último 30 % de su vida
        if (f > 0.7) { const k = Math.max(0.001, (1 - f) / 0.3); item.m.decompose(dummy.position, dummy.quaternion, dummy.scale);
          dummy.scale.set(item.escala[0] * k, item.escala[1], 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); }
        alive++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return alive;
  }
  function limpiar() {
    for (let i = 0; i < MAX; i++) { items[i] = null; dummy.position.set(0, -10000, 0); dummy.scale.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); }
    cursor = 0; used = 0; mesh.instanceMatrix.needsUpdate = true;
  }
  function dispose() { escena.remove(mesh); limpiar(); geo.dispose(); mat.dispose(); textura.dispose(); }
  limpiar();   // las instancias sin usar parten ocultas (si no, aparecen cuadrados en el origen)
  return { agregar, limpiar, actualizar, dispose };
}

function crearMinimapa(contenedorDOM) {
  const canvas = document.createElement('canvas');
  const size = 170, dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width = size * dpr; canvas.height = size * dpr;
  Object.assign(canvas.style, { position: 'absolute', right: '12px', top: '74px', width: size + 'px', height: size + 'px', zIndex: '20', borderRadius: '12px', border: '1px solid rgba(255,255,255,.35)', background: 'rgba(8,12,18,.82)', boxShadow: '0 3px 16px #0008', pointerEvents: 'none' });
  contenedorDOM.appendChild(canvas);
  const ctx = canvas.getContext('2d'); let lastKey = '', lastDraw = 0, visible = true;
  function dibujar(mundo, estado, robot) {
    if (!mundo || !estado) return;
    const key = JSON.stringify([mundo.n, mundo.clases, estado.observada, estado.confirmados, mundo.refugios, estado.objetivos, estado.ruta_plan, estado.ruta_ejec, robot, mundo.planeta]);
    const now = performance.now();
    if (key === lastKey || now - lastDraw < 200) return;
    lastKey = key; lastDraw = now;
    const n = mundo.n, pad = 12, labelH = 17, w = canvas.width, h = canvas.height, cell = (Math.min(w, h - labelH) - 2 * pad) / n;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h); ctx.fillStyle = 'rgba(7,11,17,.9)'; ctx.fillRect(0, 0, w, h);
    ctx.font = `${Math.max(9, 10 * dpr)}px sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(mundo.planeta || 'Mapa', pad, 13 * dpr);
    const y0 = 17 * dpr;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c, seen = estado.observada && estado.observada[i] === '1';
      ctx.fillStyle = seen ? ((mundo.paleta && mundo.paleta.terreno || [])[mundo.clases[i]] || '#777') : '#252b32';
      ctx.fillRect(pad + c * cell, y0 + r * cell, Math.ceil(cell), Math.ceil(cell));
    }
    const center = ([r,c]) => [pad + (c + .5) * cell, y0 + (r + .5) * cell];
    function path(points, color, width, dash) { if (!points || points.length < 2) return; ctx.beginPath(); points.forEach((p,i)=>{const [x,y]=center(p); if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);}); ctx.strokeStyle=color;ctx.lineWidth=width*dpr;ctx.setLineDash(dash.map(v=>v*dpr));ctx.stroke();ctx.setLineDash([]); }
    path(estado.ruta_plan, '#ff9d42', 1.5, [3,2]); path(estado.ruta_ejec, '#36e2ef', 2, []);
    ctx.lineWidth = 1.5 * dpr;
    for (const [r,c] of estado.confirmados || []) { const [x,y]=center([r,c]),s=cell*.32;ctx.strokeStyle='#ff4242';ctx.beginPath();ctx.moveTo(x-s,y-s);ctx.lineTo(x+s,y+s);ctx.moveTo(x+s,y-s);ctx.lineTo(x-s,y+s);ctx.stroke(); }
    for (const [r,c] of mundo.refugios || []) { const [x,y]=center([r,c]),s=cell*.35;ctx.fillStyle='#55e58b';ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s,y);ctx.lineTo(x,y+s);ctx.lineTo(x-s,y);ctx.closePath();ctx.fill(); }
    for (const o of estado.objetivos || []) { const [x,y]=center(o.pos),s=cell*.42;ctx.fillStyle=o.muestreado?'#48e68a':'#ffd84a';ctx.beginPath();for(let k=0;k<10;k++){const a=-Math.PI/2+k*Math.PI/5,rad=k%2?s*.42:s;ctx.lineTo(x+Math.cos(a)*rad,y+Math.sin(a)*rad);}ctx.closePath();ctx.fill(); }
    if (robot) { const [x,y]=center([robot.r,robot.c]),a=robot.rumbo_rad||0,s=cell*.62;ctx.save();ctx.translate(x,y);ctx.rotate(-a);ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(0,-s);ctx.lineTo(s*.68,s*.68);ctx.lineTo(-s*.68,s*.68);ctx.closePath();ctx.fill();ctx.restore(); }
  }
  function mostrar(bool) { visible = !!bool; canvas.style.display = visible ? 'block' : 'none'; }
  function dispose() { canvas.remove(); }
  return { dibujar, mostrar, dispose };
}

function crearFiltroCamara(contenedorDOM) {
  const root = document.createElement('div');
  Object.assign(root.style, { position:'absolute', inset:'0', zIndex:'1', pointerEvents:'none', overflow:'hidden', display:'none', color:'#d8f6ec', fontFamily:'monospace' });
  root.innerHTML = `<div class="ares-vignette"></div><canvas class="ares-noise"></canvas><div class="ares-hud"><i></i><b></b><em></em><strong></strong></div><div class="ares-reticle">+</div><div class="ares-telemetry"></div><div class="ares-rec">REC <span>●</span></div><div class="ares-lost">SEÑAL DE CÁMARA PERDIDA</div>`;
  const style = document.createElement('style'); style.textContent = `.ares-vignette{position:absolute;inset:0;background:radial-gradient(ellipse,transparent 48%,#000b 100%)}.ares-hud{position:absolute;inset:14px;border:1px solid #b6eee555}.ares-hud i,.ares-hud b,.ares-hud em,.ares-hud strong{position:absolute;width:22px;height:22px;border-color:#b8f5e8;border-style:solid}.ares-hud i{top:0;left:0;border-width:2px 0 0 2px}.ares-hud b{top:0;right:0;border-width:2px 2px 0 0}.ares-hud em{bottom:0;left:0;border-width:0 0 2px 2px}.ares-hud strong{bottom:0;right:0;border-width:0 2px 2px 0}.ares-reticle{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:22px;text-shadow:0 0 5px #9ff}.ares-telemetry{position:absolute;left:26px;top:24px;font-size:12px;white-space:pre-line;text-shadow:0 1px 4px #000}.ares-rec{position:absolute;right:28px;top:24px;font-size:12px}.ares-rec span{color:#f44;animation:aresBlink 1s infinite}.ares-lost{display:none;position:absolute;left:50%;top:58%;transform:translate(-50%,-50%);padding:10px 14px;background:#280b0bd9;color:#ff6c6c;border:1px solid #ff4444;font-weight:bold;letter-spacing:1px}.ares-noise{position:absolute;inset:0;width:100%;height:100%;opacity:0;mix-blend-mode:screen}.ares-hud:after{content:'';position:absolute;inset:0;background:repeating-linear-gradient(0deg,transparent 0 3px,#fff1 4px);opacity:.3}@keyframes aresBlink{50%{opacity:.2}}`;
  root.append(style); contenedorDOM.appendChild(root);
  const noise = root.querySelector('.ares-noise'), ctx = noise.getContext('2d'); let interference = 0, camOk = true, disposed = false;
  function actualizar(dt, info) {
    info = info || {}; interference = Math.max(0, Math.min(1, Number(info.interferencia) || 0)); camOk = !info.sensores || info.sensores.camara_ok !== false;
    root.querySelector('.ares-telemetry').textContent = info.texto || '';
    const lost = interference >= .8 || !camOk;
    root.classList.toggle('lost', lost); root.querySelector('.ares-lost').style.display = lost ? 'block' : 'none';
    noise.style.opacity = String(Math.min(.92, interference * (lost ? 1 : .55)));
    if (interference > .015 || !camOk) {
      const w = noise.width = Math.max(1, Math.floor(root.clientWidth / 3)), h = noise.height = Math.max(1, Math.floor(root.clientHeight / 3));
      const image = ctx.createImageData(w,h); const strength = interference >= .8 || !camOk ? .92 : interference;
      for(let i=0;i<image.data.length;i+=4){const v=Math.random()*255;image.data[i]=v;image.data[i+1]=v;image.data[i+2]=v;image.data[i+3]=Math.random()<strength?Math.floor(255*strength):0;}ctx.putImageData(image,0,0);
    }
  }
  function mostrar(bool) { root.style.display = bool ? 'block' : 'none'; }
  function dispose() { disposed = true; if (!disposed) return; root.remove(); }
  return { mostrar, actualizar, dispose };
}
