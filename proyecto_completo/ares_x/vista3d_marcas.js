function __modMarcas(THREE) {
  function crearMarcas(THREE, escena) {
    const max = 120;
    const material = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    const materiales = { hole: material(0x201b18), dust: material(0xb9a28a), stone: material(0x766a5c), mound: material(0x9c8469) };
    const geometries = {
      hole: new THREE.CylinderGeometry(0.055, 0.048, 0.008, 18), dust: new THREE.TorusGeometry(0.075, 0.009, 5, 20),
      stone: new THREE.DodecahedronGeometry(0.012, 0), mound: new THREE.DodecahedronGeometry(0.055, 1),
    };
    const names = Object.keys(geometries), meshes = {};
    for (const name of names) {
      const im = new THREE.InstancedMesh(geometries[name], materiales[name], max * (name === "stone" ? 3 : 1));
      im.name = `Marcas ${name}`; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); escena.add(im); meshes[name] = im;
    }
    const dummy = new THREE.Object3D(), marcas = [];
    let serial = 0;
    function agregar(x, z, y = 0, tipo = "taladro") {
      if (tipo !== "taladro" && tipo !== "muestra") throw new TypeError("tipo debe ser 'taladro' o 'muestra'");
      if (marcas.length === max) marcas.shift();
      const mark = { x, z, y, tipo, elapsed: 0, id: serial++ };
      marcas.push(mark); refrescar(); return mark.id;
    }
    function refrescar() {
      for (const name of names) meshes[name].count = 0;
      marcas.forEach(m => {
        const pop = Math.min(1, m.elapsed / 0.28), posY = m.y + 0.004;
        const put = (name, x, y, z, scale, rot = 0) => {
          const im = meshes[name], i = im.count++;
          dummy.position.set(x, y, z); dummy.rotation.set(0, rot, 0); dummy.scale.setScalar(scale * Math.max(0.001, pop)); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
        };
        if (m.tipo === "taladro") {
          put("hole", m.x, posY, m.z, 1);
          const ring = meshes.dust, ri = ring.count++;
          dummy.position.set(m.x, m.y + 0.009, m.z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(Math.max(0.001, pop)); dummy.updateMatrix(); ring.setMatrixAt(ri, dummy.matrix);
          const pebbleCount = 2 + (m.id % 2);
          for (let i = 0; i < pebbleCount; i++) { const a = i * Math.PI * 2 / pebbleCount + m.id; put("stone", m.x + Math.cos(a) * 0.092, m.y + 0.009, m.z + Math.sin(a) * 0.092, 0.7 + (i % 2) * 0.35, a); }
        } else put("mound", m.x, posY + 0.027, m.z, 1);
      });
      for (const name of names) meshes[name].instanceMatrix.needsUpdate = true;
    }
    function actualizar(dt) { for (const m of marcas) m.elapsed += Math.max(0, dt); refrescar(); }
    function limpiar() { marcas.length = 0; refrescar(); }
    function dispose() {
      for (const name of names) { escena.remove(meshes[name]); meshes[name].dispose(); geometries[name].dispose(); materiales[name].dispose(); }
      marcas.length = 0;
    }
    return { agregar, actualizar, limpiar, dispose };
  }
  return { crearMarcas };
}
