const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const codigo = fs.readFileSync(path.join(__dirname, '../ares_x/vista3d_audio.js'), 'utf8');
const crear = vm.runInNewContext(`${codigo}\ncrearAudio`, { Math, Date, isFinite });

// Sin AudioContext, la API debe seguir siendo invocable desde entornos sin audio.
{
  const audio = crear();
  assert.doesNotThrow(() => audio.voz('feliz'));
  audio.dispose();
}

// Un reloj controlable permite comprobar el enfriamiento sin esperar tiempo real.
{
  let ahora = 10000;
  let osciladores = 0;
  class Parametro {
    constructor() { this.value = 0; }
    setValueAtTime(v) { this.value = v; }
    linearRampToValueAtTime(v) { this.value = v; }
    exponentialRampToValueAtTime(v) { this.value = v; }
    cancelScheduledValues() {}
  }
  class Nodo {
    constructor() { this.gain = new Parametro(); this.frequency = new Parametro(); this.Q = new Parametro(); }
    connect() {}
    disconnect() {}
    start() { if (this.esOscilador) osciladores += 1; }
    stop() {}
  }
  class Contexto {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = new Nodo(); this.state = 'running'; }
    createGain() { return new Nodo(); }
    createOscillator() { const n = new Nodo(); n.esOscilador = true; n.type = 'sine'; return n; }
    createBiquadFilter() { const n = new Nodo(); n.frequency = new Parametro(); return n; }
    createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
    createBufferSource() { return new Nodo(); }
    close() {}
  }
  const reloj = { now: () => ahora };
  const contexto = { Math, isFinite, Date: { now: reloj.now }, AudioContext: Contexto };
  const crearConAudio = vm.runInNewContext(`${codigo}\ncrearAudio`, contexto);
  const audio = crearConAudio();
  audio.activar();
  const base = osciladores;
  audio.voz('feliz');
  const trasPrimera = osciladores;
  assert.ok(trasPrimera > base, 'la primera voz debe programar osciladores');
  ahora += 1199;
  audio.voz('triste');
  assert.equal(osciladores, trasPrimera, 'una voz antes de 1,2 s debe ignorarse');
  ahora += 1;
  audio.voz('saludo');
  assert.ok(osciladores > trasPrimera, 'la voz debe aceptarse al cumplir 1,2 s');
  audio.dispose();
}

console.log('OK: voz invocable sin AudioContext y enfriamiento de 1,2 s verificado.');
