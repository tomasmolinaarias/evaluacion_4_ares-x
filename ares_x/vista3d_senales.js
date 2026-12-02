// ARES-X · señales de exploración y enlace para Three.js r170.
function __modSenales(THREE) {
  function crearSenales(THREE, escena, { n, alturaCont } = {}) {
    const altura = typeof alturaCont === 'function' ? alturaCont : () => 0;
    const activos = [];
    let reloj = 0, apagado = false, apagadoDesde = 0, vivo = true;
    const radioMax = Math.max(1, Number(n) || 1);
    const materialOnda = new THREE.MeshBasicMaterial({ color: 0x56f5ff, transparent: true,
      opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const onda = new THREE.Mesh(new THREE.TorusGeometry(1, 0.009, 6, 96), materialOnda);
    onda.rotation.x = Math.PI / 2; onda.visible = false; onda.frustumCulled = false; escena.add(onda);

    const maxCeldas = 60;
    const destelloGeo = new THREE.PlaneGeometry(0.88, 0.88);
    const alfas = new Float32Array(maxCeldas);
    destelloGeo.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(alfas, 1));
    const destelloMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: `attribute float aAlpha; varying vec2 vUv; varying float vAlpha; void main(){vUv=uv;vAlpha=aAlpha;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec2 vUv; varying float vAlpha; void main(){vec2 e=min(vUv,1.0-vUv);float edge=1.0-smoothstep(0.015,0.075,min(e.x,e.y));float fill=0.12*(1.0-smoothstep(0.0,0.5,min(e.x,e.y)));gl_FragColor=vec4(0.20,0.91,1.0,(edge+fill)*vAlpha);}` });
    const destellos = new THREE.InstancedMesh(destelloGeo, destelloMat, maxCeldas);
    destellos.count = 0; destellos.instanceMatrix.setUsage(THREE.DynamicDrawUsage); destellos.frustumCulled = false;
    escena.add(destellos);
    const dummy = new THREE.Object3D();
    const hazGeo = new THREE.BufferGeometry();
    hazGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const hazMat = new THREE.LineBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const haz = new THREE.Line(hazGeo, hazMat); haz.visible = false; haz.frustumCulled = false; escena.add(haz);
    const pulsoGeo = new THREE.SphereGeometry(0.055, 8, 6);
    const pulsoMat = new THREE.MeshBasicMaterial({ color: 0xa9ffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const pulsos = new THREE.InstancedMesh(pulsoGeo, pulsoMat, 5); pulsos.visible = false; escena.add(pulsos);
    const chispaGeo = new THREE.BufferGeometry();
    chispaGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(36), 3));
    const chispaMat = new THREE.LineBasicMaterial({ color: 0xff382f, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const chispas = new THREE.LineSegments(chispaGeo, chispaMat); chispas.visible = false; chispas.frustumCulled = false; escena.add(chispas);
    const icono = new THREE.Group();
    const iconMat = new THREE.LineBasicMaterial({ color: 0xff514c, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    function lineaIcono(points) { const g = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(p[0], p[1], 0))); const l = new THREE.Line(g, iconMat); icono.add(l); }
    const circ = new THREE.EllipseCurve(0, 0, 0.19, 0.19, 0, Math.PI * 2, false, 0);
    const cp = circ.getPoints(32).map(p => new THREE.Vector3(p.x, p.y, 0));
    icono.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(cp), iconMat));
    lineaIcono([[-0.14,-0.04],[-0.08,-0.10],[0,-0.13],[0.08,-0.10],[0.14,-0.04]]);
    lineaIcono([[-0.13,0.03],[-0.075,0.005],[-0.02,0.02]]);
    lineaIcono([[0.13,0.03],[0.075,0.005],[0.02,0.02]]);
    lineaIcono([[-0.15,0.15],[0.15,-0.15]]);
    icono.visible = false; icono.renderOrder = 8; escena.add(icono);
    let escaneo = null, enlace = null, ancla = { x: 0, y: 0, z: 0 };

    function revelar(celdas, origen) {
      if (!vivo) return;
      const o = origen || { x: 0, y: 0, z: 0 }, ox = Number(o.x) || 0, oz = Number(o.z) || 0;
      ancla = { x: ox, y: Number(o.y) || 0, z: oz };
      const validas = Array.isArray(celdas) ? celdas.slice(0, maxCeldas).filter(c => Array.isArray(c) && c.length >= 2 && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1]))) : [];
      const eventos = validas.map(([r, c]) => {
        const x = Number(c) + 0.5 - radioMax / 2, z = Number(r) + 0.5 - radioMax / 2;
        return { x, z, y: Number(altura(x, z)) || 0, inicio: reloj + Math.hypot(x - ox, z - oz) / 7.5 };
      });
      escaneo = { x: ox, z: oz, y: Number(o.y) || 0, inicio: reloj, fin: reloj + Math.max(0.8, ...eventos.map(e => e.inicio - reloj + 0.82)) };
      destellos.count = eventos.length;
      eventos.forEach((e, i) => { e.fin = e.inicio + 0.82; dummy.position.set(e.x, e.y + 0.045, e.z); dummy.rotation.set(-Math.PI / 2, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); destellos.setMatrixAt(i, dummy.matrix); });
      destellos.instanceMatrix.needsUpdate = true; activos.splice(0, activos.length, ...eventos);
    }
    function comunicar(origen, alto) {
      if (!vivo) return;
      const o = origen || { x: 0, y: 0, z: 0 };
      ancla = { x: Number(o.x) || 0, y: Number(o.y) || 0, z: Number(o.z) || 0 };
      enlace = { x: ancla.x, y: ancla.y, z: ancla.z,
        alto: Math.max(0.5, Number(alto) || 3), inicio: reloj, fin: reloj + 1.2 };
      haz.visible = true; pulsos.visible = true;
    }
    function apagon(activo) { apagado = Boolean(activo); if (apagado) apagadoDesde = reloj; hazMat.color.set(apagado ? 0xff4038 : 0x7df9ff); hazMat.opacity = apagado ? 0.72 : 0.82; pulsoMat.color.set(apagado ? 0xff8475 : 0xa9ffff); chispas.visible = apagado; if (!apagado) icono.visible = false; }
    function actualizar(dt, t) {
      if (!vivo) return;
      const paso = Math.max(0, Math.min(0.1, Number(dt) || 0)); reloj += paso;
      const tiempo = Number.isFinite(Number(t)) ? Number(t) : reloj;
      if (escaneo) {
        const age = reloj - escaneo.inicio, radio = Math.max(0.04, age * 7.5);
        onda.position.set(escaneo.x, (Number(altura(escaneo.x, escaneo.z)) || escaneo.y) + 0.075, escaneo.z);
        onda.scale.setScalar(radio); materialOnda.opacity = Math.max(0, 0.86 * (1 - age / Math.max(0.8, escaneo.fin - escaneo.inicio)));
        onda.visible = reloj <= escaneo.fin;
        let quedan = 0;
        activos.forEach((e, i) => { const a = reloj - e.inicio; const alpha = a < 0 ? 0 : Math.max(0, 1 - a / 0.82); alfas[i] = alpha; if (alpha > 0) quedan++; });
        destellosGeoNeedsUpdate();
        if (!quedan && reloj > escaneo.fin) { escaneo = null; onda.visible = false; destellos.count = 0; }
      }
      if (enlace) {
        const age = reloj - enlace.inicio;
        const intermitente = !apagado || (Math.sin(age * 48) > -0.08);
        const p = hazGeo.attributes.position;
        p.setXYZ(0, enlace.x, enlace.y + 0.55, enlace.z); p.setXYZ(1, enlace.x, enlace.y + enlace.alto, enlace.z); p.needsUpdate = true;
        haz.visible = reloj <= enlace.fin && intermitente;
        pulsos.visible = reloj <= enlace.fin && intermitente;
        hazMat.opacity = apagado ? 0.7 * (0.45 + 0.55 * Math.sin(age * 31) ** 2) : 0.78 + 0.12 * Math.sin(age * 13);
        for (let i = 0; i < 5; i++) { const q = (age * 1.5 + i / 5) % 1; dummy.position.set(enlace.x, enlace.y + 0.55 + q * (enlace.alto - 0.55), enlace.z); dummy.scale.setScalar(apagado ? 0.65 + 0.35 * Math.sin(age * 45 + i) ** 2 : 1); dummy.updateMatrix(); pulsos.setMatrixAt(i, dummy.matrix); }
        pulsos.instanceMatrix.needsUpdate = true;
        if (apagado) {
          const arr = chispaGeo.attributes.position.array;
          for (let i = 0; i < 12; i++) { const y = enlace.y + 0.55 + ((age * 3.8 + i * 0.137) % 1) * (enlace.alto - 0.55), x = enlace.x + Math.sin(age * 37 + i * 8) * 0.11, z = enlace.z + Math.cos(age * 31 + i * 5) * 0.11, k = i * 6; arr[k]=x;arr[k+1]=y;arr[k+2]=z;arr[k+3]=x+Math.sin(age*53+i)*0.09;arr[k+4]=y+(i%2?0.08:-0.08);arr[k+5]=z+Math.cos(age*47+i)*0.09; }
          chispaGeo.attributes.position.needsUpdate = true; chispas.visible = reloj <= enlace.fin && intermitente;
        }
        if (reloj > enlace.fin) { enlace = null; haz.visible = pulsos.visible = chispas.visible = false; }
      }
      if (apagado) {
        const fase = (reloj - apagadoDesde) % 2;
        icono.visible = fase < 0.72;
        if (icono.visible) icono.position.set(ancla.x, ancla.y + 0.45 + Math.sin(tiempo * 3) * 0.04, ancla.z);
      }
    }
    function destellosGeoNeedsUpdate() { destelloGeo.attributes.aAlpha.needsUpdate = true; }
    function dispose() {
      if (!vivo) return; vivo = false;
      escena.remove(onda, destellos, haz, pulsos, chispas, icono);
      onda.geometry.dispose(); materialOnda.dispose(); destelloGeo.dispose(); destelloMat.dispose();
      hazGeo.dispose(); hazMat.dispose(); pulsoGeo.dispose(); pulsoMat.dispose(); chispaGeo.dispose(); chispaMat.dispose();
      for (const child of icono.children) child.geometry.dispose(); iconMat.dispose(); activos.length = 0;
      escaneo = enlace = null;
    }
    return { revelar, comunicar, apagon, actualizar, dispose };
  }
  return { crearSenales };
}
