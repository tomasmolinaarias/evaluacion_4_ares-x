// node herramientas/prueba_formaciones.cjs [--rojo]
// Chromium propio, cerrado por Browser.close; sin instalaciones ni procesos ajenos.
const {spawn}=require('node:child_process');
const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const rojo=process.argv.includes('--rojo'),resultados={fase:rojo?'rojo':'verde',cuerpos:[],errores:[]};
  const perfil=await fs.mkdtemp(path.join(process.env.TMPDIR,'ares-formaciones-'));
  const chrome=spawn('/usr/bin/chromium',['--headless','--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader','--remote-debugging-port=0','--user-data-dir='+perfil,'about:blank']);
  const endpoint=await new Promise((resolve,reject)=>{let s='';chrome.stderr.on('data',b=>{s+=b;const m=s.match(/DevTools listening on (ws:\/\/\S+)/);if(m)resolve(m[1]);});chrome.once('exit',c=>reject(Error('Chromium terminó '+c)));});
  const ws=new WebSocket(endpoint);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  let id=0;const pendientes=new Map();
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id){const p=pendientes.get(m.id);if(p){pendientes.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}}if(m.method==='Runtime.exceptionThrown')resultados.errores.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error'&&!rojo)resultados.errores.push(m.params.args.map(a=>a.value||a.description).join(' '));};
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const n=++id,timer=setTimeout(()=>reject(Error('Tiempo agotado '+method)),120000);pendientes.set(n,{resolve,reject,timer});ws.send(JSON.stringify({id:n,method,params,...(sessionId?{sessionId}:{})}));});
  try{
    const {targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const c=(m,p)=>call(m,p,sessionId);
    const evaluar=async expression=>{const r=await c('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
    await c('Page.enable');await c('Runtime.enable');await c('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
    const solo=process.argv.find(a=>a.startsWith('--solo='));
    const nombres=rojo?['Marte']:solo?solo.slice(7).split(','):['Marte','Titan','Europa','Io','Encelado','Triton','Luna','Mercurio','Calisto','Ceres','Pluton','Venus','Tierra','Ganimedes','Jupiter','Saturno','Urano','Neptuno'];
    for(const nombre of nombres){
      await c('Page.navigate',{url:'http://127.0.0.1:8765/herramientas/prueba_formaciones.html?mundo='+nombre});
      const inicio=Date.now();let estado;
      do{await new Promise(r=>setTimeout(r,200));estado=await evaluar('({listo:!!window.__listo,error:window.__error})');}while(!estado.listo&&!estado.error&&Date.now()-inicio<90000);
      if(rojo){assert.match(estado.error||'',/vista3d_formaciones.js: 404/);resultados.rojo=estado.error;console.log('ROJO CONFIRMADO:',estado.error);break;}
      assert.ok(estado.listo,estado.error||'No cargó '+nombre);
      const r=await evaluar('pruebaFormaciones()');
      const imagen=await evaluar(`(()=>{const p=__formaciones,g=p.escena.getObjectByName('ARES-X formaciones');if(!g)return {pixelesDetalle:0};const w=p.renderer.domElement.width,h=p.renderer.domElement.height,a=new Uint8Array(w*h*4),b=new Uint8Array(w*h*4),gl=p.renderer.getContext();p.render();gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);g.visible=false;p.renderer.render(p.escena,p.camara);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,b);g.visible=true;p.render();let distintos=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>8)distintos++;return {pixelesDetalle:distintos};})()`);
      if(!r.sonda)assert.ok(imagen.pixelesDetalle>150,'Formaciones no visibles '+nombre);
      const png=await c('Page.captureScreenshot',{format:'png'});await fs.writeFile('herramientas/prueba_formaciones_'+nombre+'.png',Buffer.from(png.data,'base64'));
      resultados.cuerpos.push({nombre,...r,...imagen});console.log('OK',nombre,JSON.stringify({instancias:r.instancias,maxError:r.maxError,pixelesDetalle:imagen.pixelesDetalle,tipos:r.tipos}));
      if(process.argv.includes('--extra')&&nombre===nombres[0]){
        resultados.extra=await evaluar(`(async()=>{const p=__formaciones,src=await(await fetch('prueba_formaciones_extra.js')).text();const f=new Function(src+'\\nreturn pruebaFormacionesExtra;')();return f(p.THREE,p.crear,p.mundo);})()`);
        console.log('OK EXTRA',JSON.stringify(resultados.extra));
      }
      if(process.argv.includes('--extra')&&!r.sonda){
        resultados.cuerpos.at(-1).gpu=await evaluar(`(()=>{const p=__formaciones,gl=p.renderer.getContext(),programas=p.renderer.info.programs;const detalle=programas.filter(x=>Object.keys(x.getUniforms().map).includes('axAlturasFormaciones'));if(!detalle.length)throw Error('No se compiló el desplazamiento por alturaCont');if(!programas.every(x=>gl.getProgramParameter(x.program,gl.LINK_STATUS)))throw Error('Shader sin enlazar');const tipos=p.escena.getObjectByName('ARES-X formaciones').children.map(o=>({tipo:o.userData.tipo,cantidad:o.count}));if(p.mundo.planeta==='Titán'&&!tipos.some(o=>o.tipo==='guijarro de orilla de metano'))throw Error('Orillas sin guijarros');return {programasConAlturas:detalle.length,tipos};})()`);
        console.log('OK GPU',nombre,JSON.stringify(resultados.cuerpos.at(-1).gpu));
      }
    }
    assert.deepEqual(resultados.errores,[]);resultados.ok=true;
  }catch(e){resultados.ok=false;resultados.fallo=e.stack;throw e;}
  finally{const sufijo=rojo?'rojo':process.argv.includes('--extra')?'extra_'+(process.argv.find(a=>a.startsWith('--solo='))||'--solo=todos').slice(7).replaceAll(',','_')+'_resultados':'resultados';await fs.writeFile('herramientas/prueba_formaciones_'+sufijo+'.json',JSON.stringify(resultados,null,2)+'\n');await call('Browser.close');ws.close();await new Promise(r=>chrome.exitCode!==null?r():chrome.once('exit',r));await fs.rm(perfil,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
