// ARES-X · microgeología decorativa. JS plano; no modifica el mundo ni sus alturas.
function __modFormaciones(THREE) {
  function crearFormaciones(THREE, escena, mundo, alturaCont) {
    // Una API inerte, sin grupo ni recursos: las sondas no tienen suelo.
    if (mundo.modo === 'sonda') return { actualizar() {}, dispose() {} };
    const n = mundo.n, mitad = n / 2;
    const planeta = String(mundo.planeta || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const rasgos = new Set(mundo.apariencia?.rasgos || []);
    const pal = (mundo.paleta?.terreno || ['#a97b54', '#79604b', '#d0af7b', '#73503a', '#32251e']).map(c => new THREE.Color(c));
    const color = (k, mezcla, peso = 0) => pal[k].clone().lerp(new THREE.Color(mezcla || pal[k]), peso);
    let semilla = 2166136261;
    for (const letra of `${planeta}:${n}`) semilla = Math.imul(semilla ^ letra.charCodeAt(0), 16777619);
    const azar = () => { semilla = (semilla + 0x6d2b79f5) | 0; let v = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); v ^= v + Math.imul(v ^ v >>> 7, 61 | v); return ((v ^ v >>> 14) >>> 0) / 4294967296; };
    const grupo = new THREE.Group(); grupo.name = 'ARES-X formaciones'; escena.add(grupo);
    const geometrias = new Set(), materiales = new Set(), texturas = new Set(), lotes = new Map(), mallas = [];
    const protegidas = new Set();
    for (const p of [mundo.base, ...(mundo.refugios || [])].filter(Array.isArray)) {
      // Margen para el volumen de los edificios, además de sus celdas reservadas.
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) protegidas.add(`${p[0] + dr},${p[1] + dc}`);
    }
    const lagos = [];
    if (rasgos.has('lagos')) escena.traverse(o => {
      if (o.name === 'ARES lago' && o.geometry?.parameters?.radius) {
        const p = o.getWorldPosition(new THREE.Vector3());
        lagos.push({x: p.x, z: p.z, radio: o.geometry.parameters.radius * o.getWorldScale(new THREE.Vector3()).x});
      }
    });
    const celda = (r, c) => ({r, c, clase: mundo.clases[r * n + c], x: c + .5 - mitad, z: r + .5 - mitad});
    const valida = (r, c) => r >= 0 && c >= 0 && r < n && c < n && !protegidas.has(`${r},${c}`);
    // Todas las formas tienen base y=0, cima y=1 y huella x/z en [-.5,.5].
    function normalizar(g) {
      g.computeBoundingBox(); const b = g.boundingBox, tam = new THREE.Vector3(); b.getSize(tam);
      g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      g.scale(1 / (tam.x || 1), 1 / (tam.y || 1), 1 / (tam.z || 1));
      g.computeVertexNormals(); geometrias.add(g); return g;
    }
    function cresta() {
      const p = [], ind = [], pasos = 10;
      for (let i = 0; i <= pasos; i++) for (let j = 0; j < 3; j++) p.push(i / pasos - .5, j === 1 ? Math.sin(Math.PI * i / pasos) : 0, j / 2 - .5);
      for (let i = 0; i < pasos; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; ind.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ind); return g;
    }
    function anillo(lados = 24, interior = .68) {
      const g = new THREE.RingGeometry(interior, 1, lados, 3); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, Math.sin((Math.hypot(p.getX(i), p.getZ(i)) - interior) / (1 - interior) * Math.PI)));
      return g;
    }
    const formas = {};
    function forma(tipo) {
      if (formas[tipo]) return formas[tipo];
      let g;
      if (tipo === 'cresta') g = cresta();
      else if (tipo === 'anillo') g = anillo();
      else if (tipo === 'hexagono') g = anillo(6, .95);
      else if (tipo === 'cono') { g = new THREE.CylinderGeometry(.22, 1, 1, 12, 3, true); g.translate(0, .5, 0); }
      else if (tipo === 'aguja') { g = new THREE.ConeGeometry(.45, 1, 5, 3); g.translate(0, .5, 0); }
      else if (tipo === 'bloque') { g = new THREE.BoxGeometry(1, 1, 1, 2, 3, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getY(i) * .35); }
      else if (tipo === 'guijarro') g = new THREE.SphereGeometry(1, 8, 5);
      else if (tipo === 'domo') { g = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2); }
      else if (tipo === 'disco') { g = new THREE.CircleGeometry(1, 24); g.rotateX(-Math.PI / 2); }
      else g = new THREE.IcosahedronGeometry(1, 0);
      formas[tipo] = normalizar(g); return formas[tipo];
    }
    let cantidad = 0;
    function poner(e, nombre, tipo, sx, sy, sz, tinte, opciones = {}, dx = 0, dz = 0, giro = 0) {
      if (cantidad >= 3000 || !valida(e.r, e.c)) return;
      const g = forma(tipo), p = g.attributes.position, x = e.x + dx, z = e.z + dz;
      const cos = Math.cos(giro), sin = Math.sin(giro), alturas = new Float32Array(p.count);
      // Rechaza cualquier huella que invada celdas vecinas, edificios o el interior de un lago.
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) * sx, v = p.getZ(i) * sz, xx = x + cos * u + sin * v, zz = z - sin * u + cos * v;
        if (Math.floor(xx + mitad) !== e.c || Math.floor(zz + mitad) !== e.r || lagos.some(l => Math.hypot(xx - l.x, zz - l.z) < l.radio + .02)) return;
        const h = alturaCont(xx, zz); if (!Number.isFinite(h)) return; alturas[i] = h;
      }
      if (!lotes.has(nombre)) lotes.set(nombre, {nombre, g, tinte, opciones, elementos: []});
      lotes.get(nombre).elementos.push({...e, x, z, sx, sy, sz, giro, alturas}); cantidad++;
    }
    const hielo = color(2, '#eff6f8', .38), oscuro = color(4), claro = color(2), roca = color(1);
    function piedra(e, nombre = 'piedra suelta', tinte = roca, tam = .12, dx = 0, dz = 0) {
      poner(e, nombre, 'roca', tam, tam * (.55 + azar() * .5), tam * .85, tinte, {grande: tam > .25}, dx, dz, azar() * Math.PI);
    }
    const celdas = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (valida(r, c)) celdas.push(celda(r, c));
    // Barajado estable: el límite nunca favorece las primeras filas del mapa.
    for (let i = celdas.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [celdas[i], celdas[j]] = [celdas[j], celdas[i]]; }
    for (const e of celdas) {
      if (azar() > .57) continue;
      const k = e.clase, libre = k < 3;
      if (planeta === 'marte') {
        if (k === 0 || k === 2) {
          for (let j = 0; j < 4; j++) poner(e, 'ondas de arena', 'cresta', .72, .018 + azar() * .018, .045, claro, {}, 0, (j - 1.5) * .15, .12);
          for (let j = 0; j < 3; j++) poner(e, 'blueberries de hematita', 'guijarro', .035, .032, .035, color(1, '#52616a', .7), {}, (azar() - .5) * .65, (azar() - .5) * .65);
        }
        if (k === 1 || k === 3) piedra(e, 'roca ventifacta', roca, k === 3 ? .38 : .22);
      } else if (planeta === 'titan') {
        if (k === 0 || k === 2) for (let j = 0; j < 2; j++) poner(e, 'duna lineal', 'cresta', .82, .11, .115, oscuro, {}, 0, (j - .5) * .31, .1);
        if (k === 1) poner(e, 'guijarro de hielo', 'guijarro', .14, .075, .12, hielo, {}, .1, .1);
      } else if (planeta === 'europa') {
        if (k >= 3) {
          for (let j = -1; j <= 1; j += 2) poner(e, 'cresta doble', 'cresta', .76, .24, .11, hielo, {grande: true}, 0, j * .15, .13);
          poner(e, 'grieta rojiza', 'cresta', .77, .008, .045, color(3), {}, 0, 0, .13);
          poner(e, 'bloque de hielo inclinado', 'bloque', .16, .32, .18, hielo, {grande: true}, .26, .28, .2);
        }
      } else if (planeta === 'io') {
        if (k === 1 || k === 3) {
          poner(e, 'depósito rojo de azufre', 'disco', .7, .002, .65, color(3));
          poner(e, 'depósito amarillo de azufre', 'anillo', .62, .025, .57, claro);
          poner(e, 'cono de azufre', 'cono', .35, .24, .35, color(0), {grande: true});
          poner(e, 'fumarola de azufre', 'aguja', .045, .43, .045, claro, {vapor: true});
        }
        if (k === 3) {
          poner(e, 'lava enfriada', 'roca', .27, .055, .2, oscuro, {}, .24, -.25);
          poner(e, 'fisura naranja de lava enfriada', 'cresta', .28, .007, .022, color(3), {lava: true}, .24, -.25, .2);
        }
      } else if (planeta === 'encelado' || planeta === 'triton') {
        if (libre) {
          for (let j = 0; j < 3; j++) poner(e, 'penitente de hielo', 'aguja', .09, .19 + azar() * .22, .1, hielo, {grande: true}, (j - 1) * .22, (azar() - .5) * .18, azar());
          for (let j = 0; j < 2; j++) poner(e, 'escarcha', 'guijarro', .085, .012, .1, hielo, {}, (azar() - .5) * .6, (azar() - .5) * .6);
        }
        if (k === 3) {
          if (planeta === 'triton') poner(e, 'mancha de géiser', 'disco', .68, .002, .36, oscuro, {}, .05, -.12, .25);
          poner(e, 'surtidor de hielo', 'aguja', .055, .52, .055, hielo, {vapor: true});
          poner(e, 'boca de géiser', 'anillo', .17, .03, .17, color(3));
        }
      } else if (['luna', 'mercurio', 'calisto', 'ceres'].includes(planeta)) {
        if (libre) {
          poner(e, 'microcráter', 'anillo', .53, .065, .53, claro);
          poner(e, 'fondo de microcráter', 'disco', .32, .001, .32, color(1));
          for (let j = 0; j < 5; j++) { const a = j * Math.PI * 2 / 5; piedra(e, 'eyecta', claro, .035 + azar() * .04, Math.cos(a) * .34, Math.sin(a) * .34); }
        }
        if (k === 1 || k === 3) piedra(e, 'piedra de regolito', roca, k === 3 ? .31 : .15);
      } else if (planeta === 'pluton') {
        if (k === 0 || k === 2) {
          poner(e, 'polígono de nitrógeno', 'hexagono', .79, .018, .79, hielo);
          poner(e, 'escarcha de nitrógeno', 'guijarro', .17, .014, .14, claro, {}, .12, .06);
        }
        if (k === 1 || k === 3) poner(e, 'bloque de hielo de agua', 'bloque', .28, .26 + azar() * .15, .26, hielo, {grande: true}, 0, 0, azar());
      } else if (planeta === 'venus') {
        if (libre) {
          poner(e, 'panqueque volcánico', 'domo', .65, .09, .65, roca);
          poner(e, 'borde del domo', 'anillo', .66, .025, .66, color(0));
        }
        if (k === 1 || k === 3) for (let j = 0; j < 3; j++) poner(e, 'colada basáltica', 'cresta', .72, .035, .12, color(4), {}, 0, (j - 1) * .21, .1);
      } else if (planeta === 'tierra') {
        if (k === 0) {
          for (let j = 0; j < 4; j++) poner(e, 'pasto bajo', 'aguja', .055, .12 + azar() * .1, .05, color(0), {}, (azar() - .5) * .55, (azar() - .5) * .55);
          poner(e, 'arbusto bajo', 'guijarro', .26, .18, .24, color(0, '#35502a', .4), {}, .18, .15);
        }
        if (k === 1 || k === 3) piedra(e, 'piedra terrestre', roca, .2);
      } else if (planeta === 'ganimedes' && k !== 4) {
        for (let j = 0; j < 4; j++) poner(e, 'surco paralelo claro', 'cresta', .82, .055, .045, hielo, {}, 0, (j - 1.5) * .19, .08);
      }
    }
    // Orillas REALES de los lagos del entorno, sin inferir metano de una clase de peligro.
    if (planeta === 'titan') for (const lago of lagos) for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2, d = lago.radio + .11 + azar() * .11;
      const x = lago.x + Math.cos(a) * d, z = lago.z + Math.sin(a) * d;
      const r = Math.floor(z + mitad), c = Math.floor(x + mitad);
      if (!valida(r, c)) continue; const e = celda(r, c); if (e.clase >= 3) continue;
      poner(e, 'guijarro de orilla de metano', 'guijarro', .065, .04, .06, hielo, {}, x - e.x, z - e.z, azar());
    }
    // Desplazamiento por vértice: datos consultados en alturaCont, no otra función de relieve.
    // La misma transformación se aplica al material PBR y a sus dos pases de sombras.
    // gl_VertexID/gl_InstanceID son nativos en WebGL2 (Three r170).
    function apoyar(material, textura) {
      material.onBeforeCompile = shader => {
        shader.uniforms.axAlturasFormaciones = {value: textura};
        shader.vertexShader = 'uniform highp sampler2D axAlturasFormaciones;\n' + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            transformed.y += texelFetch(axAlturasFormaciones, ivec2(gl_VertexID, gl_InstanceID), 0).r / max(instanceMatrix[1][1], .000001);
          #endif`);
      };
      material.customProgramCacheKey = () => 'ares-formaciones-contacto-r170';
      materiales.add(material); return material;
    }
    const objeto = new THREE.Object3D();
    for (const lote of lotes.values()) {
      const {g, elementos, opciones} = lote, ancho = g.attributes.position.count;
      const datos = new Float32Array(ancho * elementos.length);
      elementos.forEach((e, i) => datos.set(e.alturas, i * ancho));
      const textura = new THREE.DataTexture(datos, ancho, elementos.length, THREE.RedFormat, THREE.FloatType);
      textura.minFilter = textura.magFilter = THREE.NearestFilter; textura.generateMipmaps = false; textura.needsUpdate = true; texturas.add(textura);
      const mat = apoyar(new THREE.MeshStandardMaterial({color: lote.tinte, metalness: opciones.lava ? .15 : .02,
        roughness: planeta === 'marte' ? .94 : .8, side: THREE.DoubleSide,
        // Los depósitos planos son calcomanías apoyadas, no suelo superpuesto con z-fighting.
        polygonOffset: g === formas.disco, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        transparent: !!opciones.vapor, opacity: opciones.vapor ? .27 : 1, depthWrite: !opciones.vapor,
        emissive: opciones.lava ? color(3, '#ff740a', .7) : new THREE.Color(0), emissiveIntensity: opciones.lava ? .25 : 0}), textura);
      const malla = new THREE.InstancedMesh(g, mat, elementos.length);
      malla.name = 'ARES formación · ' + lote.nombre; malla.castShadow = !!opciones.grande; malla.receiveShadow = true;
      // El bounding/raycast estándar desconoce el desplazamiento del suelo en el shader.
      // Los clics de simulación deben seguir llegando a la superficie, no al adorno.
      malla.frustumCulled = false; malla.raycast = () => {};
      if (malla.castShadow) {
        malla.customDepthMaterial = apoyar(new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide}), textura);
        malla.customDistanceMaterial = apoyar(new THREE.MeshDistanceMaterial({side: THREE.DoubleSide}), textura);
      }
      elementos.forEach((e, i) => {
        objeto.position.set(e.x, 0, e.z); objeto.rotation.set(0, e.giro, 0); objeto.scale.set(e.sx, e.sy, e.sz); objeto.updateMatrix();
        malla.setMatrixAt(i, objeto.matrix); delete e.alturas;
      });
      malla.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      malla.userData = {tipo: lote.nombre, grande: !!opciones.grande, formaciones: {elementos, alturas: textura}};
      mallas.push({malla, elementos, originales: malla.instanceMatrix.array.slice(), opciones}); grupo.add(malla);
    }
    // Incluso formas rechazadas antes de crear un lote pertenecen a este módulo.
    let destruido = false, ultimaCelda = null;
    function actualizar(dt, t, ctx = {}) {
      if (destruido) return;
      const rover = ctx.rover;
      const rc = rover && Number.isFinite(rover.x) && Number.isFinite(rover.z) ? `${Math.floor(rover.z + mitad)},${Math.floor(rover.x + mitad)}` : '';
      if (rc !== ultimaCelda) {
        for (const {malla, elementos, originales} of mallas) {
          const a = malla.instanceMatrix.array; a.set(originales);
          elementos.forEach((e, i) => { if (`${e.r},${e.c}` === rc) { const j = i * 16; for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) a[j + k] = 0; } });
          malla.instanceMatrix.needsUpdate = true;
        }
        ultimaCelda = rc;
      }
      const tiempo = Number.isFinite(t) ? t : 0, noche = Math.max(0, Math.min(1, Number(ctx.noche) || 0));
      const viento = Math.min(1, Math.abs(Number(ctx.viento) || 0));
      for (const {malla, opciones} of mallas) {
        if (opciones.lava) malla.material.emissiveIntensity = .16 + noche * .12 + (Math.sin(tiempo * 1.8) + 1) * .055;
        if (opciones.vapor) malla.material.opacity = (.20 + Math.sin(tiempo * 2.3) * .04) * (ctx.tormenta ? .65 : 1) * (1 - viento * .25);
      }
    }
    function dispose() {
      if (destruido) return; destruido = true; grupo.removeFromParent();
      for (const {malla} of mallas) malla.dispose();
      for (const g of geometrias) g.dispose();
      for (const m of materiales) m.dispose();
      for (const t of texturas) t.dispose();
      grupo.clear(); mallas.length = 0; lotes.clear(); geometrias.clear(); materiales.clear(); texturas.clear();
    }
    return { actualizar, dispose };
  }
  return { crearFormaciones };
}
