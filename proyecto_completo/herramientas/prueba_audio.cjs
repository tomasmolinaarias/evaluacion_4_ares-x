const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'ares_x', 'vista3d_audio.js'), 'utf8');
const { crearAudio } = new Function(src + '\nreturn {crearAudio};')();
const audio = crearAudio();

if (!audio || typeof audio !== 'object') throw new Error('crearAudio debe devolver un objeto');
for (const nombre of ['activar', 'silenciar', 'actualizar', 'pitido', 'alerta', 'explosion', 'geiser', 'despegue', 'aterrizaje', 'paso', 'dispose']) {
  if (typeof audio[nombre] !== 'function') throw new Error('Falta la función ' + nombre);
}
if (audio.silenciado !== true) throw new Error('El sonido debe iniciar silenciado');
const estado = { moviendo: true, velocidad: 0.5, modo: 'rover', robot: 'oruga', viento: 0.5, tormenta: false, modoSeguro: false, noche: 0.2 };
audio.activar();
audio.silenciar(false);
audio.actualizar(1 / 60, estado);
audio.pitido();
audio.alerta();
audio.explosion();
audio.geiser();
audio.despegue(1.5);
audio.aterrizaje(1.5);
audio.paso();
audio.silenciar(true);
audio.actualizar(1 / 60, { ...estado, modo: 'sonda', robot: 'rover', tormenta: true, modoSeguro: true });
audio.dispose();
console.log('OK: API procedural completa funciona sin AudioContext');
