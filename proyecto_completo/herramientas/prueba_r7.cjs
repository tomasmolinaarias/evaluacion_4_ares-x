// R7 reproducible: usa el servidor estático existente; no instala ni inicia servicios.
process.env.ARES_R7 = '1';
process.env.ARES_PREVIEW = 'prueba_vista_previa_r4.html';
process.env.ARES_CASOS ||= JSON.stringify([
  ['Mercurio', '&r7=1&fase=0.12'],
  ['Pluton', '&r7=1&fase=0.12'],
  ['Europa', '&r7=1&fase=0.12'],
  ['Luna', '&r7=1&fase=0.12'],
  ['Marte', '&r7=1&fase=0.12'],
  ['Europa', '&r7=1&noche=1'],
  ['Europa', '&r7=1&fase=0.12&t=100'],
  ['Encélado', '&r7=1&fase=0.12'],
  ['Triton', '&r7=1&fase=0.12'],
  ['Titan', '&r7=1&fase=0.12'],
  ['Io', '&r7=1&fase=0.12'],
  ['Ganímedes', '&r7=1&fase=0.12'],
  ['Calisto', '&r7=1&fase=0.12'],
  ['Europa', '&r7=1&fase=0.12&sinTextura=1'],
]);
require('./prueba_entorno.cjs');
