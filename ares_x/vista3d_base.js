// ARES-X · bases habitables y refugios (Three.js r170), archivo plano sin módulos.
function crearBase(THREE, opciones = {}) {
  const principal = opciones.principal !== false;
  const color = opciones.color ?? (principal ? 0xd59b54 : 0x62c9d2);
  const root = new THREE.Group();
  root.name = principal ? 'Base de operaciones ARES-X' : 'Refugio ARES-X';
  const mat = (c, metalness = 0.25, roughness = 0.48, extra = {}) => new THREE.MeshStandardMaterial({ color: c, metalness, roughness, ...extra });
  const metal = mat(0x59666b, 0.78, 0.3), lightMetal = mat(0xc6c8bd, 0.55, 0.35), dark = mat(0x202b30, 0.35, 0.55);
  const trim = mat(color, 0.62, 0.3), panel = mat(0x173b5b, 0.62, 0.28, { emissive: 0x071c32, emissiveIntensity: 0.5 });
  const glass = mat(0x56c9e9, 0.25, 0.18, { emissive: 0x1c91bd, emissiveIntensity: 0.45, transparent: true, opacity: 0.78 });
  const windowMat = mat(0xffc96b, 0.12, 0.22, { emissive: 0xff9b37, emissiveIntensity: 0.75 });
  const green = mat(0x4cff8b, 0.1, 0.2, { emissive: 0x10df63, emissiveIntensity: 0.1 });
  const red = mat(0xff5144, 0.08, 0.2, { emissive: 0xe51c10, emissiveIntensity: 1.4 });
  const meshes = [], turners = [], nightWindows = [], beaconMats = [], chargeMats = [], particles = [];
  const mesh = (geo, material, parent = root, name = '') => { const o = new THREE.Mesh(geo, material); if (name) o.name = name; o.castShadow = true; o.receiveShadow = true; parent.add(o); meshes.push(o); return o; };
  const box = (parent, size, pos, material, name) => { const o = mesh(new THREE.BoxGeometry(...size), material, parent, name); o.position.set(...pos); return o; };
  const sphere = (parent, radius, pos, scale, material, seg = 20) => { const o = mesh(new THREE.SphereGeometry(radius, seg, 14), material, parent); o.position.set(...pos); o.scale.set(...scale); return o; };
  const cylinder = (parent, r1, r2, h, pos, material, radial = 24) => { const o = mesh(new THREE.CylinderGeometry(r1, r2, h, radial), material, parent); o.position.set(...pos); return o; };
  const link = (parent, a, b, radius, material, radial = 9) => { const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va); const o = cylinder(parent, radius * .85, radius, d.length(), va.clone().add(vb).multiplyScalar(.5).toArray(), material, radial); o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), d.normalize()); return o; };
  const torus = (parent, radius, tube, pos, material, rotation = [Math.PI / 2, 0, 0], segments = 48) => { const o = mesh(new THREE.TorusGeometry(radius, tube, 8, segments), material, parent); o.position.set(...pos); o.rotation.set(...rotation); return o; };

  // Base elevada, anillo perimetral y plataforma iluminada (huella total inferior a 1.8 m).
  cylinder(root, .77, .77, .12, [0,.08,0], dark, 48);
  torus(root, .69, .018, [0,.15,0], trim);
  const ring = [];
  for (let i=0;i<20;i++) { const a=i*Math.PI*2/20, lamp=mesh(new THREE.SphereGeometry(.024,10,8), green); lamp.position.set(Math.cos(a)*.69,.162,Math.sin(a)*.69); ring.push(lamp); }
  for (let i=0;i<12;i++) { const a=i*Math.PI*2/12; const l=mesh(new THREE.SphereGeometry(.016,8,6), mat(0xe9f4ff,.05,.25,{emissive:0x72bfff,emissiveIntensity:.8})); l.position.set(Math.cos(a)*.59,.164,Math.sin(a)*.59); }

  if (principal) {
    // Cápsula horizontal central con ventanas cálidas y nervaduras de presión.
    const habitat = new THREE.Group(); root.add(habitat); habitat.position.set(0,.34,-.06); habitat.rotation.z=Math.PI/2;
    const hull=mesh(new THREE.CylinderGeometry(.235,.235,.74,32,1,false), lightMetal, habitat, 'Módulo hábitat'); hull.rotation.z=Math.PI/2;
    // Tapa elipsoidal de los extremos, los ejes del cilindro se orientan a lo largo de X.
    for (const x of [-.37,.37]) sphere(habitat,.21,[x,0,0],[.55,1,1],trim,24);
    for (const x of [-.24,-.08,.08,.24]) { const band=torus(habitat,.237,.012,[x,0,0],metal,[0,Math.PI/2,0],32); }
    for (const x of [-.23,-.08,.08,.23]) { const w=mesh(new THREE.BoxGeometry(.09,.11,.014),windowMat,habitat); w.position.set(x,.08,.225); nightWindows.push(w.material); }
    box(root,[.63,.09,.46],[0,.28,-.06],dark,'Cuna del hábitat');
    // Torre técnica, plato de comunicaciones sobre eje motorizado y baliza telescópica.
    box(root,[.17,.31,.16],[-.47,.31,-.34],metal,'Torre de comunicaciones');
    const dishPivot=new THREE.Group(); root.add(dishPivot); dishPivot.position.set(-.47,.49,-.34); turners.push({obj:dishPivot,speed:.18});
    cylinder(dishPivot,.065,.095,.025,[0,.03,0],trim,20);
    const bowl=mesh(new THREE.SphereGeometry(.115,24,16,0,Math.PI*2,0,Math.PI*.48),lightMetal,dishPivot); bowl.position.set(0,.13,0); bowl.rotation.x=Math.PI;
    torus(dishPivot,.109,.006,[0,.132,0],trim,[0,0,0],32); link(dishPivot,[0,.12,0],[0,.18,.04],.006,metal);
    const mast=new THREE.Group(); root.add(mast); mast.position.set(.47,.2,-.34);
    link(mast,[0,0,0],[0,.48,0],.009,lightMetal); sphere(mast,.027,[0,.49,0],[1,1,1],red,12); beaconMats.push(red); turners.push({obj:mast,speed:-.12});
    // Tres alas solares inclinadas, con celdas y bisagras.
    for (const [x,z,rot] of [[-.48,.28,-.22],[0,.48,.18],[.48,.28,.22]]) {
      const wing=new THREE.Group(); root.add(wing); wing.position.set(x,.35,z); wing.rotation.z=rot;
      box(wing,[.31,.018,.24],[0,0,0],metal,'Bastidor solar'); box(wing,[.285,.012,.215],[0,.013,0],panel,'Panel solar');
      for(let i=-2;i<=2;i++) box(wing,[.004,.003,.21],[i*.055,.022,0],lightMetal);
      box(wing,[.28,.003,.004],[0,.022,-.052],lightMetal); box(wing,[.28,.003,.004],[0,.022,.052],lightMetal);
      link(root,[x,.23,z],[x,.35,z],.012,trim);
    }
    // Tanque presurizado y tubería con dos codos visibles.
    cylinder(root,.105,.105,.22,[.48,.30,.36],lightMetal,20).rotation.z=Math.PI/2;
    sphere(root,.104,[.36,.30,.36],[.35,1,1],trim,16); sphere(root,.104,[.60,.30,.36],[.35,1,1],trim,16);
    link(root,[.36,.18,.36],[.36,.22,.52],.012,trim); link(root,[.36,.22,.52],[.13,.22,.52],.012,trim); link(root,[.13,.22,.52],[.13,.29,.24],.012,trim);
    // Letrero generado en canvas, con texto de misión genérico.
    const canvas=document.createElement('canvas'); canvas.width=512; canvas.height=128; const ctx=canvas.getContext('2d');
    ctx.fillStyle='#101b20'; ctx.fillRect(0,0,512,128); ctx.strokeStyle='#e0a64f'; ctx.lineWidth=8; ctx.strokeRect(6,6,500,116);
    ctx.fillStyle='#f4d7a0'; ctx.font='bold 64px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText('ARES-X',256,65);
    const texture=new THREE.CanvasTexture(canvas); texture.colorSpace=THREE.SRGBColorSpace;
    const signMat=new THREE.MeshStandardMaterial({map:texture,metalness:.12,roughness:.5,emissive:0x38220b,emissiveMap:texture,emissiveIntensity:.35,side:THREE.DoubleSide});
    const sign=mesh(new THREE.PlaneGeometry(.43,.108),signMat); sign.position.set(0,.48,.27); sign.rotation.x=-.12;
    // Patas y pequeñas balizas del módulo.
    for(const x of [-.31,.31]) for(const z of [-.19,.19]) link(root,[x,.13,z],[x,.29,z],.018,metal);
  } else {
    // Refugio secundario: cúpula transparente, banco de carga y brazo conector.
    cylinder(root,.53,.53,.08,[0,.17,0],lightMetal,40); torus(root,.47,.018,[0,.22,0],trim);
    const dome=mesh(new THREE.SphereGeometry(.43,32,20,0,Math.PI*2,0,Math.PI/2),glass); dome.position.set(0,.22,0); dome.material.side=THREE.DoubleSide;
    torus(root,.43,.012,[0,.22,0],metal);
    for(let i=0;i<8;i++){const a=i*Math.PI/4; link(root,[Math.cos(a)*.42,.23,Math.sin(a)*.42],[0,.61,0],.006,lightMetal,6);}
    // Banco lateral y brazos articulados.
    box(root,[.28,.17,.2],[.48,.31,0],dark,'Estación de carga'); box(root,[.23,.08,.17],[.48,.43,0],trim);
    const arm=new THREE.Group(); root.add(arm); arm.position.set(.43,.5,.02);
    link(arm,[0,0,0],[-.12,-.12,.12],.018,lightMetal); sphere(arm,.025,[-.12,-.12,.12],[1,1,1],trim,12);
    link(arm,[-.12,-.12,.12],[-.2,-.29,.18],.014,metal); link(arm,[-.2,-.29,.18],[-.13,-.34,.2],.012,trim);
    const plug=sphere(root,.035,[-.13,.16,.2],[1,.7,1],green,12); chargeMats.push(plug.material);
    // Dos paneles fotovoltaicos compactos.
    for(const side of [-1,1]) { const wing=new THREE.Group(); root.add(wing); wing.position.set(side*.55,.34,-.1); wing.rotation.z=side*.2; box(wing,[.28,.02,.23],[0,0,0],metal); box(wing,[.26,.012,.21],[0,.015,0],panel);
      for(let i=-1;i<=1;i++) box(wing,[.004,.003,.2],[i*.07,.024,0],lightMetal); }
  }
  // Conector visual compartido: línea de energía y motas que recorren el cable al recargar.
  const start=principal?new THREE.Vector3(.5,.28,.36):new THREE.Vector3(-.13,.18,.2), end=new THREE.Vector3(0,.2,0);
  const cableGeo=new THREE.BufferGeometry().setFromPoints([start,end]);
  const cableMat=new THREE.LineBasicMaterial({color:0x3cff85,transparent:true,opacity:0,linewidth:2});
  const cable=new THREE.Line(cableGeo,cableMat); root.add(cable);
  const energyMat=new THREE.MeshBasicMaterial({color:0x47ff91,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
  for(let i=0;i<9;i++){const p=mesh(new THREE.SphereGeometry(.012,8,6),energyMat); p.visible=false; particles.push(p);}
  const nightMats=[...new Set(nightWindows)];
  root.userData.animar=function(dt,t,ctx={}) {
    dt=Math.max(0,Math.min(.1,Number(dt)||0)); const near=!!ctx.roverCerca, charging=!!ctx.recargando, night=Math.max(0,Math.min(1,Number(ctx.noche)||0));
    for(const a of turners) a.obj.rotation.y += dt*a.speed;
    for(let i=0;i<ring.length;i++) { const pulse=.5+.5*Math.sin(t*3.4+i*.13); ring[i].material=near?green:(i%2?windowMat:trim); ring[i].material.emissiveIntensity=near?.5+1.4*pulse:.25; ring[i].scale.setScalar(near?.78+.42*pulse:1); }
    red.emissiveIntensity=.55+1.3*(.5+.5*Math.sin(t*4.6));
    for(const m of nightMats) m.emissiveIntensity=.55+night*2.3;
    cableMat.opacity=charging?.34+.22*(.5+.5*Math.sin(t*9)):0; energyMat.opacity=charging?.65:0;
    for(let i=0;i<particles.length;i++){const f=(t*.48+i/particles.length)%1; particles[i].position.copy(start).lerp(end,f); particles[i].visible=charging; particles[i].scale.setScalar(.55+.65*(.5+.5*Math.sin(t*8+i)));}
    for(const m of chargeMats) m.emissiveIntensity=charging?1.2+.8*Math.sin(t*7):.1;
  };
  root.userData.huella=1.54;
  return root;
}
