function crearAudio() {
  var contexto = null;
  var maestro = null;
  var motorGain = null;
  var motor1 = null;
  var motor2 = null;
  var vientoGain = null;
  var alarmaGain = null;
  var alarmaOsc = null;
  var ruidoViento = null;
  var filtroViento = null;
  var activos = false;
  var cerrado = false;
  var silenciado = true;
  var siguienteAlarma = 0;
  var ultimaVoz = -Infinity;
  var ultimoModo = 'rover';

  function limitar(n, min, max) {
    n = Number(n);
    return isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
  }

  function fijarSuave(param, valor, tiempo, duracion) {
    if (!param || !contexto) return;
    var ahora = contexto.currentTime;
    try {
      param.cancelScheduledValues(ahora);
      param.setValueAtTime(param.value, ahora);
      param.linearRampToValueAtTime(valor, ahora + (duracion || 0.12));
    } catch (_) {}
  }

  function crearRuido(duracion) {
    var frames = Math.max(1, Math.floor(contexto.sampleRate * duracion));
    var buffer = contexto.createBuffer(1, frames, contexto.sampleRate);
    var datos = buffer.getChannelData(0);
    var anterior = 0;
    for (var i = 0; i < frames; i += 1) {
      var blanco = Math.random() * 2 - 1;
      anterior = (anterior + 0.02 * blanco) / 1.02;
      datos[i] = (anterior * 3.5 + blanco * 0.18) * 0.55;
    }
    return buffer;
  }

  function preparar() {
    var Constructor = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Constructor && typeof globalThis !== 'undefined') Constructor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Constructor || cerrado) return false;
    try {
      contexto = new Constructor();
      maestro = contexto.createGain();
      maestro.gain.value = 0;
      maestro.connect(contexto.destination);

      motorGain = contexto.createGain();
      motorGain.gain.value = 0;
      motorGain.connect(maestro);
      motor1 = contexto.createOscillator();
      motor1.type = 'sawtooth';
      motor1.frequency.value = 58;
      motor1.connect(motorGain);
      motor1.start();
      motor2 = contexto.createOscillator();
      motor2.type = 'triangle';
      motor2.frequency.value = 116;
      motor2.connect(motorGain);
      motor2.start();

      var filtroMotor = contexto.createBiquadFilter();
      filtroMotor.type = 'lowpass';
      filtroMotor.frequency.value = 420;
      motor1.disconnect();
      motor2.disconnect();
      motor1.connect(filtroMotor);
      motor2.connect(filtroMotor);
      filtroMotor.connect(motorGain);

      var fuente = contexto.createBufferSource();
      fuente.buffer = crearRuido(2);
      fuente.loop = true;
      filtroViento = contexto.createBiquadFilter();
      filtroViento.type = 'lowpass';
      filtroViento.frequency.value = 620;
      vientoGain = contexto.createGain();
      vientoGain.gain.value = 0.025;
      fuente.connect(filtroViento);
      filtroViento.connect(vientoGain);
      vientoGain.connect(maestro);
      fuente.start();
      ruidoViento = fuente;

      alarmaOsc = contexto.createOscillator();
      alarmaOsc.type = 'sine';
      alarmaOsc.frequency.value = 440;
      alarmaGain = contexto.createGain();
      alarmaGain.gain.value = 0;
      alarmaOsc.connect(alarmaGain);
      alarmaGain.connect(maestro);
      alarmaOsc.start();
      activos = true;
      return true;
    } catch (_) {
      contexto = null;
      maestro = null;
      motorGain = null;
      vientoGain = null;
      alarmaGain = null;
      alarmaOsc = null;
      return false;
    }
  }

  function activar() {
    if (!preparar()) {
      if (contexto && contexto.state === 'suspended') contexto.resume().catch(function () {});
      return;
    }
    if (contexto.state === 'suspended') contexto.resume().catch(function () {});
    fijarSuave(maestro.gain, silenciado ? 0 : 0.22, contexto.currentTime, 0.3);
  }

  function silenciar(valor) {
    silenciado = !!valor;
    if (contexto && maestro) fijarSuave(maestro.gain, silenciado ? 0 : 0.22, contexto.currentTime, 0.28);
  }

  function actualizar(dt, estado) {
    if (!contexto || !activos || cerrado) return;
    estado = estado || {};
    var velocidad = limitar(estado.velocidad, 0, 1);
    var viento = limitar(estado.viento, 0, 1);
    var noche = limitar(estado.noche, 0, 1);
    var ahora = contexto.currentTime;
    var modoSonda = estado.modo === 'sonda';
    ultimoModo = modoSonda ? 'sonda' : 'rover';
    var mover = estado.moviendo ? 1 : 0;
    var motorVol = mover * velocidad * (modoSonda ? 0.035 : (estado.robot === 'oruga' ? 0.055 : 0.04));
    fijarSuave(motorGain.gain, motorVol, ahora, Math.max(0.06, limitar(dt, 0.01, 0.25)));
    motor1.frequency.setTargetAtTime(modoSonda ? 145 + velocidad * 110 : 48 + velocidad * (estado.robot === 'oruga' ? 42 : 28), ahora, 0.12);
    motor2.frequency.setTargetAtTime(modoSonda ? 290 + velocidad * 210 : 96 + velocidad * (estado.robot === 'oruga' ? 84 : 56), ahora, 0.12);
    filtroViento.frequency.setTargetAtTime(380 + viento * 720, ahora, 0.2);
    fijarSuave(vientoGain.gain, 0.012 + viento * (estado.tormenta ? 0.09 : 0.045) + noche * 0.006, ahora, 0.25);

    if (estado.modoSeguro && ahora >= siguienteAlarma) {
      alarmaOsc.frequency.setValueAtTime(390, ahora);
      alarmaGain.gain.cancelScheduledValues(ahora);
      alarmaGain.gain.setValueAtTime(0, ahora);
      alarmaGain.gain.linearRampToValueAtTime(0.13, ahora + 0.055);
      alarmaGain.gain.setTargetAtTime(0, ahora + 0.11, 0.09);
      siguienteAlarma = ahora + 1.15;
    } else if (!estado.modoSeguro) {
      fijarSuave(alarmaGain.gain, 0, ahora, 0.1);
      siguienteAlarma = ahora;
    }
  }

  function tono(frecuencia, duracion, tipo, volumen, frecuenciaFinal) {
    if (!contexto || cerrado) return;
    var ahora = contexto.currentTime;
    var osc = contexto.createOscillator();
    var gain = contexto.createGain();
    osc.type = tipo || 'sine';
    osc.frequency.setValueAtTime(frecuencia, ahora);
    if (frecuenciaFinal) osc.frequency.exponentialRampToValueAtTime(Math.max(20, frecuenciaFinal), ahora + duracion);
    gain.gain.setValueAtTime(0.0001, ahora);
    gain.gain.linearRampToValueAtTime(volumen || 0.08, ahora + Math.min(0.025, duracion / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, ahora + duracion);
    osc.connect(gain);
    gain.connect(maestro);
    osc.start(ahora);
    osc.stop(ahora + duracion + 0.02);
    osc.onended = function () { osc.disconnect(); gain.disconnect(); };
  }

  function ruidoEfecto(duracion, inicio, fin, volumen, tipoFiltro, crecer) {
    if (!contexto || cerrado) return;
    var ahora = contexto.currentTime;
    var fuente = contexto.createBufferSource();
    var filtro = contexto.createBiquadFilter();
    var gain = contexto.createGain();
    fuente.buffer = crearRuido(Math.max(0.2, duracion));
    filtro.type = tipoFiltro || 'lowpass';
    filtro.frequency.setValueAtTime(inicio, ahora);
    gain.gain.setValueAtTime(0.0001, ahora);
    if (crecer) {
      filtro.frequency.linearRampToValueAtTime(1500, ahora + duracion * 0.58);
      filtro.frequency.exponentialRampToValueAtTime(Math.max(40, fin), ahora + duracion);
      gain.gain.linearRampToValueAtTime(volumen, ahora + duracion * 0.52);
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + duracion);
    } else {
      filtro.frequency.exponentialRampToValueAtTime(Math.max(40, fin), ahora + duracion);
      gain.gain.linearRampToValueAtTime(volumen, ahora + Math.min(0.08, duracion / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, ahora + duracion);
    }
    fuente.connect(filtro);
    filtro.connect(gain);
    gain.connect(maestro);
    fuente.start(ahora);
    fuente.stop(ahora + duracion + 0.02);
    fuente.onended = function () { fuente.disconnect(); filtro.disconnect(); gain.disconnect(); };
  }

  function pitido() {
    tono(880, 0.11, 'sine', 0.075);
    if (contexto && !cerrado) {
      var inicio = contexto.currentTime + 0.16;
      var osc = contexto.createOscillator();
      var gain = contexto.createGain();
      osc.type = 'sine'; osc.frequency.value = 1175;
      gain.gain.setValueAtTime(0.0001, inicio);
      gain.gain.linearRampToValueAtTime(0.07, inicio + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.12);
      osc.connect(gain); gain.connect(maestro);
      osc.start(inicio); osc.stop(inicio + 0.14);
      osc.onended = function () { osc.disconnect(); gain.disconnect(); };
    }
  }

  function alerta() { tono(210, 0.32, 'triangle', 0.09, 145); }
  function explosion() { ruidoEfecto(1.25, 1500, 48, 0.17); tono(72, 0.85, 'sine', 0.11, 38); }
  function geiser() { ruidoEfecto(1.4, 420, 5200, 0.075, 'bandpass'); }
  function despegue(duracion) {
    var d = limitar(duracion, 0.4, 12);
    ruidoEfecto(d, 180, 75, 0.14, 'lowpass', true);
    if (contexto && !cerrado) tono(95, d, 'sawtooth', 0.035, 42);
  }
  function aterrizaje(duracion) {
    var d = limitar(duracion, 0.4, 12);
    ruidoEfecto(d, 95, 850, 0.095);
    if (contexto && !cerrado) tono(48, d, 'triangle', 0.045, 95);
  }
  function paso() { tono(740, 0.065, 'sine', 0.045); }

  function voz(emocion) {
    var patrones = {
      feliz: { base: 285, silabas: [[1, 1.22, 0.14], [1.16, 1.42, 0.14], [1.36, 1.62, 0.17]] },
      sorpresa: { base: 300, silabas: [[0.88, 1.62, 0.24], [1.58, 1.32, 0.24]] },
      triste: { base: 235, silabas: [[1.08, 0.9, 0.31], [0.9, 0.72, 0.31]] },
      alerta: { base: 315, silabas: [[1, 0.94, 0.17], [1, 0.91, 0.17]] },
      curioso: { base: 260, silabas: [[0.95, 1.02, 0.23], [1.02, 1.34, 0.26]] },
      saludo: { base: 265, silabas: [[1, 1.08, 0.16], [1.1, 1.2, 0.17], [1.18, 1.12, 0.2]] }
    };
    var patron = patrones[emocion];
    if (!patron || !contexto || cerrado) return;
    var reloj = Date.now();
    if (reloj - ultimaVoz < 1200) return;
    ultimaVoz = reloj;
    var ahora = contexto.currentTime;
    var desplazamiento = 0;

    patron.silabas.forEach(function (silaba, indice) {
      var duracion = silaba[2];
      var inicio = ahora + desplazamiento;
      var variacion = 0.97 + Math.random() * 0.06;
      var osc = contexto.createOscillator();
      var formante = contexto.createBiquadFilter();
      var ganancia = contexto.createGain();
      var vibrato = contexto.createOscillator();
      var profundidad = contexto.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(patron.base * silaba[0] * variacion, inicio);
      osc.frequency.exponentialRampToValueAtTime(patron.base * silaba[1] * variacion, inicio + duracion);
      formante.type = 'bandpass';
      formante.frequency.setValueAtTime(850 + Math.random() * 280 + indice * 35, inicio);
      formante.Q.value = 4.5;
      ganancia.gain.setValueAtTime(0.0001, inicio);
      ganancia.gain.linearRampToValueAtTime(0.055, inicio + 0.025);
      ganancia.gain.setValueAtTime(0.043, inicio + duracion * 0.62);
      ganancia.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);
      vibrato.type = 'sine';
      vibrato.frequency.value = emocion === 'triste' ? 5.2 : 6.4;
      profundidad.gain.value = patron.base * 0.012;
      vibrato.connect(profundidad);
      profundidad.connect(osc.frequency);
      osc.connect(formante);
      formante.connect(ganancia);
      ganancia.connect(maestro);
      vibrato.start(inicio);
      vibrato.stop(inicio + duracion + 0.01);
      osc.start(inicio);
      osc.stop(inicio + duracion + 0.02);
      osc.onended = function () {
        osc.disconnect(); formante.disconnect(); ganancia.disconnect();
        vibrato.disconnect(); profundidad.disconnect();
      };
      desplazamiento += duracion + (emocion === 'alerta' ? 0.1 : 0.045);
    });
  }

  function dispose() {
    if (cerrado) return;
    cerrado = true;
    activos = false;
    if (contexto) {
      try { contexto.close(); } catch (_) {}
    }
    contexto = null;
    maestro = null;
  }

  return {
    activar: activar,
    silenciar: silenciar,
    actualizar: actualizar,
    pitido: pitido,
    alerta: alerta,
    explosion: explosion,
    geiser: geiser,
    despegue: despegue,
    aterrizaje: aterrizaje,
    paso: paso,
    voz: voz,
    dispose: dispose,
    get silenciado() { return silenciado; }
  };
}
