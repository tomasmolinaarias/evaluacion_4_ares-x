// ARES-X · modelos articulados para la vista 3D (Three.js r170)
// Archivo plano: se concatena con el resto de la escena.
function crearInstrumentoMuestreo(THREE, root, x, y, z, objetivoZ) {
  const soporte = new THREE.Group(); soporte.position.set(x, y, z); root.add(soporte);
  const metal = new THREE.MeshStandardMaterial({ color: 0xb9c4c9, metalness: 0.72, roughness: 0.28 });
  const cobre = new THREE.MeshStandardMaterial({ color: 0xc87942, metalness: 0.65, roughness: 0.32 });
  const lente = new THREE.MeshStandardMaterial({ color: 0xffb26b, emissive: 0xff4a16, emissiveIntensity: 1.8, roughness: 0.18 });
  const mastil = new THREE.Group(); soporte.add(mastil);
  const barra = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.13, 10), metal); barra.position.y = 0.065; mastil.add(barra);
  const cabezal = new THREE.Group(); mastil.add(cabezal); cabezal.position.set(0, 0.13, 0.015);
  const caja = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.055), cobre); cabezal.add(caja);
  const ocular = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.022, 20), metal); ocular.rotation.x = Math.PI / 2; ocular.position.z = 0.035; cabezal.add(ocular);
  const cristal = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 10), lente); cristal.position.set(0, 0, 0.05); cabezal.add(cristal);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.018, 20), cobre); base.position.y = 0.009; soporte.add(base);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xff4b20, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.008, 1, 8), beamMat); root.add(haz);
  const chispas = [];
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffae52, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 5), sparkMat); root.add(s); chispas.push(s); }
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xff6328, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), glowMat); root.add(glow);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3();
  let desplegado = 0;
  return (dt, t, activo) => {
    desplegado += ((activo ? 1 : 0) - desplegado) * Math.min(1, dt / 0.6);
    soporte.visible = desplegado > 0.002;
    soporte.scale.set(1, Math.max(0.001, desplegado), 1);
    soporte.position.y = y + (1 - desplegado) * 0.025;
    root.updateMatrixWorld(true);
    cabezal.getWorldPosition(a); root.worldToLocal(a);
    b.set(x, 0.012, objetivoZ);
    dir.copy(b).sub(a);
    haz.position.copy(a).add(b).multiplyScalar(0.5); haz.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()); haz.scale.y = dir.length();
    const pulse = activo ? Math.max(0, Math.sin(t * 13)) : 0;
    beamMat.opacity = activo ? 0.32 + pulse * 0.56 : 0; haz.visible = activo && desplegado > 0.72;
    glow.position.copy(b); glow.scale.setScalar(0.65 + pulse * 0.65); glowMat.opacity = pulse * 0.55; glow.visible = haz.visible;
    chispas.forEach((s, i) => { const phase = (t * 2.4 + i / 5) % 1; s.position.set(x + Math.sin(i * 8 + t * 5) * phase * 0.035, 0.018 + phase * 0.055, objetivoZ + Math.cos(i * 6 + t * 4) * phase * 0.035); sparkMat.opacity = Math.max(sparkMat.opacity, pulse * (1 - phase) * 0.9); s.visible = haz.visible && pulse > 0.2; });
    sparkMat.opacity *= 0.72;
  };
}
// ===================================================================================================
// Tres rovers originales de ARES-X (frente = +Z, suelo en y = 0). Todos exponen la misma interfaz para la escena:
// userData = { ruedas, luz, faro, rayo, animar(dt, t, ctx) } con luz = malla de color de estado, faro = luz nocturna
// y rayo = haz de muestreo. Siluetas distintas a propósito: carapacha (ruedas), araña (patas) y trimóvil (esferas).
// ===================================================================================================
function _utilesRover(THREE) {
  const std = (color, metalness = 0.4, roughness = 0.5, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const add = (geo, mat, parent) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  const barra = (parent, a, b, r, mat) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
    const m = add(new THREE.CylinderGeometry(r, r, d.length(), 8), mat, parent);
    m.position.copy(va.add(vb).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  };
  const luzEstado = (parent, pos) => { const l = add(new THREE.SphereGeometry(0.022, 12, 10), new THREE.MeshBasicMaterial({ color: 0x2ea043 }), parent); l.position.set(...pos); return l; };
  const faroNoche = (parent, pos, destino) => {
    const f = new THREE.SpotLight(0xffdfaa, 0, 3.2, Math.PI / 5, 0.55, 1.5); f.position.set(...pos); parent.add(f);
    const o = new THREE.Object3D(); o.position.set(...destino); parent.add(o); f.target = o; return f;
  };
  const rayoMuestreo = (parent, pos) => {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.035, 0.2, 14, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    r.position.set(...pos); parent.add(r); return r;
  };
  const estado = (luz, ctx, t) => {
    const col = { MODO_SEGURO: 0xf85149, FRACASO: 0xf85149, ALERTA: 0xd29922, MUESTREO: 0x58a6ff, REFUGIO: 0x3fb950 }[ctx.estado];
    if (col !== undefined) luz.material.color.setHex(col);
  };
  return { std, add, barra, luzEstado, faroNoche, rayoMuestreo, estado };
}

// ---------------------------------------------------------------------------------------------------
// ESCARABAJO-6: carapacha abovedada de bronce con costillas, dos «ojos» frontales, seis ruedas y taladro retráctil.
function crearRoverAres(THREE) {
  const root = new THREE.Group(); root.name = "ARES-X ESCARABAJO-6";
  const { std, add, barra, luzEstado, faroNoche, rayoMuestreo, estado } = _utilesRover(THREE);
  const bronce = std(0xb9772e, 0.72, 0.34), oscuro = std(0x1d1f22, 0.4, 0.6), goma = std(0x14171a, 0.05, 0.85), marfil = std(0xe9e2cf, 0.25, 0.45);
  const ojoMat = std(0x0a2a38, 0.2, 0.15, { emissive: 0x19c6ff, emissiveIntensity: 1.1 });
  const ruedas = [];
  const base = add(new THREE.CylinderGeometry(0.33, 0.36, 0.07, 28), oscuro, root); base.scale.set(1, 1, 1.35); base.position.y = 0.14;
  const caparazon = add(new THREE.SphereGeometry(0.34, 30, 16, 0, Math.PI * 2, 0, Math.PI / 2), bronce, root); caparazon.scale.set(1, 0.72, 1.35); caparazon.position.y = 0.17;
  for (const [z, k] of [[-0.3, 0.62], [0, 1], [0.3, 0.7]]) {   // costillas de la carapacha
    const rib = add(new THREE.TorusGeometry(0.343, 0.009, 6, 36, Math.PI), oscuro, root); rib.position.set(0, 0.17, z * 1.0); rib.scale.set(k, 0.72 * k, 1);
  }
  for (const s of [-1, 1]) {   // «ojos» + visera
    const ojo = add(new THREE.SphereGeometry(0.05, 16, 12), ojoMat, root); ojo.position.set(s * 0.13, 0.2, 0.43);
    const aro = add(new THREE.TorusGeometry(0.052, 0.01, 6, 18), marfil, root); aro.position.copy(ojo.position); aro.rotation.y = 0;
  }
  const visera = add(new THREE.BoxGeometry(0.4, 0.012, 0.09), marfil, root); visera.position.set(0, 0.275, 0.4); visera.rotation.x = -0.25;
  for (const s of [-1, 1]) for (const z of [-0.34, 0, 0.34]) {   // seis ruedas con llanta y cubo
    const piv = new THREE.Group(); piv.position.set(s * 0.4, 0.09, z * 1.05); root.add(piv);
    const rueda = new THREE.Group(); piv.add(rueda); ruedas.push(rueda);
    const llanta = add(new THREE.CylinderGeometry(0.09, 0.09, 0.075, 22), goma, rueda); llanta.rotation.z = Math.PI / 2;
    const cubo = add(new THREE.CylinderGeometry(0.045, 0.045, 0.082, 12), bronce, rueda); cubo.rotation.z = Math.PI / 2;
    for (let k = 0; k < 3; k++) { const t = add(new THREE.BoxGeometry(0.082, 0.012, 0.16), oscuro, rueda); t.rotation.x = k * Math.PI / 3; }
    barra(root, [s * 0.3, 0.16, z * 1.05], [s * 0.4, 0.1, z * 1.05], 0.012, oscuro);
  }
  const antena = barra(root, [-0.15, 0.3, -0.38], [-0.2, 0.62, -0.42], 0.004, oscuro);
  add(new THREE.SphereGeometry(0.014, 8, 6), ojoMat, root).position.set(-0.2, 0.62, -0.42);
  const taladro = new THREE.Group(); taladro.position.set(0, 0.09, 0.45); root.add(taladro);
  const punta = add(new THREE.ConeGeometry(0.022, 0.1, 10), marfil, taladro); punta.rotation.x = Math.PI / 2;
  const luz = luzEstado(root, [0, 0.29, -0.2]);
  const faro = faroNoche(root, [0, 0.22, 0.4], [0, 0.04, 1.4]);
  const rayo = rayoMuestreo(root, [0, 0.07, 0.56]);
  root.userData = { ruedas, luz, faro, rayo, animar(dt, t, ctx = {}) {
    const moving = !!ctx.moviendo, v = Math.max(0, Math.min(1, Number(ctx.velocidad) || 0));
    if (moving) for (const r of ruedas) r.rotation.x += dt * (2.8 + v * 6);
    ojoMat.emissiveIntensity = ctx.estado === "MODO_SEGURO" ? 0.25 : 0.9 + 0.3 * Math.sin(t * 3);
    taladro.position.z += ((ctx.muestreando ? 0.58 : 0.45) - taladro.position.z) * Math.min(1, dt * 5);
    if (ctx.muestreando) punta.rotation.y += dt * 25;
    estado(luz, ctx, t);
  } };
  return root;
}

// ---------------------------------------------------------------------------------------------------
// ARAÑA-6: caminante hexápodo con cuerpo en disco, cúpula sensora y marcha en trípode (tres patas se mueven a la vez).
function crearRoverOruga(THREE) {
  const root = new THREE.Group(); root.name = "ARES-X ARAÑA-6";
  const { std, add, barra, luzEstado, faroNoche, rayoMuestreo, estado } = _utilesRover(THREE);
  const grafito = std(0x2a2f36, 0.55, 0.42), verde = std(0x2fb7a6, 0.5, 0.35), cobre = std(0xe2a23a, 0.8, 0.3), marfil = std(0xe9e2cf, 0.25, 0.45);
  const vidrio = std(0x0b2a3a, 0.2, 0.12, { emissive: 0x1a8fc0, emissiveIntensity: 0.7, transparent: true, opacity: 0.85 });
  const cuerpo = new THREE.Group(); cuerpo.position.y = 0.34; root.add(cuerpo);
  const disco = add(new THREE.SphereGeometry(0.2, 28, 14), grafito, cuerpo); disco.scale.set(1.1, 0.5, 1.1);
  const cupula = add(new THREE.SphereGeometry(0.11, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), vidrio, cuerpo); cupula.position.y = 0.07;
  const anillo = add(new THREE.TorusGeometry(0.22, 0.014, 8, 36), verde, cuerpo); anillo.rotation.x = Math.PI / 2; anillo.position.y = -0.01;
  const sensor = add(new THREE.SphereGeometry(0.035, 12, 10), vidrio, cuerpo); sensor.position.set(0, 0.0, 0.2);
  const mastil = barra(cuerpo, [0.08, 0.08, -0.08], [0.1, 0.3, -0.1], 0.005, grafito);
  const plato = add(new THREE.SphereGeometry(0.06, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), marfil, cuerpo); plato.position.set(0.1, 0.3, -0.1); plato.rotation.x = -0.7;
  const patas = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6;
    const cadera = new THREE.Group(); cadera.position.set(Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18); cadera.rotation.y = a - Math.PI / 2; cuerpo.add(cadera);
    const alza = new THREE.Group(); cadera.add(alza);   // +x local = hacia afuera de la pata
    barra(alza, [0, 0, 0], [0.2, 0.09, 0], 0.011, verde);
    barra(alza, [0.2, 0.09, 0], [0.34, -0.34, 0], 0.009, grafito);
    const pie = add(new THREE.SphereGeometry(0.02, 8, 6), cobre, alza); pie.position.set(0.34, -0.34, 0);
    const rodilla = add(new THREE.SphereGeometry(0.018, 8, 6), cobre, alza); rodilla.position.set(0.2, 0.09, 0);
    patas.push({ cadera, alza, base: a - Math.PI / 2, grupo: i % 2 });
  }
  const luz = luzEstado(cuerpo, [0, 0.14, -0.06]);
  const faro = faroNoche(cuerpo, [0, 0.02, 0.22], [0, -0.3, 1.3]);
  const rayo = rayoMuestreo(root, [0, 0.1, 0.46]);
  let fase = 0;
  root.userData = { ruedas: [], luz, faro, rayo, animar(dt, t, ctx = {}) {
    const moving = !!ctx.moviendo, v = Math.max(0, Math.min(1, Number(ctx.velocidad) || 0));
    fase += dt * (moving ? 7 + v * 7 : 0);
    for (const p of patas) {
      const ph = fase + p.grupo * Math.PI, sw = moving ? Math.sin(ph) * 0.3 : 0, lift = moving ? Math.max(0, Math.cos(ph)) * 0.35 : 0;
      p.cadera.rotation.y = p.base + sw; p.alza.rotation.z = lift;
    }
    cuerpo.position.y = 0.34 + (moving ? Math.abs(Math.sin(fase)) * 0.012 : Math.sin(t * 1.5) * 0.004);
    cupula.rotation.y += dt * 0.8; plato.rotation.y = Math.sin(t * 0.4) * 0.6;
    vidrio.emissiveIntensity = ctx.estado === "MODO_SEGURO" ? 0.2 : 0.6 + 0.25 * Math.sin(t * 3);
    estado(luz, ctx, t);
  } };
  return root;
}

// ---------------------------------------------------------------------------------------------------
// MANTA-3: plataforma triangular sobre tres ruedas esféricas omnidireccionales, con un abanico solar que gira en el mástil.
function crearRover(THREE) {
  const root = new THREE.Group(); root.name = "ARES-X MANTA-3";
  const { std, add, barra, luzEstado, faroNoche, rayoMuestreo, estado } = _utilesRover(THREE);
  const blanco = std(0xeae6da, 0.3, 0.4), naranja = std(0xe0642a, 0.4, 0.42), grafito = std(0x22262c, 0.5, 0.5), solar = std(0x1d2a66, 0.5, 0.28, { emissive: 0x0a1240, emissiveIntensity: 0.4 });
  const goma = std(0x14171a, 0.05, 0.85), cian = std(0x0a2a38, 0.2, 0.15, { emissive: 0x19c6ff, emissiveIntensity: 1.1 });
  const ruedas = [];
  const placa = add(new THREE.CylinderGeometry(0.33, 0.33, 0.07, 3), blanco, root); placa.position.y = 0.2;
  const filo = add(new THREE.CylinderGeometry(0.335, 0.335, 0.018, 3), naranja, root); filo.position.y = 0.2 - 0.04;
  const tapa = add(new THREE.CylinderGeometry(0.2, 0.26, 0.05, 3), grafito, root); tapa.position.y = 0.255;
  const vertices = [[0, 0.33], [Math.sin(2 * Math.PI / 3) * 0.33, Math.cos(2 * Math.PI / 3) * 0.33], [Math.sin(4 * Math.PI / 3) * 0.33, Math.cos(4 * Math.PI / 3) * 0.33]];
  for (const [x, z] of vertices) {   // rueda esférica en cada vértice
    const piv = new THREE.Group(); piv.position.set(x * 0.92, 0.11, z * 0.92); root.add(piv);
    const esfera = new THREE.Group(); piv.add(esfera); ruedas.push(esfera);
    add(new THREE.SphereGeometry(0.11, 20, 14), goma, esfera);
    const banda = add(new THREE.TorusGeometry(0.11, 0.012, 6, 24), naranja, esfera);
    const banda2 = add(new THREE.TorusGeometry(0.11, 0.012, 6, 24), naranja, esfera); banda2.rotation.y = Math.PI / 2;
    barra(root, [x * 0.7, 0.2, z * 0.7], [x * 0.92, 0.17, z * 0.92], 0.014, grafito);
  }
  const mastil = barra(root, [0, 0.28, 0], [0, 0.56, 0], 0.012, grafito);
  const abanico = new THREE.Group(); abanico.position.y = 0.6; root.add(abanico);
  for (let i = 0; i < 5; i++) {   // aspas solares en abanico
    const pivote = new THREE.Group(); pivote.rotation.y = i * Math.PI * 2 / 5; abanico.add(pivote);
    const aspa = add(new THREE.BoxGeometry(0.24, 0.008, 0.1), solar, pivote); aspa.position.set(0.14, 0, 0); aspa.rotation.z = 0.18;
    add(new THREE.BoxGeometry(0.24, 0.01, 0.008), naranja, pivote).position.set(0.14, 0.004, 0.05);
  }
  add(new THREE.SphereGeometry(0.03, 12, 8), naranja, abanico);
  const mentón = add(new THREE.ConeGeometry(0.05, 0.12, 8), cian, root); mentón.position.set(0, 0.18, 0.4); mentón.rotation.x = Math.PI / 2;
  const luz = luzEstado(root, [0, 0.3, -0.12]);
  const faro = faroNoche(root, [0, 0.27, 0.3], [0, 0.04, 1.3]);
  const rayo = rayoMuestreo(root, [0, 0.12, 0.52]);
  root.userData = { ruedas, luz, faro, rayo, animar(dt, t, ctx = {}) {
    const moving = !!ctx.moviendo, v = Math.max(0, Math.min(1, Number(ctx.velocidad) || 0));
    if (moving) for (const r of ruedas) r.rotation.x += dt * (3.2 + v * 6.5);
    abanico.rotation.y += dt * (ctx.estado === "MODO_SEGURO" ? 0.3 : 1.1 + (Math.max(0, Math.min(1, ctx.noche || 0)) < 0.5 ? 0.8 : 0));
    cian.emissiveIntensity = ctx.muestreando ? 1.8 : 0.9 + 0.3 * Math.sin(t * 3);
    estado(luz, ctx, t);
  } };
  return root;
}

function crearSonda(THREE) {
  // Diseño original ARES-X: AEROS-3 «Trébol». Tres celdas de gas elipsoidales en trébol unidas por un anillo
  // estructural, góndola lenticular colgada de un huso central, tres hélices entubadas a 120° y una sonda colgante
  // de muestreo. Origen en la punta inferior de la sonda colgante; altura total ≈ 1,45; frente hacia +Z.
  const root = new THREE.Group(); root.name = "ARES-X AEROS-3 Trébol";
  const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const celdaMat = new THREE.MeshPhysicalMaterial({ color: 0x2fb7a6, metalness: 0.35, roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.25 });
  const bandaMat = std(0xf0e6c8, 0.3, 0.4), cobre = std(0xe2a23a, 0.8, 0.3), grafito = std(0x232a30, 0.45, 0.5);
  const marfil = std(0xefe9d6, 0.25, 0.42), solarMat = std(0x1d2a66, 0.5, 0.28, { emissive: 0x0a1240, emissiveIntensity: 0.4 });
  const ledMat = std(0x39f18a, 0.1, 0.2, { emissive: 0x16c060, emissiveIntensity: 1.2 });
  const ruedas = [];
  const add = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };
  const barra = (a, b, parent, r = 0.006, mat = grafito) => {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
    const m = add(new THREE.CylinderGeometry(r, r, d.length(), 8), mat, parent);
    m.position.copy(va.add(vb).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
  };

  // ---- tres celdas de gas en trébol (cada una con banda ecuatorial y casquete superior)
  const globo = new THREE.Group(); globo.position.y = 0.98; root.add(globo);
  const RADIO = 0.21;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 2, cx = Math.cos(a) * RADIO, cz = Math.sin(a) * RADIO;
    const celda = add(new THREE.SphereGeometry(0.2, 32, 22), celdaMat, globo); celda.position.set(cx, 0, cz); celda.scale.set(1, 1.28, 1);
    const banda = add(new THREE.TorusGeometry(0.2, 0.012, 8, 36), bandaMat, globo); banda.position.set(cx, -0.02, cz); banda.rotation.x = Math.PI / 2;
    const tapa = add(new THREE.CylinderGeometry(0.03, 0.04, 0.025, 14), cobre, globo); tapa.position.set(cx, 0.255, cz);
    const boquilla = add(new THREE.CylinderGeometry(0.02, 0.03, 0.05, 12), grafito, globo); boquilla.position.set(cx, -0.265, cz);
  }
  // anillo estructural y radios hacia el huso central
  const anillo = add(new THREE.TorusGeometry(RADIO, 0.012, 8, 48), cobre, root); anillo.rotation.x = Math.PI / 2; anillo.position.y = 0.70;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 2;
    barra([Math.cos(a) * RADIO, 0.70, Math.sin(a) * RADIO], [0, 0.66, 0], root, 0.007);
    barra([Math.cos(a) * RADIO, 0.70, Math.sin(a) * RADIO], [Math.cos(a) * RADIO, 0.74, Math.sin(a) * RADIO], root, 0.006);
  }
  // techo solar triangular sobre el trébol
  const techo = add(new THREE.CylinderGeometry(0.26, 0.26, 0.012, 3), solarMat, root); techo.position.y = 1.31; techo.rotation.y = Math.PI / 2;
  barra([0, 1.0, 0], [0, 1.31, 0], root, 0.008, cobre);
  const baliza = add(new THREE.SphereGeometry(0.014, 10, 8), std(0xff4040, 0.1, 0.3, { emissive: 0xff2020, emissiveIntensity: 1 }), root);
  baliza.position.set(0, 1.335, 0);

  // ---- góndola lenticular colgada de un huso central
  const gondola = new THREE.Group(); gondola.position.y = 0.40; root.add(gondola);
  barra([0, 0.26, 0], [0, 0.07, 0], gondola, 0.012);
  const lente = add(new THREE.SphereGeometry(0.15, 28, 16), marfil, gondola); lente.scale.set(1, 0.42, 1);
  const cinta = add(new THREE.TorusGeometry(0.15, 0.011, 8, 40), cobre, gondola); cinta.rotation.x = Math.PI / 2; cinta.position.y = -0.005;
  const domo = add(new THREE.SphereGeometry(0.055, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0x0b2a3a, 0.2, 0.1, { emissive: 0x0a5a78, emissiveIntensity: 0.5 }), gondola);
  domo.position.y = 0.045;
  const ojo = add(new THREE.SphereGeometry(0.03, 16, 10), std(0x0b1d2a, 0.3, 0.1, { emissive: 0x1a8fc0, emissiveIntensity: 0.8 }), gondola);
  ojo.position.set(0, 0.0, 0.14); ojo.scale.set(1, 0.7, 0.45);
  const luz = add(new THREE.SphereGeometry(0.016, 12, 8), ledMat, gondola); luz.position.set(0.07, 0.03, 0.12);
  // tres hélices entubadas a 120°
  const helices = [];
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + Math.PI / 2 + Math.PI, px = Math.cos(a) * 0.22, pz = Math.sin(a) * 0.22;
    barra([Math.cos(a) * 0.1, -0.005, Math.sin(a) * 0.1], [px, -0.005, pz], gondola, 0.008);
    const ducto = add(new THREE.TorusGeometry(0.055, 0.009, 8, 28), grafito, gondola); ducto.rotation.x = Math.PI / 2; ducto.position.set(px, -0.005, pz);
    const buje = new THREE.Group(); buje.position.set(px, -0.005, pz); gondola.add(buje);
    add(new THREE.SphereGeometry(0.012, 10, 8), cobre, buje);
    for (let k = 0; k < 4; k++) { const p = add(new THREE.BoxGeometry(0.012, 0.004, 0.05), marfil, buje); p.rotation.y = k * Math.PI / 2; p.translateZ(0.027); }
    helices.push(buje); ruedas.push(buje);
  }
  // ---- sonda colgante de muestreo
  const colgante = new THREE.Group(); colgante.position.y = 0.26; root.add(colgante);
  barra([0, 0, 0], [0, -0.2, 0], colgante, 0.004);
  const sensor = add(new THREE.ConeGeometry(0.028, 0.075, 6), cobre, colgante); sensor.position.y = -0.225; sensor.rotation.x = Math.PI;
  for (const s of [-1, 1]) { const aleta = add(new THREE.BoxGeometry(0.05, 0.002, 0.03), grafito, colgante); aleta.position.set(s * 0.03, -0.19, 0); }
  const faro = new THREE.PointLight(0xffe2b8, 0, 4.5, 1.6); faro.position.set(0, -0.05, 0.05); gondola.add(faro);
  const rayo = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.05, 1.1, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x66d9ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  rayo.position.y = -0.45; root.add(rayo);
  root.userData = {
    ruedas, luz, faro, rayo,
    animar(dt, t, ctx = {}) {
      const v = Math.max(0, Math.min(1, ctx.velocidad || 0)), giro = (ctx.moviendo ? 16 + v * 24 : 5) * dt;
      for (const h of helices) h.rotation.y += giro;
      gondola.rotation.z = Math.sin(t * 0.9) * 0.04; gondola.rotation.x = Math.sin(t * 0.7 + 1) * 0.035 + (ctx.moviendo ? -0.05 : 0);
      colgante.rotation.z = Math.sin(t * 1.1 + 0.5) * 0.12;
      globo.scale.setScalar(1 + Math.sin(t * 0.8) * 0.01);
      globo.rotation.y = Math.sin(t * 0.25) * 0.12;
      const seguro = ctx.estado === "MODO_SEGURO" || ctx.estado === "FRACASO";
      luz.material.color.set(seguro ? 0xff4036 : ctx.muestreando ? 0x58cfff : 0x39f18a);
      luz.material.emissiveIntensity = 0.6 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4.5));
      baliza.visible = Math.sin(t * 6) > 0.2;
      faro.intensity = Math.max(0, Math.min(1, ctx.noche || 0)) * 2.4;
      rayo.material.opacity = ctx.muestreando ? 0.3 + 0.25 * Math.sin(t * 11) ** 2 : 0;
      rayo.visible = rayo.material.opacity > 0.01;
    },
  };
  return root;
}

function crearNave(THREE) {
  // Nave de transferencia vertical (despega y aterriza de pie): fuselaje por revolución, franjas, ventanillas,
  // cuatro patas, tobera con llama animada y rampa delantera abatible. Origen en el suelo (bajo las patas),
  // morro hacia +Y, puerta y rampa hacia +Z. Altura ≈ 2,8 unidades.
  const root = new THREE.Group(); root.name = "Nave de transferencia";
  const std = (color, metalness, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
  const casco = std(0xf1f2f4, 0.3, 0.35), naranja = std(0xff7a1a, 0.2, 0.45), oscuro = std(0x23282f, 0.5, 0.45);
  const metal = std(0x9aa3ad, 0.85, 0.25), vidrio = std(0x0d2b45, 0.3, 0.08, { emissive: 0x1a6aa8, emissiveIntensity: 0.7 });
  const add = (geo, mat, parent = root) => { const o = new THREE.Mesh(geo, mat); o.castShadow = true; parent.add(o); return o; };
  const perfilCasco = new THREE.SplineCurve([[0.001, 0.55], [0.6, 0.56], [0.66, 0.8], [0.62, 1.55], [0.52, 2.1], [0.33, 2.5],
    [0.12, 2.76], [0.001, 2.84]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48)
    .map(p => new THREE.Vector2(Math.max(p.x, 0.001), p.y));
  add(new THREE.LatheGeometry(perfilCasco, 56), casco);
  const radioEn = y => { let r = 0.6; for (const p of perfilCasco) if (p.y <= y) r = p.x; return r; };
  for (const [y, h] of [[1.25, 0.08], [1.95, 0.06]]) {   // franjas naranjas
    const r = radioEn(y) * 1.012, b = add(new THREE.CylinderGeometry(r, r, h, 56, 1, true), naranja); b.position.y = y;
  }
  for (let i = 0; i < 3; i++) {   // ventanillas de cabina
    const a = Math.PI + (i - 1) * 0.55, r = radioEn(2.2) * 0.99;
    const v = add(new THREE.CircleGeometry(0.075, 20), vidrio); v.position.set(Math.sin(a) * r, 2.2, Math.cos(a) * r); v.lookAt(Math.sin(a) * 3, 2.2, Math.cos(a) * 3);
  }
  const marco = add(new THREE.BoxGeometry(0.5, 0.98, 0.04), oscuro); marco.position.set(0, 1.08, 0.655);   // marco de la escotilla
  const puertaLuz = add(new THREE.BoxGeometry(0.4, 0.86, 0.02), std(0xffe2a8, 0.1, 0.6, { emissive: 0xffc06a, emissiveIntensity: 0.9 }));
  puertaLuz.position.set(0, 1.08, 0.68);
  // rampa abatible: pivote en el umbral de la puerta
  const rampa = new THREE.Group(); rampa.position.set(0, 0.62, 0.7); root.add(rampa);   // la rampa cerrada es la escotilla
  const tabla = add(new THREE.BoxGeometry(0.44, 0.03, 0.92), casco, rampa); tabla.position.z = 0.46;
  for (let k = 0; k < 6; k++) { const r = add(new THREE.BoxGeometry(0.4, 0.012, 0.03), oscuro, rampa); r.position.set(0, 0.02, 0.1 + k * 0.15); }
  // patas y aletas
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
    const va = new THREE.Vector3(s * 0.55, 0.95, c * 0.55), vb = new THREE.Vector3(s * 1.0, 0.06, c * 1.0), d = vb.clone().sub(va);
    const pata = add(new THREE.CylinderGeometry(0.035, 0.045, d.length(), 10), metal);
    pata.position.copy(va.clone().add(vb).multiplyScalar(0.5)); pata.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const pie = add(new THREE.CylinderGeometry(0.13, 0.15, 0.05, 18), oscuro); pie.position.set(s * 1.0, 0.025, c * 1.0);
    const aleta = add(new THREE.BoxGeometry(0.03, 0.55, 0.32), naranja); aleta.position.set(s * 0.66, 0.95, c * 0.66); aleta.rotation.y = a;
  }
  // tobera y llama
  const tobera = add(new THREE.LatheGeometry([new THREE.Vector2(0.14, 0.56), new THREE.Vector2(0.2, 0.42), new THREE.Vector2(0.33, 0.22)], 32), metal);
  tobera.material = metal.clone(); tobera.material.side = THREE.DoubleSide;
  const llamaExt = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.7, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a2a,
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  llamaExt.rotation.x = Math.PI; llamaExt.position.y = 0.22 - 0.85; root.add(llamaExt);
  const llamaInt = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff1b8,
    transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  llamaInt.rotation.x = Math.PI; llamaInt.position.y = 0.22 - 0.5; root.add(llamaInt);
  const luzMotor = new THREE.PointLight(0xff9a40, 0, 9, 1.6); luzMotor.position.y = -0.1; root.add(luzMotor);
  const antena = add(new THREE.CylinderGeometry(0.008, 0.008, 0.3), metal); antena.position.y = 2.98;
  const baliza = add(new THREE.SphereGeometry(0.03, 10, 8), std(0xff3030, 0.1, 0.3, { emissive: 0xff2020, emissiveIntensity: 1.2 })); baliza.position.y = 3.14;
  root.userData = {
    rampa, llama: llamaExt, luzMotor,
    animar(dt, t, ctx = {}) {
      const e = Math.max(0, Math.min(1, ctx.empuje || 0)), f = 0.85 + 0.15 * Math.sin(t * 40) + 0.08 * Math.sin(t * 73);
      llamaExt.material.opacity = 0.75 * e; llamaInt.material.opacity = 0.95 * e;
      llamaExt.scale.set(1, (0.4 + 0.8 * e) * f, 1); llamaInt.scale.set(1, (0.4 + 0.8 * e) * f, 1);
      llamaExt.position.y = 0.22 - 0.85 * llamaExt.scale.y; llamaInt.position.y = 0.22 - 0.5 * llamaInt.scale.y;
      llamaExt.visible = llamaInt.visible = e > 0.01;
      luzMotor.intensity = 6 * e * f;
      const abierta = Math.max(0, Math.min(1, ctx.rampa || 0));
      rampa.rotation.x = -Math.PI / 2 + (Math.PI / 2 + 0.76) * abierta;   // cerrada (vertical) → apoyada en el suelo
      puertaLuz.visible = abierta > 0.05;
      baliza.visible = Math.sin(t * 6) > 0;
    },
  };
  root.userData.animar(0, 0, { empuje: 0, rampa: 0 });
  return root;
}


function crearDron(THREE) {
  const root=new THREE.Group(); root.name="Dron acompañante";
  const material=(color,extra={})=>new THREE.MeshStandardMaterial({color,metalness:.35,roughness:.42,...extra});
  const dark=material(0x26333b), shell=material(0xd7b84d), rotorMat=material(0x26313a), ledMat=material(0x39f5b0,{emissive:0x159c68,emissiveIntensity:1.4});
  const mesh=(geo,mat,parent=root)=>{const m=new THREE.Mesh(geo,mat);parent.add(m);m.castShadow=true;return m;};
  mesh(new THREE.BoxGeometry(.12,.045,.12),shell); const rotors=[];
  for(const x of [-1,1])for(const z of [-1,1]){const arm=mesh(new THREE.CylinderGeometry(.008,.008,.11,8),dark);arm.rotation.z=Math.PI/2;arm.position.set(x*.055,0,z*.055);const rotor=new THREE.Group();rotor.position.set(x*.11,.012,z*.11);root.add(rotor);mesh(new THREE.CylinderGeometry(.027,.027,.007,16),rotorMat,rotor);for(let j=0;j<2;j++){const blade=mesh(new THREE.BoxGeometry(.072,.003,.012),dark,rotor);blade.rotation.y=j*Math.PI/2;}rotors.push(rotor);}
  const nav=mesh(new THREE.SphereGeometry(.012,12,8),ledMat);nav.position.set(0,.028,.055);
  const scanMat=new THREE.MeshBasicMaterial({color:0x42d9ff,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
  const scan=mesh(new THREE.ConeGeometry(.16,.42,24,1,true),scanMat);scan.position.y=-.23;scan.rotation.x=Math.PI;
  const home=new THREE.Vector3();
  root.userData.animar=(dt,t,ctx={})=>{const exploring=!!ctx.explorando,target=exploring&&ctx.objetivo?.isVector3?ctx.objetivo.clone():ctx.base?.isVector3?ctx.base.clone().add(new THREE.Vector3(0,.32,0)):home.clone();if(exploring)target.y+=.045*Math.sin(t*3.2);const k=Math.min(1,dt*(exploring?2.2:3.8));root.position.lerp(target,k);root.position.y+=exploring?.012*Math.sin(t*7)*Math.min(1,dt*8):-Math.min(.025,dt*.08);root.rotation.z+=(exploring?.045*Math.sin(t*2):0-root.rotation.z)*k;for(const rotor of rotors)rotor.rotation.y+=dt*(exploring?42:20);scan.visible=exploring;scan.material.opacity=exploring?.12+.12*(.5+.5*Math.sin(t*8)):0;nav.material.emissiveIntensity=exploring?1.4+.8*Math.sin(t*9):.4;};
  return root;
}
