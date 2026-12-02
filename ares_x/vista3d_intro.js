// ARES-X · selección orbital de cuerpo (Three.js r170). Sin imports ni exports.
function crearIntro({ THREE, OrbitControls, contenedor, catalogo = [], alElegir = () => {}, alSaltar = () => {} }) {
  const root = document.createElement('section');
  root.className = 'ares-intro';
  root.innerHTML = `<style>
    .ares-intro{position:absolute;inset:0;z-index:9000;overflow:hidden;background:#030711;color:#f2f6ff;font:14px/1.45 system-ui,-apple-system,sans-serif;isolation:isolate}
    .ares-intro canvas{display:block;width:100%;height:100%;touch-action:none;outline:none}
    .ares-intro .ai-vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 51% 52%,transparent 35%,#03071166 78%,#030711 120%)}
    .ares-intro .ai-head{position:absolute;z-index:2;left:clamp(18px,4vw,58px);top:clamp(18px,4vh,42px);pointer-events:none;text-shadow:0 2px 16px #000}
    .ares-intro .ai-kicker{color:#74dcff;font-size:10px;letter-spacing:.24em;text-transform:uppercase;font-weight:700}
    .ares-intro h1{font-size:clamp(22px,3vw,38px);letter-spacing:.035em;line-height:1.1;margin:8px 0 6px;font-weight:650}
    .ares-intro .ai-sub{color:#b3c1da;font-size:clamp(12px,1.2vw,15px)}
    .ares-intro .ai-skip{position:absolute;z-index:4;right:clamp(16px,4vw,56px);top:clamp(18px,4vh,42px);border:1px solid #b8d2ec55;border-radius:999px;background:#0a1524c9;color:#edf6ff;padding:11px 17px;cursor:pointer;backdrop-filter:blur(12px);font:600 12px system-ui;transition:.2s}
    .ares-intro .ai-skip:hover{background:#17314b;border-color:#82dfff}
    .ares-intro .ai-help{position:absolute;z-index:2;bottom:clamp(18px,4vh,42px);left:50%;transform:translateX(-50%);color:#aebbd0;background:#08111dc9;border:1px solid #bdd5f022;border-radius:999px;padding:9px 15px;white-space:nowrap;font-size:11px;pointer-events:none;backdrop-filter:blur(10px)}
    .ares-intro .ai-card{position:absolute;z-index:3;display:none;max-width:260px;width:max-content;min-width:180px;padding:12px 14px;border:1px solid #8de1ff66;border-radius:12px;background:#081321e8;box-shadow:0 10px 35px #0009;pointer-events:none;backdrop-filter:blur(12px)}
    .ares-intro .ai-card strong{display:block;font-size:15px;margin-bottom:3px}.ares-intro .ai-card small{display:block;color:#79dfff;text-transform:uppercase;letter-spacing:.12em;font-size:9px;margin-bottom:7px}.ares-intro .ai-card span{display:block;color:#c2cde0;font-size:11px}
    .ares-intro .ai-label{position:absolute;z-index:1;color:#dce8fb;font-size:11px;letter-spacing:.04em;text-shadow:0 1px 5px #000,0 0 10px #000;white-space:nowrap;pointer-events:auto;cursor:pointer;padding:6px 8px;border-radius:8px;transform:translate(-50%,-50%);opacity:.84}.ai-label:hover{opacity:1;background:#68d9ca22}
    .ares-intro .ai-label.moon{font-size:9px;color:#c9d1df}
    @media(max-width:600px){.ares-intro .ai-head{top:18px}.ares-intro .ai-skip{top:auto;right:14px;bottom:62px;padding:10px 13px;font-size:11px}.ares-intro .ai-help{bottom:18px;left:14px;transform:none;max-width:58vw;white-space:normal}.ares-intro .ai-card{max-width:200px}}
  </style><div class="ai-vignette"></div><header class="ai-head"><div class="ai-kicker">ARES-X · exploración planetaria</div><h1>Centro de Control</h1><div class="ai-sub">Elige un cuerpo para explorar</div></header><button class="ai-skip" type="button">Entrar a la misión actual <span aria-hidden="true">→</span></button><div class="ai-card"><strong></strong><small></small><span></span></div><div class="ai-help">Arrastra para explorar · rueda o pellizca para acercarte · toca un mundo para elegir</div>`;
  contenedor.appendChild(root);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.insertBefore(renderer.domElement, root.firstChild);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030711');
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 420);
  camera.position.set(0, 50, 78);   // abarca hasta Plutón
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.06; controls.minDistance = 5; controls.maxDistance = 170;
  controls.maxPolarAngle = Math.PI * 0.49; controls.target.set(0, 0, 0);
  scene.add(new THREE.AmbientLight(0x7181a7, 0.72));
  const sunLight = new THREE.PointLight(0xfff0d8, 55, 0, 1); scene.add(sunLight);
  const bodies = [], labels = [], disposable = [];
  const byName = new Map(catalogo.map(item => [item.nombre, item]));
  const geometryCache = new Map();
  const pickables = [];
  const orbitRoot = new THREE.Group(); scene.add(orbitRoot);
  const moonParent = { Luna: 'Tierra', Ío: 'Júpiter', Europa: 'Júpiter', Ganímedes: 'Júpiter', Calisto: 'Júpiter', Titán: 'Saturno', Encélado: 'Saturno', Tritón: 'Neptuno' };
  const specs = {
    Mercurio:[6.5,.30],Venus:[9,.56],Tierra:[12,.62],Marte:[15,.43],Ceres:[18,.21],Júpiter:[23,1.85],Saturno:[30,1.48],Urano:[37,1.02],Neptuno:[44,.98],Plutón:[51,.34],
    Luna:[1.2,.18],Ío:[2.1,.23],Europa:[2.8,.20],Ganímedes:[3.7,.30],Calisto:[4.6,.27],Titán:[2.5,.28],Encélado:[1.6,.15],Tritón:[2.3,.22]
  };
  const ORDEN_PLANETAS = ['Mercurio','Venus','Tierra','Marte','Ceres','Júpiter','Saturno','Urano','Neptuno','Plutón'];
  const giantNames = new Set(['Júpiter','Saturno','Urano','Neptuno']);
  function random(seed) { const x=Math.sin(seed*127.1+311.7)*43758.5453;return x-Math.floor(x); }
  function textureFor(item, name) {
    if (typeof __modPlanetas === 'function') {   // misma textura que las miniaturas y el viaje
      const t = new THREE.CanvasTexture(__modPlanetas().texturaCanvas(name, giantNames.has(name) ? 512 : 256, giantNames.has(name) ? 256 : 128, item?.colores));
      t.colorSpace = THREE.SRGBColorSpace; disposable.push(t); return t;
    }
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
    const ctx=canvas.getContext('2d'),cols=(item?.colores||['#737b88','#a0a4a8','#d0d0c8','#474c55','#262a31']).map(c=>String(c));
    const giant=giantNames.has(name)||item?.gigante||String(item?.categoria||'').includes('gigante');
    if(giant){
      ctx.fillStyle=cols[2]||'#bd9474';ctx.fillRect(0,0,512,256);
      for(let y=0;y<256;y++){const wave=Math.sin(y*.115+Math.sin(y*.035)*2);ctx.fillStyle=wave>.45?(cols[1]||'#e3c39a'):wave<-.58?(cols[3]||'#654d49'):(cols[0]||'#9c725f');ctx.globalAlpha=.42+random(y+name.length)*.4;ctx.fillRect(0,y,512,1+Math.floor(random(y*3+5)*4));}ctx.globalAlpha=1;
      for(let i=0;i<36;i++){const x=random(i+name.length*13)*512,y=random(i+70)*256;ctx.fillStyle=i%2?cols[3]:cols[1];ctx.globalAlpha=.23;ctx.beginPath();ctx.ellipse(x,y,8+random(i+8)*40,2+random(i+23)*9,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    } else {
      ctx.fillStyle=cols[0];ctx.fillRect(0,0,512,256);
      for(let i=0;i<260;i++){const x=random(i+name.length)*512,y=random(i*7+name.length)*256,r=2+random(i+100)*22;ctx.fillStyle=cols[i%cols.length];ctx.globalAlpha=.16+random(i+30)*.34;ctx.beginPath();ctx.ellipse(x,y,r,r*(.35+random(i+9)*.8),random(i+3)*3,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    }
    const t=new THREE.CanvasTexture(canvas);t.colorSpace=THREE.SRGBColorSpace;disposable.push(t);return t;
  }
  function addOrbit(radius, color=0x91a7c9, opacity=.15, tilt=0, parent=orbitRoot) {
    const pts=[];for(let i=0;i<=192;i++){const a=i/192*Math.PI*2;pts.push(new THREE.Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius));}
    const geo=new THREE.BufferGeometry().setFromPoints(pts),mat=new THREE.LineBasicMaterial({color,transparent:true,opacity});const line=new THREE.LineLoop(geo,mat);line.rotation.x=tilt;parent.add(line);disposable.push(geo,mat);
  }
  function makeBody(name, parentGroup, radius, item, moon=false) {
    const g=new THREE.Group();parentGroup.add(g);
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,32,24),new THREE.MeshStandardMaterial({map:textureFor(item,name),roughness:.88,metalness:.02}));g.add(mesh);geometryCache.set(name,mesh.geometry);disposable.push(mesh.material);
    const haloColor=item?.cielo||'#263f67';if(haloColor&&haloColor!=='#000000'&&haloColor!=='#000') {const halo=new THREE.Mesh(new THREE.SphereGeometry(radius*1.09,24,16),new THREE.MeshBasicMaterial({color:haloColor,transparent:true,opacity:.14,side:THREE.BackSide,depthWrite:false}));g.add(halo);disposable.push(halo.geometry,halo.material);}
    if(name==='Saturno'||name==='Urano'){const ring=new THREE.Mesh(new THREE.RingGeometry(radius*1.35,radius*(name==='Saturno'?2.35:1.75),80),new THREE.MeshBasicMaterial({color:name==='Saturno'?0xd6c49b:0x9bc7d0,transparent:true,opacity:name==='Saturno'?.68:.26,side:THREE.DoubleSide,depthWrite:false}));ring.rotation.x=-Math.PI/2.35;g.add(ring);disposable.push(ring.geometry,ring.material);}
    const hit=new THREE.Mesh(new THREE.SphereGeometry(Math.max(radius*1.45,.4),12,10),new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));g.add(hit);hit.userData.bodyName=name;pickables.push(hit);
    const outline=new THREE.Mesh(new THREE.SphereGeometry(radius*1.18,24,16),new THREE.MeshBasicMaterial({color:0x86e8ff,wireframe:true,transparent:true,opacity:.62}));outline.visible=false;g.add(outline);
    const label=document.createElement('div');label.className='ai-label'+(moon?' moon':'');label.textContent=name;root.appendChild(label);labels.push({el:label,obj:g,name,moon});
    const body={name,item,group:g,mesh,outline,moon,radius,baseAngle:moon?random(name.length*17+name.charCodeAt(0))*Math.PI*2:(ORDEN_PLANETAS.indexOf(name)*0.95+2.0),orbit:specs[name]?.[0]||2.2, speed:moon?0.22+random(name.length)*.2:0.015+random(name.length)*.012};bodies.push(body);return body;
  }
  // Sol: núcleo, corona y capas de resplandor.
  const sun=new THREE.Group();scene.add(sun);
  const sunMat=new THREE.MeshBasicMaterial({color:0xffd279});const sunMesh=new THREE.Mesh(new THREE.SphereGeometry(2.35,48,32),sunMat);sun.add(sunMesh);disposable.push(sunMesh.geometry,sunMat);
  for(let i=0;i<4;i++){const m=new THREE.MeshBasicMaterial({color:i%2?0xff8a37:0xffc658,transparent:true,opacity:.075-i*.012,side:THREE.BackSide,depthWrite:false});const s=new THREE.Mesh(new THREE.SphereGeometry(2.7+i*.62,32,24),m);sun.add(s);disposable.push(s.geometry,m);}
  addOrbit(6.5,0xd5c79b,.22);addOrbit(9,0x9d8a78,.17);addOrbit(12,0x76c7ed,.2);addOrbit(15,0xc47b63,.16);
  // órbitas de los planetas exteriores (antes no se dibujaban y parecían desordenados)
  addOrbit(23,0xc9a77f,.16);addOrbit(30,0xd8c49a,.15);addOrbit(37,0x9fd8e0,.14);addOrbit(44,0x6f8fe0,.14);
  for(const name of ['Mercurio','Venus','Tierra','Marte','Ceres','Júpiter','Saturno','Urano','Neptuno','Plutón']){const [distance,radius]=specs[name];const orbit=new THREE.Group();orbitRoot.add(orbit);const b=makeBody(name,orbit,radius,byName.get(name));b.orbit=distance;b.orbitGroup=orbit;if(name==='Plutón'){orbit.rotation.x=.36;orbit.rotation.z=.13;addOrbit(51,0xc9a58a,.12,0,orbit);}if(name==='Ceres')b.belt=true;}
  const parents={};for(const b of bodies)if(!b.moon)parents[b.name]=b;
  for(const [name,parent] of Object.entries(moonParent)){const p=parents[parent];if(!p)continue;const item=byName.get(name);const [dist,radius]=specs[name]||[2,.2];const orbit=new THREE.Group();p.group.add(orbit);const moon=makeBody(name,orbit,radius,item,true);moon.orbit=dist;moon.orbitGroup=orbit;addOrbit(dist,0xb5c8dc,.12,0,p.group);}
  // Cinturón de asteroides entre Marte y Júpiter.
  const beltPos=new Float32Array(1600*3),beltColors=new Float32Array(1600*3);for(let i=0;i<1600;i++){const a=random(i+9)*Math.PI*2,r=16.8+random(i+88)*2.6,y=(random(i+199)-.5)*.48;beltPos.set([Math.cos(a)*r,y,Math.sin(a)*r],i*3);const c=new THREE.Color(i%5===0?0xc8a47a:0x78879c);beltColors.set([c.r,c.g,c.b],i*3);}const beltGeo=new THREE.BufferGeometry();beltGeo.setAttribute('position',new THREE.BufferAttribute(beltPos,3));beltGeo.setAttribute('color',new THREE.BufferAttribute(beltColors,3));const beltMat=new THREE.PointsMaterial({size:.055,vertexColors:true,transparent:true,opacity:.68,sizeAttenuation:true});scene.add(new THREE.Points(beltGeo,beltMat));disposable.push(beltGeo,beltMat);
  // Campo de estrellas esférico alrededor de la escena.
  const stars=new Float32Array(3200*3);for(let i=0;i<3200;i++){const a=random(i+111)*Math.PI*2,z=random(i+611)*2-1,r=85+random(i+911)*90,q=Math.sqrt(1-z*z);stars.set([Math.cos(a)*q*r,z*r,Math.sin(a)*q*r],i*3);}const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.BufferAttribute(stars,3));const starMat=new THREE.PointsMaterial({color:0xc8d8ff,size:.22,transparent:true,opacity:.85,sizeAttenuation:true});scene.add(new THREE.Points(starGeo,starMat));disposable.push(starGeo,starMat);
  // El grupo de las órbitas representa las distancias, cuerpos rotan sin modificar su trayectoria.
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),card=root.querySelector('.ai-card');let selected=null,hovered=null,flight=null,raf=0,active=false,disposed=false,last=performance.now();
  const target=new THREE.Vector3(),camGoal=new THREE.Vector3();
  function resize(){const w=Math.max(1,root.clientWidth),h=Math.max(1,root.clientHeight);renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(root);resize();
  function bodyPosition(body){body.group.updateWorldMatrix(true,false);return body.group.getWorldPosition(new THREE.Vector3());}
  function cardFor(body,x,y){const f=body.item?.ficha||{};card.querySelector('strong').textContent=body.name;card.querySelector('small').textContent=f.tipo||body.item?.categoria||'Cuerpo del sistema solar';card.querySelector('span').textContent=f.resumen||'Selecciona este cuerpo para comenzar la exploración.';card.style.display='block';const rect=root.getBoundingClientRect();card.style.left=Math.max(12,Math.min(rect.width-280,x-rect.left+16))+'px';card.style.top=Math.max(80,Math.min(rect.height-130,y-rect.top+14))+'px';}
  function setHover(body,e){if(hovered===body)return;if(hovered)hovered.outline.visible=false;hovered=body;if(body){body.outline.visible=true;cardFor(body,e.clientX,e.clientY);renderer.domElement.style.cursor='pointer';}else{card.style.display='none';renderer.domElement.style.cursor='grab';}}
  function raycast(e){const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);raycaster.setFromCamera(pointer,camera);const hit=raycaster.intersectObjects(pickables,false)[0];return hit?bodies.find(b=>b.name===hit.object.userData.bodyName)||null:null;}
  const onMove=e=>{if(flight)return;const body=raycast(e);setHover(body,e);};
  const onClick=e=>{if(flight)return;const body=raycast(e);if(body)choose(body);};
  for(const l of labels){l.el.addEventListener('click',e=>{e.stopPropagation();const b=bodies.find(x=>x.name===l.name);if(b)choose(b);});l.el.addEventListener('pointerenter',e=>{if(flight)return;const b=bodies.find(x=>x.name===l.name);if(b)setHover(b,e);});}
  renderer.domElement.addEventListener('pointermove',onMove);renderer.domElement.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')onMove(e);});renderer.domElement.addEventListener('click',onClick);
  root.querySelector('.ai-skip').addEventListener('click',()=>{if(disposed)return;root.style.transition='opacity .35s';root.style.opacity='0';setTimeout(()=>{if(!disposed){ocultar();alSaltar();}},360);});
  function choose(body){if(flight||disposed)return;selected=body;const p=bodyPosition(body),dir=camera.position.clone().sub(controls.target).normalize();flight={start:performance.now(),fromCamera:camera.position.clone(),fromTarget:controls.target.clone(),toTarget:p,toCamera:p.clone().addScaledVector(dir,Math.max(body.radius*4,2.8)).add(new THREE.Vector3(0,Math.max(body.radius*1.2,1),0))};controls.enabled=false;}
  function animate(now){if(!active||disposed)return;raf=requestAnimationFrame(animate);const dt=Math.min((now-last)/1000,.05);last=now;
    for(const b of bodies){b.group.rotation.y+=dt*b.speed;if(!b.moon){const a=b.baseAngle+now*.00009*Math.pow(6.5/b.orbit,1.5);/* período ∝ distancia^1,5 (tercera ley de Kepler, escala comprimida) */b.group.position.set(Math.cos(a)*b.orbit,0,Math.sin(a)*b.orbit);if(b.belt)b.group.position.y=.03*Math.sin(now*.0003);}else{const a=b.baseAngle+now*.00018; b.group.position.set(Math.cos(a)*b.orbit,.025*Math.sin(a*1.4),Math.sin(a)*b.orbit);}}
    sun.rotation.y+=dt*.035;orbitRoot.rotation.y+=dt*.0012;
    if(flight){const t=Math.min(1,(now-flight.start)/1500),k=t*t*(3-2*t);const p=bodyPosition(selected);flight.toTarget.copy(p);flight.toCamera.copy(p).add(camera.position.clone().sub(controls.target).normalize().multiplyScalar(Math.max(selected.radius*4,2.8))).add(new THREE.Vector3(0,Math.max(selected.radius*1.2,1),0));camera.position.lerpVectors(flight.fromCamera,flight.toCamera,k);controls.target.lerpVectors(flight.fromTarget,flight.toTarget,k);if(t>=1){const name=selected.name;flight=null;controls.enabled=true;root.style.transition='opacity .35s';root.style.opacity='0';setTimeout(()=>{if(!disposed){ocultar();alElegir(name);}},360);}}
    controls.update();renderer.render(scene,camera);
    for(const l of labels){const p=l.obj.getWorldPosition(new THREE.Vector3());p.project(camera);const dist=camera.position.distanceTo(l.obj.getWorldPosition(new THREE.Vector3()));const show=p.z<1&&Math.abs(p.x)<1.08&&Math.abs(p.y)<1.08&&(!l.moon||dist<31);l.el.style.display=show?'block':'none';if(show){l.el.style.left=((p.x+1)*.5*root.clientWidth)+'px';l.el.style.top=((1-p.y)*.5*root.clientHeight)+'px';}}
  }
  function mostrar(){if(disposed)return;active=true;root.style.display='block';root.style.opacity='1';last=performance.now();resize();if(!raf)raf=requestAnimationFrame(animate);}
  function ocultar(){active=false;if(raf){cancelAnimationFrame(raf);raf=0;}root.style.display='none';}
  function dispose(){if(disposed)return;disposed=true;ocultar();resizeObserver.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointermove',onMove);renderer.domElement.removeEventListener('click',onClick);for(const x of disposable)x.dispose?.();root.remove();renderer.dispose();}
  return {mostrar,ocultar,get visible(){return active;},dispose};
}
