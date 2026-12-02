// ARES-X · hologramas de decisión y ruta para Three.js r170.
function __modHolo(THREE) {
function crearHolograma(THREE, escena) {
  const lienzo = document.createElement("canvas");
  lienzo.width = 1024; lienzo.height = 640;
  const ctx = lienzo.getContext("2d");
  const textura = new THREE.CanvasTexture(lienzo);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.minFilter = THREE.LinearFilter;
  textura.magFilter = THREE.LinearFilter;
  // Mezcla normal (no aditiva): con aditiva el fondo oscuro del panel no tapa nada y sobre cielos claros
  // (Neptuno, nubes de Júpiter) el holograma desaparecía. Se dibuja encima de la escena para no perderse entre nubes.
  const matPanel = new THREE.MeshBasicMaterial({ map: textura, transparent: true, opacity: 0.94,
    depthWrite: false, depthTest: false, toneMapped: false, side: THREE.DoubleSide });
  const grupo = new THREE.Group();
  grupo.name = "Holograma de IA ARES-X";
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), matPanel);
  panel.name = "Panel holográfico RNA · difuso · AG";
  panel.renderOrder = 999;
  grupo.add(panel);
  escena.add(grupo);

  const hazGeo = new THREE.BufferGeometry();
  hazGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const hazMat = new THREE.LineBasicMaterial({ color: 0x4ceaff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const haz = new THREE.Line(hazGeo, hazMat);
  haz.frustumCulled = false;
  escena.add(haz);

  const rutaCanvas = document.createElement("canvas");
  rutaCanvas.width = 32; rutaCanvas.height = 128;
  const rctx = rutaCanvas.getContext("2d");
  const grad = rctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, "rgba(255,211,92,0)");
  grad.addColorStop(0.28, "rgba(255,211,92,0.16)");
  grad.addColorStop(0.46, "rgba(122,250,255,0.95)");
  grad.addColorStop(0.54, "rgba(255,255,255,1)");
  grad.addColorStop(0.64, "rgba(76,232,255,0.32)");
  grad.addColorStop(1, "rgba(76,232,255,0)");
  rctx.fillStyle = grad; rctx.fillRect(0, 0, 32, 128);
  const rutaTextura = new THREE.CanvasTexture(rutaCanvas);
  rutaTextura.wrapS = rutaTextura.wrapT = THREE.RepeatWrapping;
  rutaTextura.colorSpace = THREE.SRGBColorSpace;
  const rutaMaterial = new THREE.MeshBasicMaterial({ color: 0xffdc8a, map: rutaTextura, transparent: true,
    opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  let rutaMesh = null, ultimoDibujo = "", visible = true;

  const numero = (v, d = 2) => Number.isFinite(Number(v)) ? Number(v).toFixed(d) : "—";
  const pct = v => `${Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100)} %`;
  const texto = (v, fallback = "—") => v === null || v === undefined || v === "" ? fallback : String(v);
  const limpiar = s => String(s).replace(/[<>]/g, "");
  function snapshot(d) {
    const r = d.rna || {}, f = d.difuso?.salidas || {}, p = d.plan || {};
    return JSON.stringify([r.pred, r.conf, r.probs, f.velocidad, f.cautela, f.retorno,
      p.orden, p.tecnica, d.vetos, d.estado]);
  }
  function textoPanel(d) {
    const rna = d.rna || {}, dif = d.difuso?.salidas || {}, plan = d.plan || {};
    const probs = Array.isArray(rna.probs) ? rna.probs.slice(0, 5) : [];
    const vetos = Array.isArray(d.vetos) ? d.vetos.filter(Boolean) : [];
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.save();
    ctx.shadowColor = "#39eaff"; ctx.shadowBlur = 20;
    ctx.fillStyle = "rgba(5, 28, 43, 0.78)"; ctx.strokeStyle = "rgba(82, 238, 255, 0.95)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(18, 18, 988, 604, 30); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(133, 247, 255, 0.17)"; ctx.lineWidth = 1;
    for (let y = 40; y < 618; y += 8) { ctx.beginPath(); ctx.moveTo(25, y); ctx.lineTo(999, y); ctx.stroke(); }
    ctx.fillStyle = "rgba(92, 241, 255, 0.8)"; ctx.fillRect(42, 52, 8, 44);
    ctx.font = "bold 38px system-ui, sans-serif"; ctx.fillStyle = "#a5f7ff";
    ctx.fillText("ARES-X  /  ESTADO COGNITIVO", 68, 82);
    ctx.font = "bold 32px system-ui, sans-serif"; ctx.fillStyle = "#73eaff";
    ctx.fillText("RED NEURONAL", 54, 145);
    ctx.font = "bold 46px system-ui, sans-serif"; ctx.fillStyle = "#efffff";
    ctx.fillText(`RNA: ${limpiar(texto(rna.pred))} ${pct(rna.conf)}`, 54, 190);
    ctx.font = "24px system-ui, sans-serif"; ctx.fillStyle = "#a5d9e3";
    const clases = ["liso", "arenoso", "rugoso", "rocoso", "peligro"];
    for (let i = 0; i < 5; i++) {
      const x = 58 + i * 186, val = Math.max(0, Math.min(1, Number(probs[i]) || 0));
      ctx.fillText(clases[i], x, 227);
      ctx.fillStyle = "rgba(121, 211, 224, 0.2)"; ctx.fillRect(x, 239, 150, 11);
      ctx.fillStyle = i === probs.indexOf(Math.max(...probs)) ? "#8fffff" : "#39b7d2";
      ctx.fillRect(x, 239, 150 * val, 11);
      ctx.fillStyle = "#a5d9e3"; ctx.fillText(pct(val), x, 273);
    }
    ctx.strokeStyle = "rgba(99, 226, 242, 0.32)"; ctx.beginPath(); ctx.moveTo(48, 293); ctx.lineTo(976, 293); ctx.stroke();
    ctx.font = "bold 32px system-ui, sans-serif"; ctx.fillStyle = "#73eaff"; ctx.fillText("LÓGICA DIFUSA", 54, 333);
    ctx.font = "21px system-ui, sans-serif"; ctx.fillStyle = "#e2fcff";
    ctx.fillText(`Difuso: vel ${numero(dif.velocidad)}  ·  cautela ${numero(dif.cautela)}`, 54, 370);
    const medidores = [["VELOCIDAD", dif.velocidad, 56], ["CAUTELA", dif.cautela, 500]];
    for (const [label, value, x] of medidores) {
      const v = Math.max(0, Math.min(1, Number(value) || 0));
      ctx.font = "16px system-ui, sans-serif"; ctx.fillStyle = "#a5d9e3"; ctx.fillText(label, x, 406);
      ctx.fillStyle = "rgba(121, 211, 224, 0.2)"; ctx.fillRect(x, 418, 400, 13);
      ctx.fillStyle = label === "CAUTELA" ? "#ffc86b" : "#4deaff"; ctx.fillRect(x, 418, 400 * v, 13);
      ctx.font = "17px system-ui, sans-serif"; ctx.fillStyle = "#e2fcff"; ctx.fillText(pct(v), x + 408, 431);
    }
    ctx.strokeStyle = "rgba(99, 226, 242, 0.32)"; ctx.beginPath(); ctx.moveTo(48, 455); ctx.lineTo(976, 455); ctx.stroke();
    const orden = Array.isArray(plan.orden) ? plan.orden : [];
    ctx.font = "bold 32px system-ui, sans-serif"; ctx.fillStyle = "#73eaff"; ctx.fillText("ALGORITMO GENÉTICO", 54, 495);
    ctx.font = "bold 27px system-ui, sans-serif"; ctx.fillStyle = "#ffe49c";
    ctx.fillText(`AG: ${orden.length ? orden.map(limpiar).join(" → ") : "sin plan"}`, 54, 538);
    ctx.font = "16px system-ui, sans-serif"; ctx.fillStyle = "#b9dce3";
    ctx.fillText(`Técnica: ${limpiar(texto(plan.tecnica, "—"))}   ·   Estado: ${limpiar(texto(d.estado))}`, 54, 572);
    if (vetos.length) {
      ctx.fillStyle = "rgba(111, 9, 21, 0.94)"; ctx.fillRect(40, 584, 944, 38);
      ctx.strokeStyle = "#ff5262"; ctx.lineWidth = 2; ctx.strokeRect(40, 584, 944, 38);
      ctx.font = "bold 19px system-ui, sans-serif"; ctx.fillStyle = "#fff1f1";
      ctx.fillText(`SUPERVISOR: ${limpiar(vetos.join(" · "))}`, 56, 610);
    }
    ctx.restore(); textura.needsUpdate = true;
  }
  function actualizar(dt, t, datos = {}) {
    if (!visible) return;
    const camara = datos.camara;
    if (camara) grupo.quaternion.copy(camara.quaternion);
    const p = datos.pos || { x: 0, y: 0, z: 0 };
    const px = Number(p.x) || 0, py = Number(p.y) || 0, pz = Number(p.z) || 0;
    const alto = Number.isFinite(Number(datos.alto)) ? Number(datos.alto) : py + 1;   // altura absoluta de la cima del robot
    const lado = Number(datos.lado) || 0;   // medio ancho del robot: el panel va a su costado, nunca detrás
    let escala = 1;
    if (camara) escala = Math.max(0.6, Math.min(2.2, camara.position.distanceTo(new THREE.Vector3(px, alto, pz)) / 7));
    grupo.scale.setScalar(escala);
    // Anclado a la altura media del robot y desplazado a su derecha EN PANTALLA (ejes de la cámara):
    // así queda junto al robot con cualquier ángulo de cámara y nunca detrás del globo de la sonda.
    grupo.position.set(px, alto + Math.sin((Number(t) || 0) * 1.7) * 0.025, pz);
    if (camara) grupo.position.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(camara.quaternion), lado + 0.9 * escala);
    matPanel.opacity = 0.92 + 0.04 * Math.sin((Number(t) || 0) * 5.3);
    const key = snapshot(datos);
    if (key !== ultimoDibujo) { textoPanel(datos); ultimoDibujo = key; }
    const pos = hazGeo.attributes.position;
    pos.setXYZ(0, px, alto + 0.12, pz);
    pos.setXYZ(1, grupo.position.x, grupo.position.y - 0.5 * grupo.scale.y, grupo.position.z);
    pos.needsUpdate = true;
    haz.visible = true;
    rutaTextura.offset.y = ((Number(t) || 0) * 0.55) % 1;
  }
  function ruta(puntos) {
    if (rutaMesh) { escena.remove(rutaMesh); rutaMesh.geometry.dispose(); rutaMesh = null; }
    const validos = Array.isArray(puntos) ? puntos.filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) : [];
    if (validos.length < 2) return;
    const curva = new THREE.CatmullRomCurve3(validos, false, "centripetal");
    const geometria = new THREE.TubeGeometry(curva, Math.min(180, Math.max(32, validos.length * 14)), 0.025, 8, false);
    rutaTextura.repeat.set(1, Math.max(2, validos.length));
    rutaMesh = new THREE.Mesh(geometria, rutaMaterial);
    rutaMesh.name = "Ruta genética luminosa"; rutaMesh.frustumCulled = false;
    escena.add(rutaMesh);
  }
  function mostrar(valor) {
    visible = Boolean(valor); grupo.visible = visible; haz.visible = visible;
    if (rutaMesh) rutaMesh.visible = visible;
  }
  function dispose() {
    escena.remove(grupo, haz);
    if (rutaMesh) { escena.remove(rutaMesh); rutaMesh.geometry.dispose(); rutaMesh = null; }
    panel.geometry.dispose(); matPanel.dispose(); textura.dispose();
    hazGeo.dispose(); hazMat.dispose(); rutaMaterial.dispose(); rutaTextura.dispose();
    lienzo.width = lienzo.height = rutaCanvas.width = rutaCanvas.height = 0;
  }
  return { actualizar, ruta, mostrar, dispose };
}
  return { crearHolograma };
}
