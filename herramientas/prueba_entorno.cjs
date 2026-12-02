// QA sin dependencias: Chromium + protocolo DevTools por el WebSocket nativo de Node.
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const path = require('node:path');
const scratch = process.env.TMPDIR;
if (!scratch) throw new Error('Se requiere TMPDIR para el perfil temporal');
(async () => {
  const profile = await fs.mkdtemp(path.join(scratch, 'ares-entorno-chromium-'));
  const chrome = spawn('/usr/bin/chromium', ['--headless', '--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank']);
  let ws, next = 0;
  const pending = new Map(), errors = [];
  try {
    const endpoint = await new Promise((resolve, reject) => {
      let text = '';
      const timer = setTimeout(() => reject(new Error('Chromium no inició')), 20000);
      chrome.stderr.on('data', b => { text += b; const m = text.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(timer); resolve(m[1]); } });
      chrome.once('exit', code => reject(new Error('Chromium salió: ' + code)));
    });
    ws = new WebSocket(endpoint);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id) { const p = pending.get(m.id); if (p) { pending.delete(m.id); clearTimeout(p.timer); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ': ' + (m.params.exceptionDetails.exception?.description || ''));
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map(a => a.value || a.description || '').join(' '));
    };
    const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++next, timer = setTimeout(() => { pending.delete(id); reject(new Error('Timeout CDP ' + method)); }, process.env.ARES_R7 ? 180000 : 60000);
      pending.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    const c = (method, params) => call(method, params, sessionId);
    await c('Page.enable'); await c('Runtime.enable');
    await c('Emulation.setDeviceMetricsOverride', { width: 1100, height: 760, deviceScaleFactor: 1, mobile: false });
    const evaluate = async expression => {
      const r = await c('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const casos = process.env.ARES_CASOS ? JSON.parse(process.env.ARES_CASOS) : process.env.ARES_R4_EXTRA ? [['Saturno','&noche=1'],['Triton',''],['Venus','&t=19'],['Europa','&fase=0.8']] : process.env.ARES_R4 ? [['Marte','&fase=0.02'],['Marte','&fase=0.33'],['Marte','&fase=0.64'],['Jupiter','&noche=1'],['Titan',''],['Pluton','']] : process.env.ARES_R3 ? [['Marte','&r3=1'], ['Europa','&r3=1'], ['Jupiter','&r3=1'], ['Marte','&r3=1&cam=cerca&tormenta=1'], ['Jupiter','&r3=1&cam=cerca']] : process.env.ARES_R2 ? [['Europa','&r2=1&noche=1'], ['Marte','&r2=1'], ['Encélado','&r2=1'], ['Neptuno','&r2=1'], ['Europa','&r2=1&cam=cerca'], ['Marte','&r2=1&cam=cerca&tormenta=1'], ['Encélado','&r2=1&cam=cerca'], ['Neptuno','&r2=1&cam=cerca']] : [['Marte', ''], ['Europa', '&noche=1'], ['Jupiter', ''], ['Marte', '&tormenta=1&cam=cerca']];
    const fallos = [];
    for (const [world, query] of casos) {
      errors.length = 0;
      const page = process.env.ARES_PREVIEW || 'vista_previa.html';
      await c('Page.navigate', { url: `http://127.0.0.1:8765/herramientas/${page}?mundo=${world}${query}` });
      const state = await evaluate(`new Promise(resolve => { const start = performance.now(); const timer = setInterval(() => { if(window.__listo || window.__error || performance.now()-start>35000) {clearInterval(timer);resolve({listo:window.__listo===true,error:window.__error,info:document.querySelector('#info')?.textContent});}},100); })`);
      if(process.env.ARES_R7)console.log(JSON.stringify({etapa:'carga',world,...state}));
      assert.equal(state.listo, true, JSON.stringify(state)); assert.ok(!state.info.includes('ERROR'), state.info);
      await evaluate('new Promise(r=>setTimeout(r,1500))');
      let qa = null;
      if (process.env.ARES_PREVIEW) qa = await evaluate('window.pruebaEntorno ? window.pruebaEntorno() : null');
      if(process.env.ARES_R7)console.log(JSON.stringify({etapa:'altura_dispose',world,qa}));
      assert.deepEqual(errors, [], errors.join('\n'));
      if (qa) assert.equal(qa.ok, true, JSON.stringify(qa));
      const r2 = process.env.ARES_R2 ? await evaluate('window.pruebaR2()') : null;
      if (r2) {
        const checks = {
          horizonteBaja:r2.horizonte.maxExterior < -2,
          bordeContinuo:r2.horizonte.errorBorde < 1e-5,
          horizonteSinEstrias:r2.horizonte.materialSeparado,
          particulasCirculares:r2.puntos.every(p=>p.canvas),
          ...(world === 'Europa' || world === 'Encélado' ? {
            cieloEspacial:r2.vacio === 1 && r2.estrellas > 0.8 && r2.niebla === 0,
            astroBajo:r2.planeta?.elevacion >= 15 && r2.planeta?.elevacion <= 25,
            astroEncuadrado:Math.abs(r2.planeta?.ndc[0] * (r2.planeta?.desplazamiento || 1)) < 0.9 && Math.abs(r2.planeta?.ndc[1] * (r2.planeta?.desplazamiento || 1)) < 0.9,
            astroRenderizado:r2.pixeles.planeta > 300 && r2.pixeles.bandas > 20,
            estrellasRenderizadas:r2.pixeles.estrellas > 30 && r2.pixeles.cieloNegro > (query.includes('cam=cerca') ? 0.45 : 0.7),
            ...(world === 'Encélado' ? {anillosRenderizados:r2.pixeles.anillos > 100} : {}),
            hieloSuave:r2.hielo.roughness >= 0.8 && r2.hielo.metalness === 0 && r2.hielo.repeticiones < 5,
          } : {}),
          ...(world === 'Neptuno' ? {nubesVolumetricas:r2.capas >= 3} : {}),
        };
        for (const [nombre, ok] of Object.entries(checks)) if (!ok) fallos.push(`${world}${query}: ${nombre}`);
        r2.checks = checks;
      }
      const r3 = process.env.ARES_R3 ? await evaluate('window.pruebaR3()') : null;
      if (r3) for (const [nombre, ok] of Object.entries(r3.checks)) if (!ok) fallos.push(`${world}${query}: ${nombre}`);
      const r4 = process.env.ARES_R4 ? await evaluate('window.pruebaR4()') : null;
      if (r4) for (const [nombre, ok] of Object.entries(r4.checks)) if (!ok) fallos.push(`${world}${query}: ${nombre}`);
      const r5 = process.env.ARES_R5 ? await evaluate('window.pruebaR5()') : null;
      if (r5) for (const [nombre, ok] of Object.entries(r5.checks)) if (!ok) fallos.push(`${world}${query}: ${nombre}`);
      const r7=process.env.ARES_R7?await evaluate('window.pruebaR7()'):null;
      if(r7)for(const [nombre,ok] of Object.entries(r7.checks))if(!ok)fallos.push(`${world}${query}: ${nombre}`);
      const extra=process.env.ARES_EXTRA?await evaluate('window.pruebaR5Extra()'):null;
      if(extra)assert.equal(extra.ok,true,JSON.stringify(extra));
      assert.deepEqual(errors, [], errors.join('\n'));
      const screenshot = await c('Page.captureScreenshot', { format: 'png' });
      const casoR4 = world === 'Marte' ? {'&fase=0.02':'Marte_amanecer','&fase=0.33':'Marte_mediodia','&fase=0.64':'Marte_atardecer'}[query] : {Jupiter:'Jupiter_aurora',Titan:'Titan_lluvia',Pluton:'Pluton_nieve',Saturno:'Saturno_aurora',Triton:'Triton_escarcha',Venus:'Venus_relampago',Europa:'Europa_regresion'}[world];
      const casoR5 = `${world}_${query.includes('cam=lejos') ? 'lejos' : query.includes('cam=cerca') ? 'cerca' : {Titan:'lago',Europa:'hielo',Pluton:'montanas',Jupiter:'aurora'}[world] || 'paisaje'}`;
      const dest = process.env.ARES_R7 ? path.resolve('herramientas', `prueba_r7_${world}_${query.includes('noche=1')?'noche':query.includes('t=100')?'eclipse':query.includes('sinTextura')?'respaldo':'dia'}${process.env.ARES_ROJO?'_rojo':''}.png`) : process.env.ARES_R5 ? path.resolve('herramientas', `prueba_r5_${casoR5}${process.env.ARES_ROJO ? '_rojo' : ''}.png`) : process.env.ARES_R4 ? path.resolve('herramientas', `prueba_r4_${casoR4}${process.env.ARES_ROJO ? '_rojo' : ''}.png`) : process.env.ARES_R3 ? path.resolve('herramientas', `prueba_r3_${world}${query.includes('cam=cerca') ? '_cerca' : ''}${process.env.ARES_ROJO ? '_antes' : ''}.png`) : process.env.ARES_R2 ? path.resolve('herramientas', `prueba_r2_${world}${query.includes('cam=cerca') ? '_cerca' : ''}${process.env.ARES_ROJO ? '_rojo' : ''}.png`) : path.join(scratch, `ares-${world}${query.includes('tormenta') ? '-tormenta' : ''}.png`);
      await fs.writeFile(dest, Buffer.from(screenshot.data, 'base64'));
      if(process.env.ARES_INSPECCION) {
        const vista=await evaluate(`(() => {
          const c=document.createElement('canvas');c.width=110;c.height=50;
          const x=c.getContext('2d');x.drawImage(document.querySelector('canvas'),0,0,110,50);
          const a=x.getImageData(0,0,110,50).data,filas=[],escala=' .,:;irsXA253hMHGS#9B&@';
          for(let y=0;y<50;y++){let fila='';for(let x=0;x<110;x++){const i=(y*110+x)*4;
            const l=.2126*a[i]+.7152*a[i+1]+.0722*a[i+2];fila+=escala[Math.min(escala.length-1,Math.floor(l/256*escala.length))];}filas.push(fila);}
          return filas.join('\\n');})()`);
        await fs.writeFile(dest.replace('.png','_inspeccion.txt'),vista+'\n');
      }
      console.log(JSON.stringify({ world, query, ...state, qa, r2, r3, r4, r5, r7, extra, screenshot: dest }));
    }
    await c('Target.closeTarget', { targetId });
    if (fallos.length) throw new Error('Aceptación en rojo:\n' + fallos.join('\n'));
  } finally {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({id:++next,method:'Browser.close'}));
      ws.close();
    }
    await new Promise(r => chrome.exitCode !== null ? r() : chrome.once('exit', r));
    await fs.rm(profile, { recursive:true, force:true, maxRetries:5, retryDelay:100 });
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
