// Aceptación R3: objetos reales, píxeles renderizados y clima sin reloj de pared.
function pruebaR3(THREE, renderer, escena, camara, mundo, entorno, ctx, rover) {
  const checks = {}, detalles = {}, sonda = mundo.modo === 'sonda';
  const superficie = escena.getObjectByName(sonda ? 'ARES mar de nubes' : 'ARES superficie');
  const capas = escena.getObjectsByProperty('name', 'ARES capa de nubes');
  const gl = renderer.getContext(), ancho = renderer.domElement.width, alto = renderer.domElement.height;
  const leer = () => { renderer.render(escena, camara); const a = new Uint8Array(ancho * alto * 4); gl.readPixels(0, 0, ancho, alto, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const diferencia = (a, b) => { let pixeles = 0, suma = 0; for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2])); if (d > 3) pixeles++; suma += d; } return {pixeles, media:suma/(ancho*alto)}; };
  const clima = { ...ctx, noche:0, polvo:0, tormenta:false, viento:0.7 };
  entorno.actualizar(.016, 12, clima);
  const imagen = leer();
  if (sonda) {
    const total = capas.reduce((a, o) => a + (o.geometry.instanceCount || o.geometry.attributes.position.count), 0);
    detalles.nubes = {capas:capas.length, total};
    checks.cumulosInstanciados = capas.length >= 3 && capas.every(o => o.geometry.isInstancedBufferGeometry && o.material.isShaderMaterial);
    checks.presupuestoNubes = total > 600 && total < 6000;
    checks.capaNoSolida = superficie.material.transparent === true && superficie.material.depthWrite === false;
    capas.forEach(o => o.visible = false); detalles.nubes.pixeles = diferencia(imagen, leer()); capas.forEach(o => o.visible = true);
    checks.volumenRenderizado = detalles.nubes.pixeles.pixeles > 5000;
    const v = escena.getObjectsByProperty('name', 'ARES vórtice');
    checks.vortices = v.length > 0 && v.every(o => o.material.fragmentShader.includes('tiempo'));
    const x = rover.position.x, z = rover.position.z;
    checks.sondaSobreCapa = Math.abs(rover.position.y-entorno.alturaCont(x,z)-1) < 1e-5;
    const g = capas[0]?.geometry;
    if (g?.getAttribute('axCentro')) {
      let exceso = -Infinity;
      for (const nube of capas) {
        const centros = nube.geometry.getAttribute('axCentro'), tamanos = nube.geometry.getAttribute('axTam');
        for (let i=0;i<centros.count;i++) exceso = Math.max(exceso, centros.getY(i) + tamanos.getY(i)*.5-entorno.alturaCont(centros.getX(i),centros.getZ(i)));
      }
      detalles.nubes.excesoSobreAltura = exceso;
      checks.cimaConsultable = exceso <= 1e-5;
      // Render aislado de UN copo: comprueba la imagen RGBA, no una bandera del material.
      const nube = capas[2], geo = nube.geometry, mat = nube.material, cuenta = geo.instanceCount;
      const tiempo = mat.uniforms.tiempo.value, centro = geo.attributes.axCentro, tam = geo.attributes.axTam;
      const aislada = new THREE.Scene(), cam = new THREE.OrthographicCamera(-tam.getX(0)*.55,tam.getX(0)*.55,tam.getY(0)*.55,-tam.getY(0)*.55,.1,20);
      cam.position.set(centro.getX(0),centro.getY(0),centro.getZ(0)+5); cam.lookAt(centro.getX(0),centro.getY(0),centro.getZ(0));
      const target = new THREE.WebGLRenderTarget(128,128), anterior = renderer.getRenderTarget(), clear = renderer.getClearColor(new THREE.Color()), alfaClear = renderer.getClearAlpha();
      const pixels = new Uint8Array(128*128*4); geo.instanceCount=1; mat.uniforms.tiempo.value=0;
      aislada.add(new THREE.Mesh(geo,mat)); renderer.setRenderTarget(target); renderer.setClearColor(0,0); renderer.render(aislada,cam); renderer.readRenderTargetPixels(target,0,0,128,128,pixels);
      renderer.setRenderTarget(anterior); renderer.setClearColor(clear,alfaClear); geo.instanceCount=cuenta; mat.uniforms.tiempo.value=tiempo; target.dispose(); aislada.clear();
      let suaves=0, cubiertos=0, marco=0;
      for(let y=0;y<128;y++)for(let x=0;x<128;x++) {const a=pixels[(y*128+x)*4+3];if(a>0)cubiertos++;if(a>5&&a<200)suaves++;if((x<4||x>123||y<4||y>123)&&a>0)marco++;}
      detalles.nubes.alpha={suaves,cubiertos,marco,centro:pixels[(64*128+64)*4+3]};
      checks.sinCuadrados = marco===0 && cubiertos>2000 && suaves>300 && detalles.nubes.alpha.centro>180;
      // Bandas y vórtices cambian en el framebuffer con cámara y clima inmóviles.
      entorno.actualizar(.016,32,clima); detalles.nubes.animacion=diferencia(imagen,leer());
      checks.bandasAnimadas = detalles.nubes.animacion.pixeles>5000;
      entorno.actualizar(.016,12,clima);
    } else checks.cimaConsultable = false;
  } else {
    const u = superficie.userData.axSombras;
    detalles.sombras = {intensidad:u?.intensidad.value ?? 0};
    if (mundo.planeta === 'Europa') checks.sinSombrasEnVacio = !u || u.intensidad.value === 0;
    else {
      checks.sombrasAtmosfericas = (u?.intensidad.value || 0) > .05;
      if (u) {
        const valor = u.intensidad.value; u.intensidad.value = 0;
        detalles.sombras.pixeles = diferencia(imagen, leer()); u.intensidad.value = valor;
        checks.sombrasRenderizadas = detalles.sombras.pixeles.pixeles > 2000;
        const desplazamiento = u.desplazamiento.value.clone(); u.desplazamiento.value.add(new THREE.Vector2(5, 3));
        detalles.sombras.movimiento = diferencia(imagen, leer()); u.desplazamiento.value.copy(desplazamiento);
        checks.sombrasMoviles = detalles.sombras.movimiento.pixeles > 2000;
      } else checks.sombrasRenderizadas = checks.sombrasMoviles = false;
      const polvo = escena.getObjectByName('ARES polvo'), velo = escena.getObjectByName('ARES velo de polvo'), diablo = escena.getObjectByName('ARES dust devil');
      checks.polvoYVelos = !!polvo && !!velo;
      if (polvo) {
        const p = polvo.geometry.attributes.position; let maxAltura = 0;
        for (let i=0;i<p.count;i++) maxAltura = Math.max(maxAltura,p.getY(i)-entorno.alturaCont(p.getX(i),p.getZ(i)));
        detalles.polvo = {maxAltura}; checks.polvoRasante = maxAltura < .65;
        entorno.actualizar(.016,12,{...clima,viento:0}); const calma = polvo.material.opacity;
        entorno.actualizar(.016,12,{...clima,viento:1,tormenta:true}); const rafaga = polvo.material.opacity;
        detalles.polvo.opacidad = {calma,rafaga}; checks.respondeViento = rafaga > calma * 2;
      }
      checks.remolinoMarte = !!diablo;
      if (diablo) {
        entorno.actualizar(.016,12,clima); const a = diablo.geometry.attributes.position.array.slice(), alfa = diablo.material.opacity;
        entorno.actualizar(.016,14,clima); const b = diablo.geometry.attributes.position.array;
        checks.remolinoCruza = a.some((v,i) => Math.abs(v-b[i]) > .1);
        entorno.actualizar(.016,40,clima); checks.remolinoOcasional = alfa > 0 && diablo.material.opacity === 0;
      }
    }
  }
  entorno.actualizar(.016,12,ctx); renderer.render(escena,camara);
  detalles.render = {...renderer.info.render};
  detalles.gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || gl.RENDERER);
  return {checks, detalles, ok:Object.values(checks).every(Boolean)};
}
