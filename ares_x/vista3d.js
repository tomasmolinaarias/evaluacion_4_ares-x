// ARES-X · escena 3D en vivo (Three.js). Solo dibuja: el estado viene de la simulación en Python.
const THREE_URL = "https://esm.sh/three@0.170.0";
const ORBIT_URL = "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";
const RES = 4;                 // vértices por celda en la malla de relieve
const ESC_ALTURA = 0.09;       // metros -> unidades de escena (1 celda = 1 unidad = 5 m); relieve ~2x exagerado
const EVENTOS = ["tormenta_polvo", "sismo", "meteorito", "forzar_noche", "forzar_dia", "bateria_baja",
  "senal_anomala", "desprendimiento", "apagon_comunicaciones", "contacto_ficticio", "rafaga_viento",
  "corrosion_acida", "erupcion_volcanica", "geiser", "fallo_sensor:lidar", "fallo_sensor:camara", "restaurar_sensor:lidar"];
const COLOR_ESTADO = { EXPLORACION: "#2ea043", ALERTA: "#d29922", REPLANIFICACION: "#a371f7", MUESTREO: "#58a6ff",
  REFUGIO: "#3fb950", MODO_SEGURO: "#f85149", PAUSADA: "#8b949e", EXITO: "#3fb950", FRACASO: "#f85149",
  ABORTADA: "#db6d28", CONFIGURACION: "#8b949e" };

function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function ruido(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
function fmt(v, d = 1) { return v === null || v === undefined ? "—" : Number(v).toFixed(d); }

async function render({ model, el: host }) {
  const root = el("div", "ax3d-root");
  root.style.height = (model.get("alto") || 600) + "px";
  host.appendChild(root);
  const modoApp = model.get("modo_app") === true;
  const viewport = modoApp ? el("div", "ax-viewport") : root;
  if (modoApp) root.append(viewport);
  let interfaz = null, colocandoBarranco = false, colocandoObjetivo = false, barrancoElegido = null;
  let THREE, OrbitControls, __ENTORNO, __ROVER, __AUDIO, __EXTRAS, __LOGROS, __BASE, __HOLO, __CINE, __INTRO, __FINAL, __COMP, __DEF, __MARCAS, __SEN, __MAQ, __TV, __FORM, __INC, __EVO, clasesPost = null;
  try {
    THREE = await import(THREE_URL);
    ({ OrbitControls } = await import(ORBIT_URL));
    __ENTORNO = __modEntorno(THREE); __ROVER = __modRover(THREE);
    __AUDIO = typeof __modAudio === "function" ? __modAudio() : null;
    __EXTRAS = typeof __modExtras === "function" ? __modExtras(THREE) : null;
    __LOGROS = typeof __modLogros === "function" ? __modLogros() : null;
    __BASE = typeof __modBase === "function" ? __modBase(THREE) : null;
    __HOLO = typeof __modHolo === "function" ? __modHolo(THREE) : null;
    __CINE = typeof __modCine === "function" ? __modCine(THREE) : null;
    __INTRO = typeof __modIntro === "function" ? __modIntro(THREE, OrbitControls) : null;
    __FINAL = typeof __modFinal === "function" ? __modFinal() : null;
    __COMP = typeof __modCompanero === "function" ? __modCompanero(THREE) : null;
    __DEF = typeof __modDefensa === "function" ? __modDefensa() : null;
    __MARCAS = typeof __modMarcas === "function" ? __modMarcas(THREE) : null;
    __SEN = typeof __modSenales === "function" ? __modSenales(THREE) : null;
    __MAQ = typeof __modMaqueta === "function" ? __modMaqueta(THREE) : null;
    __TV = typeof __modTarjetaViaje === "function" ? __modTarjetaViaje() : null;
    __FORM = typeof __modFormaciones === "function" ? __modFormaciones(THREE) : null;
    __INC = typeof __modIncertidumbre === "function" ? __modIncertidumbre(THREE) : null;
    __EVO = typeof __modEvolucion === "function" ? __modEvolucion(THREE) : null;
  } catch (e) {
    root.appendChild(el("div", "ax3d-error", "No se pudo cargar Three.js desde el CDN (la vista 3D necesita internet en el navegador). " +
      "La simulación sigue funcionando y las demás pestañas muestran todo en 2D.<br><small>" + e + "</small>"));
    return () => {};
  }

  // Modo simple (por defecto): sin intro del sistema solar, cine/post-proceso, sonido, logros ni dron. Solo presentación.
  const MODO_SIMPLE = model.get("modo_simple") !== false;
  if (MODO_SIMPLE) { __INTRO = null; __CINE = null; __AUDIO = null; __LOGROS = null; }
  if (__CINE) {   // post-producción opcional: si el CDN falla, la escena se dibuja igual sin efectos
    try {
      const pp = n => import(`${THREE_URL}/examples/jsm/postprocessing/${n}.js`);
      const [ec, rp, ub, bp, sp, op] = await Promise.all(["EffectComposer", "RenderPass", "UnrealBloomPass", "BokehPass", "ShaderPass", "OutputPass"].map(pp));
      clasesPost = { EffectComposer: ec.EffectComposer, RenderPass: rp.RenderPass, UnrealBloomPass: ub.UnrealBloomPass,
        BokehPass: bp.BokehPass, ShaderPass: sp.ShaderPass, OutputPass: op.OutputPass };
    } catch (e) { clasesPost = null; }
  }
  // ---------------------------------------------------------------- renderizador, escena, cámara
  const renderer = new THREE.WebGLRenderer({ antialias: window.devicePixelRatio < 1.5, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));   // más resolución cuesta mucho y casi no se nota
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;   // más barato que PCFSoft
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  viewport.appendChild(renderer.domElement);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(50, 1, 0.05, 600);
  camara.position.set(14, 14, 18);
  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true; controles.dampingFactor = 0.08;
  const director = __CINE ? __CINE.crearDirector(THREE, camara, controles) : null;
  const postpro = __CINE && clasesPost ? __CINE.crearPostpro(THREE, renderer, clasesPost) : null;
  const holo = __HOLO ? __HOLO.crearHolograma(THREE, escena) : null;
  let relojMundo = performance.now(), hologramas = true, dronActivo = !(model.get("modo_simple") !== false), dron = null, suciedad = 0;
  const expresion = { emocion: "neutral", hasta: 0, mirar: null, mirarHasta: 0 };
  const momentos = [], capturasPendientes = [];
  let finalMostrado = false, pantallaFinal = null, intro = null, logrosInicio = new Set();
  const calidad = { t: -3, cuadros: 0, nivel: 0 };
  controles.minDistance = 1.2; controles.maxDistance = 160; controles.maxPolarAngle = Math.PI * 0.49;
  // ---------------------------------------------------------------- estado local
  let mundo = null, estado = null, n = 24, entorno = null;
  const grupoMundo = new THREE.Group();
  escena.add(grupoMundo);
  const objetos = { objetivos: new Map(), refugios: [], confirmados: new THREE.Group(), dinamicos: new THREE.Group(),
    planRuta: null, ejecRuta: null };
  escena.add(objetos.confirmados, objetos.dinamicos);
  let niebla = true, modoCam = "seguir", hudVisible = true, fichaVisible = false, ultimoPaso = -1;
  const etiquetas = [];
  const celdaAMundo = (r, c) => new THREE.Vector3(c + 0.5 - n / 2, 0, r + 0.5 - n / 2);
  // relieve, cielo, luces y rasgos los dibuja el módulo de entorno (vista3d_entorno.js)
  const alturaCont = (x, z) => (entorno ? entorno.alturaCont(x, z) : 0);
  function aplicarNiebla() { if (entorno && estado) entorno.aplicarNiebla(estado.observada || "", niebla); }

  // ---------------------------------------------------------------- modelos
  const metal = new THREE.MeshStandardMaterial({ color: 0xd8dde3, metalness: 0.7, roughness: 0.35 });
  const oscuro = new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.3, roughness: 0.7 });
  let rover = null;
  const anim = { desde: new THREE.Vector3(), hacia: new THREE.Vector3(), t0: 0, dur: 600, rumboDesde: 0, rumboHacia: 0,
    caida: false, vuelco: false, mover: false };

  function construirRefugios() {
    for (const r of objetos.refugios) grupoMundo.remove(r);
    objetos.refugios = [];
    for (const [i, rc] of mundo.refugios.entries()) {
      if (__BASE) {   // base y refugios con antenas, paneles y luces (vista3d_base.js)
        const p = celdaAMundo(rc[0], rc[1]), g = __BASE.crearBase(THREE, { principal: i === 0, color: i === 0 ? 0x00b4d8 : 0x3fb950 });
        g.scale.setScalar(0.62); g.position.set(p.x, alturaCont(p.x, p.z) + 0.02, p.z);
        grupoMundo.add(g); objetos.refugios.push(g); continue;
      }
      const g = new THREE.Group(), p = celdaAMundo(rc[0], rc[1]);
      const plataforma = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 0.06, 24), oscuro); g.add(plataforma);
      const cupula = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.45, metalness: 0.2, roughness: 0.1 }));
      cupula.position.y = 0.03; g.add(cupula);
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 8, 32), new THREE.MeshBasicMaterial({ color: i === 0 ? 0x00b4d8 : 0x3fb950 }));
      anillo.rotation.x = Math.PI / 2; anillo.position.y = 0.05; g.add(anillo);
      const luz = new THREE.PointLight(i === 0 ? 0x66d9ff : 0x7dff9b, 1.2, 3); luz.position.y = 0.5; g.add(luz);
      g.position.set(p.x, alturaCont(p.x, p.z) + 0.02, p.z);
      g.userData = { anillo };
      grupoMundo.add(g); objetos.refugios.push(g);
    }
  }

  function actualizarObjetivos() {
    const vistos = new Set();
    for (const o of estado.objetivos) {
      vistos.add(o.id);
      let g = objetos.objetivos.get(o.id);
      const senal = o.tipo === "senal_anomala";
      if (!g) {
        g = new THREE.Group();
        const cristal = new THREE.Mesh(new THREE.OctahedronGeometry(0.17),
          new THREE.MeshStandardMaterial({ color: senal ? 0xff4fd8 : 0xfff2a8, emissive: senal ? 0xaa1088 : 0x997a10, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.2 }));
        cristal.position.y = 0.45; cristal.castShadow = true; g.add(cristal);
        const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4), oscuro); poste.position.y = 0.2; g.add(poste);
        if (senal) {
          const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 6, 16, 1, true),
            new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
          haz.position.y = 3; g.add(haz); g.userData.haz = haz;
        }
        const p = celdaAMundo(o.pos[0], o.pos[1]);
        g.position.set(p.x, alturaCont(p.x, p.z), p.z);
        g.userData.cristal = cristal;
        grupoMundo.add(g); objetos.objetivos.set(o.id, g);
        const lab = el("div", "ax3d-label" + (senal ? " senal" : ""), senal ? `${o.id} · señal anómala (no confirma vida)` : `${o.id} · valor ${o.valor}`);
        viewport.appendChild(lab); etiquetas.push({ obj: g, div: lab, dy: 0.75, id: o.id });
      }
      const m = g.userData.cristal.material;
      if (o.muestreado) { m.color.set(0x8bd17c); m.emissive.set(0x1d5a10); m.emissiveIntensity = 0.5; }
    }
    for (const [id, g] of objetos.objetivos) if (!vistos.has(id)) { grupoMundo.remove(g); objetos.objetivos.delete(id); }
  }

  const geoCono = new THREE.ConeGeometry(0.12, 0.3, 4), matPeligro = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
  function actualizarConfirmados() {
    objetos.confirmados.clear();
    for (const [r, c] of estado.confirmados) {
      const p = celdaAMundo(r, c), cono = new THREE.Mesh(geoCono, matPeligro);
      cono.rotation.x = Math.PI; cono.position.set(p.x, Math.max(alturaCont(p.x, p.z), 0) + 0.9, p.z);
      objetos.confirmados.add(cono);
    }
  }
  function crearOvni() {   // visitante de FICCIÓN: platillo original con domo, anillo de luces y haz tractor
    const g = new THREE.Group(); g.name = "Visitante (FICCIÓN)";
    const casco = new THREE.Mesh(new THREE.SphereGeometry(0.62, 28, 14), new THREE.MeshStandardMaterial({ color: 0xb8c2cc, metalness: 0.85, roughness: 0.28 }));
    casco.scale.set(1, 0.22, 1);
    const domo = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x7dffb0, emissive: 0x1fbf6a, emissiveIntensity: 0.8, transparent: true, opacity: 0.7 }));
    domo.position.y = 0.1;
    const anillo = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, col = i % 2 ? 0xff4dd2 : 0xb6ff4d;
      const luz = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: col }));
      luz.position.set(Math.cos(a) * 0.55, -0.02, Math.sin(a) * 0.55); anillo.add(luz);
    }
    const haz = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.8, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x9dffb8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    haz.position.y = -0.95;
    const foco = new THREE.PointLight(0x7dffb0, 2.5, 6); foco.position.y = -0.3;
    g.add(casco, domo, anillo, haz, foco); g.userData = { anillo, haz, fase: Math.random() * 6 };
    return g;
  }
  function actualizarDinamicos() {
    const habia = objetos.dinamicos.children.length;
    objetos.dinamicos.clear();
    for (const d of estado.dinamicos) {
      const p = celdaAMundo(d.pos[0], d.pos[1]);
      const ovni = crearOvni();
      ovni.userData.y0 = alturaCont(p.x, p.z) + 2.3; ovni.position.set(p.x, ovni.userData.y0, p.z);
      objetos.dinamicos.add(ovni);
    }
    if (!habia && objetos.dinamicos.children.length) interfaz?.mensaje?.("FICCIÓN: apareció un visitante alienígena (narrativa opcional, no es evidencia de vida). El supervisor evita su zona.");
  }

  const geoMiga = new THREE.SphereGeometry(0.07, 10, 8);
  function actualizarRutas() {
    if (objetos.planRuta) { escena.remove(objetos.planRuta); objetos.planRuta.dispose?.(); }
    if (objetos.ejecRuta) { escena.remove(objetos.ejecRuta); objetos.ejecRuta.geometry.dispose(); }
    const plan = estado.ruta_plan || [];
    if (plan.length) {
      const inst = new THREE.InstancedMesh(geoMiga, new THREE.MeshBasicMaterial({ color: 0xffb020, fog: false }), plan.length);
      const mtx = new THREE.Matrix4();
      plan.forEach(([r, c], i) => { const p = celdaAMundo(r, c); mtx.makeTranslation(p.x, alturaCont(p.x, p.z) + 0.18, p.z); inst.setMatrixAt(i, mtx); });
      objetos.planRuta = inst; escena.add(inst);
    }
    const ej = estado.ruta_ejec || [];
    if (ej.length > 1) {
      const pts = ej.map(([r, c]) => { const p = celdaAMundo(r, c); return new THREE.Vector3(p.x, alturaCont(p.x, p.z) + 0.08, p.z); });
      const curva = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.2);
      objetos.ejecRuta = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.min(pts.length * 6, 1200), 0.03, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x33d6ff, transparent: true, opacity: 0.85 }));
      escena.add(objetos.ejecRuta);
    }
  }

  // ---------------------------------------------------------------- partículas
  const texturaPunto = (() => {   // partícula redonda con borde difuminado (no cuadrados)
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.75)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  function sistema(max, color, tam, aditivo = true) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    const mat = new THREE.PointsMaterial({ color, size: tam * 1.6, map: texturaPunto, alphaTest: 0.02, transparent: true,
      opacity: 0.85, depthWrite: false, blending: aditivo ? THREE.AdditiveBlending : THREE.NormalBlending });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; escena.add(pts);
    return { pts, geo, max, vivas: [], vel: [] };
  }
  const polvoRuedas = sistema(400, 0xc9a27a, 0.07, false);
  const chispas = sistema(300, 0x9fe8ff, 0.05);
  const energia = sistema(200, 0x7dff9b, 0.06);
  const explosion = sistema(700, 0xffa040, 0.12);
  const tormenta = sistema(4000, 0xd8b48a, 0.09, false);
  const viento = sistema(600, 0xffffff, 0.05);
  tormenta.pts.material.opacity = 0;
  (function iniciarTormenta() {
    const a = tormenta.geo.attributes.position;
    for (let i = 0; i < tormenta.max; i++) a.setXYZ(i, (Math.random() - 0.5) * 40, Math.random() * 6, (Math.random() - 0.5) * 40);
    a.needsUpdate = true;
  })();
  function emitir(s, origen, n, fv) {
    for (let k = 0; k < n; k++) {
      if (s.vivas.length >= s.max) { s.vivas.shift(); s.vel.shift(); }
      s.vivas.push({ p: origen.clone().add(new THREE.Vector3((Math.random() - .5) * .2, 0, (Math.random() - .5) * .2)), vida: 1 });
      s.vel.push(fv());
    }
  }
  function actualizarSistema(s, dt, gravedad = 0, decaimiento = 0.8) {
    const a = s.geo.attributes.position;
    for (let i = s.vivas.length - 1; i >= 0; i--) {
      const q = s.vivas[i]; q.vida -= dt * decaimiento; s.vel[i].y -= gravedad * dt; q.p.addScaledVector(s.vel[i], dt);
      if (q.vida <= 0) { s.vivas.splice(i, 1); s.vel.splice(i, 1); }
    }
    for (let i = 0; i < s.max; i++) {
      const q = s.vivas[i];
      if (q) a.setXYZ(i, q.p.x, q.p.y, q.p.z); else a.setXYZ(i, 0, -999, 0);
    }
    a.needsUpdate = true;
  }
  const geiserPart = sistema(800, 0xeaf6ff, 0.09, false);
  const lava = sistema(900, 0xff6a1a, 0.24, false);    // erupción: lava y ceniza con mezcla normal (visible sobre azufre)
  const ceniza = sistema(700, 0x2a211e, 0.36, false);
  const chorros = [];   // columnas activas: emiten durante varios segundos (erupción o géiser)
  function chorro(rc, sis, cant, alto) {
    const p = celdaAMundo(rc[0], rc[1]);
    chorros.push({ sis, alto, porSeg: cant / 1.2, resto: 4.5, origen: new THREE.Vector3(p.x, alturaCont(p.x, p.z) + 0.1, p.z) });
    temblor = Math.max(temblor, 0.12);
  }
  function actualizarChorros(dt) {
    for (let i = chorros.length - 1; i >= 0; i--) {
      const c = chorros[i]; c.resto -= dt;
      const n = Math.ceil(c.porSeg * dt * (0.4 + 0.6 * Math.min(1, c.resto / 2)));
      emitir(c.sis, c.origen, n, () => new THREE.Vector3((Math.random() - .5) * 1.1, c.alto * (0.45 + Math.random() * 0.6), (Math.random() - .5) * 1.1));
      if (c.resto <= 0) chorros.splice(i, 1);
    }
  }
  const meteoros = [];
  function lanzarMeteorito(rc) {
    const p = celdaAMundo(rc[0], rc[1]);
    const destino = new THREE.Vector3(p.x, alturaCont(p.x, p.z), p.z);
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    bola.add(new THREE.PointLight(0xffa040, 4, 8));
    const ovni = objetos.dinamicos.children[0];   // si hay un visitante (ficción), él lanza el meteorito
    const origen = ovni ? ovni.position.clone().add(new THREE.Vector3(0, -0.5, 0)) : destino.clone().add(new THREE.Vector3(14, 22, -10));
    bola.position.copy(origen); escena.add(bola);
    meteoros.push({ bola, origen, destino, t: 0 });
  }

  // ---------------------------------------------------------------- HUD
  const barra = el("div", "ax3d-bar");
  const bPlay = el("button", "", "▶ Play"), bPaso = el("button", "", "» Un paso"), bReset = el("button", "", "↺ Reiniciar");
  const selCam = el("select"); for (const [v, t] of [["seguir", "Cámara: seguir rover"], ["orbital", "Cámara: libre"], ["persecucion", "Cámara: persecución"], ["primera", "Cámara: primera persona"], ["cenital", "Cámara: cenital"]]) selCam.appendChild(new Option(t, v));
  const bNiebla = el("button", "on", "Niebla de guerra"), bHud = el("button", "on", "Paneles"), bFull = el("button", "", "Pantalla completa");
  const bFicha = el("button", "", "Ficha del cuerpo");
  const selEv = el("select"); for (const e of EVENTOS) selEv.appendChild(new Option(e, e));
  const bEv = el("button", "", "Inyectar evento");
  barra.append(bPlay, bPaso, bReset, selCam, bNiebla, bHud, bFicha, selEv, bEv, bFull);
  const pFicha = el("div", "ax3d-panel ax3d-ficha"); pFicha.style.display = "none";
  bFicha.onclick = () => { fichaVisible = !fichaVisible; bFicha.classList.toggle("on", fichaVisible); pFicha.style.display = fichaVisible ? "block" : "none"; };
  const pTL = el("div", "ax3d-panel ax3d-tl"), pTR = el("div", "ax3d-panel ax3d-tr"), pBL = el("div", "ax3d-panel ax3d-bl"), pBR = el("div", "ax3d-panel ax3d-br");
  const exp = el("div", "ax3d-exp", "Inicializa la misión para comenzar."), alerta = el("div", "ax3d-alerta"), banner = el("div", "ax3d-banner");
  banner.style.display = "none";
  root.append(barra, pTL, pTR, pBL, pBR, pFicha, exp, alerta, banner);
  if (modoApp) {
    for (const e of [barra, pTL, pTR, pBL, pBR, pFicha, exp, alerta, banner]) e.hidden = true;
    interfaz = __modUI(THREE).crearInterfaz({ model, root, viewport, colores: COLOR_ESTADO, acciones: {
      camara: v => { modoCam = v; director?.activar(v === "cine"); logro({ tipo: "camara", modo: v }); },
      niebla: v => { niebla = v; aplicarNiebla(); },
      barranco: v => { colocandoBarranco = v; barrancoElegido = null; controles.enabled = !(v || colocandoObjetivo); renderer.domElement.style.cursor = (v || colocandoObjetivo) ? "crosshair" : "grab"; },
      objetivo: v => { colocandoObjetivo = v; controles.enabled = !(v || colocandoBarranco); renderer.domElement.style.cursor = (v || colocandoBarranco) ? "crosshair" : "grab"; },
      sonido: v => { if (v) audio?.activar(); audio?.silenciar(!v); },
      minimapa: v => { minimapaVisible = v; },
      hologramas: v => { hologramas = v; },
      dron: v => { dronActivo = v; },
      efectos: v => { postpro?.setActivo(v); calidad.t = -3; calidad.cuadros = 0; },
      sistemaSolar: () => abrirIntro(),
      defensa: () => abrirDefensa(),
      mapa3d: v => { maquetaVisible = v; },
      incertidumbre: v => { incertVisible = v; incert?.mostrar(v); },
      meMira: v => { meMira = v; },
      evolucion3d: async () => {   // trae del motor Python las rutas candidatas por generación y las anima sobre el terreno
        if (!evolucion || !interfaz?.consultar) return;
        interfaz.mensaje?.("Cargando la evolución del algoritmo genético…");
        try {
          const d = await interfaz.consultar("evolucion", {});
          if (!d.disponible) { interfaz.mensaje?.(d.motivo); return; }
          evolucion.cargar({ generaciones: d.generaciones, seleccionada: d.generaciones.length - 1, ganadora: d.seleccionada });
          // vista desde arriba mientras se reproduce, para ver todas las rutas; luego vuelve a la cámara anterior
          const camPrevia = modoCam; modoCam = "cenital"; director?.activar(false);
          evolucion.reproducir(); interfaz.mensaje?.(`Evolución: ${d.generaciones.length} generaciones · la ruta elegida salió en la generación ${d.seleccionada}`);
          setTimeout(() => { if (modoCam === "cenital") modoCam = camPrevia; }, d.generaciones.length * 350 + 4000);
        } catch (e) { interfaz.mensaje?.(`No se pudo cargar la evolución: ${e.message}`); }
      },
      reporte: () => descargarReporte(),
      abrirMapa: modo => abrirSelectorMapa(modo),
      hayCine: !!director, hayPost: !!postpro, hayIntro: !!__INTRO,  hayHolo: !!holo,
      logro: ev => logro(ev), listaLogros: () => logros?.lista() || [],   // se resuelven después (definidos más abajo)
      hayAudio: !!__AUDIO
    } });
  }

  // ---------------------------------------------------------------- selector de mapa 2D (destino / barranco con un clic)
  let selectorMapa = null;
  function abrirSelectorMapa(modoInicial = "objetivo") {
    if (selectorMapa) { selectorMapa.cerrar(); return; }
    let modo = modoInicial, elegido = null, hover = null, ultimoMsg = "";
    const el2 = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
    const modal = el2("div", "ax-mapa-modal"), caja = el2("div", "ax-mapa-caja");
    const cab = el2("div", "ax-mapa-cab", "<b>Elegir en el mapa</b>");
    const bDes = el2("button", "", "📍 Destino"), bBar = el2("button", "", "⛰ Barranco"), bOk = el2("button", "ax-primary", "Listo");
    cab.append(bDes, bBar, bOk);
    const lienzo = el2("canvas", "ax-mapa-lienzo"), info = el2("div", "ax-mapa-info"), pie = el2("div", "ax-mapa-pie");
    const leyenda = el2("div", "ax-mapa-leyenda",
      '<span><i style="background:#4f6a46"></i>seguro</span><span><i style="background:#8a7a4a"></i>rugoso</span><span><i style="background:#a98b4d"></i>blando</span>' +
      '<span><i style="background:#b5532e"></i>peligroso</span><span><i style="background:#150c0c;border:1px solid #ff4d5e"></i>barranco</span>' +
      '<span>◆ objetivo</span><span>B base · R refugio</span><span>● rover</span>');
    caja.append(cab, lienzo, info, leyenda, pie); modal.append(caja); root.append(modal);
    const colores = ["#4f6a46", "#8a7a4a", "#a98b4d", "#b5532e", "#150c0c"], nombres = ["seguro", "rugoso", "blando", "peligroso", "barranco"];
    const ayuda = () => modo === "objetivo"
      ? "Haz clic en una celda para marcar un destino científico. El rover lo suma a su plan y el AG replanifica."
      : (elegido ? `Barranco elegido en (${elegido[0]}, ${elegido[1]}): haz clic en la celda destino para moverlo.` : "Haz clic en una celda para agregar un barranco, o en un barranco existente para moverlo.");
    function dibujar() {
      if (!mundo || !n) return;
      const disp = Math.max(240, Math.min(560, root.clientWidth - 60, root.clientHeight - 230)), px = Math.floor(disp / n), tam = px * n, dpr = window.devicePixelRatio || 1;
      lienzo.width = tam * dpr; lienzo.height = tam * dpr; lienzo.style.width = tam + "px"; lienzo.style.height = tam + "px";
      const g = lienzo.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const obs = estado?.observada || "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const k = mundo.clases[r * n + c]; g.fillStyle = colores[k] ?? "#444"; g.fillRect(c * px, r * px, px, px);
        if (obs && obs[r * n + c] !== "1") { g.fillStyle = "rgba(6,8,12,.52)"; g.fillRect(c * px, r * px, px, px); }   // aún no observado por los sensores
        if (k === 4) { g.strokeStyle = "#ff4d5e"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(c * px + 3, r * px + 3); g.lineTo((c + 1) * px - 3, (r + 1) * px - 3); g.moveTo((c + 1) * px - 3, r * px + 3); g.lineTo(c * px + 3, (r + 1) * px - 3); g.stroke(); }
      }
      g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1;
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * px + .5, 0); g.lineTo(i * px + .5, tam); g.moveTo(0, i * px + .5); g.lineTo(tam, i * px + .5); g.stroke(); }
      const centro = (r, c) => [c * px + px / 2, r * px + px / 2];
      const linea = (ruta, color, ancho, punteada) => { if (!ruta || ruta.length < 2) return; g.strokeStyle = color; g.lineWidth = ancho; g.setLineDash(punteada ? [5, 4] : []); g.beginPath();
        ruta.forEach((p, i) => { const [x, y] = centro(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]); };
      linea(estado?.ruta_ejec, "rgba(120,200,255,.85)", 2, false); linea(estado?.ruta_plan, "rgba(255,215,90,.9)", 2, true);
      const txt = (t, r, c, col) => { g.fillStyle = col; g.font = `bold ${Math.max(9, px * .6)}px system-ui`; g.textAlign = "center"; g.textBaseline = "middle"; const [x, y] = centro(r, c); g.fillText(t, x, y); };
      if (mundo.base) txt("B", mundo.base[0], mundo.base[1], "#9df5a8");
      for (const rf of (mundo.refugios || [])) if (!mundo.base || rf[0] !== mundo.base[0] || rf[1] !== mundo.base[1]) txt("R", rf[0], rf[1], "#9df5a8");
      for (const o of (estado?.objetivos || [])) { const [x, y] = centro(o.pos[0], o.pos[1]), s = px * .36;
        g.fillStyle = o.muestreado ? "#7d8791" : (o.tipo === "operador" ? "#4dd6ff" : "#ffd84d"); g.strokeStyle = "#000"; g.lineWidth = 1;
        g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fill(); g.stroke(); }
      if (estado?.pos) { const [x, y] = centro(estado.pos[0], estado.pos[1]); g.fillStyle = "#fff"; g.strokeStyle = "#000"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, px * .3, 0, 7); g.fill(); g.stroke(); }
      if (elegido) { g.strokeStyle = "#ffd84d"; g.lineWidth = 2.5; g.strokeRect(elegido[1] * px + 1, elegido[0] * px + 1, px - 2, px - 2); }
      if (hover) { g.strokeStyle = "#fff"; g.lineWidth = 2; g.strokeRect(hover[1] * px + 1, hover[0] * px + 1, px - 2, px - 2); }
      lienzo._px = px;
      bDes.classList.toggle("ax-selected", modo === "objetivo"); bBar.classList.toggle("ax-selected", modo === "barranco");
      info.textContent = hover ? `Celda (${hover[0]}, ${hover[1]}) · ${nombres[mundo.clases[hover[0] * n + hover[1]]] || "?"}` : "Pasa el cursor por el mapa";
      pie.textContent = !estado ? "Primero pulsa «Iniciar misión» para poder marcar puntos." : (ultimoMsg || ayuda());
    }
    const celda = e => { const rc = lienzo.getBoundingClientRect(), px = lienzo._px || 1; const c = Math.floor((e.clientX - rc.left) / px), r = Math.floor((e.clientY - rc.top) / px);
      return (r >= 0 && c >= 0 && r < n && c < n) ? [r, c] : null; };
    lienzo.addEventListener("pointermove", e => { hover = celda(e); dibujar(); });
    lienzo.addEventListener("pointerleave", () => { hover = null; dibujar(); });
    lienzo.addEventListener("click", e => {
      const rc = celda(e); if (!rc || !estado) { dibujar(); return; }
      const [r, c] = rc;
      if (modo === "objetivo") {
        const antes = (estado.objetivos || []).length; model.send({ tipo: "objetivo", r, c });
        setTimeout(() => { ultimoMsg = ((estado?.objetivos || []).length > antes) ? `✓ Destino marcado en (${r}, ${c}). Pulsa «Listo», luego Un paso o ▶ Play.` : `✗ No se pudo marcar (${r}, ${c}): celda peligrosa, ocupada o fuera del plan.`; dibujar(); }, 600);
      } else if (elegido) { model.send({ tipo: "mover_barranco", desde: elegido, hacia: [r, c] }); ultimoMsg = `Barranco movido a (${r}, ${c}).`; elegido = null; }
      else if (mundo.clases[r * n + c] === 4) { elegido = [r, c]; ultimoMsg = ""; }
      else { model.send({ tipo: "barranco", r, c }); logro({ tipo: "barranco" }); ultimoMsg = `Barranco colocado en (${r}, ${c}).`; }
      dibujar();
    });
    bDes.onclick = () => { modo = "objetivo"; elegido = null; ultimoMsg = ""; dibujar(); };
    bBar.onclick = () => { modo = "barranco"; elegido = null; ultimoMsg = ""; dibujar(); };
    const redibujar = setInterval(dibujar, 500);
    const cerrar = () => { clearInterval(redibujar); modal.remove(); selectorMapa = null; };
    bOk.onclick = cerrar; modal.addEventListener("pointerdown", e => { if (e.target === modal) cerrar(); });
    selectorMapa = { cerrar }; dibujar();
  }
  const raycaster = new THREE.Raycaster(), puntero = new THREE.Vector2();
  let inicioClick = null;
  const alPulsarTerreno = e => { inicioClick = [e.clientX, e.clientY]; };
  const alSoltarTerreno = e => {
    if (!modoApp || !(colocandoBarranco || colocandoObjetivo) || !entorno || !mundo || !inicioClick ||
        Math.hypot(e.clientX - inicioClick[0], e.clientY - inicioClick[1]) > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    puntero.set((e.clientX - rect.left) / rect.width * 2 - 1, 1 - (e.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(puntero, camara);
    // Solo la malla del terreno: ni decoraciones, ni robot, ni horizonte exterior.
    let malla = entorno.terreno || entorno.malla;
    if (!malla) escena.traverse(o => { if (o.userData.aresSuperficie) malla = o; });
    if (!malla) return;
    const hit = raycaster.intersectObject(malla, true)[0];
    if (!hit) return;
    const r = Math.floor(hit.point.z + n / 2), c = Math.floor(hit.point.x + n / 2);
    if (!(r >= 0 && c >= 0 && r < n && c < n)) return;
    if (colocandoObjetivo) {   // destino marcado por el operador: el rover lo suma al plan y el AG replanifica
      model.send({ tipo: "objetivo", r, c });
      interfaz?.mensaje?.(`Destino marcado en (${r}, ${c}). Pulsa Un paso o ▶ Play: el AG lo incorpora al plan; el rover no se teletransporta.`);
      return;
    }
    const esBarranco = mundo.clases[r * n + c] === 4;   // 4 = precipicio (ORDEN_CLASES)
    if (barrancoElegido) {   // segundo clic: desplazar el barranco elegido a esta celda (§9: «desplazar o agregar»)
      model.send({ tipo: "mover_barranco", desde: barrancoElegido, hacia: [r, c] }); barrancoElegido = null;
      interfaz?.mensaje?.("Barranco movido. Esto edita el terreno, no fija un destino: pulsa Un paso o ▶ Play para que el rover perciba el cambio y replanifique.");
    } else if (esBarranco) {
      barrancoElegido = [r, c];
      interfaz?.mensaje?.(`Barranco elegido en (${r}, ${c}): haz clic en la celda de destino para desplazarlo.`);
    } else { model.send({ tipo: "barranco", r, c }); logro({ tipo: "barranco" });
      interfaz?.mensaje?.("Barranco colocado. Para ver la reacción, pulsa Un paso o ▶ Play: el rover actualizará el plan; el clic no lo teletransporta ni lo dirige manualmente."); }
  };
  renderer.domElement.addEventListener("pointerdown", alPulsarTerreno);
  renderer.domElement.addEventListener("pointerup", alSoltarTerreno);
  function pintarFicha() {
    const f = mundo && mundo.ficha;
    if (!f) { pFicha.innerHTML = "<h4>Ficha</h4>Sin ficha para este cuerpo."; return; }
    const li = a => (a || []).map(x => `<li>${x}</li>`).join("");
    pFicha.innerHTML = `<h4>${mundo.planeta} · ${f.tipo || ""}</h4><div>${f.resumen || ""}</div>
      <ul>${li(f.datos)}</ul><div><b>Por qué explorarlo:</b> ${f.por_que_explorar || ""}</div>
      <div><b>Peligros para un rover:</b><ul>${li(f.peligros_para_un_rover)}</ul></div>
      <div><b>Dato curioso:</b> ${f.dato_curioso || ""}</div>
      <div class="ax3d-ev"><b>Advertencia científica:</b> ${f.advertencia_cientifica || ""}</div>
      <div class="ax3d-ev">Valores de referencia aproximados (divulgación); parámetros del rover = supuestos de simulación.</div>`;
  }
  const enviar = msg => model.send(msg);
  bPlay.onclick = () => enviar({ tipo: model.get("reproduciendo") ? "pausa" : "play" });
  bPaso.onclick = () => enviar({ tipo: "paso" });
  bReset.onclick = () => enviar({ tipo: "reiniciar" });
  bEv.onclick = () => enviar({ tipo: "evento", nombre: selEv.value });
  selCam.onchange = () => { modoCam = selCam.value; };
  bNiebla.onclick = () => { niebla = !niebla; bNiebla.classList.toggle("on", niebla); aplicarNiebla(); };
  bHud.onclick = () => { hudVisible = !hudVisible; bHud.classList.toggle("on", hudVisible); root.classList.toggle("ax3d-oculto", !hudVisible); };
  bFull.onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen?.(); };
  const historial = [];

  const medidor = (v, max, color) => `<div class="ax3d-meter"><div style="width:${Math.max(0, Math.min(100, (v ?? 0) / max * 100))}%;background:${color}"></div></div>`;
  function pintarHUD() {
    if (modoApp) return;
    const s = estado; if (!s) return;
    bPlay.textContent = model.get("reproduciendo") ? "❚❚ Pausa" : "▶ Play";
    bPlay.classList.toggle("on", model.get("reproduciendo"));
    const ce = COLOR_ESTADO[s.estado] || "#8b949e", bat = s.bateria_pct ?? 0;
    const cb = bat < 15 ? "#f85149" : bat < 35 ? "#d29922" : "#3fb950";
    const t = s.telemetria || {};
    pTL.innerHTML = `<h4>${mundo ? mundo.planeta : ""} · ${mundo ? mundo.modo : ""} · ${s.variante}</h4>
      <div class="ax3d-row"><span>Paso <b>${s.paso}</b></span><span class="ax3d-badge" style="background:${ce}33;color:${ce};border:1px solid ${ce}">${s.estado}</span></div>
      <div class="ax3d-row"><span>Acción</span><b>${s.accion}</b></div><div class="ax3d-row"><span>Código</span><b>${s.codigo}</b></div>
      <div class="ax3d-row"><span>Batería</span><b>${fmt(bat)} % · ${fmt(s.bateria_wh, 0)} Wh</b></div>${medidor(bat, 100, cb)}
      <div class="ax3d-row"><span>Velocidad</span><b>${fmt(s.velocidad, 2)} · vmax</b></div>${medidor(s.velocidad, 1, "#58a6ff")}
      <div class="ax3d-row"><span>T interior / exterior</span><b>${fmt(s.temp_int)} / ${fmt(s.temp_ext)} °C</b></div>
      <div class="ax3d-row"><span>Estado mecánico</span><b>${fmt(s.mecanico)} %</b></div>
      <div class="ax3d-row"><span>Proximidad · vibración</span><b>${fmt(t.proximidad_m?.v)} m · ${fmt(t.vibracion_ms2?.v, 2)}</b></div>
      <div class="ax3d-row"><span>Ciencia</span><b>${fmt(s.ciencia, 2)}</b></div>
      <div class="ax3d-row"><span>${s.es_noche ? "Noche" : "Día"}${s.tormenta ? " · tormenta de polvo" : ""}${s.apagon ? " · sin enlace" : ""}${s.viento ? " · ráfagas" : ""}</span></div>`;
    let tr = "<h4>RNA · destino</h4>";
    if (s.rna && s.rna.probs) {
      const nombres = mundo ? mundo.etiquetas : ["seguro", "rugoso", "blando", "peligroso", "precipicio"];
      const colores = ["#3fb950", "#8b949e", "#d29922", "#db6d28", "#f85149"];
      tr += `<div class="ax3d-row"><span>Predicción</span><b>${s.rna.pred} (${fmt(s.rna.conf, 2)})</b></div>`;
      s.rna.probs.forEach((p, i) => { tr += `<div class="ax3d-row"><span>${nombres[i]}</span><b>${fmt(p * 100, 0)}%</b></div>${medidor(p, 1, colores[i])}`; });
    } else tr += "<div>sin predicción en este paso</div>";
    if (s.difuso) {
      const so = s.difuso.salidas, en = s.difuso.entradas;
      tr += `<h4 style="margin-top:6px">Lógica difusa</h4>
        <div class="ax3d-row"><span>dist ${fmt(en.distancia)} m · riesgo ${fmt(en.riesgo, 2)}</span></div>
        <div class="ax3d-row"><span>Velocidad</span><b>${fmt(so.velocidad, 2)}</b></div>${medidor(so.velocidad, 1, "#58a6ff")}
        <div class="ax3d-row"><span>Cautela</span><b>${fmt(so.cautela, 2)}</b></div>${medidor(so.cautela, 1, "#d29922")}
        <div class="ax3d-row"><span>Retorno</span><b>${fmt(so.retorno, 2)}</b></div>${medidor(so.retorno, 1, "#a371f7")}
        <div>${s.difuso.reglas.map(r => `<span class="ax3d-chip">${r.id} ${fmt(r.g, 2)}</span>`).join("")}</div>`;
    }
    pTR.innerHTML = tr;
    const pl = s.plan || {};
    pBL.innerHTML = `<h4>Plan · ${pl.tecnica || "—"} #${pl.id ?? "—"}</h4>
      <div class="ax3d-row"><span>Orden</span><b>${(pl.orden || []).join(" → ") || "solo retorno"}</b></div>
      <div class="ax3d-row"><span>Fitness</span><b>${fmt(pl.fitness, 3)}</b></div>
      <div class="ax3d-row"><span>Generación elegida</span><b>${pl.generacion ?? "—"}</b></div>
      <div>Instrumentos: ${(pl.instrumentos || []).map(i => `<span class="ax3d-chip">${i}</span>`).join("") || "—"}</div>
      <div class="ax3d-row"><span>Meta</span><b>${s.meta || "—"}</b></div>`;
    for (const e of s.eventos || []) historial.unshift({ paso: s.paso, txt: `${e.aceptado ? "●" : "✕"} ${e.evento}: ${e.efecto}`, ficcion: e.etiqueta === "FICCIÓN" });
    historial.splice(8);
    pBR.innerHTML = `<h4>Supervisor y eventos</h4>
      <div>${(s.vetos || []).map(v => `<span class="ax3d-chip veto">${v}</span>`).join("") || "<span class='ax3d-chip'>sin vetos</span>"}</div>
      ${(s.motivos || []).map(m => `<div class="ax3d-ev">${m}</div>`).join("")}
      ${historial.map(h => `<div class="ax3d-ev ${h.ficcion ? "ficcion" : ""}">[${h.paso}] ${h.txt}</div>`).join("")}`;
    exp.textContent = s.explicacion || "";
    exp.title = s.explicacion || "";
    const veto = (s.vetos || [])[0];
    alerta.style.display = veto || s.estado === "MODO_SEGURO" ? "block" : "none";
    alerta.textContent = s.estado === "MODO_SEGURO" ? "MODO SEGURO" : `SEGURIDAD: ${veto || ""}`;
    if (s.terminada) {
      const c = COLOR_ESTADO[s.estado] || "#fff";
      banner.style.display = "block"; banner.style.borderColor = c; banner.style.color = c;
      banner.innerHTML = `${s.estado}<small>${s.motivo_final}</small>`;
    } else banner.style.display = "none";
  }

  // ---------------------------------------------------------------- viaje interplanetario (cinemática)
  // Al iniciar una misión en OTRO cuerpo: aterriza una nave junto al robot, el robot sube por la rampa, la nave
  // despega, cruza el espacio entre ambos planetas y aterriza en el destino, donde el robot baja y la nave se va.
  // Es solo visual: la misión nueva ya existe en Python; los pasos que lleguen durante el viaje se aplican al final.
  const FASES_VIAJE = [["aterrizaje", 1.8], ["abordaje", 1.8], ["despegue", 1.9], ["espacio", 3.6], ["llegada", 2.0],
    ["salida", 1.7], ["partida", 1.7]];
  let viaje = null, nave = null, espacio = null;
  const camaraEspacio = new THREE.PerspectiveCamera(50, 1, 0.1, 800);
  const veloDiv = el("div", "ax3d-velo"), rotuloViaje = el("div", "ax3d-viaje");
  const textoViaje = el("span"), bSaltar = el("button", "", "Saltar viaje »");
  rotuloViaje.append(textoViaje, bSaltar); rotuloViaje.hidden = true;
  viewport.append(veloDiv, rotuloViaje);
  bSaltar.onclick = () => terminarViaje();
  // ---------------------------------------------------------------- sonido, huellas, minimapa y cámara del robot
  const audio = __AUDIO ? __AUDIO.crearAudio() : null;
  const huellas = __EXTRAS ? __EXTRAS.crearHuellas(THREE, escena, (x, z) => alturaCont(x, z)) : null;
  const marcas = __MARCAS ? __MARCAS.crearMarcas(THREE, escena) : null;
  const maqueta = __MAQ && modoApp ? __MAQ.crearMaqueta(THREE, viewport) : null;
  const tarjetaViaje = __TV && modoApp ? __TV.crearTarjetaViaje(root) : null;
  let senales = null, formaciones = null, observadaPrevia = "", maquetaVisible = true, yawMaqueta = 99;
  let incert = null, incertVisible = false, evolucion = null, meMira = true;
  const minimapa = __EXTRAS ? __EXTRAS.crearMinimapa(viewport) : null;
  const filtroCam = __EXTRAS ? __EXTRAS.crearFiltroCamara(viewport) : null;
  let minimapaVisible = !__MAQ, vetosPrevios = "";   // con el mapa 3D, el minimapa 2D queda apagado
  const tipoHuella = () => (!mundo || mundo.modo === "sonda") ? null : ((modoApp ? model.get("robot") : "rover") === "oruga" ? "oruga" : "rover");
  const almacenLocal = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento: solo esta sesión */ } } };
  const logros = __LOGROS ? __LOGROS.crearLogros({ contenedor: root, almacen: almacenLocal, alDesbloquear: () => sonido("pitido") }) : null;
  const logro = ev => { try { logros?.revisar(ev); } catch (e) { /* los logros nunca deben romper la escena */ } };
  function sonido(nombre, ...a) { try { audio?.[nombre]?.(...a); } catch (e) { /* el sonido nunca debe romper la escena */ } }
  const velo = op => { veloDiv.style.opacity = Math.max(0, Math.min(1, op)); };
  const escalaRobot = () => (mundo && mundo.modo === "sonda" ? 1.25 : (modoApp ? model.get("robot") : "rover") === "rover" ? 1.35 : (modoApp ? model.get("robot") : "rover") === "ares" ? 1.25 : 1.15);
  const yRobot = (x, z, modo) => alturaCont(x, z) + (modo === "sonda" ? 1.0 : 0);
  const liberar = obj => obj.traverse(o => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m?.map?.dispose(); m?.dispose?.(); }); });
  const vtmp = new THREE.Vector3(), camDeseada = new THREE.Vector3(), mirDeseada = new THREE.Vector3();

  function lugarJunto(pos, modo) {   // punto de aterrizaje a ~2,3 celdas del robot, hacia el interior del mapa
    const dir = new THREE.Vector3(-pos.x, 0, -pos.z); if (dir.lengthSq() < 1) dir.set(1, 0, 0.4);
    dir.normalize();
    const lim = n / 2 - 1.2, L = pos.clone().addScaledVector(dir, 2.3);
    L.x = Math.max(-lim, Math.min(lim, L.x)); L.z = Math.max(-lim, Math.min(lim, L.z));
    L.y = alturaCont(L.x, L.z) + (modo === "sonda" ? 0.45 : 0);
    const angulo = Math.atan2(pos.x - L.x, pos.z - L.z), f = new THREE.Vector3(Math.sin(angulo), 0, Math.cos(angulo));
    const pie = L.clone().addScaledVector(f, 1.45); pie.y = yRobot(pie.x, pie.z, modo);
    const puerta = L.clone().addScaledVector(f, 0.55); puerta.y = L.y + 0.64;
    return { L, angulo, pie, puerta };
  }
  function iniciarViaje(previo, nuevo) {
    tarjetaViaje?.mostrar(previo.planeta, nuevo.planeta, model.get("catalogo") || []);
    const modoOrigen = previo.modo, lugar = lugarJunto(rover.position.clone(), modoOrigen);
    nave = __ROVER.crearNave(THREE); nave.rotation.y = lugar.angulo; nave.position.set(lugar.L.x, lugar.L.y + 16, lugar.L.z);
    escena.add(nave);
    logro({ tipo: "viaje", desde: previo.planeta, hacia: nuevo.planeta });
    viaje = { previo, nuevo, t0: performance.now() / 1000, fase: null, cambiado: false, espacio: false, modoOrigen,
      ...lugar, origen: rover.position.clone(), escala: rover.scale.x, instante: false };
    controles.enabled = false;
    textoViaje.textContent = `Viaje: ${previo.planeta} → ${nuevo.planeta}`; rotuloViaje.hidden = false;
    for (const e of etiquetas) e.div.style.display = "none";
  }
  function faseActual(e) {
    let acc = 0;
    for (const [f, d] of FASES_VIAJE) { if (e < acc + d) return [f, (e - acc) / d]; acc += d; }
    return [null, 1];
  }
  function entrarFase(f) {
    const v = viaje;
    if (f === "aterrizaje" || f === "llegada") sonido("aterrizaje", 1.8);
    if (f === "despegue" || f === "partida") { sonido("despegue", 1.9); if (f === "despegue") director?.momento("despegue", nave?.position.clone()); }
    if (f === "espacio") {
      if (!v.cambiado) { v.cambiado = true; aplicarMundo(); }
      if (rover) rover.visible = false;
      prepararEspacio(v.previo, model.get("mundo") || v.nuevo); v.espacio = true;
    } else if (f === "llegada") {
      v.espacio = false; limpiarEspacio();
      const est = model.get("estado"), p = est && est.pos ? celdaAMundo(est.pos[0], est.pos[1]) : celdaAMundo(mundo.base[0], mundo.base[1]);
      p.y = yRobot(p.x, p.z, mundo.modo);
      Object.assign(v, lugarJunto(p, mundo.modo), { destinoRover: p, instante: true });
      nave.rotation.set(0, v.angulo, 0); nave.position.set(v.L.x, v.L.y + 16, v.L.z);
      if (rover) { rover.visible = false; v.escala = escalaRobot(); }
      textoViaje.textContent = `Aterrizando en ${mundo.planeta}`;
    }
  }
  function polvoNave(L, cant) {
    emitir(polvoRuedas, new THREE.Vector3(L.x, L.y + 0.05, L.z), cant, () => {
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5; return new THREE.Vector3(Math.cos(a) * s, 0.3 + Math.random() * 0.6, Math.sin(a) * s); });
  }
  function camaraViaje(L, mira, dist, alto) {
    const a = viaje.angulo + 1.05;   // de costado respecto de la rampa
    camDeseada.set(L.x + Math.sin(a) * dist, L.y + alto, L.z + Math.cos(a) * dist); mirDeseada.set(L.x, L.y + mira, L.z);
    if (viaje.instante) { camara.position.copy(camDeseada); controles.target.copy(mirDeseada); viaje.instante = false; }
    else { camara.position.lerp(camDeseada, 0.06); controles.target.lerp(mirDeseada, 0.08); }
  }
  function moverRobot(desde, hacia, q, escala, modo) {
    rover.position.lerpVectors(desde, hacia, q);
    if (modo !== undefined) rover.position.y = yRobot(rover.position.x, rover.position.z, modo);
    rover.scale.setScalar(escala);
    rover.rotation.set(0, Math.atan2(hacia.x - desde.x, hacia.z - desde.z), 0);
  }
  function animarViaje(ts, dt) {
    const v = viaje, [fase, u] = faseActual(ts - v.t0);
    if (fase !== v.fase) {
      // un cuadro lento (p. ej. pestaña en segundo plano) puede saltarse fases: antes de seguir se cumple lo que las siguientes necesitan
      if (fase === "llegada" || fase === "salida" || fase === "partida") {
        if (!v.cambiado) { v.cambiado = true; aplicarMundo(); }
        if (fase !== "llegada" && !v.destinoRover) entrarFase("llegada");
      }
      v.fase = fase; if (fase) entrarFase(fase);
    }
    if (!fase) { terminarViaje(); return; }
    let empuje = 0, rampa = 0;
    const L = v.L, sube = q => { const tt = Math.max(0, q) * 1.9; return 4 * tt * tt; };
    if (fase === "aterrizaje" || fase === "llegada") {
      const k = 1 - (1 - u) ** 3;
      nave.position.set(L.x, L.y + 16 * (1 - k), L.z); empuje = 1 - 0.55 * u;
      if (u > 0.55) polvoNave(L, 5);
      camaraViaje(L, 1.3, 7.5, 3.2);
      if (fase === "llegada") velo(u < 0.18 ? 1 - u / 0.18 : 0);
    } else if (fase === "abordaje") {
      nave.position.set(L.x, L.y, L.z); rampa = Math.min(1, u / 0.3);
      const w = Math.max(0, (u - 0.3) / 0.7), k = w * w * (3 - 2 * w);
      if (rover && w > 0) {
        if (k < 0.6) moverRobot(v.origen, v.pie, k / 0.6, v.escala, v.modoOrigen);
        else { const q = (k - 0.6) / 0.4; moverRobot(v.pie, v.puerta, q, v.escala * (1 - 0.85 * q)); }
        rover.userData.animar?.(dt, ts, { moviendo: w < 1, velocidad: 0.5, muestreando: false, noche, estado: "EXPLORACION" });
        if (w >= 1) rover.visible = false;
      }
      camaraViaje(L, 0.9, 6, 2.4);
    } else if (fase === "despegue" || fase === "partida") {
      if (rover && fase === "despegue") rover.visible = false;
      rampa = Math.max(0, 1 - u / 0.2); empuje = 1;
      nave.position.set(L.x, L.y + sube(u - 0.12), L.z);
      if (u < 0.5) polvoNave(L, 12);
      temblor = Math.max(temblor, 0.05 * (1 - u));
      controles.target.lerp(vtmp.copy(nave.position).add(new THREE.Vector3(0, 1.3, 0)), 0.1);
      if (fase === "despegue") velo(u > 0.8 ? (u - 0.8) / 0.2 : 0);
      else textoViaje.textContent = `Llegada a ${mundo.planeta} completada`;
    } else if (fase === "espacio") {
      animarEspacio(u, dt, ts);
      velo(u < 0.12 ? 1 - u / 0.12 : u > 0.88 ? (u - 0.88) / 0.12 : 0);
      textoViaje.textContent = u < 0.5 ? `Saliendo de ${v.previo.planeta}` : `Rumbo a ${(model.get("mundo") || v.nuevo).planeta}`;
    } else if (fase === "salida") {
      nave.position.set(L.x, L.y, L.z); rampa = Math.min(1, u / 0.25);
      const w = Math.max(0, (u - 0.25) / 0.75), k = w * w * (3 - 2 * w);
      if (rover && w > 0) {
        rover.visible = true;
        if (k < 0.4) { const q = k / 0.4; moverRobot(v.puerta, v.pie, q, v.escala * (0.15 + 0.85 * q)); }
        else moverRobot(v.pie, v.destinoRover, (k - 0.4) / 0.6, v.escala, mundo.modo);
        rover.userData.animar?.(dt, ts, { moviendo: w < 1, velocidad: 0.5, muestreando: false, noche, estado: "EXPLORACION" });
      }
      camaraViaje(L, 0.9, 6, 2.4);
    }
    if (!v.espacio) nave.userData.animar(dt, ts, { empuje, rampa });
  }
  function texturaPlaneta(m) {
    if (typeof __modPlanetas === "function") {
      const t = new THREE.CanvasTexture(__modPlanetas().texturaCanvas(m.planeta, 512, 256, m.paleta && m.paleta.terreno)); t.colorSpace = THREE.SRGBColorSpace; return t;
    }
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128;
    const g = cv.getContext("2d"), img = g.createImageData(256, 128), o = {};
    const cols = ((m.paleta && m.paleta.terreno) || ["#888", "#777", "#999", "#555", "#333"]).map(c => new THREE.Color(c));
    const gigante = m.modo === "sonda" || ((m.apariencia && m.apariencia.rasgos) || []).includes("bandas_nubes");
    for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
      const n1 = ruido(x * 0.045, y * 0.06), n2 = ruido(x * 0.19 + 7, y * 0.19);
      let c;
      if (gigante) {   // bandas de nubes marcadas, con turbulencia en los bordes y una banda oscura delgada
        const lat = y / 128, b1 = Math.sin(lat * Math.PI * 11 + n1 * 1.6), b2 = Math.sin(lat * Math.PI * 23 + n2 * 2.2);
        c = cols[2].clone().lerp(cols[1], b1 * 0.5 + 0.5).lerp(cols[3], Math.max(0, b2 - 0.7) * 1.6);
      }
      else { const k = n1 * 0.7 + n2 * 0.3; c = k < 0.35 ? cols[3].clone().lerp(cols[0], k / 0.35) : k < 0.65 ? cols[0].clone().lerp(cols[2], (k - 0.35) / 0.3) : cols[2].clone().lerp(cols[1], (k - 0.65) / 0.35); }
      c.getRGB(o, THREE.SRGBColorSpace);
      const i = (y * 256 + x) * 4; img.data[i] = o.r * 255; img.data[i + 1] = o.g * 255; img.data[i + 2] = o.b * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function planetaEspacio(m, r) {
    const grupo = new THREE.Group();
    grupo.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), new THREE.MeshStandardMaterial({ map: texturaPlaneta(m), roughness: 0.9 })));
    const cielo = new THREE.Color((m.paleta && m.paleta.cielo) || "#000");
    if (Math.max(cielo.r, cielo.g, cielo.b) > 0.05) grupo.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 48, 32),
      new THREE.MeshBasicMaterial({ color: cielo, transparent: true, opacity: 0.22, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })));
    if (["Saturno", "Urano"].includes(m.planeta)) {
      const anillo = new THREE.Mesh(new THREE.RingGeometry(r * 1.35, r * 2.2, 96), new THREE.MeshBasicMaterial({
        color: (m.paleta && m.paleta.terreno[2]) || "#ddd", side: THREE.DoubleSide, transparent: true, opacity: m.planeta === "Saturno" ? 0.7 : 0.25 }));
      anillo.rotation.x = -Math.PI / 2.4; grupo.add(anillo);
    }
    grupo.rotation.z = 0.3;
    return grupo;
  }
  function prepararEspacio(a, b) {
    limpiarEspacio();
    const e = new THREE.Scene(); e.background = new THREE.Color(0x02030a);
    e.add(new THREE.AmbientLight(0xffffff, 0.22));
    const luz = new THREE.DirectionalLight(0xfff2dd, 2.4); luz.position.set(-10, 6, 12); e.add(luz);
    const g = new THREE.BufferGeometry(), p = new Float32Array(2500 * 3);
    for (let i = 0; i < 2500; i++) {
      const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1), r = 150 + Math.random() * 100;
      p.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
    }
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    const estrellas = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, map: texturaPunto, transparent: true, depthWrite: false }));
    const pa = planetaEspacio(a, 7), pb = planetaEspacio(b, 7);
    pa.position.set(-13, -5, -26); pb.position.set(13, 4, -42);   // se reencuadran por proporción de pantalla en animarEspacio
    const nv = __ROVER.crearNave(THREE); nv.scale.setScalar(0.6);
    const ge = new THREE.BufferGeometry(), pe = new Float32Array(160 * 3); ge.setAttribute("position", new THREE.BufferAttribute(pe, 3));
    const estela = new THREE.Points(ge, new THREE.PointsMaterial({ color: 0xffb060, size: 0.5, map: texturaPunto, transparent: true, opacity: 0.8,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    estela.frustumCulled = false;
    e.add(estrellas, pa, pb, nv, estela);
    espacio = { escena: e, pa, pb, nave: nv, estrellas, estela, puntos: [] };
  }
  function limpiarEspacio() { if (espacio) { liberar(espacio.escena); espacio = null; } }
  function animarEspacio(u, dt, ts) {
    if (!espacio) return;
    const E = espacio, k = u * u * (3 - 2 * u);
    const w = Math.min(1.6, Math.max(0.55, camaraEspacio.aspect));   // en pantallas angostas todo se acerca al centro
    const p0 = new THREE.Vector3(-6 * w, -2, -18), p1 = new THREE.Vector3(0, 2.5, -20), p2 = new THREE.Vector3(6 * w, 1.5, -30);
    const pos = new THREE.Vector3().copy(p0).multiplyScalar((1 - k) ** 2).addScaledVector(p1, 2 * k * (1 - k)).addScaledVector(p2, k * k);
    const tan = p1.clone().sub(p0).multiplyScalar(2 * (1 - k)).addScaledVector(p2.clone().sub(p1), 2 * k).normalize();
    E.nave.position.copy(pos); E.nave.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    E.nave.userData.animar(dt, ts, { empuje: 1, rampa: 0 });
    E.pa.scale.setScalar(1 - 0.4 * k); E.pa.position.set(-10 * w - 3 * k, -6 - 2 * k, -26); E.pb.scale.setScalar(0.5 + 0.6 * k); E.pb.position.set(10 * w, 5, -44);
    E.pa.rotation.y += dt * 0.12; E.pb.rotation.y += dt * 0.12; E.estrellas.rotation.y += dt * 0.015;
    E.puntos.unshift(E.nave.localToWorld(new THREE.Vector3(0, -0.2, 0))); E.puntos.length = Math.min(E.puntos.length, 160);
    const a = E.estela.geometry.attributes.position;
    for (let i = 0; i < 160; i++) { const q = E.puntos[i] || E.puntos[E.puntos.length - 1]; a.setXYZ(i, q.x, q.y, q.z); }
    a.needsUpdate = true;
    camaraEspacio.position.set(-2 + 4 * k, 2.5, 6 - 3 * k);
    camaraEspacio.lookAt(pos.x * 0.4, pos.y * 0.4, -26);
  }
  function terminarViaje() {
    tarjetaViaje?.ocultar();
    if (!viaje) return;
    if (!viaje.cambiado) { viaje.cambiado = true; aplicarMundo(); }
    limpiarEspacio();
    if (nave) { escena.remove(nave); liberar(nave); nave = null; }
    viaje = null; velo(0); rotuloViaje.hidden = true; controles.enabled = !(colocandoBarranco || colocandoObjetivo);
    if (rover) { rover.visible = true; rover.scale.setScalar(escalaRobot()); }
    ultimoPaso = -1; alCambiarEstado();
    if (rover) { camara.position.set(rover.position.x + 6, rover.position.y + 6.5, rover.position.z + 8); controles.target.copy(rover.position); }
  }

  // ---------------------------------------------------------------- momentos destacados, cine, intro y final
  let emocionVoz = "neutral";
  function hablar(emo) { if (emo && emo !== "neutral" && emo !== emocionVoz) sonido("voz", emo); emocionVoz = emo || "neutral"; }
  let muestrasMarcadas = 0;
  function efectosDePaso(e) {
    const p = celdaAMundo(e.pos[0], e.pos[1]), suelo = alturaCont(p.x, p.z);
    if (e.paso <= 1) muestrasMarcadas = 0;
    const muestras = (e.objetivos || []).filter(o => o.muestreado).length;
    if (e.accion === "muestrear" && marcas && mundo.modo !== "sonda") marcas.agregar(p.x + 0.25 * Math.sin(rover?.rotation.y || 0), p.z + 0.25 * Math.cos(rover?.rotation.y || 0), suelo, "taladro");
    if (muestras > muestrasMarcadas && marcas && mundo.modo !== "sonda") marcas.agregar(p.x + 0.12, p.z - 0.1, suelo, "muestra");
    if (senales) {
      const obs = e.observada || "", nuevas = [];
      if (observadaPrevia && obs.length === observadaPrevia.length)
        for (let i = 0; i < obs.length; i++) if (obs[i] === "1" && observadaPrevia[i] !== "1") nuevas.push([Math.floor(i / n), i % n]);
      if (nuevas.length && rover) senales.revelar(nuevas, rover.position.clone());
      senales.apagon(!!e.apagon);
      if (rover && (muestras > muestrasMarcadas || e.paso % 12 === 0)) senales.comunicar(rover.position.clone(), (mundo.modo === "sonda" ? 1.6 : 1.1) * rover.scale.x);   // envía datos a la Tierra
      observadaPrevia = obs;
    }
    muestrasMarcadas = muestras;
  }
  function sorprender(emocion, puntoMundo, ms = 2600) {
    const t = performance.now(); expresion.emocion = emocion; expresion.hasta = t + ms;
    if (puntoMundo) { expresion.mirar = puntoMundo; expresion.mirarHasta = t + ms; }
  }
  function capturar(titulo, texto, retrasoMs = 350) {
    capturasPendientes.push({ paso: estado?.paso ?? 0, titulo, texto, en: performance.now() + retrasoMs });
  }
  function tomarCapturas() {   // justo después de dibujar: el lienzo aún tiene la imagen
    const t = performance.now();
    for (let i = capturasPendientes.length - 1; i >= 0; i--) {
      const c = capturasPendientes[i];
      if (t < c.en) continue;
      capturasPendientes.splice(i, 1);
      let imagen = null;
      try {
        const cv = document.createElement("canvas"); cv.width = 480; cv.height = 270;
        cv.getContext("2d").drawImage(renderer.domElement, 0, 0, cv.width, cv.height);
        imagen = cv.toDataURL("image/jpeg", 0.72);
      } catch (e) { imagen = null; }
      momentos.push({ paso: c.paso, titulo: c.titulo, texto: c.texto, imagen });
      while (momentos.length > 6) momentos.splice(1, 1);   // conserva el primero y los más recientes
    }
  }
  let muestrasPrevias = 0, vetoBarrancoPrevio = false;
  function registrarMomentos(e) {
    const aMundo = rc => { const q = celdaAMundo(rc[0], rc[1]); return q.setY(alturaCont(q.x, q.z)); };
    const muestras = (e.objetivos || []).filter(o => o.muestreado).length;
    if (e.paso <= 1) muestrasPrevias = 0;
    if (muestras > muestrasPrevias) { sorprender("feliz", null, 1800); capturar(muestras === 1 ? "Primera muestra" : `Muestra n.º ${muestras}`, "El robot recogió una muestra científica.", 500); }
    muestrasPrevias = muestras;
    if (e.impacto) { const p = aMundo(e.impacto); sorprender("sorpresa", p); director?.momento("meteorito", p); capturar("Impacto de meteorito", "Un meteorito cayó cerca; el supervisor reevalúa la zona.", 1250); }
    if (e.erupcion) { const p = aMundo(e.erupcion); sorprender("sorpresa", p); director?.momento("erupcion", p); capturar("Erupción volcánica", "Lava y ceniza en Ío: el supervisor marca la zona.", 900); }
    if (e.geiser) { const p = aMundo(e.geiser); sorprender("sorpresa", p); director?.momento("geiser", p); capturar("Géiser", "Un chorro de vapor de agua y hielo.", 800); }
    const vetoBarranco = (e.vetos || []).some(v => /PRECIPICIO|BARRANCO/.test(v));
    if (vetoBarranco && !vetoBarrancoPrevio) {
      sorprender("alerta", null, 2000); director?.momento("veto_barranco", rover?.position.clone());
      capturar("Veto frente a un barranco", "El supervisor de seguridad detuvo el avance: hay un precipicio.", 300);
    }
    vetoBarrancoPrevio = vetoBarranco;
    if (e.terminada && !finalMostrado) {
      finalMostrado = true;
      if (e.estado === "EXITO") { director?.momento("exito", rover?.position.clone()); sorprender("feliz", null, 4000); }
      capturar(e.estado === "EXITO" ? "Misión cumplida" : "Fin de la misión", e.motivo_final || "", 700);
      setTimeout(mostrarFinal, 2600);
    }
  }
  function mostrarFinal() {
    if (!__FINAL || !modoApp || !activo) return;
    const s = model.get("estado");
    if (!s || !s.terminada) return;
    pantallaFinal ||= __FINAL.crearPantallaFinal({ contenedor: root,
      alCerrar: () => pantallaFinal.ocultar(),
      alRepetir: () => { pantallaFinal.ocultar(); interfaz?.iniciar?.(); },
      alOtroPlaneta: () => { pantallaFinal.ocultar(); abrirIntro(); } });
    const nuevos = (logros?.lista() || []).filter(l => l.obtenido && !logrosInicio.has(l.id)).map(l => ({ icono: l.icono, nombre: l.nombre }));
    pantallaFinal.mostrar({ ...(s.resumen || {}), planeta: mundo?.planeta, modo: mundo?.modo, estado: s.estado, logros_nuevos: nuevos }, momentos.slice());
  }
  async function descargarReporte() {
    if (!interfaz?.consultar) return;
    interfaz.mensaje?.("Generando el reporte en Python…");
    try {
      const d = await interfaz.consultar("reporte", {});
      const url = URL.createObjectURL(new Blob([d.html], { type: "text/html" }));
      const a = document.createElement("a"); a.href = url; a.download = d.nombre || "ARES-X_reporte.html"; document.body.append(a); a.click(); a.remove();
      window.open(url, "_blank");   // también se abre en otra pestaña, lista para imprimir a PDF
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      interfaz.mensaje?.(`Reporte listo: ${d.nombre}`);
    } catch (e) { interfaz.mensaje?.(`No se pudo generar el reporte: ${e.message}`); }
  }
  let defensa = null;
  function abrirDefensa() {
    if (!__DEF || !interfaz) return;
    intro?.ocultar(); pantallaFinal?.ocultar();
    if (defensa && !defensa.vivo) defensa = null;   // «Salir» la desecha: al volver a abrirla se crea de nuevo
    defensa ||= __DEF.crearDefensa({ contenedor: root, alTerminar: () => {}, acciones: {
      elegirCuerpo: (n, a) => interfaz.elegirCuerpo(n, a), modo: m => interfaz.cambiarModo(m), iniciar: () => interfaz.iniciar(),
      paso: () => interfaz.pedirPaso(), play: v => interfaz.reproducir(v), evento: id => interfaz.evento(id),
      abrirLab: id => interfaz.abrirLab(id), cerrarLab: () => interfaz.cerrarLab(), pestana: p => interfaz.pestana(p),
      camara: v => { modoCam = v; director?.activar(v === "cine"); }, resaltar: sel => sel ? root.querySelector(sel) : null } });
    // La tarjeta va dentro del área central (no sobre los paneles); el CSS corre controles y explicación a su lado.
    const centro = root.querySelector(".ax-centro"), tarjetaDef = root.querySelector(".axd-tarjeta");
    if (centro && tarjetaDef && tarjetaDef.parentElement !== centro) centro.append(tarjetaDef);
    defensa.iniciar();
  }
  function abrirIntro() {
    if (!__INTRO || !modoApp) return;
    intro ||= __INTRO.crearIntro({ THREE, OrbitControls, contenedor: root, catalogo: model.get("catalogo") || [],
      alElegir: nombre => interfaz?.elegirCuerpo?.(nombre, true), alSaltar: () => {} });
    intro.mostrar();
  }

  // ---------------------------------------------------------------- sincronización con Python
  function reconstruirRobot() {
    if (!mundo) return;
    const robot = modoApp ? model.get("robot") : "rover";
    if (rover && rover.userData.modo === mundo.modo && rover.userData.robot === robot) return;
    const posicion = rover?.position.clone(), rotacion = rover?.rotation.clone();
    if (rover) { escena.remove(rover); rover.traverse(o => { o.geometry?.dispose(); if (o.material && !o.material.userData?.compartido) o.material.dispose?.(); }); }
    rover = mundo.modo === "sonda" ? __ROVER.crearSonda(THREE) :
      robot === "ares" && __ROVER.crearRoverAres ? __ROVER.crearRoverAres(THREE) :
      robot === "oruga" && __ROVER.crearRoverOruga ? __ROVER.crearRoverOruga(THREE) : __ROVER.crearRover(THREE);
    rover.userData.modo = mundo.modo; rover.userData.robot = robot;
    rover.scale.setScalar(escalaRobot());   // tamaño legible en la vista general
    if (posicion) rover.position.copy(posicion);
    if (rotacion) rover.rotation.copy(rotacion);
    if (viaje) rover.visible = false;
    escena.add(rover);
    if (dron) { escena.remove(dron); if (dron.userData.dispose) dron.userData.dispose(); else liberar(dron); dron = null; }
    if ((__COMP || __ROVER.crearDron) && mundo.modo !== "sonda") { dron = __COMP ? __COMP.crearCompanero(THREE) : __ROVER.crearDron(THREE); dron.position.copy(rover.position).add(new THREE.Vector3(0, 0.6, 0)); escena.add(dron); }
  }
  function alCambiarMundo() {
    const nuevo = model.get("mundo");
    if (!nuevo || !nuevo.n) return;
    if (viaje) { if (viaje.cambiado) aplicarMundo(); return; }   // antes del salto, el mundo nuevo se aplica en el espacio
    if (mundo && rover && entorno && nuevo.planeta !== mundo.planeta && __ROVER.crearNave) { iniciarViaje(mundo, nuevo); return; }
    aplicarMundo();
  }
  function aplicarMundo() {
    const previo = mundo;
    mundo = model.get("mundo");
    if (!mundo || !mundo.n) return;
    const est = model.get("estado");
    const reinicio = !previo || previo.n !== mundo.n || previo.planeta !== mundo.planeta || previo.modo !== mundo.modo ||
      !est || !est.paso || est.paso <= 1;
    if (entorno) entorno.dispose();
    n = mundo.n;
    entorno = __ENTORNO.crearEntorno(THREE, escena, mundo);
    senales?.dispose(); senales = __SEN ? __SEN.crearSenales(THREE, escena, { n, alturaCont: (x, z) => alturaCont(x, z) }) : null;
    formaciones?.dispose(); formaciones = __FORM && mundo.modo !== "sonda" ? __FORM.crearFormaciones(THREE, escena, mundo, (x, z) => alturaCont(x, z)) : null;
    maqueta?.mundo(mundo); observadaPrevia = "";
    incert?.dispose(); incert = __INC && mundo.modo !== "sonda" ? __INC.crearIncertidumbre(THREE, escena, { n, alturaCont: (x, z) => alturaCont(x, z), contenedor: viewport }) : null;
    incert?.mostrar(incertVisible);
    evolucion?.dispose(); evolucion = __EVO ? __EVO.crearEvolucion(THREE, escena, { n, alturaCont: (x, z) => Math.max(alturaCont(x, z), mundo.modo === "sonda" ? 0.8 : -99), contenedor: viewport }) : null;
    construirRefugios();
    reconstruirRobot();
    pintarFicha();
    for (const [, g] of objetos.objetivos) grupoMundo.remove(g);   // se reubican sobre el relieve nuevo
    objetos.objetivos.clear();
    for (const e of etiquetas.splice(0)) e.div.remove();
    if (reinicio) {
      logro({ tipo: "mundo", planeta: mundo.planeta, modo: mundo.modo });
      for (const sis of [polvoRuedas, chispas, energia, explosion, viento, geiserPart, lava, ceniza]) { sis.vivas.length = 0; sis.vel.length = 0; }
      for (const m of meteoros.splice(0)) escena.remove(m.bola);
      chorros.length = 0; huellas?.limpiar(); marcas?.limpiar();
      suciedad = 0; momentos.length = 0; finalMostrado = false; pantallaFinal?.ocultar();
      logrosInicio = new Set((logros?.lista() || []).filter(l => l.obtenido).map(l => l.id));
      historial.splice(0);
      ultimoPaso = -1;
      const b = celdaAMundo(mundo.base[0], mundo.base[1]);
      camara.position.set(b.x + 6, 6.5, b.z + 8);
      controles.target.set(b.x, 0, b.z);
    }
    if (estado) { const anterior = ultimoPaso; ultimoPaso = reinicio ? -1 : anterior; alCambiarEstadoSinAnimar(); }
  }
  function alCambiarEstado() {
    estado = model.get("estado");
    if (viaje) {   // durante el viaje el robot lo mueve la cinemática; el resto se actualiza al llegar
      if (viaje.cambiado && mundo) { actualizarObjetivos(); actualizarConfirmados(); actualizarDinamicos(); actualizarRutas(); aplicarNiebla(); }
      pintarHUD(); return;
    }
    if (!estado || !mundo || !rover) return;
    const p = celdaAMundo(estado.pos[0], estado.pos[1]);
    const destinoPos = new THREE.Vector3(p.x, 0, p.z);
    const nuevo = estado.paso !== ultimoPaso;
    if (ultimoPaso < 0 || estado.paso < ultimoPaso) {   // reinicio: colocar sin animar
      rover.position.set(p.x, alturaCont(p.x, p.z), p.z); anim.desde.copy(destinoPos); anim.hacia.copy(destinoPos);
      anim.caida = anim.vuelco = false; rover.rotation.set(0, 0, 0);
    } else if (nuevo) {
      anim.desde.set(rover.position.x, 0, rover.position.z); anim.hacia.copy(destinoPos);
      anim.t0 = relojMundo; anim.dur = model.get("duracion_ms") || 700;
      anim.mover = anim.desde.distanceTo(anim.hacia) > 0.01; anim.huellasHasta = 0;
      if (anim.mover) { anim.rumboDesde = rover.rotation.y; let r = Math.atan2(anim.hacia.x - anim.desde.x, anim.hacia.z - anim.desde.z);
        while (r - anim.rumboDesde > Math.PI) r -= 2 * Math.PI; while (r - anim.rumboDesde < -Math.PI) r += 2 * Math.PI; anim.rumboHacia = r; }
      anim.caida = estado.estado === "FRACASO" && /caída/.test(estado.motivo_final || "");
      anim.vuelco = estado.estado === "FRACASO" && /vuelco/.test(estado.motivo_final || "");
      if (estado.impacto) { lanzarMeteorito(estado.impacto); setTimeout(() => sonido("explosion"), 1000); }
      registrarMomentos(estado);
      efectosDePaso(estado);
      if (incert && estado.incertidumbre) incert.actualizar({ ...estado.incertidumbre, observada: estado.observada });
      if (estado.erupcion) sonido("explosion");
      if (estado.geiser) sonido("geiser");
      if (estado.accion === "muestrear") sonido("pitido");
      if (estado.ruta_plan?.length && holo) holo.ruta(estado.ruta_plan.map(([r, c]) => { const q = celdaAMundo(r, c); return q.setY(Math.max(alturaCont(q.x, q.z), mundo.modo === "sonda" ? 0.6 : -99) + 0.12); }));
      logro({ tipo: "paso", estado: { ...estado, modo: mundo.modo } });
      const vetos = (estado.vetos || []).join(",");
      if (vetos && vetos !== vetosPrevios) sonido("alerta");
      vetosPrevios = vetos;
      if (estado.erupcion) { chorro(estado.erupcion, lava, 360, 8); chorro(estado.erupcion, ceniza, 220, 5); }
      if (estado.geiser) chorro(estado.geiser, geiserPart, 260, 11);
    }
    ultimoPaso = estado.paso;
    actualizarObjetivos(); actualizarConfirmados(); actualizarDinamicos(); actualizarRutas(); aplicarNiebla(); pintarHUD();
  }
  function alCambiarEstadoSinAnimar() {   // redibuja objetos tras cambiar el relieve sin relanzar animaciones
    if (!estado || !rover) return;
    if (ultimoPaso < 0) { alCambiarEstado(); return; }
    actualizarObjetivos(); actualizarConfirmados(); actualizarDinamicos(); actualizarRutas(); aplicarNiebla(); pintarHUD();
  }
  function alCambiarAlto() { root.style.height = model.get("alto") + "px"; ajustar(); }
  model.on("change:mundo", alCambiarMundo);
  model.on("change:estado", alCambiarEstado);
  model.on("change:robot", reconstruirRobot);
  model.on("change:reproduciendo", pintarHUD);
  model.on("change:alto", alCambiarAlto);

  // ---------------------------------------------------------------- bucle de animación
  function ajustar() {
    const w = viewport.clientWidth || 800, h = viewport.clientHeight || 600;
    renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix(); postpro?.ajustar(w, h);
    if (typeof camaraEspacio !== "undefined") { camaraEspacio.aspect = w / h; camaraEspacio.updateProjectionMatrix(); }
  }
  const ro = new ResizeObserver(ajustar); ro.observe(viewport); ajustar();
  let ultimo = performance.now(), activo = true, temblor = 0, noche = 0;
  const offCam = new THREE.Vector3(), tmp = new THREE.Vector3();
  function cuadro(ahora) {
    if (!activo) return;
    requestAnimationFrame(cuadro);
    if (intro?.visible) { ultimo = ahora; return; }   // la intro tiene su propio renderizador: no dibujar dos escenas
    const dtReal = Math.min((ahora - ultimo) / 1000, 0.05); ultimo = ahora;
    const lento = director ? director.escalaTiempo() : 1, dt = dtReal * lento;   // cámara lenta en momentos dramáticos
    relojMundo += dt * 1000;
    const s = estado;
    if (viaje) animarViaje(ahora / 1000, dt);
    if (rover && s && !viaje) {
      const u = Math.min((relojMundo - anim.t0) / anim.dur, 1), k = u * u * (3 - 2 * u);
      const x = anim.desde.x + (anim.hacia.x - anim.desde.x) * k, z = anim.desde.z + (anim.hacia.z - anim.desde.z) * k;
      let y = alturaCont(x, z);
      if (mundo.modo === "sonda") y = Math.max(y, 0) + 1.0 + Math.sin(ahora / 600) * 0.08;   // flota sobre el mar de nubes
      if (anim.caida) y -= 2.5 * Math.max(0, (u - 0.6) / 0.4);
      rover.position.set(x, y, z);
      if (anim.mover) rover.rotation.y = anim.rumboDesde + (anim.rumboHacia - anim.rumboDesde) * Math.min(u * 1.6, 1);
      if (mundo.modo !== "sonda") {   // inclinación según el relieve
        const d = 0.3, f = new THREE.Vector3(Math.sin(rover.rotation.y), 0, Math.cos(rover.rotation.y));
        const pitch = Math.atan2(alturaCont(x + f.x * d, z + f.z * d) - alturaCont(x - f.x * d, z - f.z * d), 2 * d);
        const roll = Math.atan2(alturaCont(x + f.z * d, z - f.x * d) - alturaCont(x - f.z * d, z + f.x * d), 2 * d);
        rover.rotation.x += (-pitch - rover.rotation.x) * 0.2;
        rover.rotation.z += ((anim.vuelco ? Math.PI / 2 * Math.min(u * 1.5, 1) : roll) - rover.rotation.z) * 0.2;
      }
      const moviendo = anim.mover && u < 1;
      if (s.tormenta || (s.polvo || 0) > 0.4) suciedad = Math.min(1, suciedad + dt * 0.025);
      const emocion = ahora < expresion.hasta ? expresion.emocion : s.estado === "EXITO" ? "feliz" :
        ["MODO_SEGURO", "FRACASO", "ABORTADA"].includes(s.estado) ? "triste" : (s.vetos || []).length ? "alerta" : "neutral";
      if (!viaje) hablar(emocion);
      rover.userData.animar?.(dt, ahora / 1000, { moviendo, velocidad: s.velocidad || 0, muestreando: s.accion === "muestrear",
        noche, estado: s.estado, emocion, mirarA: ahora < expresion.mirarHasta ? expresion.mirar : null, suciedad,
        mirarCamara: meMira && modoCam !== "primera" && modoCam !== "cine" ? camara.position : null,
        bateria: (s.bateria_pct ?? 100) / 100, muestras: (s.objetivos || []).filter(o => o.muestreado).length,
        recogiendo: s.accion === "muestrear" });
      if (dron) {   // el dron se adelanta por la ruta planificada del AG y escanea; vuelve al robot de noche o en modo seguro
        const plan = s.ruta_plan || [], sig = plan[Math.min(4, plan.length - 1)];
        const explorando = dronActivo && !!sig && noche < 0.5 && !["MODO_SEGURO", "FRACASO", "EXITO", "ABORTADA"].includes(s.estado);
        const objetivo = sig ? (() => { const q = celdaAMundo(sig[0], sig[1]); return q.setY(Math.max(alturaCont(q.x, q.z), 0) + 1.4); })() : null;
        dron.visible = dronActivo && !viaje && modoCam !== "primera";
        dron.userData.animar(dt, ahora / 1000, { explorando, objetivo, base: rover.position.clone().add(new THREE.Vector3(0.18 * rover.scale.x, 1.02 * rover.scale.x, -0.05)), emocion, noche });
      }
      const th = tipoHuella();   // huellas: se van estampando a medida que avanza (independiente de los fps)
      if (anim.mover && th && huellas && anim.huellasHasta < u) {
        const largo = anim.desde.distanceTo(anim.hacia), pasoU = 0.15 / Math.max(largo, 1e-3);
        for (let q = anim.huellasHasta + pasoU; q <= u + 1e-9; q += pasoU) {
          const kq = q * q * (3 - 2 * q);
          huellas.agregar(anim.desde.x + (anim.hacia.x - anim.desde.x) * kq, anim.desde.z + (anim.hacia.z - anim.desde.z) * kq, anim.rumboHacia, th);
          anim.huellasHasta = q;
        }
      }
      if (moviendo && mundo.modo !== "sonda") emitir(polvoRuedas, rover.position.clone().add(new THREE.Vector3(0, 0.05, 0)), 3,
        () => new THREE.Vector3((Math.random() - .5) * .5, Math.random() * .5 + .2, (Math.random() - .5) * .5));
      const ud = rover.userData, col = { MODO_SEGURO: 0xf85149, FRACASO: 0xf85149, ALERTA: 0xd29922, MUESTREO: 0x58a6ff, REFUGIO: 0x3fb950, ABORTADA: 0xdb6d28 }[s.estado] || 0x2ea043;
      // Un modelo sin luz/faro/rayo no debe apagar toda la escena: cada pieza es opcional.
      if (ud.luz) {
        ud.luz.material.color.setHex(col);
        ud.luz.visible = s.estado !== "MODO_SEGURO" || Math.floor(ahora / 400) % 2 === 0;
      }
      if (ud.faro) ud.faro.intensity = noche > 0.5 ? (mundo.modo === "sonda" ? 2 : 14) : 0;
      const muestreo = s.accion === "muestrear";
      if (ud.rayo) ud.rayo.material.opacity = muestreo ? 0.5 + 0.4 * Math.sin(ahora / 80) : 0;
      if (muestreo) emitir(chispas, rover.position.clone().add(new THREE.Vector3(0, 0.05, 0)), 4,
        () => new THREE.Vector3((Math.random() - .5) * 1.2, Math.random() * 1.4, (Math.random() - .5) * 1.2));
      if (s.accion === "recargar") emitir(energia, rover.position.clone(), 2,
        () => new THREE.Vector3(Math.cos(ahora / 200) * .3, .9, Math.sin(ahora / 200) * .3));
      // cámara
      const objetivoCam = rover.position;
      if (modoCam === "seguir") {   // la cámara acompaña al rover conservando el ángulo y el zoom elegidos
        tmp.copy(controles.target); controles.target.lerp(objetivoCam, 0.08);
        camara.position.add(tmp.subVectors(controles.target, tmp));
      }
      else if (modoCam === "cine" && director) {
        director.actualizar(dtReal, ahora / 1000, { objetivo: rover.position, rumbo: rover.rotation.y, alturaSuelo: alturaCont, n, modo: mundo.modo });
      }
      else if (modoCam === "persecucion") {
        const lejos = mundo.modo === "sonda" ? 5.2 : 3.2, alto = mundo.modo === "sonda" ? 1.6 : 1.8;   // la sonda es más alta
        const atras = new THREE.Vector3(-Math.sin(rover.rotation.y), 0, -Math.cos(rover.rotation.y)).multiplyScalar(lejos);
        camara.position.lerp(tmp.copy(objetivoCam).add(atras).add(new THREE.Vector3(0, alto, 0)), 0.06);
        controles.target.lerp(objetivoCam, 0.15);
      } else if (modoCam === "primera") {   // cámara del robot: a la altura de sus ojos, mirando hacia adelante
        const alto = (mundo.modo === "sonda" ? 0.1 : 0.78) * rover.scale.x;
        const adelante = new THREE.Vector3(Math.sin(rover.rotation.y), 0, Math.cos(rover.rotation.y));
        camara.position.copy(rover.position).add(new THREE.Vector3(0, alto, 0)).addScaledVector(adelante, 0.25 * rover.scale.x);
        controles.target.copy(camara.position).addScaledVector(adelante, 4).add(new THREE.Vector3(0, -0.6, 0));
      } else if (modoCam === "cenital") {
        camara.position.lerp(tmp.set(objetivoCam.x, n * 1.1, objetivoCam.z + 0.01), 0.06); controles.target.lerp(objetivoCam, 0.1);
      }
    }
    // ambiente: día/noche, tormenta, niebla
    if (mundo && s) {
      noche += ((s.es_noche ? 1 : 0) - noche) * 0.03;
      const viento = s.viento ? 1 : s.tormenta ? 0.75 : 0.18;
      const moviendoAhora = !viaje && anim.mover && (relojMundo - anim.t0) < anim.dur;
      if (audio) sonido("actualizar", dt, { moviendo: moviendoAhora || (viaje != null && viaje.fase === "abordaje"),
        velocidad: s.velocidad || 0.4, modo: mundo.modo, robot: modoApp ? model.get("robot") : "rover", viento,
        tormenta: !!s.tormenta, modoSeguro: s.estado === "MODO_SEGURO", noche });
      incert?.animar(dt, ahora / 1000); evolucion?.animar(dtReal);
      huellas?.actualizar(dt); marcas?.actualizar(dt); senales?.actualizar(dt, ahora / 1000); formaciones?.actualizar(dt, ahora / 1000, { noche, rover: rover ? rover.position : null, tormenta: !!s.tormenta, viento: !!s.viento });
      if (maqueta) {
        const yaw = Math.atan2(camara.position.x - controles.target.x, camara.position.z - controles.target.z);
        maqueta.mostrar(maquetaVisible && !viaje && !intro?.visible);
        if (Math.abs(yaw - yawMaqueta) > 0.03 || s !== maqueta._ultimo) { maqueta.estado(s, yaw); yawMaqueta = yaw; maqueta._ultimo = s; }
      }
      const primera = modoCam === "primera" && !viaje;
      if (filtroCam) {
        filtroCam.mostrar(primera);
        if (primera) {
          const sen = s.telemetria || {}, okCam = s.sensores_ok?.camara ?? true;
          const interferencia = Math.min(1, (s.polvo || 0) * 0.8 + (s.tormenta ? 0.25 : 0) + ((s.vibracion || 0) > 0.5 ? 0.35 : 0) + (s.apagon ? 0.2 : 0));
          filtroCam.actualizar(dt, { interferencia: okCam ? interferencia : 1,
            texto: `${mundo.planeta.toUpperCase()} · PASO ${s.paso} · ${s.estado}\nBAT ${fmt(s.bateria_pct, 0)}% · T ${fmt(s.temp_int, 0)}°C · PROX ${fmt(sen.proximidad_m?.v, 1)} m`,
            sensores: { camara_ok: okCam, lidar_ok: true } });
        }
      }
      if (rover) rover.visible = viaje ? rover.visible : !primera || mundo.modo === "sonda";
      if (minimapa && minimapaVisible && !viaje && rover) {
        const fc = rover.position.x + n / 2 - 0.5, fr = rover.position.z + n / 2 - 0.5;
        minimapa.dibujar(mundo, s, { r: fr, c: fc, rumbo_rad: rover.rotation.y });
      }
      minimapa?.mostrar(minimapaVisible && !viaje);
      if (entorno) entorno.actualizar(dt, ahora / 1000, { noche, fase_dia: s.fase_dia ?? null, polvo: s.polvo || 0, tormenta: !!s.tormenta, viento,
        rover: rover ? rover.position : new THREE.Vector3() });
      tormenta.pts.material.opacity += ((s.tormenta ? 0.7 : 0) - tormenta.pts.material.opacity) * 0.04;
      if (tormenta.pts.material.opacity > 0.01) {
        const a = tormenta.geo.attributes.position, c = rover ? rover.position : new THREE.Vector3();
        for (let i = 0; i < tormenta.max; i++) {
          let px = a.getX(i) + dt * 6, py = a.getY(i) - dt * 0.3 * (i % 3), pz = a.getZ(i) + dt * 1.5;
          if (px > c.x + 20) px -= 40; if (pz > c.z + 20) pz -= 40; if (py < 0) py += 6;
          a.setXYZ(i, px, py, pz);
        }
        a.needsUpdate = true;
      }
      if (s.viento && rover) emitir(viento, rover.position.clone().add(new THREE.Vector3(-3, (Math.random() - .5) * 2, (Math.random() - .5) * 4)), 3,
        () => new THREE.Vector3(6 + Math.random() * 3, 0, 0));
      temblor = (s.vibracion || 0) > 0.5 ? 0.06 * s.vibracion : temblor * 0.9;
      for (const g of objetos.refugios) {
        if (g.userData.anillo) g.userData.anillo.rotation.z += dt * 0.6;
        const cerca = !!rover && !viaje && g.position.distanceTo(rover.position) < 1.6;
        g.userData.animar?.(dt, ahora / 1000, { roverCerca: cerca, recargando: cerca && s.accion === "recargar", noche });
      }
      for (const [, g] of objetos.objetivos) { g.userData.cristal.rotation.y += dt * 1.2; if (g.userData.haz) g.userData.haz.material.opacity = 0.12 + 0.1 * Math.sin(ahora / 300); }
      for (const o of objetos.dinamicos.children) o.position.y += Math.sin(ahora / 300) * 0.004;
    }
    for (const ov of objetos.dinamicos.children) {   // animación de los visitantes (ficción)
      const u = ov.userData; if (!u.anillo) continue;
      u.anillo.rotation.y += dt * 2.6; ov.position.y = u.y0 + Math.sin(ahora / 500 + u.fase) * 0.12; ov.rotation.z = Math.sin(ahora / 700 + u.fase) * 0.06;
      u.haz.material.opacity = 0.13 + 0.06 * Math.sin(ahora / 260);
    }
    for (let i = meteoros.length - 1; i >= 0; i--) {
      const m = meteoros[i]; m.t += dt / 1.1;
      m.bola.position.lerpVectors(m.origen, m.destino, Math.min(m.t, 1));
      emitir(explosion, m.bola.position.clone(), 2, () => new THREE.Vector3((Math.random() - .5) * .3, .2, (Math.random() - .5) * .3));
      if (m.t >= 1) {
        escena.remove(m.bola);
        emitir(explosion, m.destino.clone().add(new THREE.Vector3(0, .1, 0)), 260, () => {
          const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4; return new THREE.Vector3(Math.cos(a) * v, 2 + Math.random() * 5, Math.sin(a) * v); });
        temblor = 0.35; meteoros.splice(i, 1);
      }
    }
    actualizarSistema(polvoRuedas, dt, 0.4, 0.9); actualizarSistema(chispas, dt, 2.5, 1.6);
    actualizarChorros(dt); actualizarSistema(energia, dt, 0, 0.8); actualizarSistema(explosion, dt, 6, 0.7); actualizarSistema(geiserPart, dt, 5, 0.45); actualizarSistema(lava, dt, 7, 0.55); actualizarSistema(ceniza, dt, -0.4, 0.3); actualizarSistema(viento, dt, 0, 1.2);
    controles.update();
    offCam.set((Math.random() - .5) * temblor, (Math.random() - .5) * temblor, (Math.random() - .5) * temblor);
    camara.position.add(offCam);
    if (director && modoCam !== "cine") director.actualizar(dtReal, ahora / 1000, null);   // mantiene la rampa de cámara lenta
    if (holo) {
      holo.mostrar(hologramas && !!rover && !!s && !viaje && modoCam !== "primera");
      if (rover && s && !viaje) holo.actualizar(dt, ahora / 1000, { pos: rover.position, alto: rover.position.y + (mundo.modo === "sonda" ? 0.85 : 0.5) * rover.scale.x,   // altura media del robot
        lado: (mundo.modo === "sonda" ? 0.5 : 0.4) * rover.scale.x,
        rna: s.rna, difuso: s.difuso, plan: s.plan, vetos: s.vetos || [], estado: s.estado, camara });
    }
    if (!viaje && calidad.nivel < 2) {   // calidad adaptable en 2 escalones si no se sostienen ~20 fps
      calidad.t += dtReal; if (calidad.t > 0) calidad.cuadros++;   // los primeros 3 s (compilación de shaders) no cuentan
      if (calidad.t > 4) {
        if (calidad.cuadros / calidad.t < 20) {
          if (postpro?.activo) {   // escalón 1: sin efectos de cine
            postpro.setActivo(false);
            const casilla = [...root.querySelectorAll(".ax-controles input[type=checkbox]")].find(i => /Efectos de cine/.test(i.parentElement?.textContent || ""));
            if (casilla) casilla.checked = false;
            calidad.nivel = 1;
            console.info("ARES-X: efectos de cine desactivados automáticamente (menos de 20 fps).");
          } else {   // escalón 2: resolución nativa 1x y sin sombras
            renderer.setPixelRatio(1); renderer.shadowMap.enabled = false;
            escena.traverse(o => { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m) m.needsUpdate = true; }); });
            ajustar(); calidad.nivel = 2;
            console.info("ARES-X: calidad reducida automáticamente (resolución 1x, sin sombras).");
          }
        }
        calidad.t = 0; calidad.cuadros = 0;
      }
    }
    if (postpro && mundo) postpro.configurar({ tinte: mundo.planeta, bloom: 0.3,
      desenfoque: modoCam === "cine" || lento < 0.95 ? 0.35 : 0, enfoque: rover ? camara.position.distanceTo(rover.position) : 8 });
    if (viaje && viaje.espacio && espacio) (postpro || renderer).render(espacio.escena, camaraEspacio); else (postpro || renderer).render(escena, camara);
    if (capturasPendientes.length) tomarCapturas();
    camara.position.sub(offCam);
    const w = viewport.clientWidth, h = viewport.clientHeight;   // etiquetas HTML sobre objetos 3D
    for (const e of etiquetas) {
      tmp.copy(e.obj.position); tmp.y += e.dy; tmp.project(camara);
      const vis = !viaje && tmp.z < 1 && Math.abs(tmp.x) < 1.1 && Math.abs(tmp.y) < 1.1 && hudVisible;
      e.div.style.display = vis ? "block" : "none";
      if (vis) { e.div.style.left = ((tmp.x + 1) / 2 * w) + "px"; e.div.style.top = ((1 - tmp.y) / 2 * h) + "px"; }
    }
  }
  requestAnimationFrame(cuadro);
  alCambiarMundo();
  alCambiarEstado();
  if (modoApp && !(model.get("estado")?.paso > 0)) abrirIntro();   // pantalla de inicio: el sistema solar
  return () => {
    activo = false; incert?.dispose(); evolucion?.dispose(); defensa?.dispose(); marcas?.dispose(); senales?.dispose(); formaciones?.dispose(); maqueta?.dispose(); tarjetaViaje?.dispose(); logros?.dispose(); holo?.dispose(); postpro?.dispose(); intro?.dispose(); pantallaFinal?.dispose(); interfaz?.dispose(); ro.disconnect(); limpiarEspacio(); audio?.dispose(); huellas?.dispose(); minimapa?.dispose(); filtroCam?.dispose();
    model.off("change:mundo", alCambiarMundo); model.off("change:estado", alCambiarEstado);
    model.off("change:robot", reconstruirRobot); model.off("change:reproduciendo", pintarHUD); model.off("change:alto", alCambiarAlto);
    renderer.domElement.removeEventListener("pointerdown", alPulsarTerreno); renderer.domElement.removeEventListener("pointerup", alSoltarTerreno);
    entorno?.dispose(); escena.traverse(o => { o.geometry?.dispose(); const materiales = Array.isArray(o.material) ? o.material : [o.material]; materiales.forEach(m => m?.dispose?.()); });
    controles.dispose(); renderer.dispose(); root.remove();
  };
}

export default { render };
