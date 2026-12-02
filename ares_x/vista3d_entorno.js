// ARES-X · entorno procedural. Se concatena: sin imports, sin estado global de Three.
function crearEntorno(THREE, escena, mundo) {
  const n = Math.max(1, Math.floor(mundo.n || 24)), mitad = n / 2;
  const sonda = mundo.modo === 'sonda', ap = mundo.apariencia || {};
  const rasgos = new Set(ap.rasgos || (sonda ? ['bandas_nubes', 'tormentas_nubes'] : ['rocas', 'crateres', 'polvo']));
  const tiene = nombre => rasgos.has(nombre);
  const paleta = mundo.paleta || {};
  const colores = (paleta.terreno || ['#a97b54', '#79604b', '#d0af7b', '#73503a', '#32251e']).map(c => new THREE.Color(c));
  const cieloDia = new THREE.Color(paleta.cielo || '#ba9e82'), cieloNoche = new THREE.Color(paleta.noche || '#030610');
  // El color oscuro no basta para inferir atmósfera: las paletas reales no son negro puro.
  const sinAtmosfera = new Set(['Europa', 'Encélado', 'Ganímedes', 'Calisto', 'Ío', 'Tritón', 'Plutón', 'Ceres', 'Luna', 'Mercurio']);
  const vacio = !sonda && (sinAtmosfera.has(mundo.planeta) || Math.max(cieloDia.r, cieloDia.g, cieloDia.b) < 0.003);
  if (vacio) { cieloDia.set('#000000'); cieloNoche.set('#000000'); }
  const hielo = tiene('hielo'), azufre = tiene('azufre');
  const grupo = new THREE.Group(); grupo.name = 'ARES-X entorno'; escena.add(grupo);
  const texturas = new Set(), geometrias = new Set(), materiales = new Set();
  const guardar = (recurso, conjunto) => { conjunto.add(recurso); return recurso; };
  const geometria = g => guardar(g, geometrias), material = m => guardar(m, materiales);
  const textura = t => guardar(t, texturas);
  const fogAnterior = escena.fog;
  const fog = new THREE.FogExp2(cieloDia, Math.max(0, ap.niebla ?? (vacio ? 0 : 0.009))); escena.fog = fog;
  const clamp = (a, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, a));
  const suave = a => { a = clamp(a); return a * a * (3 - 2 * a); };
  const mezclar = (a, b, t) => a + (b - a) * t;
  const hash = (x, z) => { const a = Math.sin(x * 127.1 + z * 311.7 + 19.19) * 43758.5453; return a - Math.floor(a); };
  const ruido = (x, z) => {
    const c = Math.floor(x), r = Math.floor(z), u = suave(x - c), v = suave(z - r);
    return mezclar(mezclar(hash(c, r), hash(c + 1, r), u), mezclar(hash(c, r + 1), hash(c + 1, r + 1), u), v);
  };
  const fbm = (x, z) => ruido(x, z) * 0.58 + ruido(x * 2.03, z * 2.03) * 0.28 + ruido(x * 4.13, z * 4.13) * 0.14;
  const clases = mundo.clases || [], elevacion = mundo.elevacion || [];
  const indice = (r, c) => clamp(r, 0, n - 1) * n + clamp(c, 0, n - 1);
  const clase = (r, c) => clases[indice(r, c)] || 0;
  const protegidos = [mundo.base, ...(mundo.refugios || [])].filter(Array.isArray).map(rc => [rc[1] + 0.5 - mitad, rc[0] + 0.5 - mitad]);
  const libre = (x, z, margen = 0.9) => protegidos.every(p => Math.hypot(x - p[0], z - p[1]) > margen);
  function interpolarCampo(x, z, valor) {
    const c = clamp(x + mitad - 0.5, 0, n - 1), r = clamp(z + mitad - 0.5, 0, n - 1);
    const c0 = Math.floor(c), r0 = Math.floor(r), u = suave(c - c0), v = suave(r - r0);
    return mezclar(mezclar(valor(r0, c0), valor(r0, Math.min(n - 1, c0 + 1)), u),
      mezclar(valor(Math.min(n - 1, r0 + 1), c0), valor(Math.min(n - 1, r0 + 1), Math.min(n - 1, c0 + 1)), u), v);
  }
  const pesoClase = (x, z, k) => interpolarCampo(x, z, (r, c) => clase(r, c) === k ? 1 : 0);
  const alturaBase = (x, z) => interpolarCampo(x, z, (r, c) => (Number(elevacion[indice(r, c)]) || 0) * 0.09);
  const centros = (k, distancia, limite) => {
    const lista = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = c + 0.5 - mitad, z = r + 0.5 - mitad;
      if (clase(r, c) === k && libre(x, z, 1.7) && lista.length < limite && lista.every(p => Math.hypot(x - p.x, z - p.z) > distancia)) lista.push({ x, z, radio: 0.7 + hash(c, r) * 0.65 });
    }
    return lista;
  };
  const crateres = !sonda && tiene('crateres') ? centros(3, 3, Math.ceil(n / 2)) : [];
  const volcanes = !sonda && tiene('volcanes') ? centros(3, 5, 3) : [];
  const fuentes = !sonda && tiene('geiseres') ? centros(3, 3, 7) : [];
  const vortices = sonda ? centros(4, 2.5, 16).concat(centros(3, 3, 8)) : [];
  const lagos = [];
  if (!sonda && tiene('lagos')) {
    const candidatos = [];
    for (let r = 1; r < n - 1; r++) for (let c = 1; c < n - 1; c++) {
      const x = c + 0.5 - mitad, z = r + 0.5 - mitad;
      if (clase(r, c) < 3 && libre(x, z, 2)) candidatos.push({ x, z, y: alturaBase(x, z) - 0.09, radio: 0.7 + hash(c, r) * 0.6 });
    }
    candidatos.sort((a, b) => a.y - b.y);
    for (const p of candidatos) if (lagos.length < 4 && lagos.every(q => Math.hypot(p.x - q.x, p.z - q.z) > 4)) lagos.push(p);
  }
  function alturaProcedural(x, z) {
    if (sonda) {
      // Envolvente superior estable: la consulta y la malla usan los mismos triángulos.
      // Los cúmulos se construyen POR DEBAJO; la sonda puede volar a alturaCont + 1.
      let y = 0.9 + fbm(x * 0.37, z * 0.37) * 1.1 + Math.sin(z * 0.65 + ruido(x * 0.1, z * 0.1)) * 0.16;
      for (const p of vortices) {
        const d = Math.hypot(x - p.x, z - p.z) / p.radio;
        y += 0.10 * Math.exp(-Math.pow((d - 0.95) / 0.3, 2)) - 0.5 * Math.exp(-d * d * 3);   // vórtice: embudo poco profundo
      }
      return y;
    }
    let y = alturaBase(x, z) + (fbm(x * 0.8, z * 0.8) - 0.5) * 0.15;
    y += pesoClase(x, z, 1) * (fbm(x * 3.1, z * 3.1) - 0.5) * 0.24;
    y += pesoClase(x, z, 3) * (fbm(x * 1.7, z * 1.7) - 0.7) * 0.35;
    if (tiene('dunas')) y += pesoClase(x, z, 2) * (Math.sin(x * 5.4 + z * 1.2 + ruido(x * 0.5, z * 0.5) * 3) * 0.10 + 0.04);
    // Campos elípticos solapados, no pozos cuadrados. La transición estrecha forma el escarpe.
    const cc = Math.floor(x + mitad), rr = Math.floor(z + mitad);
    let caida = 0;
    for (let r = rr - 1; r <= rr + 1; r++) for (let c = cc - 1; c <= cc + 1; c++) {
      if (r < 0 || c < 0 || r >= n || c >= n || clase(r, c) !== 4) continue;
      const dx = x - (c + 0.5 - mitad), dz = z - (r + 0.5 - mitad), angulo = hash(c, r) * 6.28;
      const u = dx * Math.cos(angulo) + dz * Math.sin(angulo), v = -dx * Math.sin(angulo) + dz * Math.cos(angulo);
      const d = Math.hypot(u / 0.67, v / 0.48);
      caida = Math.max(caida, 1 - suave((d - 0.52) / 0.45));
    }
    y -= caida * 1.55;
    for (const p of crateres) {
      const d = Math.hypot(x - p.x, z - p.z) / p.radio;
      if (d < 1.65) y += 0.20 * Math.exp(-Math.pow((d - 1) / 0.24, 2)) - 0.43 * Math.exp(-d * d * 3.2);
    }
    for (const p of volcanes) {
      const d = Math.hypot(x - p.x, z - p.z);
      y += 1.45 * Math.exp(-d * d / 0.95) - 0.42 * Math.exp(-d * d / 0.035);
    }
    for (const p of lagos) {
      const d = Math.hypot(x - p.x, z - p.z) / p.radio;
      if (d < 1.4) y = mezclar(p.y - 0.06, y, suave((d - 0.85) / 0.55));
    }
    return y;
  }
  const resolucion = Math.min(8, Math.max(1, Math.floor(498 / n))), segmentos = n * resolucion;
  const geo = geometria(new THREE.PlaneGeometry(n, n, segmentos, segmentos)); geo.rotateX(-Math.PI / 2);
  const posiciones = geo.attributes.position;
  const colorBase = new Float32Array(posiciones.count * 3), colorActual = new Float32Array(posiciones.count * 3);
  const colorTmp = new THREE.Color();
  function colorSuperficie(x, z) {
    const r = interpolarCampo(x, z, (r0, c0) => colores[clase(r0, c0)]?.r ?? colores[0].r);
    const g = interpolarCampo(x, z, (r0, c0) => colores[clase(r0, c0)]?.g ?? colores[0].g);
    const b = interpolarCampo(x, z, (r0, c0) => colores[clase(r0, c0)]?.b ?? colores[0].b);
    const variacion = 0.83 + fbm(x * 2, z * 2) * 0.30;
    colorTmp.setRGB(r * variacion, g * variacion, b * variacion);
    if (hielo && ['Europa', 'Encélado'].includes(mundo.planeta)) {
      colorTmp.lerp(new THREE.Color('#d4e3ed'), 0.58 * (1 - pesoClase(x, z, 3) * 0.65 - pesoClase(x, z, 4) * 0.65));
    }
    if (azufre) colorTmp.lerp(new THREE.Color('#e5c64a'), ruido(x * 0.7, z * 0.7) * 0.35);
    return colorTmp;
  }
  for (let i = 0; i < posiciones.count; i++) {
    const x = posiciones.getX(i), z = posiciones.getZ(i);
    posiciones.setY(i, alturaProcedural(x, z));
    colorSuperficie(x, z).toArray(colorBase, i * 3);
  }
  colorActual.set(colorBase); geo.setAttribute('color', new THREE.BufferAttribute(colorActual, 3)); geo.computeVertexNormals();
  // Consulta baricéntrica de LOS MISMOS triángulos: no flota incluso junto a escarpes.
  function alturaCont(x, z) {
    const u = clamp((Number.isFinite(x) ? x : 0) + mitad, 0, n) * resolucion;
    const v = clamp((Number.isFinite(z) ? z : 0) + mitad, 0, n) * resolucion;
    const c = Math.min(segmentos - 1, Math.floor(u)), r = Math.min(segmentos - 1, Math.floor(v));
    const fx = u - c, fz = v - r, a = r * (segmentos + 1) + c;
    const h00 = posiciones.getY(a), h10 = posiciones.getY(a + 1), h01 = posiciones.getY(a + segmentos + 1), h11 = posiciones.getY(a + segmentos + 2);
    return fx + fz <= 1 ? h00 + (h10 - h00) * fx + (h01 - h00) * fz : h11 + (h01 - h11) * (1 - fx) + (h10 - h11) * (1 - fz);
  }
  // Grano de baja amplitud y sin retícula repetida; las grietas son geometría, no motas.
  const texTam = 128, detalleDatos = new Uint8Array(texTam * texTam * 4), rugDatos = new Uint8Array(texTam * texTam * 4);
  for (let z = 0; z < texTam; z++) for (let x = 0; x < texTam; x++) {
    const u = x / texTam * Math.PI * 2, v = z / texTam * Math.PI * 2;
    const grano = hash(x, z), onda = Math.sin(u * 3 + Math.sin(v * 2)) * Math.sin(v * 3 + Math.sin(u));
    const valor = hielo ? 0.95 + onda * 0.018 + grano * 0.025 : 0.86 + grano * 0.10 + onda * 0.02;
    const i = (z * texTam + x) * 4;
    detalleDatos.set([valor * 255, valor * 255, valor * 255, 255], i);
    const rug = hielo ? 246 + onda * 5 : 220 + grano * 30;
    rugDatos.set([rug, rug, rug, 255], i);
  }
  function crearTextura(datos) {
    const t = textura(new THREE.DataTexture(datos, texTam, texTam, THREE.RGBAFormat));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(n * 0.08, n * 0.08);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }
  const detalle = crearTextura(detalleDatos); detalle.colorSpace = THREE.SRGBColorSpace;
  const rugosidad = crearTextura(rugDatos);
  // Entorno HDR pequeño generado del mismo degradado del cielo. Three filtra
  // esta equirectangular con su PMREM interno: sin addon, cámara extra ni render por frame.
  let reflejoCielo=null;
  if(lagos.length || (hielo&&['Europa','Encélado'].includes(mundo.planeta))) {
    const w=128,h=64,datos=new Float32Array(w*h*4);
    const solRef=new THREE.Vector3(-.55,.48,-.68).normalize();
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const lat=(y/(h-1)-.5)*Math.PI,lon=(x/(w-1)-.5)*Math.PI*2;
      const dx=Math.cos(lat)*Math.cos(lon),dy=Math.sin(lat),dz=Math.cos(lat)*Math.sin(lon);
      const zenit=Math.pow(Math.max(0,dy),.45),solar=Math.exp((dx*solRef.x+dy*solRef.y+dz*solRef.z-1)*1300);
      colorTmp.copy(cieloDia).multiplyScalar(mezclar(1.12,.38,zenit));
      if(dy<0)colorTmp.copy(colores[0]).multiplyScalar(.22);
      const i=(y*w+x)*4;datos.set([colorTmp.r+solar*10,colorTmp.g+solar*8.8,colorTmp.b+solar*7,1],i);
    }
    reflejoCielo=textura(new THREE.DataTexture(datos,w,h,THREE.RGBAFormat,THREE.FloatType));
    reflejoCielo.mapping=THREE.EquirectangularReflectionMapping;reflejoCielo.magFilter=reflejoCielo.minFilter=THREE.LinearFilter;
    reflejoCielo.needsUpdate=true;
  }
  const hieloEspecular=hielo&&['Europa','Encélado'].includes(mundo.planeta);
  const MatSuelo=hieloEspecular?THREE.MeshPhysicalMaterial:THREE.MeshStandardMaterial;
  const matTerreno = material(new MatSuelo({ vertexColors: true, map: detalle, bumpMap: detalle,
    bumpScale: hielo ? 0.006 : 0.025, roughnessMap: rugosidad, roughness: hielo ? 0.91 : 1, metalness: 0,
    ...(hieloEspecular?{clearcoat:.42,clearcoatRoughness:.34,envMap:reflejoCielo,envMapIntensity:.65}:{}),
    side: THREE.DoubleSide, flatShading: false }));
  const tiempoNubes = { value: 0 }, luzNubes = { value: 1 };
  const ruidoGLSL = `
    float axHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float axRuido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(axHash(i),axHash(i+vec2(1.,0.)),f.x),mix(axHash(i+vec2(0.,1.)),axHash(i+1.),f.x),f.y);}
    float axFbm(vec2 p){return axRuido(p)*.58+axRuido(p*2.03)*.28+axRuido(p*4.13)*.14;}
  `;
  const sombras = { intensidad: { value: vacio || sonda ? 0 : ({Marte:.24,Tierra:.40,Titán:.32,Venus:.48}[mundo.planeta] ?? .26) },
    desplazamiento: { value: new THREE.Vector2() } };
  function sombrearNubes(m) {
    m.onBeforeCompile = shader => {
      shader.uniforms.axSombra = sombras.intensidad; shader.uniforms.axDeriva = sombras.desplazamiento;
      shader.vertexShader = 'varying vec2 axSuelo;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\naxSuelo=position.xz;');
      shader.fragmentShader = 'uniform float axSombra; uniform vec2 axDeriva; varying vec2 axSuelo;\n' + ruidoGLSL + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float axCobertura=smoothstep(.33,.72,axFbm(axSuelo*.32-axDeriva));
        diffuseColor.rgb*=1.-axCobertura*axSombra;
      `);
    };
    m.customProgramCacheKey = () => 'ares-sombras-nubes-3';
  }
  if (sonda) {
    // La malla queda como velo inferior, no como una superficie opaca con relieve.
    matTerreno.transparent = true; matTerreno.opacity = .10; matTerreno.depthWrite = false;
    matTerreno.bumpScale = 0; matTerreno.roughness = 1;
    matTerreno.onBeforeCompile = shader => {
      shader.uniforms.axTiempo = tiempoNubes;
      shader.uniforms.axBandaA = { value: colores[0] }; shader.uniforms.axBandaB = { value: colores[1] };
      shader.vertexShader = 'varying vec3 axPos;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\naxPos=position;');
      shader.fragmentShader = 'uniform float axTiempo; uniform vec3 axBandaA,axBandaB; varying vec3 axPos;\n' + ruidoGLSL + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float bandas=sin(axPos.z*.92+axFbm(vec2(axPos.x*.18-axTiempo*.012,axPos.z*.2))*2.);
        diffuseColor.rgb=mix(axBandaA,axBandaB,smoothstep(-.4,.5,bandas))*.65;
      `);
    };
    matTerreno.customProgramCacheKey = () => 'ares-nubes-3';
  } else if (!vacio) sombrearNubes(matTerreno);
  const terreno = new THREE.Mesh(geo, matTerreno); terreno.name = sonda ? 'ARES mar de nubes' : 'ARES superficie';
  terreno.userData.axSombras = sombras;
  // En sonda la malla es SOLO la envolvente de navegación/raycast, nunca suelo dibujado.
  terreno.visible = !sonda;
  terreno.receiveShadow = true; terreno.userData.aresSuperficie = true; grupo.add(terreno);
  // Escala perceptual afín al radio físico (km): conserva el orden de tamaños sin
  // convertir un mapa de 24 celdas en un planeta de miles de unidades.
  const radiosKm = {Marte:3389.5,Tierra:6371,Venus:6052,Mercurio:2440,Luna:1737.4,
    Ceres:469.7,Europa:1560.8,'Encélado':252.1,'Ío':1821.6,'Plutón':1188.3,
    'Titán':2574.7,'Tritón':1353.4,'Ganímedes':2634.1,Calisto:2410.3,
    'Júpiter':69911,Saturno:58232,Urano:25362,Neptuno:24622};
  const radioCurvatura = n * (2 + 6 * (radiosKm[mundo.planeta] || 3389.5) / 3389.5);
  const alturaEsfera = (x,z) => Math.sqrt(Math.max(0,radioCurvatura**2-x*x-z*z))-radioCurvatura;
  // Anillos: borde jugable EXACTO, transición C1 a esfera y contorno circular.
  const bordePos = [], bordeCol = [], bordeUV = [], bordeIndices = [];
  const alcance = Math.min(Math.max(n * 9,120),radioCurvatura*.995), pasos = sonda?Math.min(segmentos,64):segmentos, franjas = sonda?24:40;
  const colorLejano = colores[0].clone(), tinteHielo = new THREE.Color('#d4e3ed');
  if (hielo && ['Europa', 'Encélado'].includes(mundo.planeta)) colorLejano.lerp(tinteHielo, 0.7);
  for (let lado = 0; lado < 4; lado++) {
    const inicio = bordePos.length / 3;
    for (let j = 0; j <= franjas; j++) for (let i = 0; i <= pasos; i++) {
      const distancia = Math.pow(j / franjas, 2) * (alcance - mitad), transversal = (i / pasos * 2 - 1) * (mitad + distancia);
      let x, z;
      if (lado === 0) { x = transversal; z = -mitad - distancia; }
      if (lado === 1) { x = mitad + distancia; z = transversal; }
      if (lado === 2) { x = -transversal; z = mitad + distancia; }
      if (lado === 3) { x = -mitad - distancia; z = -transversal; }
      const cx = clamp(x, -mitad, mitad), cz = clamp(z, -mitad, mitad);
      const fundir = suave(distancia / Math.max(3, n * 0.65));
      // Redondear sólo el exterior: la primera fila sigue cada vértice del mapa.
      const rCuadrado=Math.hypot(x,z), rCircular=mitad+distancia;
      const r=mezclar(rCuadrado,rCircular,fundir); x*=r/rCuadrado;z*=r/rCuadrado;
      const y = alturaCont(cx,cz)*(1-fundir)+(alturaEsfera(x,z)+(sonda ? .35 : 0))*fundir;
      bordePos.push(x, y, z);
      colorSuperficie(cx, cz).lerp(colorLejano, fundir).multiplyScalar(1 + (fbm(x * 0.09, z * 0.09) - 0.5) * 0.12 * fundir)
        .multiplyScalar(vacio ? 1 - suave(distancia / (alcance - mitad)) : 1);
      // Planicie de nitrógeno clara, sólo en la falda de Plutón; no altera alturas.
      if(mundo.planeta==='Plutón')colorTmp.lerp(new THREE.Color('#f0e5d2'),
        Math.exp(-((x-n*.9)**2/(n*.7)**2+(z+n*1.1)**2/(n*.95)**2))*fundir*.88);
      colorTmp.toArray(bordeCol,bordeCol.length);
      bordeUV.push(x / n + 0.5, z / n + 0.5);
      if (i < pasos && j < franjas) { const a = inicio + j * (pasos + 1) + i, b = a + pasos + 1; bordeIndices.push(a, b, a + 1, b, b + 1, a + 1); }
    }
  }
  const geoBorde = geometria(new THREE.BufferGeometry());
  geoBorde.setAttribute('position', new THREE.Float32BufferAttribute(bordePos, 3)); geoBorde.setAttribute('color', new THREE.Float32BufferAttribute(bordeCol, 3));
  geoBorde.setAttribute('uv', new THREE.Float32BufferAttribute(bordeUV, 2)); geoBorde.setIndex(bordeIndices); geoBorde.computeVertexNormals();
  const colorBordeBase = geoBorde.attributes.color.array.slice();
  const matHorizonte = material(new THREE.MeshStandardMaterial({vertexColors:true, map:detalle, roughness:1, side:THREE.DoubleSide}));
  if (sonda) { matHorizonte.transparent = true; matHorizonte.opacity = .28; matHorizonte.depthWrite = false; }
  else if (!vacio) sombrearNubes(matHorizonte);
  const horizonte = new THREE.Mesh(geoBorde, matHorizonte); horizonte.name = 'ARES horizonte'; grupo.add(horizonte);
  horizonte.userData.radioCurvatura=radioCurvatura;
  // Relieve radial fusionado en UNA malla: tres cordones, sin objetos por pico.
  // Todo comienza a >0.9*n del centro, lejos de las esquinas jugables (0.707*n).
  const relievePos=[],relieveCol=[],relieveIdx=[],columnasLejanas=[];
  const tipoRelieve=sonda?'torres de cúmulos':({Marte:'Olympus Mons y mesetas','Plutón':'montañas de hielo y planicie',
    'Ío':'volcanes con columnas',Europa:'crestas de hielo','Encélado':'crestas de hielo',
    Luna:'bordes de cráteres',Mercurio:'bordes de cráteres',Tierra:'cordillera','Titán':'dunas y colinas'}[mundo.planeta]||'mesetas erosionadas');
  const escalaRelieve=Math.min(1,radioCurvatura*.92/(n*2.52));
  const olympusRango={inicio:0,cantidad:0,alto:5.8,diametro:n*1.64};
  if(!sonda)for(let banda=0;banda<3;banda++) {
    const angular=256,radial=12,inicio=relievePos.length/3;
    const radio=n*(1.02+banda*.52)*escalaRelieve,ancho=n*.46*escalaRelieve;
    for(let j=0;j<=radial;j++)for(let i=0;i<=angular;i++) {
      const a=i/angular*Math.PI*2,v=j/radial,r=radio+v*ancho;
      const x=Math.sin(a)*r,z=-Math.cos(a)*r;
      const faseCresta=a*17+ruido(Math.cos(a)*3.7+banda*11,Math.sin(a)*3.7+5)*5.5+banda*2.7;
      const cresta=Math.pow(Math.max(0,1-Math.abs(Math.sin(faseCresta))),1.5);
      const envolvente=Math.pow(Math.sin(v*Math.PI),1.4),variacion=fbm(x*.13,z*.13);
      let alto;
      if(mundo.planeta==='Marte') {
        const juntoVolcan=Math.exp(-((x+n*.9)**2+(z+n*1.45)**2)/(n*.82)**2);
        const meseta=2.8*suave((variacion-.40)*8)*(0.65+.35*Math.sin(a*7)**2);
        alto=meseta*envolvente*(1-juntoVolcan*.95);
      } else if(mundo.planeta==='Plutón') alto=(3+7*Math.sin(a*5+banda*2.1+variacion*2.4)**2*(.55+.45*variacion)+variacion*3)*envolvente;   // macizos de hielo, no dientes
      else if(mundo.planeta==='Ío') alto=(2+Math.pow(Math.max(0,Math.cos(a*7+banda)),10)*8)*envolvente;
      else if(['Europa','Encélado'].includes(mundo.planeta)) alto=(1+cresta*5+variacion*2)*envolvente;
      else if(['Luna','Mercurio','Calisto','Ceres'].includes(mundo.planeta)) alto=(1.5+2.8*Math.abs(Math.sin(a*3+banda))+.8*cresta)*envolvente;
      else if(mundo.planeta==='Titán') alto=(.8+1.7*Math.sin(a*5+v*9+banda)**2+variacion)*envolvente;
      else alto=(sonda?1.2+variacion*3.5:3+cresta*9+variacion*3)*envolvente;   // en sonda: cubierta de nubes ondulada (las torres van aparte)
      const y=alturaEsfera(x,z)+alto-.08;
      relievePos.push(x,y,z);
      colorTmp.copy(colorLejano).multiplyScalar(.66+variacion*.4);
      if(mundo.planeta==='Plutón')colorTmp.lerp(tinteHielo,.3+suave((alto-5)/7)*.45);
      if(mundo.planeta==='Tierra')colorTmp.lerp(tinteHielo,suave((alto-7)/5)*.8);
      // Perspectiva aérea por distancia, además de FogExp2: no hay azul en vacío.
      if(!vacio)colorTmp.lerp(cieloDia,.18+banda*.16).lerp(new THREE.Color('#9baebe'),banda*.035);
      colorTmp.toArray(relieveCol,relieveCol.length);
      if(i<angular&&j<radial){const k=inicio+j*(angular+1)+i;relieveIdx.push(k,k+angular+1,k+1,k+1,k+angular+1,k+angular+2);}
    }
  }
  // Un solo escudo ancho y bajo, no una sucesión de conos en cada cordón.
  if(mundo.planeta==='Marte') {
    olympusRango.inicio=relieveIdx.length;
    const inicio=relievePos.length/3;
    for(let j=0;j<=24;j++)for(let i=0;i<=96;i++) {
      const d=j/24,a=i/96*Math.PI*2,x=-n*.9+Math.cos(a)*n*.82*d,z=-n*1.45+Math.sin(a)*n*.82*d;
      const alto=5.8*(1-d*d)**2-.55*Math.exp(-d*d/.012);
      relievePos.push(x,alturaEsfera(x,z)+alto+.015,z);
      colorTmp.copy(colorLejano).multiplyScalar(.88+d*.12).lerp(cieloDia,.22);colorTmp.toArray(relieveCol,relieveCol.length);
      if(i<96&&j<24){const k=inicio+j*97+i;relieveIdx.push(k,k+97,k+1,k+1,k+97,k+98);}
    }
  }
  if(sonda)for(let torre=0;torre<24;torre++)for(let lobulo=0;lobulo<6;lobulo++) {
    const a=torre/24*Math.PI*2,r=n*(1.35+hash(torre,142)*.8);
    const cx=Math.sin(a)*r+(hash(torre,lobulo+25)-.5)*4,cz=-Math.cos(a)*r+(hash(torre,lobulo+62)-.5)*4;
    const cy=alturaEsfera(cx,cz)+lobulo*2.3-2,ancho=n*(.16+hash(torre,lobulo)*.09)*(1-lobulo*.055);
    const inicio=relievePos.length/3;
    for(let j=0;j<=8;j++)for(let i=0;i<=16;i++) {
      const v=j/8*Math.PI,u=i/16*Math.PI*2;
      const ondular=1+.07*Math.sin(u*5+torre)*Math.sin(v*4+lobulo);
      relievePos.push(cx+Math.sin(v)*Math.cos(u)*ancho*ondular,cy+Math.cos(v)*ancho*.85,cz+Math.sin(v)*Math.sin(u)*ancho*ondular);
      colorTmp.copy(colores[2]).lerp(new THREE.Color('#f4ead8'),.35+lobulo*.07).lerp(cieloDia,.2).multiplyScalar(1.05+Math.cos(v)*.18);colorTmp.toArray(relieveCol,relieveCol.length);   // cúmulos claros con cima iluminada
      if(i<16&&j<8){const k=inicio+j*17+i;relieveIdx.push(k,k+17,k+1,k+1,k+17,k+18);}   // normales hacia afuera (antes quedaban oscuras)
    }
  }
  const relieveGeo=geometria(new THREE.BufferGeometry());
  relieveGeo.setAttribute('position',new THREE.Float32BufferAttribute(relievePos,3));
  relieveGeo.setAttribute('color',new THREE.Float32BufferAttribute(relieveCol,3));relieveGeo.setIndex(relieveIdx);relieveGeo.computeVertexNormals();
  const relieveMat=material(new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,side:THREE.DoubleSide,
    emissive:sonda?cieloDia.clone().multiplyScalar(.22):new THREE.Color(0)}));   // las nubes dispersan luz: sin caras negras
  const relieve=new THREE.Mesh(relieveGeo,relieveMat);relieve.name='ARES relieve lejano';
  relieve.userData={cuerpo:mundo.planeta,tipo:tipoRelieve};
  if(mundo.planeta==='Marte'){olympusRango.cantidad=relieveIdx.length-olympusRango.inicio;relieve.userData.olympus=olympusRango;}
  grupo.add(relieve);
  if(mundo.planeta==='Ío')for(let i=0;i<7;i++) {
    const a=i*Math.PI*2/7,r=n*1.25,x=Math.sin(a)*r,z=-Math.cos(a)*r;
    columnasLejanas.push({x,z,y:alturaEsfera(x,z)+7});
  }
  let atmosfera=null;
  if(!vacio) {
    const m=material(new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,
      blending:THREE.AdditiveBlending,fog:false,
      uniforms:{color:{value:cieloDia.clone()},fuerza:{value:.7}},
      vertexShader:`varying vec3 normalAx,vistaAx;void main(){vec4 p=modelViewMatrix*vec4(position,1.);
        normalAx=normalize(normalMatrix*normal);vistaAx=-p.xyz;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec3 normalAx,vistaAx;uniform vec3 color;uniform float fuerza;
        void main(){float borde=pow(1.-max(0.,dot(normalize(normalAx),normalize(vistaAx))),5.);
          gl_FragColor=vec4(color*1.5,borde*fuerza);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    atmosfera=new THREE.Mesh(geometria(new THREE.SphereGeometry(radioCurvatura*1.012,64,40)),m);
    atmosfera.position.y=-radioCurvatura;atmosfera.name='ARES halo atmosférico';grupo.add(atmosfera);
  }
  // Rocas instanciadas: una sola llamada de dibujo para toda la población.
  let rocas = null;
  const rocasDatos = [], dummy = new THREE.Object3D();
  if (!sonda && tiene('rocas')) {
    const rocaGeo = geometria(new THREE.IcosahedronGeometry(1, 1));
    const rp = rocaGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) { const f = 0.8 + ruido(rp.getX(i) * 9 + 13, rp.getZ(i) * 9) * 0.35; rp.setXYZ(i, rp.getX(i) * f, rp.getY(i) * f * 0.75, rp.getZ(i) * f); }
    rocaGeo.computeVertexNormals();
    const rocaMat = material(new THREE.MeshStandardMaterial({ color: hielo ? '#acceda' : '#9b8878', roughness: hielo ? 0.4 : 0.94, flatShading: false }));
    for (let i = 0; i < Math.min(n * n * 3, 7000); i++) {
      const x = (hash(i, 51) - 0.5) * n, z = (hash(i, 83) - 0.5) * n;
      const k = clase(Math.floor(z + mitad), Math.floor(x + mitad));
      if (!libre(x, z) || k >= 3 || hash(i, 32) > (k === 1 ? 0.64 : 0.075)) continue;
      if (lagos.some(p => Math.hypot(x - p.x, z - p.z) < p.radio * 1.3)) continue;
      rocasDatos.push({ x, z, tam: 0.035 + Math.pow(hash(i, 14), 2.3) * (k === 1 ? 0.24 : 0.12), giro: hash(i, 24) * 6.28 });
    }
    rocas = new THREE.InstancedMesh(rocaGeo, rocaMat, rocasDatos.length); rocas.name = 'ARES rocas'; rocas.castShadow = rocas.receiveShadow = true;
    rocasDatos.forEach((p, i) => { dummy.position.set(p.x, alturaCont(p.x, p.z) + p.tam * 0.3, p.z); dummy.rotation.set(0.1, p.giro, 0.2); dummy.scale.set(p.tam * 1.3, p.tam, p.tam * 0.9); dummy.updateMatrix(); rocas.setMatrixAt(i, dummy.matrix); rocas.setColorAt(i, colorSuperficie(p.x, p.z)); });
    rocas.computeBoundingSphere(); grupo.add(rocas);
  }
  const animados = [], objetosVisibilidad = [];
  const materialesAgua=[];
  for (const p of lagos) {
    const mat = material(new THREE.MeshPhysicalMaterial({color:tiene('neblina')?'#54432a':'#3f6977',
      metalness:0,roughness:.16,ior:1.3,clearcoat:1,clearcoatRoughness:.12,envMap:reflejoCielo,envMapIntensity:1,
      side:THREE.DoubleSide}));
    mat.onBeforeCompile=shader=>{
      shader.uniforms.axTiempo=tiempoNubes;
      shader.vertexShader='varying vec2 axAgua;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\naxAgua=position.xy;');
      shader.fragmentShader='uniform float axTiempo; varying vec2 axAgua;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec2 onda=vec2(sin(axAgua.x*13.+axAgua.y*5.+axTiempo*.65),cos(axAgua.y*17.-axAgua.x*3.-axTiempo*.48));
        normal=normalize(mat3(viewMatrix)*vec3(onda.x*.055,1.,-onda.y*.055));
      `).replace('#include <clearcoat_normal_fragment_begin>',`#include <clearcoat_normal_fragment_begin>
        #ifdef USE_CLEARCOAT
          clearcoatNormal=normal;
        #endif
      `);
    };
    mat.customProgramCacheKey=()=> 'ares-agua-reflejo-5';materialesAgua.push(mat);
    const lago = new THREE.Mesh(geometria(new THREE.CircleGeometry(p.radio, 64)), mat); lago.rotation.x = -Math.PI / 2;
    lago.position.set(p.x, p.y + 0.018, p.z); lago.name = 'ARES lago'; grupo.add(lago); objetosVisibilidad.push(lago);
  }
  const grietasVapor=[];
  // Fisuras largas no periódicas encima del hielo: adaptadas a cada triángulo del suelo.
  if (!sonda && (tiene('grietas_hielo') || ['Europa','Encélado','Tritón'].includes(mundo.planeta))) {
    const grietaMat = material(new THREE.MeshStandardMaterial({ color: mundo.planeta === 'Europa' ? '#9d514c' : '#4d8da6', roughness: 0.93, side: THREE.DoubleSide }));
    const vertices = [], indices = [];
    for (let k = 0; k < Math.min(22, n); k++) {
      let x = (hash(k, 40) - 0.5) * n, z = (hash(k, 71) - 0.5) * n, ang = hash(k, 95) * 6.28;
      for (let j = 0; j < 75; j++) {
        const ancho = 0.009 + hash(k, j) * 0.018, inicio = vertices.length / 3;
        ang += (ruido(j * 0.19, k * 4) - 0.5) * 0.4;
        const nx = x + Math.cos(ang) * 0.09, nz = z + Math.sin(ang) * 0.09;
        if (Math.abs(nx) > mitad || Math.abs(nz) > mitad) break;
        if(j===0 && grietasVapor.length<4)grietasVapor.push({x,z});
        for (const [px, pz] of [[x - Math.sin(ang) * ancho, z + Math.cos(ang) * ancho], [x + Math.sin(ang) * ancho, z - Math.cos(ang) * ancho], [nx - Math.sin(ang) * ancho, nz + Math.cos(ang) * ancho], [nx + Math.sin(ang) * ancho, nz - Math.cos(ang) * ancho]]) vertices.push(px, alturaCont(px, pz) + 0.008, pz);
        indices.push(inicio, inicio + 2, inicio + 1, inicio + 1, inicio + 2, inicio + 3); x = nx; z = nz;
      }
    }
    const g = geometria(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3)); g.setIndex(indices); g.computeVertexNormals();
    const grietas = new THREE.Mesh(g, grietaMat); grietas.name = 'ARES grietas'; grupo.add(grietas);
  }
  // Vórtices superficiales: remolinos en las clases peligrosas, sin suelo sólido.
  for (const [i, p] of vortices.entries()) {
    const mat = material(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { tiempo: tiempoNubes, color: { value: colores[i % 2 ? 3 : 4] }, alfa: { value: 0.7 } },
      vertexShader: 'varying vec2 uvAx; void main(){uvAx=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 uvAx; uniform float tiempo; uniform vec3 color; uniform float alfa;
        void main(){vec2 p=uvAx*2.-1.;float r=length(p);float a=atan(p.y,p.x);float espiral=sin(a*3.+r*19.-tiempo*.24);float borde=1.-smoothstep(.65,1.,r);
        gl_FragColor=vec4(color*(.7+.25*espiral),borde*alfa*(.65+.35*espiral));}` }));
    const remolino = new THREE.Mesh(geometria(new THREE.PlaneGeometry(p.radio * 2.5, p.radio * 2.5, 12, 12)), mat);
    remolino.rotation.x = -Math.PI / 2; remolino.position.set(p.x, 0, p.z);
    const pp = remolino.geometry.attributes.position;
    for (let v = 0; v < pp.count; v++) pp.setZ(v, alturaCont(p.x + pp.getX(v), p.z - pp.getY(v)) + 0.025);
    remolino.name = 'ARES vórtice'; remolino.renderOrder = 4; grupo.add(remolino); objetosVisibilidad.push(remolino);
  }
  // Canvas RGBA explícito: alpha radial filtrado, también para nubes y estrellas.
  const canvasSprite = document.createElement('canvas'); canvasSprite.width = canvasSprite.height = 64;
  const pincel = canvasSprite.getContext('2d'), degradado = pincel.createRadialGradient(32, 32, 0, 32, 32, 31);
  degradado.addColorStop(0, 'rgba(255,255,255,1)'); degradado.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  degradado.addColorStop(1, 'rgba(255,255,255,0)'); pincel.fillStyle = degradado; pincel.fillRect(0, 0, 64, 64);
  const sprite = textura(new THREE.CanvasTexture(canvasSprite)); sprite.magFilter = THREE.LinearFilter; sprite.minFilter = THREE.LinearFilter;
  // Tres bancos de billboards instanciados: normales esféricas virtuales, lóbulos
  // solapados y contorno de ruido. 3 draw calls, hasta 5184 copos, ningún Sprite individual.
  const capasNubes = [];
  if (sonda) for (let capa = 0; capa < 3; capa++) {
    const g = geometria(new THREE.InstancedBufferGeometry()), centrosNube = [], tamanos = [], semillas = [];
    g.setAttribute('position', new THREE.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,-.5,.5,0,.5,.5,0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1], 2)); g.setIndex([0,1,2,2,1,3]);
    const rejilla = Math.min(24, Math.max(12, Math.ceil(n * .8))), campo = n * 2.5, paso = campo / rejilla;
    for (let r = 0; r < rejilla; r++) for (let c = 0; c < rejilla; c++) for (let lobulo = 0; lobulo < 3; lobulo++) {
      const i = (r * rejilla + c) * 3 + lobulo, semilla = hash(i, 301 + capa);
      const x = (c + .5 - rejilla / 2) * paso + (hash(i, 421 + capa) - .5) * paso * .8;
      const z = (r + .5 - rejilla / 2) * paso + (hash(i, 531 + capa) - .5) * paso * .8;
      const ancho = paso * (1.05 + semilla * .9), alto = ancho * (.48 + hash(i, 612) * .22);
      centrosNube.push(x, alturaCont(x,z) - alto * .5 - (2 - capa) * .85 - .12, z);
      tamanos.push(ancho, alto); semillas.push(semilla);
    }
    g.instanceCount = semillas.length;
    g.setAttribute('axCentro', new THREE.InstancedBufferAttribute(new Float32Array(centrosNube),3));
    g.setAttribute('axTam', new THREE.InstancedBufferAttribute(new Float32Array(tamanos),2));
    g.setAttribute('axSemilla', new THREE.InstancedBufferAttribute(new Float32Array(semillas),1));
    g.setAttribute('axVis', new THREE.InstancedBufferAttribute(new Float32Array(semillas.length).fill(1),1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), campo);
    const m = material(new THREE.ShaderMaterial({ transparent:true, depthWrite:false, fog:true,
      uniforms: {...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tiempo:tiempoNubes, luz:luzNubes,
        radioAx:{value:radioCurvatura},mapaAx:{value:n},
        capa:{value:capa}, campo:{value:campo}, bandaA:{value:colores[0]}, bandaB:{value:colores[1]}, crema:{value:colores[2]} },
      vertexShader: `attribute vec3 axCentro; attribute vec2 axTam; attribute float axSemilla,axVis;
        uniform float tiempo,capa,campo,radioAx,mapaAx; varying vec2 uvAx; varying vec3 centroAx; varying float semillaAx,visAx;
        #include <fog_pars_vertex>
        void main(){uvAx=uv;semillaAx=axSemilla;visAx=axVis;vec3 p=axCentro;
          p.x=mod(p.x+campo*.5+tiempo*(.018+capa*.007),campo)-campo*.5;
          float axCurvatura=smoothstep(mapaAx*.5,mapaAx,max(abs(p.x),abs(p.z)));
          p.y+=(sqrt(max(0.,radioAx*radioAx-dot(p.xz,p.xz)))-radioAx)*axCurvatura;
          centroAx=p;vec4 mvPosition=modelViewMatrix*vec4(p,1.);mvPosition.xy+=position.xy*axTam;
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform float tiempo,luz,capa; uniform vec3 bandaA,bandaB,crema;
        varying vec2 uvAx; varying vec3 centroAx; varying float semillaAx,visAx;
        #include <fog_pars_fragment>
        ${ruidoGLSL}
        void main(){vec2 p=uvAx*2.-1.;float r=length(p);
          float textura=axFbm(p*3.5+semillaAx*37.);
          float contorno=r+(textura-.5)*.24;
          float alfa=(1.-smoothstep(.58,1.,contorno))*.88;
          if(alfa<.012)discard;
          vec3 normalNube=normalize(vec3(p*.85,sqrt(max(.02,1.-dot(p,p)))));
          vec3 solVista=normalize(mat3(viewMatrix)*vec3(-.55,.48,-.68));
          float iluminacion=.56+.44*max(0.,dot(normalNube,solVista));
          float banda=sin(centroAx.z*.92+axFbm(vec2(centroAx.x*.18-tiempo*.012,centroAx.z*.2))*2.);
          vec3 color=mix(bandaA,bandaB,smoothstep(-.4,.5,banda));
          color=mix(color,crema,.28+textura*.20);
          color*=iluminacion*(.46+capa*.23)*luz*(.85+textura*.3)*visAx;
          gl_FragColor=vec4(color,alfa);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` }));
    const nube = new THREE.Mesh(g,m); nube.name = 'ARES capa de nubes'; nube.renderOrder = capa + 1;
    grupo.add(nube); capasNubes.push(nube);
  }
  for (const [i, p] of volcanes.entries()) {
    const mat = material(new THREE.MeshBasicMaterial({ color: '#ff5b0c', transparent: true, opacity: 0.9, map: sprite, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    const brillo = new THREE.Mesh(geometria(new THREE.CircleGeometry(0.22, 32)), mat); brillo.rotation.x = -Math.PI / 2;
    brillo.position.set(p.x, alturaCont(p.x, p.z) + 0.03, p.z); grupo.add(brillo); objetosVisibilidad.push(brillo);
    animados.push(t => { mat.opacity = 0.7 + Math.sin(t * 3 + i) * 0.18; });
  }
  const sistemasParticulas = [];
  function particulas(tipo, lista, cantidad) {
    const g = geometria(new THREE.BufferGeometry()), datos = new Float32Array(cantidad * 3);
    g.setAttribute('position', new THREE.BufferAttribute(datos, 3));
    const esPolvo = ['polvo', 'velo de polvo', 'dust devil'].includes(tipo);
    const m = material(new THREE.PointsMaterial({ color: tipo === 'lava' ? '#ff8238' : tipo === 'geiser' ? '#d3ecff' : colores[2],
      size: tipo === 'columna volcánica' ? .85 : tipo === 'velo de polvo' ? 1.5 : tipo === 'dust devil' ? .24 : tipo === 'polvo' ? .075 : .065,
      map: sprite, transparent: true, opacity: 0.55, depthWrite: false, blending: tipo === 'lava' ? THREE.AdditiveBlending : THREE.NormalBlending }));
    const points = new THREE.Points(g, m); points.name = 'ARES ' + tipo; points.frustumCulled = false; grupo.add(points);
    sistemasParticulas.push({ tipo, lista, cantidad, datos, g, m, esPolvo });
  }
  if (fuentes.length) particulas('geiser', fuentes, fuentes.length * 65);
  if (volcanes.length) particulas('lava', volcanes, volcanes.length * 55);
  if (columnasLejanas.length) particulas('columna volcánica',columnasLejanas,columnasLejanas.length*90);
  if (!sonda && !vacio && (tiene('polvo') || tiene('dunas'))) {
    particulas('polvo', [], 520); particulas('velo de polvo', [], 110);
    if (mundo.planeta === 'Marte') particulas('dust devil', [], 160);
  }
  // Precipitación local, determinista y discontinua: una llamada de dibujo por efecto.
  // El sprite analítico es circular; sólo el metano se estrecha para formar gotas.
  const metano = mundo.planeta === 'Titán', escarcha = mundo.planeta === 'Tritón';
  const nitrogeno = mundo.planeta === 'Plutón' || escarcha;
  let precipitacion = null, salpicaduras = null;
  const pulsoClima = t => {
    const periodo = metano ? 96 : escarcha ? 130 : 112, ciclo = ((t % periodo) + periodo) % periodo;
    return suave((ciclo - 2) / 4) * (1 - suave((ciclo - 28) / 4));
  };
  if (!sonda && (metano || nitrogeno)) {
    const cantidad = metano ? 1600 : escarcha ? 260 : 1100;
    const g = geometria(new THREE.BufferGeometry()), datos = new Float32Array(cantidad * 3);
    g.setAttribute('position', new THREE.BufferAttribute(datos, 3).setUsage(THREE.DynamicDrawUsage));
    const semillas = Float32Array.from({length:cantidad}, (_, i) => hash(i, 907));
    g.setAttribute('semilla', new THREE.BufferAttribute(semillas, 1));
    const m = material(new THREE.ShaderMaterial({ transparent:true, depthWrite:false, fog:true,
      blending: metano ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tiempo:tiempoNubes,
        fuerza:{value:0}, gota:{value:metano ? 1 : 0}, tam:{value:metano ? .20 : escarcha ? .065 : .10},
        color:{value:new THREE.Color(metano ? '#e4c49a' : '#d9ecff')}},
      vertexShader:`attribute float semilla; uniform float tam,tiempo; varying float brillo;
        #include <fog_pars_vertex>
        void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.);
          brillo=.72+.28*sin(tiempo*1.4+semilla*41.);gl_Position=projectionMatrix*mvPosition;
          gl_PointSize=clamp(tam*550./max(.5,-mvPosition.z),2.,36.);
          #include <fog_vertex>
        }`,
      fragmentShader:`uniform vec3 color; uniform float fuerza,gota; varying float brillo;
        #include <fog_pars_fragment>
        void main(){vec2 p=(gl_PointCoord-.5)*2.;p.x*=mix(1.,4.,gota);
          float r=length(p);float alfa=(1.-smoothstep(.18,1.,r))*fuerza*brillo;
          if(alfa<.005)discard;gl_FragColor=vec4(color*(.8+brillo*.35),alfa);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }` }));
    const o = new THREE.Points(g,m); o.name = metano ? 'ARES lluvia de metano' : escarcha ? 'ARES escarcha' : 'ARES nieve de nitrógeno';
    o.frustumCulled = false; grupo.add(o); precipitacion = {o,datos,cantidad};
    if (metano && lagos.length) {
      const cantidadAnillos = 96, gAnillo = geometria(new THREE.RingGeometry(.065,.10,24));
      const alfas = new THREE.InstancedBufferAttribute(new Float32Array(cantidadAnillos),1);
      gAnillo.setAttribute('axAlfa',alfas);
      const mAnillo = material(new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
        uniforms:{fuerza:{value:0}},
        vertexShader:`attribute float axAlfa; varying float alfaAx; varying vec2 uvAx;
          void main(){uvAx=uv;alfaAx=axAlfa;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
        fragmentShader:`uniform float fuerza; varying float alfaAx; varying vec2 uvAx;
          void main(){float r=length(uvAx*2.-1.);float borde=smoothstep(.65,.78,r)*(1.-smoothstep(.86,1.,r));
            gl_FragColor=vec4(.84,.65,.40,borde*alfaAx*fuerza*.45);}` }));
      salpicaduras = new THREE.InstancedMesh(gAnillo,mAnillo,cantidadAnillos); salpicaduras.name = 'ARES salpicaduras';
      salpicaduras.instanceMatrix.setUsage(THREE.DynamicDrawUsage); salpicaduras.frustumCulled = false; grupo.add(salpicaduras);
    }
  }
  // Lente panorámica SOLO del fondo: FOV efectivo ~130°, sin cambiar cámara ni terreno.
  // A 33° hacia abajo, el FOV de 50° no puede incluir un astro situado a +20°.
  const proyeccionCielo = {value:0.22}, direccionCamara = new THREE.Vector3();
  let planeta = null;
  function fondoPanoramico(m) {
    m.onBeforeCompile = shader => {
      shader.uniforms.axProyeccion = proyeccionCielo;
      const proyecto='#include <project_vertex>',fuente=shader.vertexShader;
      // SpriteMaterial no incluye project_vertex: su halo necesita la misma lente que el disco.
      const cuerpo=fuente.includes(proyecto)?fuente.replace(proyecto,proyecto+'\ngl_Position.xy*=axProyeccion;'):
        fuente.replace(/}\s*$/, 'gl_Position.xy*=axProyeccion;\n}');
      shader.vertexShader = 'uniform float axProyeccion;\n' + cuerpo;
    };
    m.customProgramCacheKey = () => 'ares-fondo-panoramico-1';
    return m;
  }
  // Cielo independiente de la iluminación y la niebla, con degradado lineal y velo atmosférico.
  const radioCielo = Math.max(220, n * 9), cieloU = { dia: { value: cieloDia.clone() }, noche: { value: cieloNoche.clone() }, oscuridad: { value: 0 }, polvo: { value: 0 }, tiempo: tiempoNubes, vacio: { value: vacio ? 1 : 0 }, nubes: { value: tiene('bandas_nubes') || tiene('tormentas_nubes') ? 1 : 0 }, tormenta: { value: 0 },
    crepusculo:{value:0}, marte:{value:mundo.planeta === 'Marte' ? 1 : 0}, venus:{value:mundo.planeta === 'Venus' ? 1 : 0}, solDir:{value:new THREE.Vector3()} };
  const cieloMat = material(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {...cieloU, axProyeccion:proyeccionCielo},
    vertexShader: 'uniform float axProyeccion; varying vec3 direccion; void main(){direccion=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.xy*=axProyeccion;}',
    fragmentShader: `varying vec3 direccion; uniform vec3 dia,noche,solDir; uniform float oscuridad,polvo,tiempo,vacio,nubes,tormenta,crepusculo,marte,venus;
      void main(){vec3 d=normalize(direccion);float h=clamp(d.y,0.,1.);vec3 horizonte=dia*1.12+vec3(.04,.025,.01)*(1.-vacio);
      vec3 zenit=dia*.38;vec3 c=mix(horizonte,zenit,pow(h,.45));c=mix(c,noche*(.65+.35*(1.-h)),oscuridad);
      float bajo=exp(-h*4.5)*crepusculo*(1.-vacio);
      float haciaSol=pow(max(0.,dot(d,solDir)),12.);
      vec3 ocaso=mix(vec3(.68,.19,.12),vec3(.46,.17,.13),marte);
      c=mix(c,ocaso,bajo*.72);
      // Marte: dispersión azul LOCAL alrededor del Sol, no un cielo terrestre azul.
      c=mix(c,vec3(.16,.36,.68),haciaSol*crepusculo*marte*.85*(1.-vacio));
      c+=vec3(.18,.055,.08)*bajo*(1.-haciaSol)*(1.-marte);
      float velos=sin(d.x*12.+sin(d.z*9.+tiempo*.012))*sin(d.z*18.-tiempo*.018)*.5+.5;
      float bandas=sin(d.z*22.+sin(d.x*8.+tiempo*.014)*1.5-tiempo*.02)*.5+.5;
      float nube=smoothstep(.25,.85,bandas*.65+velos*.35)*nubes*(1.-vacio);
      c=mix(c,mix(dia*.92,vec3(.08,.07,.06),tormenta)*(1.-oscuridad*.87),nube*.44);
      float relampago=pow(max(0.,sin(tiempo*2.7)*sin(tiempo*11.3)),32.)*tormenta*nubes;
      c+=vec3(.34,.29,.23)*relampago*pow(velos,6.);
      // Destello difuso distante, sin geometría ni luces adicionales (Venus).
      float cicloV=mod(tiempo,43.);float pulsoV=exp(-pow((cicloV-19.)/.07,2.))+.55*exp(-pow((cicloV-19.24)/.045,2.));
      c+=vec3(.48,.40,.28)*venus*pulsoV*pow(max(0.,dot(d,normalize(vec3(-.6,.10,-.8)))),18.);
      c=mix(c,vec3(.36,.19,.07),polvo*(.30+velos*.14)*(1.-vacio));gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  const cupula = new THREE.Mesh(geometria(new THREE.SphereGeometry(radioCielo, 40, 24)), cieloMat); cupula.name = 'ARES cielo'; cupula.renderOrder = -10; grupo.add(cupula);
  cupula.onBeforeRender = (_renderer, _escena, camara) => {
    camara.getWorldDirection(direccionCamara);
    const inclinacion = Math.asin(clamp(-direccionCamara.y, -1, 1));
    // Abrir el fondo al mirar al suelo; volver a perspectiva normal al mirar arriba.
    proyeccionCielo.value = inclinacion > 0 ? clamp(0.64 * Math.tan((camara.fov || 50) * Math.PI / 360) / Math.tan(Math.min(1.4, inclinacion + Math.PI / 9)), 0.12, 1) : 1;
    planeta?.userData.colocar?.(camara);
  };
  const distanciaAstros = radioCielo * 0.78, direccionSol = new THREE.Vector3(-0.55, 0.48, -0.68).normalize();
  const distanciasUA = {Mercurio:.39,Venus:.72,Tierra:1,Luna:1,Marte:1.52,Ceres:2.77,
    'Júpiter':5.2,Europa:5.2,'Ío':5.2,'Ganímedes':5.2,Calisto:5.2,Saturno:9.6,'Titán':9.6,
    'Encélado':9.6,Urano:19.2,Neptuno:30,'Tritón':30,'Plutón':39};
  const distanciaUA = distanciasUA[mundo.planeta] || 1;
  // Diámetro angular terrestre 0,53°; disco y halo exactamente proporcionales a 1/UA.
  const radioSol = distanciaAstros * Math.tan(0.53 * Math.PI / 360) / distanciaUA;
  // Supuesto visual: curva pedagógica 1/(1+0,22*ln(UA)), NO irradiancia física 1/UA².
  // Conserva la caída suave y permite explorar Plutón sin dejarlo negro.
  const luzDistancia = 1 / (1 + .22 * Math.log(Math.max(.39, distanciaUA)));
  const madreNombre = ({Europa:'Júpiter','Ío':'Júpiter','Ganímedes':'Júpiter',Calisto:'Júpiter',
    'Titán':'Saturno','Encélado':'Saturno','Tritón':'Neptuno',Luna:'Tierra'})[mundo.planeta];
  const eclipsable = madreNombre === 'Júpiter' || madreNombre === 'Saturno';
  let eclipseActual = 0, transito = 0, mezclaEclipse = 0;
  // Supuesto visual: tiempo orbital comprimido; 8 s de tránsito cada 108/116 s, no efemérides.
  const periodoEclipse = madreNombre === 'Saturno' ? 116 : 108;
  const discoMat = material(new THREE.MeshBasicMaterial({ color: '#fff3d8', fog: false, toneMapped: false, transparent: true, depthWrite:false }));
  const discoSol = new THREE.Mesh(geometria(new THREE.CircleGeometry(radioSol, 40)), discoMat); discoSol.name = 'ARES disco solar'; discoSol.position.copy(direccionSol).multiplyScalar(distanciaAstros); discoSol.lookAt(0, 0, 0); grupo.add(discoSol);
  const haloMat = material(new THREE.SpriteMaterial({ map: sprite, color: '#ffd69e', transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  const halo = new THREE.Sprite(haloMat); halo.position.copy(discoSol.position); halo.scale.setScalar(radioSol * (vacio ? 6 : 15)); grupo.add(halo);
  fondoPanoramico(discoMat); fondoPanoramico(haloMat); discoSol.frustumCulled = halo.frustumCulled = false;
  discoSol.userData.distanciaUA = distanciaUA; discoSol.renderOrder = halo.renderOrder = -9.5;
  // Supuesto visual: PSF circular de 1,8 px para el Sol subpíxel exterior; no agranda el disco físico.
  let puntoSolar=null;
  if(distanciaUA>=19.2) {
    const g=geometria(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0],3));
    const m=material(fondoPanoramico(new THREE.PointsMaterial({map:sprite,color:'#fff6df',size:1.8,
      sizeAttenuation:false,transparent:true,depthWrite:false,fog:false,toneMapped:false})));
    puntoSolar=new THREE.Points(g,m);puntoSolar.name='ARES Sol puntual';puntoSolar.frustumCulled=false;puntoSolar.renderOrder=-9.5;grupo.add(puntoSolar);
  }
  const estrellasPos = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    const y = hash(i, 93) * 2 - 1, a = hash(i, 17) * Math.PI * 2, r = Math.sqrt(1 - y * y) * radioCielo * 0.91;
    estrellasPos.set([Math.cos(a) * r, y * radioCielo * 0.91, Math.sin(a) * r], i * 3);
  }
  const estrellaGeo = geometria(new THREE.BufferGeometry()); estrellaGeo.setAttribute('position', new THREE.BufferAttribute(estrellasPos, 3));
  const estrellaMat = material(fondoPanoramico(new THREE.PointsMaterial({ map:sprite, color: '#e4ebff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false })));
  const estrellas = new THREE.Points(estrellaGeo, estrellaMat); estrellas.name = 'ARES estrellas'; grupo.add(estrellas);
  const poloEstelar = new THREE.Vector3(.22,.85,-.48).normalize();
  // Textura equirectangular RGBA: franja galáctica difusa con nubes y una grieta de polvo.
  const viaW=512,viaH=256,viaDatos=new Uint8Array(viaW*viaH*4);
  for(let y=0;y<viaH;y++)for(let x=0;x<viaW;x++) {
    const lon=x/viaW*Math.PI*2,lat=(y/viaH-.5)*Math.PI;
    const d=lat-.30*Math.sin(lon*2),nubosidad=fbm(Math.cos(lon)*4+13,Math.sin(lon)*4+lat*6);
    const franja=Math.exp(-Math.pow(d/.16,2)),polvoVia=1-.68*Math.exp(-Math.pow((d+.025*Math.sin(lon*9))/.026,2));
    const a=franja*polvoVia*(.28+nubosidad*.72),i=(y*viaW+x)*4;
    viaDatos.set([139+nubosidad*70,157+nubosidad*62,205+nubosidad*45,a*150],i);
  }
  const viaTex=textura(new THREE.DataTexture(viaDatos,viaW,viaH,THREE.RGBAFormat));
  viaTex.colorSpace=THREE.SRGBColorSpace;viaTex.wrapS=THREE.RepeatWrapping;viaTex.magFilter=viaTex.minFilter=THREE.LinearFilter;viaTex.needsUpdate=true;
  const viaMat=material(fondoPanoramico(new THREE.MeshBasicMaterial({map:viaTex,transparent:true,opacity:0,
    side:THREE.BackSide,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,toneMapped:false})));
  const viaLactea=new THREE.Mesh(geometria(new THREE.SphereGeometry(radioCielo*.95,48,24)),viaMat);
  viaLactea.name='ARES Vía Láctea';viaLactea.renderOrder=-9.8;grupo.add(viaLactea);
  const lunasMarte=[];
  if(mundo.planeta==='Marte')// Tamaño aparente exagerado con fines visuales (supuesto visual): Fobos ~1,6° (real ≈0,2°), Deimos ~0,4° (real ≈0,04°).
  for(const [nombre,grados,velocidad,fase] of [['Fobos',1.6,.065,0],['Deimos',.4,.008,.55]]) {
    const tam=distanciaAstros*Math.tan(grados*Math.PI/360);
    // Luna irregular: relieve suave por ruido 3D + cráteres (el mayor, como Stickney en Fobos); sombreado por vértice.
    const g=geometria(new THREE.IcosahedronGeometry(tam,4)),p=g.attributes.position,col=[],v=new THREE.Vector3();
    const crat=[[.9,.3,.3,.42],[-.4,.7,.6,.22],[.1,-.8,.6,.2],[-.7,-.3,-.6,.18],[.4,.5,-.75,.15],[-.2,.1,.98,.16]].map(([x,y,z,r])=>[new THREE.Vector3(x,y,z).normalize(),r]);
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).normalize();
      let h=1+.12*(fbm(v.x*2.2+v.z,v.y*2.2+3)-.5)*2,sombra=0;
      for(const [c,r] of crat){const d=v.distanceTo(c)/r;if(d<1){h-=.07*(1-d*d)*(nombre==='Fobos'?1.4:1);sombra+=.28*(1-d);}else if(d<1.25)h+=.025*(1.25-d)/.25;}
      p.setXYZ(i,v.x*tam*h*1.32,v.y*tam*h*.82,v.z*tam*h);
      const k=.86+.14*hash(i,743)-Math.min(.35,sombra);col.push(k,k*.95,k*.9);
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.computeVertexNormals();
    const m=material(fondoPanoramico(new THREE.MeshStandardMaterial({color:nombre==='Fobos'?'#b8a796':'#cdc2b4',vertexColors:true,roughness:.95,fog:false,
      emissive:'#2a231d',emissiveIntensity:.25})));
    const o=new THREE.Mesh(g,m);o.name='ARES '+nombre;o.frustumCulled=false;grupo.add(o);lunasMarte.push({o,velocidad,fase});
  }
  let aurora = null;
  if (sonda && ['Júpiter', 'Saturno'].includes(mundo.planeta)) {
    // Una cortina curva sólo en un sector del horizonte; sin partículas ni fillrate de pantalla completa.
    const g = geometria(new THREE.PlaneGeometry(1,1,96,16)), p = g.attributes.position, uv = g.attributes.uv;
    for (let i=0;i<p.count;i++) {
      const ang = -.95 + uv.getX(i)*1.55, r = radioCielo*.66;
      p.setXYZ(i,Math.sin(ang)*r,20+uv.getY(i)*radioCielo*.44,-Math.cos(ang)*r);
    }
    g.computeBoundingSphere();
    const m = material(new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
      blending:THREE.AdditiveBlending,fog:false,toneMapped:false,
      uniforms:{tiempo:tiempoNubes,fuerza:{value:.15},axProyeccion:proyeccionCielo},
      vertexShader:`uniform float tiempo,axProyeccion; varying vec2 uvAx;
        void main(){uvAx=uv;vec3 p=position;p.y+=sin(uv.x*19.+tiempo*.32)*4.+sin(uv.x*39.-tiempo*.21)*1.6;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);gl_Position.xy*=axProyeccion;}`,
      fragmentShader:`uniform float tiempo,fuerza; varying vec2 uvAx;
        ${ruidoGLSL}
        void main(){float x=uvAx.x,y=uvAx.y;
          float onda=sin(x*16.+tiempo*.30)*.07+axRuido(vec2(x*13.,tiempo*.1))*.12;
          float altura=y-onda;float base=exp(-pow((altura-.22)/.13,2.));
          float velo=smoothstep(-.06,.32,altura)*(1.-smoothstep(.36,1.1,altura));
          float rayos=pow(.5+.5*sin(x*310.+axRuido(vec2(x*36.,tiempo*.13))*11.),3.);
          float ruido=axFbm(vec2(x*25.,y*4.-tiempo*.11));
          float borde=smoothstep(0.,.10,x)*(1.-smoothstep(.86,1.,x));
          // El alpha se anula ANTES del límite geométrico, incluso con la onda.
          float desvanecerBase=smoothstep(0.,.34,y)*smoothstep(-.14,.26,altura);
          float alfa=(base*.32+velo*(.26+rayos*.68))*borde*desvanecerBase*(.75+ruido*.25)*fuerza;
          if(alfa<.003)discard;
          vec3 color=mix(vec3(.015,.85,.08),vec3(.54,.015,1.12),smoothstep(.20,.73,altura));
          gl_FragColor=vec4(color,alfa);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    aurora = new THREE.Mesh(g,m); aurora.name='ARES aurora'; aurora.frustumCulled=false; grupo.add(aurora);
  }
  if (madreNombre || ap.objeto_cielo) {
    const obj = {...(ap.objeto_cielo || {})};
    if(madreNombre)Object.assign(obj,{nombre:madreNombre,bandas:['Júpiter','Saturno'].includes(madreNombre),
      anillos:madreNombre==='Saturno',color:({Tierra:'#4286c6',Neptuno:'#426fd2'})[madreNombre]||obj.color||'#c5ab8d'});
    const tamGrados=obj.tam_grados || ({Luna:1.9,Europa:12,'Ío':19,'Ganímedes':7.5,Calisto:4.3,'Titán':5.7,'Encélado':29,'Tritón':8})[mundo.planeta] || 8;
    const radio = distanciaAstros * Math.tan(clamp(tamGrados, .1, 90) * Math.PI / 360) * (tamGrados>10?.55:1);
    let mapaMadre=null;
    if(typeof __modPlanetas==='function') {
      mapaMadre=textura(new THREE.CanvasTexture(__modPlanetas().texturaCanvas(obj.nombre,512,256)));
      mapaMadre.colorSpace=THREE.SRGBColorSpace;
    }
    const mat = material(new THREE.ShaderMaterial({ uniforms: {
      color:{value:new THREE.Color(obj.color||'#c5ab8d')},bandas:{value:obj.bandas?1:0},
      mapa:{value:mapaMadre},conMapa:{value:mapaMadre?1:0},solDir:{value:direccionSol},
      eclipse:{value:0},atmosfera:{value:['Júpiter','Saturno','Neptuno','Tierra'].includes(obj.nombre)?1:0} },
      vertexShader:`varying vec2 axUv;varying vec3 axNormal,axVista;
        void main(){axUv=uv;vec4 p=modelMatrix*vec4(position,1.);axNormal=mat3(modelMatrix)*normal;
          axVista=cameraPosition-p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
      fragmentShader:`varying vec2 axUv;varying vec3 axNormal,axVista;
        uniform vec3 color,solDir;uniform float bandas,conMapa,eclipse,atmosfera;uniform sampler2D mapa;
        void main(){float lat=axUv.y*40.+sin(axUv.x*30.)*.28;float franjas=sin(lat)*.23+sin(lat*2.7)*.08;
          vec2 p=vec2((axUv.x-.32)*2.,axUv.y-.43);float mancha=exp(-dot(p*vec2(14.,36.),p*vec2(14.,36.)));
          vec3 base=color*(.9+franjas*bandas)-mancha*vec3(.16,.21,.19)*bandas;
          if(conMapa>.5)base=texture2D(mapa,axUv).rgb;   // la textura sRGB ya llega en lineal: sin pow(2.2) extra (oscurecía a Júpiter y Neptuno)
          vec3 normalSol=normalize(axNormal);float fase=dot(normalSol,solDir);
          float luz=.07+.93*smoothstep(-.04,.10,fase)*sqrt(max(0.,fase))*1.15;   // .07: lado nocturno apenas visible (luz reflejada)
          float borde=pow(1.-max(0.,dot(normalSol,normalize(axVista))),5.);
          gl_FragColor=vec4(base*luz+vec3(.95,.23,.025)*borde*eclipse*atmosfera,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    planeta = new THREE.Group(); planeta.name = 'ARES ' + (obj.nombre || 'planeta'); planeta.userData.proyeccion = proyeccionCielo;
    planeta.rotation.z = .14;
    const offset = new THREE.Vector3(),solarVista=new THREE.Vector3(),baseAstro=new THREE.Vector3(),pasoAstro=new THREE.Vector3();
    planeta.userData.colocar = camara => {
      const tanY=Math.tan((camara.fov||50)*Math.PI/360),tanX=tanY*(camara.aspect||1.6);
      // Composición de fondo heredada. En eclipse se usa la MISMA proyección que el disco solar.
      offset.set(-.42*tanX,.6*tanY,-1).multiplyScalar(distanciaAstros).applyQuaternion(camara.quaternion);
      baseAstro.copy(camara.position).add(offset);
      if(mezclaEclipse>0) {
        solarVista.copy(discoSol.position).sub(camara.position).applyQuaternion(camara.quaternion.clone().invert());
        solarVista.x*=proyeccionCielo.value;solarVista.y*=proyeccionCielo.value;
        // El diámetro solar es diminuto; el centro del planeta cruza delante de él en 8 s.
        solarVista.x+=transito*radio*1.25;
        pasoAstro.copy(solarVista).applyQuaternion(camara.quaternion).add(camara.position);
        baseAstro.lerp(pasoAstro,mezclaEclipse);
      }
      planeta.position.copy(baseAstro);planeta.updateMatrixWorld(true);
    };
    // Escribe profundidad: estrellas/Vía Láctea quedan detrás, el terreno puede taparlo.
    mat.depthTest=true;mat.depthWrite=true;
    const esfera=new THREE.Mesh(geometria(new THREE.SphereGeometry(radio,48,32)),mat);
    esfera.frustumCulled=false;esfera.renderOrder=-9;planeta.add(esfera);
    if(obj.anillos) {
      const anilloMat=material(new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthTest:true,depthWrite:false,fog:false,
        uniforms:{color:{value:new THREE.Color(obj.color||'#cdb58a')},solDir:{value:direccionSol}},
        vertexShader:`varying vec3 pAx,nAx;void main(){pAx=position;nAx=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec3 pAx,nAx;uniform vec3 color,solDir;void main(){float r=length(pAx.xy)/${radio.toFixed(8)};
          float bandas=.58+.18*sin(r*170.)+.12*sin(r*53.);float division=1.-smoothstep(.015,.035,abs(r-1.84));
          float luz=.18+.82*abs(dot(normalize(nAx),solDir));
          gl_FragColor=vec4(color*luz*bandas,(.82-.74*division));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
      const anillo=new THREE.Mesh(geometria(new THREE.RingGeometry(radio*1.35,radio*2.2,96,6)),anilloMat);
      anillo.frustumCulled=false;anillo.renderOrder=-8;anillo.rotation.x=-Math.PI*.38;planeta.add(anillo);
    }
    grupo.add(planeta);
  }
  let destellos=null,vaporGrietas=null;
  if(!sonda && ['Europa','Encélado','Tritón'].includes(mundo.planeta)) {
    const cantidad=680,g=geometria(new THREE.BufferGeometry()),p=new Float32Array(cantidad*3),facetas=new Float32Array(cantidad*3);
    for(let i=0;i<cantidad;i++) {
      const x=(hash(i,1001)-.5)*n,z=(hash(i,1002)-.5)*n;
      p.set([x,alturaCont(x,z)+.025,z],i*3);
      const normal=new THREE.Vector3((hash(i,1003)-.5)*1.5,1,(hash(i,1004)-.5)*1.5).normalize();
      normal.toArray(facetas,i*3);
    }
    g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('faceta',new THREE.BufferAttribute(facetas,3));
    const m=material(new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,
      uniforms:{solDir:{value:direccionSol},fuerza:{value:1}},
      vertexShader:`attribute vec3 faceta;uniform vec3 solDir;uniform float fuerza;varying float brillo;
        void main(){vec4 p=modelMatrix*vec4(position,1.);vec3 vista=normalize(cameraPosition-p.xyz);
          vec3 medio=normalize(solDir+vista);float reflejo=pow(max(0.,dot(faceta,medio)),36.);
          brillo=reflejo*fuerza;vec4 mv=modelViewMatrix*vec4(position,1.);
          gl_PointSize=clamp((.35+reflejo*1.7)*65./max(1.,-mv.z),1.,9.);gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`varying float brillo;void main(){float r=length((gl_PointCoord-.5)*2.);
        float alfa=(1.-smoothstep(.05,1.,r))*brillo;if(alfa<.012)discard;
        gl_FragColor=vec4(vec3(.8,.92,1.)*1.8,alfa);}` }));
    destellos=new THREE.Points(g,m);destellos.name='ARES destellos de escarcha';grupo.add(destellos);
    const cantidadVapor=grietasVapor.length*28,gv=geometria(new THREE.BufferGeometry()),pv=new Float32Array(cantidadVapor*3);
    gv.setAttribute('position',new THREE.BufferAttribute(pv,3).setUsage(THREE.DynamicDrawUsage));
    const mv=material(new THREE.PointsMaterial({map:sprite,color:'#cce9ff',size:.6,transparent:true,
      opacity:.12,depthWrite:false,fog:false}));
    const o=new THREE.Points(gv,mv);o.name='ARES vapor de grietas';o.frustumCulled=false;grupo.add(o);
    vaporGrietas={o,p:pv,cantidad:cantidadVapor};
    // Supuesto visual: vapor tenue ilustrativo, no modelo de actividad criovolcánica.
  }
  const sol = new THREE.DirectionalLight('#fff0dc', 2.5); sol.name = 'ARES sol'; sol.position.copy(direccionSol).multiplyScalar(Math.max(35, n));
  sol.castShadow = !sonda; sol.shadow.mapSize.set(1024, 1024);
  Object.assign(sol.shadow.camera, { left: -mitad - 2, right: mitad + 2, top: mitad + 2, bottom: -mitad - 2, near: 0.1, far: Math.max(120, n * 4) });
  sol.shadow.camera.updateProjectionMatrix();
  sol.shadow.bias = -0.00035; sol.shadow.normalBias = 0.035; sol.shadow.radius = 2; grupo.add(sol, sol.target);
  const hemi = new THREE.HemisphereLight('#e4d9ca', hielo ? '#485c71' : '#5c3623', 1.1); hemi.name = 'ARES hemisferio'; grupo.add(hemi);
  const ambiente = new THREE.AmbientLight('#bccbe0', 0.10); grupo.add(ambiente);
  const luzDia = new THREE.Color('#fff0dc'), luzOcaso = new THREE.Color('#ffae76');
  const haloDia = new THREE.Color('#ffd69e'), haloAzul = new THREE.Color('#87baff');
  const colorOcaso = new THREE.Color('#b57069'), colorPolvo = new THREE.Color('#aa7445');
  const colorLuna = new THREE.Color('#8199c6'), colorDifuso = new THREE.Color('#d7d4cd'), naranja = new THREE.Color('#d18438');
  const solInicial = direccionSol.clone();
  let observada = '', guerra = false, eliminado = false;
  const visibilidad = (x, z) => !guerra ? 1 : 0.25 + 0.75 * interpolarCampo(x, z, (r, c) => observada[r * n + c] === '1' ? 1 : 0);
  function aplicarNiebla(obs, activa) {
    observada = typeof obs === 'string' ? obs : ''; guerra = !!activa;
    for (let i = 0; i < posiciones.count; i++) {
      const f = visibilidad(posiciones.getX(i), posiciones.getZ(i));
      colorActual[i * 3] = colorBase[i * 3] * f; colorActual[i * 3 + 1] = colorBase[i * 3 + 1] * f; colorActual[i * 3 + 2] = colorBase[i * 3 + 2] * f;
    }
    geo.attributes.color.needsUpdate = true;
    const bp = geoBorde.attributes.position, bc = geoBorde.attributes.color;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), z = bp.getZ(i), distancia = Math.max(Math.abs(x), Math.abs(z)) - mitad;
      const f = mezclar(visibilidad(clamp(x, -mitad, mitad), clamp(z, -mitad, mitad)), 1, suave(distancia / Math.max(3, n * 0.65)));
      bc.setXYZ(i, colorBordeBase[i * 3] * f, colorBordeBase[i * 3 + 1] * f, colorBordeBase[i * 3 + 2] * f);
    }
    bc.needsUpdate = true;
    if (rocas) { rocasDatos.forEach((p, i) => rocas.setColorAt(i, colorSuperficie(p.x, p.z).multiplyScalar(visibilidad(p.x, p.z)))); if (rocas.instanceColor) rocas.instanceColor.needsUpdate = true; }
    for (const o of capasNubes) {
      const p = o.geometry.attributes.axCentro, v = o.geometry.attributes.axVis;
      for (let i = 0; i < v.count; i++) v.setX(i, visibilidad(p.getX(i), p.getZ(i)));
      v.needsUpdate = true;
    }
    for (const o of objetosVisibilidad) {
      const f = visibilidad(o.position.x, o.position.z);
      if (o.material.uniforms?.alfa) o.material.uniforms.alfa.value = 0.7 * f;
      else if (o.material.color) { if (!o.userData.colorBase) o.userData.colorBase = o.material.color.clone(); o.material.color.copy(o.userData.colorBase).multiplyScalar(f); }
    }
  }
  function actualizar(dt, t, ctx = {}) {
    if (eliminado) return;
    t = Number.isFinite(t) ? t : 0;
    // fase_dia puede faltar/null: conserva la dirección histórica y usa noche ya suavizada.
    const fase = Number.isFinite(ctx.fase_dia) ? clamp(ctx.fase_dia) : null;
    if (fase !== null) {
      const ang = fase <= 2/3 ? fase * Math.PI * 1.5 : Math.PI + (fase - 2/3) * Math.PI * 3;
      direccionSol.set(-Math.cos(ang)*.82,Math.sin(ang),-.55).normalize();
    } else direccionSol.copy(solInicial);
    const nocheFase = fase === null ? 0 : 1 - suave((direccionSol.y + .12) / .22);
    const noche = Math.max(clamp(ctx.noche || 0),nocheFase), polvo = clamp((ctx.polvo || 0) + (ctx.tormenta ? 0.25 : 0));
    const crepusculo = fase === null ? 0 : Math.exp(-Math.pow(direccionSol.y/.28,2)) * (1-suave((-direccionSol.y-.10)/.24));
    const cicloEclipse=((t%periodoEclipse)+periodoEclipse)%periodoEclipse;
    const sobreHorizonte=1-noche;
    eclipseActual=eclipsable?suave((cicloEclipse-96)/.8)*(1-suave((cicloEclipse-103.2)/.8))*sobreHorizonte:0;
    mezclaEclipse=eclipsable?suave((cicloEclipse-86)/10)*(1-suave((cicloEclipse-104)/10))*sobreHorizonte:0;
    transito=(cicloEclipse-100)/4.8;
    if(planeta)planeta.children[0].material.uniforms.eclipse.value=eclipseActual;
    cieloU.solDir.value.copy(direccionSol); cieloU.crepusculo.value = crepusculo;
    sol.position.copy(direccionSol).multiplyScalar(Math.max(35,n));
    discoSol.position.copy(direccionSol).multiplyScalar(distanciaAstros); discoSol.lookAt(0,0,0); halo.position.copy(discoSol.position);
    sol.color.copy(luzDia).lerp(luzOcaso,crepusculo*(vacio ? .25 : 1)); discoMat.color.copy(sol.color);
    haloMat.color.copy(haloDia).lerp(haloAzul,crepusculo*cieloU.marte.value);
    halo.scale.setScalar(radioSol*(vacio ? 6 : 15+crepusculo*60));
    const viento = clamp(Number.isFinite(ctx.viento) ? ctx.viento : 0), fuerzaPolvo = clamp(viento * .75 + polvo * .65 + (ctx.tormenta ? .35 : 0));
    const pasoTiempo = clamp(Number.isFinite(dt) ? dt : 0, 0, .1);
    sombras.desplazamiento.value.x += pasoTiempo * (.025 + viento * .12 + (ctx.tormenta ? .08 : 0));
    sombras.desplazamiento.value.y += pasoTiempo * (.01 + viento * .04);
    luzNubes.value = mezclar(1, .20, noche) * (1 - polvo * .35);
    tiempoNubes.value = t; cieloU.oscuridad.value = noche; cieloU.polvo.value = polvo; cieloU.tormenta.value = ctx.tormenta ? 1 : 0;
    sol.intensity = mezclar(2.6, vacio && hielo ? 0.22 : 0.035, noche) * (1 - polvo * 0.72)
      * (fase === null ? 1 : .32 + .68*Math.sqrt(Math.max(0,direccionSol.y))) * luzDistancia * (1-.85*eclipseActual);
    hemi.intensity = mezclar(vacio ? 0.65 : 1.15, vacio && hielo ? 0.40 : sonda ? 0.45 : 0.18, noche) * (1 - polvo * 0.35);   // sonda: la atmósfera difunde algo de luz
    hemi.color.copy(cieloDia).lerp(colorLuna, noche).lerp(colorDifuso, 0.55).lerp(luzOcaso,crepusculo*.23*(1-noche));
    ambiente.intensity = 0.10 + (vacio && hielo ? 0.08 : 0);
    fog.color.copy(cieloDia).lerp(colorOcaso,crepusculo*.45).lerp(cieloNoche, noche).lerp(colorPolvo, polvo * 0.5);
    fog.density = vacio ? 0 : Math.max(0, ap.niebla ?? 0.009) * (1 + noche * 0.25) + polvo * 0.055 + (tiene('neblina') ? 0.027 : 0);
    if (!vacio && tiene('neblina')) fog.color.lerp(naranja, 0.55);
    if(atmosfera){atmosfera.material.uniforms.color.value.copy(fog.color);atmosfera.material.uniforms.fuerza.value=.65*(1-noche*.88)*(1-polvo*.65);}
    for(const m of materialesAgua)m.envMapIntensity=mezclar(1,.06,noche)*(1-polvo*.6);
    if(hieloEspecular)matTerreno.envMapIntensity=mezclar(.65,.06,noche);
    estrellaMat.opacity = vacio ? .93 : suave(noche)*(1-polvo);
    viaMat.opacity=(vacio?.035+.65*suave(noche):.30*suave(noche))*(1-polvo);
    estrellas.quaternion.setFromAxisAngle(poloEstelar,t*.0012);viaLactea.quaternion.copy(estrellas.quaternion);
    discoMat.opacity = (1 - noche) * (1 - polvo * 0.9) * (1-eclipseActual);
    haloMat.opacity = (vacio ? 0.10 : 0.36) * (1 - noche) * (1 - polvo * 0.8) * (1-eclipseActual);
    // Normalización del pico de la PSF subpíxel (alfa radial saturada), no luz extra sobre el terreno.
    if(puntoSolar){puntoSolar.position.copy(discoSol.position);puntoSolar.material.opacity=discoMat.opacity*3;}
    for(const luna of lunasMarte) {
      // Oeste (x negativo) → este. Períodos comprimidos: Fobos cruza mucho más rápido.
      const a=t*luna.velocidad+luna.fase-Math.PI*.4;
      luna.o.position.set(Math.sin(a)*distanciaAstros,Math.cos(a)*distanciaAstros*.42,-Math.cos(a)*distanciaAstros);
      luna.o.rotation.set(.3,t*luna.velocidad*.4,.2);
    }
    if(destellos)destellos.material.uniforms.fuerza.value=(1-noche)*(1-eclipseActual)*(1-polvo)*Math.max(0,direccionSol.y)*2;
    if(vaporGrietas) {
      const {o,p,cantidad}=vaporGrietas;o.material.opacity=mezclar(.14,.045,noche);
      for(let i=0;i<cantidad;i++) {
        const fuente=grietasVapor[i%grietasVapor.length],edad=((t*.14+hash(i,1010))%1+1)%1;
        const a=hash(i,1011)*Math.PI*2,r=.03+edad*.20;
        const x=fuente.x+Math.cos(a)*r+edad*edad*.18,z=fuente.z+Math.sin(a)*r;
        p.set([x,alturaCont(fuente.x,fuente.z)+.08+edad*2.4,z],i*3);
      }
      o.geometry.attributes.position.needsUpdate=true;
    }
    if (aurora) aurora.material.uniforms.fuerza.value = (.14+.86*noche)*(1-polvo*.6);
    if (precipitacion) {
      const {o,datos,cantidad} = precipitacion, pulso = pulsoClima(t), alto = metano ? 8 : 5;
      o.material.uniforms.fuerza.value = pulso*(metano ? .72 : escarcha ? .24 : .78);
      o.visible = pulso > 0;
      for (let i=0;i<cantidad;i++) {
        const velocidad = metano ? .48+hash(i,916)*.22 : escarcha ? .025+hash(i,916)*.025 : .045+hash(i,916)*.045;
        const deriva = Math.sin(t*.16+hash(i,918)*6.28)*(metano ? .05 : .3)+t*viento*.025;
        const x = ((hash(i,912)*n+deriva)%n+n)%n-mitad, z = (hash(i,913)-.5)*n;
        const caida = ((hash(i,914)*alto-t*velocidad)%alto+alto)%alto;
        datos[i*3]=x; datos[i*3+1]=alturaCont(x,z)+.025+caida; datos[i*3+2]=z;
      }
      o.geometry.attributes.position.needsUpdate = true;
      if (salpicaduras) {
        salpicaduras.visible = pulso > 0; salpicaduras.material.uniforms.fuerza.value = pulso;
        const alfas=salpicaduras.geometry.attributes.axAlfa;
        for (let i=0;i<salpicaduras.count;i++) {
          const p=lagos[i%lagos.length], edad=((t*.65+hash(i,921))%1+1)%1;
          const ang=hash(i,922)*Math.PI*2, radio=Math.sqrt(hash(i,923))*p.radio*.82;
          dummy.position.set(p.x+Math.cos(ang)*radio,p.y+.026,p.z+Math.sin(ang)*radio);
          dummy.rotation.set(-Math.PI/2,0,0); dummy.scale.setScalar(.5+edad*2.7); dummy.updateMatrix();
          salpicaduras.setMatrixAt(i,dummy.matrix); alfas.setX(i,Math.sin(edad*Math.PI)*(1-edad));
        }
        salpicaduras.instanceMatrix.needsUpdate = true; alfas.needsUpdate = true;
      }
    }
    if (planeta) planeta.rotation.y = t * 0.001;
    for (const animar of animados) animar(t);
    for (const s of sistemasParticulas) {
      for (let i = 0; i < s.cantidad; i++) {
        const semilla = hash(i, 27), fase = ((t * (s.tipo === 'lava' ? 0.36 : 0.22) + semilla) % 1);
        let x, y, z;
        if (s.esPolvo) {
          if (s.tipo === 'dust devil') {
            const ciclo = ((t % 70) + 70) % 70, progreso = clamp((ciclo - 5) / 19);
            const cx = (progreso - .5) * n, cz = Math.sin(progreso * 4.1 + 1) * n * .24;
            const h = hash(i, 37) * 1.65, radio = .07 + h * .17;
            const ang = t * (3 + viento * 2) + semilla * Math.PI * 2 - h * 5;
            x = cx + Math.cos(ang) * radio; z = cz + Math.sin(ang) * radio;
            y = alturaCont(x,z) + .04 + h;
          } else {
            // Campo anclado al mundo, no al rover: velos que no se teletransportan al girar.
            const deriva = t * .12 + sombras.desplazamiento.value.x * 5;
            const giro = t * (.7 + viento) + semilla * 6.28, radio = s.tipo === 'polvo' ? .14 : .35;
            x = ((hash(i,14) * n + deriva + Math.cos(giro) * radio) % n + n) % n - mitad;
            z = ((hash(i,72) * n + Math.sin(giro) * radio + t * .025) % n + n) % n - mitad;
            y = alturaCont(x,z) + .04 + Math.pow(hash(i,37),2) * (s.tipo === 'polvo' ? .48 : .22);
          }
        } else {
          const p = s.lista[i % s.lista.length], ang = hash(i, 62) * 6.28;
          const radio = s.tipo==='columna volcánica'? .15+fase*fase*4 : (s.tipo === 'lava' ? 0.75 : 0.28) * fase;
          x = p.x + Math.cos(ang) * radio + fase * fase * 0.24; z = p.z + Math.sin(ang) * radio;
          const pulso = s.tipo === 'geiser' ? 0.22 + 0.78 * Math.pow(Math.max(0, Math.sin(t * 0.6 + i % s.lista.length)), 2) : 1;
          y = s.tipo==='columna volcánica' ? p.y+Math.sin(fase*Math.PI*.6)*13 : alturaCont(p.x, p.z) + 0.08 + (s.tipo === 'lava' ? Math.sin(fase * Math.PI) * 1.1 : fase * 2.6 * pulso);
        }
        s.datos.set([x, y, z], i * 3);
      }
      if (s.esPolvo) {
        const ciclo = ((t % 70) + 70) % 70;
        const pulso = suave((ciclo - 5) / 3) * (1 - suave((ciclo - 21) / 3));
        s.m.opacity = (s.tipo === 'dust devil' ? pulso * (.12 + fuerzaPolvo * .48) : s.tipo === 'velo de polvo' ? .025 + fuerzaPolvo * .22 : .055 + fuerzaPolvo * .55) * (1 - noche * .78);
      } else s.m.opacity = s.tipo === 'lava' ? .8 : .48;
      s.g.attributes.position.needsUpdate = true;
    }
  }
  function dispose() {
    if (eliminado) return; eliminado = true;
    grupo.removeFromParent();
    for (const g of geometrias) g.dispose();
    for (const m of materiales) m.dispose();
    for (const t of texturas) t.dispose();
    if (sol.shadow) sol.shadow.dispose();
    grupo.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    if (escena.fog === fog) escena.fog = fogAnterior;
    geometrias.clear(); materiales.clear(); texturas.clear(); grupo.clear();
  }
  actualizar(0, 0, { noche: 0, polvo: 0 });
  return { alturaCont, aplicarNiebla, actualizar, dispose, eclipse: () => eliminado ? 0 : clamp(eclipseActual) };
}
