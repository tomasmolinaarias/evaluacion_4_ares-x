// Aceptación independiente: geometría, contacto por vértice, clases, robot y recursos.
function pruebaFormaciones(THREE, crear, mundo, alturaCont) {
  const exigir = (ok, mensaje) => { if (!ok) throw Error(mundo.planeta + ': ' + mensaje); };
  const escena = new THREE.Scene(), ajeno = new THREE.Group(); escena.add(ajeno);
  const copia = JSON.stringify(mundo), api = crear(THREE, escena, mundo, alturaCont);
  exigir(typeof api.actualizar === 'function' && typeof api.dispose === 'function', 'API incompleta');
  if (mundo.modo === 'sonda') {
    api.actualizar(.016, 4, {}); api.dispose(); api.dispose();
    exigir(escena.children.length === 1, 'La sonda tiene suelo decorativo');
    return { sonda: true, instancias: 0 };
  }
  const grupo = escena.getObjectByName('ARES-X formaciones'); exigir(grupo, 'Sin formaciones');
  const protegidas = new Set([mundo.base, ...(mundo.refugios || [])].filter(Boolean).map(p => p.join(',')));
  let instancias = 0, vertices = 0, contactos = 0, maxError = 0, maxAltura = 0;
  const geometrias = new Set(), materiales = new Set(), texturas = new Set(), meshes = [];
  const matriz = new THREE.Matrix4(), punto = new THREE.Vector3();
  const tipos = [];
  grupo.traverse(o => {
    if (!o.isMesh) return;
    exigir(o.isInstancedMesh, 'Detalle repetido no instanciado'); meshes.push(o); tipos.push(o.userData.tipo);
    geometrias.add(o.geometry);
    for (const m of [o.material, o.customDepthMaterial, o.customDistanceMaterial].filter(Boolean)) materiales.add(m);
    exigir(o.material.isMeshStandardMaterial && o.material.metalness <= .3, 'PBR fuera de contrato');
    exigir(!o.castShadow || o.userData.grande, 'Sombra en un detalle pequeño');
    const datos = o.userData.formaciones; exigir(datos?.alturas?.isDataTexture, 'Sin contacto verificable');
    texturas.add(datos.alturas); const pos = o.geometry.attributes.position;
    exigir(datos.elementos.length === o.count, 'Conteo de elementos incorrecto');
    instancias += o.count;
    for (let i = 0; i < o.count; i++) {
      const e = datos.elementos[i]; o.getMatrixAt(i, matriz);
      exigir(!protegidas.has(e.r + ',' + e.c), 'Adorno sobre base/refugio');
      exigir(e.clase === mundo.clases[e.r * mundo.n + e.c], 'Clase de celda incorrecta');
      if (/cresta doble|grieta rojiza/.test(o.userData.tipo)) exigir(e.clase >= 3, 'Crestas/grietas fuera de obstáculos');
      if (/lava enfriada|surtidor|mancha de géiser/.test(o.userData.tipo)) exigir(e.clase === 3, 'Peligro fuera de clase 3');
      for (let j = 0; j < pos.count; j++) {
        punto.fromBufferAttribute(pos, j).applyMatrix4(matriz);
        exigir(Math.floor(punto.x + mundo.n / 2 + 1e-7) === e.c && Math.floor(punto.z + mundo.n / 2 + 1e-7) === e.r, 'Geometría invade otra celda');
        const h = datos.alturas.image.data[i * pos.count + j], suelo = alturaCont(punto.x, punto.z);
        maxError = Math.max(maxError, Math.abs(h - suelo)); maxAltura = Math.max(maxAltura, punto.y);
        exigir(punto.y >= -1e-6 && (e.clase === 3 || punto.y <= .600001), 'Hundimiento o altura excesiva');
        if (Math.abs(punto.y) < 1e-6) contactos++;
        vertices++;
      }
    }
  });
  exigir(instancias > 0 && instancias <= 3000, 'Presupuesto de instancias');
  exigir(maxError < 2e-5 && contactos > 0, 'AlturaCont no coincide con la base de la geometría');
  const canon = s => { const a = []; s.traverse(o => { if (o.isInstancedMesh) a.push(o.name, Array.from(o.instanceMatrix.array), Array.from(o.userData.formaciones.alturas.image.data)); }); return JSON.stringify(a); };
  const antes = canon(grupo), otra = new THREE.Scene(), segunda = crear(THREE, otra, mundo, alturaCont);
  exigir(antes === canon(otra), 'Distribución no determinista'); segunda.dispose();
  const celda = meshes[0].userData.formaciones.elementos[0];
  const rover = new THREE.Vector3(celda.c + .5 - mundo.n / 2, 100, celda.r + .5 - mundo.n / 2);
  api.actualizar(.016, 10, {rover, noche: 1, tormenta: true, viento: .7});
  let ocultas = 0;
  for (const o of meshes) o.userData.formaciones.elementos.forEach((e, i) => {
    o.getMatrixAt(i, matriz); const oculto = matriz.elements[0] === 0 && matriz.elements[5] === 0 && matriz.elements[10] === 0;
    const misma = e.r === celda.r && e.c === celda.c;
    exigir(oculto === misma, 'Ocultación incorrecta de la celda del robot'); if (oculto) ocultas++;
  });
  exigir(ocultas > 0, 'No oculta el robot');
  api.actualizar(.016, 11, {rover: new THREE.Vector3(1e5, 0, 1e5), noche: 0, viento: 0});
  exigir(canon(grupo) === antes, 'No restaura los adornos al salir el robot');
  const esperados = { geometrias: geometrias.size, materiales: materiales.size, texturas: texturas.size, instancias: meshes.length };
  const liberados = { geometrias: 0, materiales: 0, texturas: 0, instancias: 0 };
  for (const [clave, recursos] of Object.entries({geometrias, materiales, texturas, instancias: meshes}))
    for (const recurso of recursos) recurso.addEventListener('dispose', () => liberados[clave]++);
  api.dispose(); api.dispose(); api.actualizar(.016, 22, {rover});
  exigir(JSON.stringify(liberados) === JSON.stringify(esperados), 'Dispose incompleto o repetido');
  exigir(escena.children.length === 1 && escena.children[0] === ajeno, 'Dispose afecta recursos ajenos');
  exigir(copia === JSON.stringify(mundo), 'Mutación de la simulación');
  return { instancias, vertices, contactos, maxError, maxAltura, tipos, ocultas, liberados };
}
