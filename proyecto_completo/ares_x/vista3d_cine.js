// ARES-X · dirección de cámara y post-producción, Three.js r170.
// JS plano: admite concatenación o new Function; no importa dependencias.
// El coordinador añade function __modCine(THREE) y devuelve las dos fábricas.
  const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
  const suave = x => { x = limitar(x, 0, 1); return x * x * (3 - 2 * x); };

  function crearDirector(THREE, camara, controles) {
    const mirada = new THREE.Vector3();
    const destino = new THREE.Vector3();
    const foco = new THREE.Vector3();
    const frente = new THREE.Vector3();
    const derecha = new THREE.Vector3();
    let activo = false, habilitado = true;
    let toma = 0, transcurrido = 0, duracion = 8, reloj = 0;
    let lento = Infinity, escala = 1, inicioLento = 1, drama = null;
    const tipos = new Set(['veto_barranco', 'meteorito', 'despegue', 'erupcion', 'geiser', 'exito']);
    const api = {
      get activo() { return activo; },
      activar(valor) {
        valor = Boolean(valor);
        if (valor === activo) return;
        if (valor) {
          habilitado = controles ? controles.enabled : true;
          camara.getWorldDirection(mirada);
          mirada.multiplyScalar(Math.max(1, controles?.target?.distanceTo(camara.position) || 3)).add(camara.position);
          if (controles) controles.enabled = false;
          toma = 0; transcurrido = 0; duracion = 8;
        } else if (controles) {
          // Vaciar la inercia pendiente sin dejar que mueva la pose de cine.
          const posicion = camara.position.clone(), rotacion = camara.quaternion.clone();
          const amortiguar = controles.enableDamping;
          controles.enableDamping = false;
          controles.update();
          camara.position.copy(posicion); camara.quaternion.copy(rotacion);
          controles.target.copy(mirada);
          controles.enableDamping = amortiguar;
          controles.enabled = habilitado;
          // El siguiente update de OrbitControls parte de esta misma pose.
        }
        activo = valor;
        if (!valor) drama = null;
      },
      // dt y t son segundos REALES, sin escala. Solo el mundo recibe dt * escalaTiempo().
      actualizar(dt, t, info) {
        dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
        reloj += dt;
        lento += dt;
        if (lento < 0.22) escala = inicioLento + (0.25 - inicioLento) * suave(lento / 0.22);
        else if (lento < 0.75) escala = 0.25;
        else escala = 0.25 + 0.75 * suave((lento - 0.75) / 1.75);
        if (!activo || !info?.objetivo) return;
        const suelo = (x, z) => {
          const y = info.alturaSuelo ? info.alturaSuelo(x, z) : 0;
          return Number.isFinite(y) ? y : 0;
        };
        transcurrido += dt;
        while (transcurrido >= duracion) {
          transcurrido -= duracion; toma = (toma + 1) % 6;
          duracion = 6 + Math.random() * 4;
        }
        if (drama && reloj - drama.inicio > 3.2) drama = null;
        foco.copy(drama ? drama.pos : info.objetivo);
        foco.y = Math.max(foco.y, suelo(foco.x, foco.z)) + 0.38;
        const rumbo = Number.isFinite(info.rumbo) ? info.rumbo : 0;
        frente.set(Math.sin(rumbo), 0, Math.cos(rumbo));
        derecha.set(frente.z, 0, -frente.x);
        destino.copy(foco);
        if (drama) {
          destino.addScaledVector(frente, -2.1).addScaledVector(derecha, 1.7);
          destino.y += ['despegue', 'erupcion', 'geiser'].includes(drama.tipo) ? 0.1 : 1.0;
        } else {
          switch (toma) {
            case 0: { // Paneo orbital lento.
              const angulo = (Number.isFinite(t) ? t : reloj) * 0.12;
              destino.x += Math.cos(angulo) * 3.2; destino.z += Math.sin(angulo) * 3.2;
              destino.y += 1.65; break;
            }
            case 1: // Primer plano de tres cuartos.
              destino.addScaledVector(frente, 1.15).addScaledVector(derecha, 1.1); destino.y += 0.48; break;
            case 2: // Rasante, con la mirada por encima del objetivo.
              destino.addScaledVector(frente, 2.0).addScaledVector(derecha, -0.75);
              destino.y = suelo(destino.x, destino.z) + 0.18; foco.y += 0.28; break;
            case 3: // General alto, proporcional al mapa sin perder al rover.
              destino.addScaledVector(frente, -2.5).addScaledVector(derecha, 2.5);
              destino.y += limitar((info.n || 12) * 0.45, 5, 12); break;
            case 4: // Travelling lateral, relativo al rumbo y posición del robot.
              destino.addScaledVector(derecha, 3).addScaledVector(frente, Math.sin(transcurrido * 0.2) * 0.8);
              destino.y += 0.65; break;
            case 5: // Seguimiento desde atrás.
              destino.addScaledVector(frente, -2.5); destino.y += 0.8; break;
          }
        }
        destino.y = Math.max(destino.y, suelo(destino.x, destino.z) + 0.16);
        // Amortiguación exponencial independiente de FPS; no salta al cambiar de toma.
        const mezcla = 1 - Math.exp(-dt * (drama ? 2.6 : 1.4));
        camara.position.lerp(destino, mezcla);
        // También comprobar la posición interpolada: puede cruzar una elevación.
        camara.position.y = Math.max(camara.position.y, suelo(camara.position.x, camara.position.z) + 0.16);
        mirada.lerp(foco, 1 - Math.exp(-dt * 2.6));
        camara.lookAt(mirada);
      },
      momento(tipo, pos) {
        if (!tipos.has(tipo)) return;
        inicioLento = escala; lento = 0;
        if (activo && pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z)) {
          drama = { tipo, pos: new THREE.Vector3(pos.x, pos.y, pos.z), inicio: reloj };
        }
      },
      escalaTiempo() { return escala; }
    };
    return api;
  }

  function crearPostpro(THREE, renderer, clases) {
    const { EffectComposer, RenderPass, UnrealBloomPass, BokehPass, ShaderPass, OutputPass } = clases;
    let activo = false, eliminado = false, composer, base, bloom, bokeh, color, salida;
    const tamano = renderer.getSize(new THREE.Vector2());
    let ancho = Math.max(1, tamano.x), alto = Math.max(1, tamano.y);
    const ajustes = { bloom: 0.45, desenfoque: 0, enfoque: 3, tinte: 'Marte' };
    const shaderColor = {
      uniforms: {
        tDiffuse: { value: null }, ganancia: { value: new THREE.Vector3(1, 1, 1) },
        contraste: { value: 1 }, saturacion: { value: 1 }, bruma: { value: 0 },
        aspecto: { value: ancho / alto }
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec3 ganancia;
        uniform float contraste, saturacion, bruma, aspecto;
        varying vec2 vUv;
        void main() {
          vec4 original = texture2D(tDiffuse, vUv);
          vec3 c = original.rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, saturacion) * ganancia;
          c = max(vec3(0.0), (c - 0.18) * contraste + 0.18);
          c = mix(c, ganancia * 0.24, bruma);
          vec2 p = (vUv - 0.5) * vec2(min(aspecto, 1.6), 1.0);
          float vineta = 1.0 - 0.16 * smoothstep(0.18, 0.78, length(p));
          gl_FragColor = vec4(c * vineta, original.a);
        }`
    };
    function aplicar() {
      if (!composer) return;
      bloom.enabled = ajustes.bloom > 0;
      bloom.strength = ajustes.bloom * 1.5;
      bloom.threshold = 1.15; bloom.radius = 0.45;
      bokeh.enabled = ajustes.desenfoque > 0;
      bokeh.uniforms.focus.value = ajustes.enfoque;
      bokeh.uniforms.aperture.value = ajustes.desenfoque * 0.0025;
      bokeh.uniforms.maxblur.value = ajustes.desenfoque * 0.009;
      const nombre = String(ajustes.tinte).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      let ganancia = [1, 1, 1], contraste = 1, saturacion = 1, bruma = 0;
      if (nombre === 'marte') { ganancia = [1.1, 0.98, 0.87]; contraste = 1.08; }
      else if (['europa', 'encelado', 'triton', 'pluton'].includes(nombre)) { ganancia = [0.85, 1.0, 1.18]; contraste = 1.03; }
      else if (nombre === 'titan') { ganancia = [1.18, 0.98, 0.72]; contraste = 0.94; bruma = 0.07; }
      else if (nombre === 'venus') { ganancia = [1.15, 1.08, 0.76]; bruma = 0.035; }
      else if (['jupiter', 'saturno', 'urano', 'neptuno'].includes(nombre)) saturacion = 1.1;
      color.uniforms.ganancia.value.set(...ganancia);
      color.uniforms.contraste.value = contraste; color.uniforms.saturacion.value = saturacion;
      color.uniforms.bruma.value = bruma;
    }
    function redimensionar() {
      if (!composer) return;
      const dpr = renderer.getPixelRatio();
      composer.setPixelRatio(dpr); composer.setSize(ancho, alto);
      // Composer mantiene la imagen nítida; solo bloom baja resolución en pantallas grandes.
      const factor = Math.min(1, 960 / (Math.max(ancho, alto) * dpr));
      bloom.setSize(Math.max(1, Math.round(ancho * dpr * factor)), Math.max(1, Math.round(alto * dpr * factor)));
      color.uniforms.aspecto.value = ancho / alto;
    }
    const api = {
      get activo() { return activo && !eliminado; },
      setActivo(valor) { activo = Boolean(valor); },
      configurar(opciones = {}) {
        for (const k of ['bloom', 'desenfoque']) {
          if (Number.isFinite(opciones[k])) ajustes[k] = limitar(opciones[k], 0, 1);
        }
        if (Number.isFinite(opciones.enfoque)) ajustes.enfoque = Math.max(0.01, opciones.enfoque);
        if (typeof opciones.tinte === 'string') ajustes.tinte = opciones.tinte;
        aplicar();
      },
      ajustar(w, h) {
        if (!Number.isFinite(w) || !Number.isFinite(h)) return;
        ancho = Math.max(1, Math.round(w)); alto = Math.max(1, Math.round(h));
        redimensionar();
      },
      render(escena, camara) {
        if (!activo || eliminado) { renderer.render(escena, camara); return; }
        if (!composer) {
          composer = new EffectComposer(renderer);
          base = new RenderPass(escena, camara);
          bokeh = new BokehPass(escena, camara, { focus: ajustes.enfoque, aperture: 0.001, maxblur: 0.005 });
          bloom = new UnrealBloomPass(new THREE.Vector2(ancho, alto), 0.6, 0.45, 1.15);
          color = new ShaderPass(shaderColor); salida = new OutputPass();
          for (const pass of [base, bokeh, bloom, color, salida]) composer.addPass(pass);
          aplicar(); redimensionar();
        }
        base.scene = escena; base.camera = camara;
        bokeh.scene = escena; bokeh.camera = camara;
        const perspectiva = camara.isPerspectiveCamera ? 1 : 0;
        if (bokeh.materialBokeh.defines.PERSPECTIVE_CAMERA !== perspectiva) {
          bokeh.materialBokeh.defines.PERSPECTIVE_CAMERA = perspectiva; bokeh.materialBokeh.needsUpdate = true;
        }
        // BokehPass r170 borra overrideMaterial: preservar el valor del llamador.
        const materialAnterior = escena.overrideMaterial;
        try { composer.render(); } finally { escena.overrideMaterial = materialAnterior; }
      },
      dispose() {
        if (eliminado) return;
        eliminado = true; activo = false;
        if (composer) {
          for (const pass of [base, bokeh, bloom, color, salida]) pass.dispose();
          composer.dispose(); composer = null;
        }
      }
    };
    return api;
  }
