// ARES-X · dron explorador compañero del REC-BOT 700 (Three.js r170), archivo plano sin módulos.
// Cuadricóptero pequeño: cuerpo de cúpula blanca, banda de visor oscura con una matriz de LED (expresión),
// cuatro brazos de fibra de carbono con motores y hélices, anillos LED celestes, cámara con gimbal y patas.
function __modCompanero(THREE) {
  function crearCompanero(THREElocal = THREE) {
    const T = THREElocal;
    const root = new T.Group();
    root.name = 'Dron explorador ARES-X';
    root.userData.tipo = 'dron';
    const geometries = new Set(), materials = new Set();
    const mat = (color, metalness = 0.2, roughness = 0.4, extra = {}) => {
      const m = new T.MeshStandardMaterial({ color, metalness: Math.min(0.5, metalness), roughness, ...extra });
      materials.add(m); return m;
    };
    const basic = (color, extra = {}) => { const m = new T.MeshBasicMaterial({ color, ...extra }); materials.add(m); return m; };
    const mesh = (geo, material, parent = root, name = '') => {
      geometries.add(geo); const o = new T.Mesh(geo, material); if (name) o.name = name;
      o.castShadow = true; parent.add(o); return o;
    };
    const tubo = (parent, a, b, r, material, seg = 10) => {
      const va = new T.Vector3(...a), vb = new T.Vector3(...b), d = vb.clone().sub(va);
      const o = mesh(new T.CylinderGeometry(r, r, d.length(), seg), material, parent);
      o.position.copy(va.add(vb).multiplyScalar(.5)); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return o;
    };
    const blanco = mat(0xf2f4f6, .1, .28), carbono = mat(0x2a2e33, .3, .45), negro = mat(0x0c0f12, .2, .2);
    const gris = mat(0x8c939a, .4, .35), lente = mat(0x05070a, .3, .08);
    const ledCeleste = mat(0x7fe3ff, 0, .3, { emissive: 0x2fbfff, emissiveIntensity: 1.6 });
    const helice = mat(0x1d2126, .1, .5, { transparent: true, opacity: .85 });

    // Escala: todo el dron mide ~0,26 unidades de punta a punta (el REC-BOT mide ~0,6 sin escalar).
    const body = new T.Group(); root.add(body); body.position.y = .1;
    // Cúpula: esfera achatada abajo, con una falda que la cierra.
    const cupula = mesh(new T.SphereGeometry(.052, 32, 20, 0, Math.PI * 2, 0, Math.PI * .62), blanco, body, 'Cúpula');
    cupula.scale.set(1, 1.05, 1);
    const falda = mesh(new T.CylinderGeometry(.044, .034, .026, 32), blanco, body); falda.position.y = -.024;
    // Banda de visor oscura y matriz de LED de 7×3 (la expresión se dibuja encendiendo puntos).
    // banda centrada al frente (+Z): en SphereGeometry el ángulo φ = π/2 apunta a +Z
    const visor = mesh(new T.SphereGeometry(.0538, 40, 12, Math.PI * .5 - Math.PI * .36, Math.PI * .72, Math.PI * .3, Math.PI * .24), negro, body, 'Visor');
    const lienzo = document.createElement('canvas'); lienzo.width = 128; lienzo.height = 48;
    const ctxLed = lienzo.getContext('2d'), texLed = new T.CanvasTexture(lienzo); texLed.colorSpace = T.SRGBColorSpace;
    const ledMat = basic(0xffffff, { map: texLed, transparent: true, toneMapped: false });
    const pantalla = mesh(new T.PlaneGeometry(.052, .0195), ledMat, body, 'Matriz LED'); pantalla.position.set(0, .011, .0548);
    pantalla.castShadow = false;
    // Patrones 7×3 (1 = encendido) por emoción: una «mirada» de puntos, no un rostro de personaje.
    const PATRONES = {
      neutral:  ['0110110', '0110110', '0000000'],
      feliz:    ['0000000', '0110110', '1001001'],
      sorpresa: ['0110110', '1001001', '0110110'],
      alerta:   ['1100011', '0110110', '0000000'],
      triste:   ['0000000', '0110110', '0100010'],
    };
    const COLORES = { neutral: '#6fe9ff', feliz: '#7dffb0', sorpresa: '#ffffff', alerta: '#ffb14a', triste: '#6f9dff' };
    let ledPintado = '';
    function pintarLed(emocion, parpadeo, desplaz) {
      const clave = `${emocion}|${parpadeo}|${desplaz}`;
      if (clave === ledPintado) return; ledPintado = clave;
      ctxLed.clearRect(0, 0, 128, 48);
      const filas = PATRONES[emocion] || PATRONES.neutral, color = COLORES[emocion] || COLORES.neutral;
      ctxLed.fillStyle = color; ctxLed.shadowColor = color; ctxLed.shadowBlur = 8;
      filas.forEach((fila, y) => [...fila].forEach((v, x) => {
        if (v !== '1' || (parpadeo && y !== 1)) return;
        ctxLed.beginPath(); ctxLed.roundRect(10 + (x + desplaz) * 16, 6 + y * 14, 11, 10, 3); ctxLed.fill();
      }));
      texLed.needsUpdate = true;
    }
    // Sensores en la parte superior y antena corta.
    tubo(body, [0, .05, -.01], [0, .072, -.016], .0022, gris);
    const baliza = mesh(new T.SphereGeometry(.004, 10, 8), ledCeleste, body); baliza.position.set(0, .073, -.016);

    // Brazos de carbono en X con motor, anillo LED y hélice de dos palas.
    const helices = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * .11, z = Math.sin(a) * .11;
      tubo(body, [Math.cos(a) * .035, -.012, Math.sin(a) * .035], [x, .002, z], .0055, carbono);
      const motor = new T.Group(); body.add(motor); motor.position.set(x, .002, z);
      mesh(new T.CylinderGeometry(.012, .013, .02, 18), carbono, motor);
      const aro = mesh(new T.TorusGeometry(.0125, .0022, 8, 24), ledCeleste, motor); aro.rotation.x = Math.PI / 2; aro.position.y = -.009;
      const rotor = new T.Group(); motor.add(rotor); rotor.position.y = .014;
      mesh(new T.CylinderGeometry(.004, .004, .006, 10), gris, rotor);
      for (const s of [-1, 1]) {
        const pala = mesh(new T.BoxGeometry(.075, .0016, .009), helice, rotor); pala.position.x = s * .037; pala.rotation.x = s * .14;
        pala.castShadow = false;
      }
      helices.push({ rotor, sentido: i % 2 ? 1 : -1 });
    }
    // Cámara con gimbal bajo el cuerpo y dos patas de aterrizaje.
    const gimbal = new T.Group(); body.add(gimbal); gimbal.position.set(0, -.042, .012);
    mesh(new T.BoxGeometry(.032, .014, .02), gris, gimbal);
    const camara = new T.Group(); gimbal.add(camara); camara.position.set(0, -.013, .004);
    mesh(new T.BoxGeometry(.022, .016, .018), blanco, camara);
    const objetivoCam = mesh(new T.CylinderGeometry(.0065, .0065, .006, 18), lente, camara); objetivoCam.rotation.x = Math.PI / 2; objetivoCam.position.z = .011;
    for (const s of [-1, 1]) {
      tubo(body, [s * .026, -.03, 0], [s * .042, -.072, 0], .003, blanco);
      tubo(body, [s * .042, -.072, -.018], [s * .042, -.072, .018], .0028, blanco);
    }

    // Escáner cónico aditivo, rayos y pulso en el suelo (se dibuja al explorar).
    const scanMat = basic(0x50dfff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
    const cono = mesh(new T.ConeGeometry(.24, .5, 32, 1, true), scanMat, root, 'Cono de escaneo'); cono.castShadow = false;
    cono.position.set(0, -.18, 0);
    const rayMat = basic(0xa8f4ff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const rayGeo = new T.BufferGeometry(); rayGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(18), 3)); geometries.add(rayGeo);
    const rayos = new T.LineSegments(rayGeo, rayMat); root.add(rayos);
    const pulsoMat = basic(0x62e8ff, { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
    const pulso = mesh(new T.TorusGeometry(.16, .004, 8, 56), pulsoMat, root); pulso.rotation.x = Math.PI / 2; pulso.castShadow = false;
    const foco = new T.SpotLight(0xa9eaff, 0, 2.2, Math.PI / 5, .72, 1.4); foco.position.set(0, .05, 0); root.add(foco);
    const focoTarget = new T.Object3D(); focoTarget.position.set(0, -1.6, 0); root.add(focoTarget); foco.target = focoTarget;

    let disposed = false, parpadeo = 0, proximo = 2.5;
    root.userData.animar = function (dt, t, ctx = {}) {
      if (disposed) return;
      dt = T.MathUtils.clamp(Number(dt) || 0, 0, .08); t = Number(t) || 0;
      const explorando = !!ctx.explorando, noche = T.MathUtils.clamp(Number(ctx.noche) || 0, 0, 1);
      const emocion = PATRONES[ctx.emocion] ? ctx.emocion : 'neutral';
      proximo -= dt; if (proximo <= 0) { parpadeo = .14; proximo = 2.5 + Math.random() * 3.5; }
      parpadeo = Math.max(0, parpadeo - dt);
      const suelo = explorando && ctx.objetivo?.isVector3 ? ctx.objetivo : null;
      const objetivo = suelo ? suelo.clone().setY(suelo.y + .45) : null;
      const base = ctx.base?.isVector3 ? ctx.base : new T.Vector3(0, .5, 0);
      const destino = (objetivo || base).clone(); destino.y += Math.sin(t * 2.3) * .008;
      const anterior = root.position.clone();
      root.position.lerp(destino, 1 - Math.exp(-dt * (explorando ? 2.7 : 3.5)));
      const d = root.position.clone().sub(anterior);
      // Se inclina hacia donde avanza y gira su «mirada» de LED en esa dirección.
      body.rotation.z += (T.MathUtils.clamp(-d.x * 1.4, -.28, .28) - body.rotation.z) * Math.min(1, dt * 4);
      body.rotation.x += (T.MathUtils.clamp(d.z * 1.1, -.22, .22) - body.rotation.x) * Math.min(1, dt * 4);
      body.position.y = .1 + Math.sin(t * 2.3) * .006;
      pintarLed(emocion, parpadeo > 0, Math.round(T.MathUtils.clamp(d.x * 40, -1, 1)));
      for (const h of helices) h.rotor.rotation.y += dt * h.sentido * (explorando ? 70 : 55);
      ledCeleste.emissiveIntensity = 1.3 + .4 * Math.sin(t * 6);
      camara.rotation.x = suelo ? .7 + Math.sin(t * 1.7) * .1 : .25;   // el gimbal apunta al suelo al escanear
      const scan = !!suelo;
      cono.visible = scan; scanMat.opacity = scan ? .06 + .025 * (.5 + .5 * Math.sin(t * 5)) : 0;
      rayMat.opacity = scan ? .55 : 0; pulso.visible = scan;
      if (scan) {
        const p = rayGeo.attributes.position.array;
        for (let i = 0; i < 3; i++) {
          const a = t * (1.6 + i * .13) + i * Math.PI * 2 / 3, k = i * 6;
          p[k] = 0; p[k + 1] = .04; p[k + 2] = .012;
          p[k + 3] = Math.cos(a) * .22; p[k + 4] = -.43; p[k + 5] = Math.sin(a) * .22;
        }
        rayGeo.attributes.position.needsUpdate = true;
        const f = (t * .35) % 1;
        pulso.position.set(suelo.x - root.position.x, suelo.y - root.position.y + .012, suelo.z - root.position.z);
        pulso.scale.setScalar(.35 + f * 1.5); pulsoMat.opacity = .7 * (1 - f);
      }
      foco.intensity = noche > .5 ? 2.4 * noche : 0;
    };
    root.userData.dispose = function () {
      if (disposed) return; disposed = true;
      root.parent?.remove(root);
      texLed.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    };
    root.userData.animar(0, 0, {});
    return root;
  }
  return { crearCompanero };
}
