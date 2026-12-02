// ARES-X · aspecto de cada cuerpo del sistema solar (texturas procedurales, sin imágenes externas).
// Un único dibujo equirectangular por cuerpo se usa en tres lugares: las miniaturas del selector,
// la pantalla de inicio (sistema solar 3D) y el planeta que se ve desde la nave al viajar.
// Los rasgos son los observados por misiones reales (gran mancha roja, corazón de Plutón, rayas de Encélado…),
// simplificados con fines educativos.
function __modPlanetas() {
  if (__modPlanetas.instancia) return __modPlanetas.instancia;
  const hash = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  function ruido(x, y, s = 0) {   // ruido de valor suave, periódico en x (la textura da la vuelta al planeta)
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const fbm = (x, y, s = 0, oct = 5) => { let t = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { t += a * ruido(x * f, y * f, s + i * 13); a *= 0.5; f *= 2; } return t; };
  // ruido 3D sobre la esfera para que no haya costura en la longitud 0/360
  const esf = (lon, lat, esc, s, oct) => {
    const x = Math.cos(lat) * Math.cos(lon), y = Math.sin(lat), z = Math.cos(lat) * Math.sin(lon);
    return (fbm(x * esc + 10, y * esc + 3, s, oct) + fbm(z * esc + 5, y * esc + 7, s + 50, oct)) / 2;
  };
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mezcla = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const rampa = (paradas, t) => {   // paradas: [[t, '#rrggbb'], …] en orden
    t = Math.max(0, Math.min(1, t));
    for (let i = 1; i < paradas.length; i++) if (t <= paradas[i][0]) {
      const [t0, c0] = paradas[i - 1], [t1, c1] = paradas[i];
      return mezcla(hex(c0), hex(c1), (t - t0) / (t1 - t0 || 1));
    }
    return hex(paradas[paradas.length - 1][1]);
  };
  const suave = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // cráteres deterministas: [lon, lat, radio angular]
  const crateres = (n, s, rmin, rmax) => Array.from({ length: n }, (_, i) => [hash(i, 1, s) * Math.PI * 2, Math.asin(hash(i, 2, s) * 2 - 1), rmin + (rmax - rmin) * hash(i, 3, s) ** 2]);
  const distAng = (lo1, la1, lo2, la2) => Math.acos(Math.max(-1, Math.min(1, Math.sin(la1) * Math.sin(la2) + Math.cos(la1) * Math.cos(la2) * Math.cos(lo1 - lo2))));
  // Índice espacial de cráteres (celdas de 10°): cada píxel revisa solo los cráteres cercanos, no la lista entera.
  const indices = new Map(), CELDA = Math.PI / 18;
  function indice(lista) {
    if (indices.has(lista)) return indices.get(lista);
    const idx = new Map();
    for (const cr of lista) {
      const [clo, cla, r] = cr, alcance = r * 1.3;
      for (let fy = Math.floor((cla - alcance + Math.PI / 2) / CELDA); fy <= Math.floor((cla + alcance + Math.PI / 2) / CELDA); fy++) {
        const ancho = Math.abs(cla) + alcance > 1.45 ? Math.PI : alcance / Math.max(0.12, Math.cos(Math.min(1.45, Math.abs(cla) + alcance)));
        for (let fx = Math.floor((clo - ancho) / CELDA); fx <= Math.floor((clo + ancho) / CELDA); fx++) {
          const k = `${((fx % 36) + 36) % 36},${fy}`; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(cr);
        }
      }
    }
    indices.set(lista, idx); return idx;
  }
  function efectoCrateres(c, lon, lat, lista, fuerza = 1, brilloBorde = 40) {
    const cerca = indice(lista).get(`${((Math.floor(lon / CELDA) % 36) + 36) % 36},${Math.floor((lat + Math.PI / 2) / CELDA)}`) || [];
    for (const [clo, cla, r] of cerca) {
      const d = distAng(lon, lat, clo, cla);
      if (d > r * 1.3) continue;
      const k = d / r;
      if (k < 0.85) c = mezcla(c, [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72], fuerza * (1 - k * 0.6));
      else if (k < 1.15) c = c.map(v => Math.min(255, v + brilloBorde * fuerza * (1 - Math.abs(k - 1) / 0.15)));
    }
    return c;
  }

  // ------------------------------------------------------------------ un pintor por cuerpo: (lon, lat) → [r, g, b]
  const CR = {
    merc: crateres(140, 3, 0.03, 0.2), luna: crateres(110, 5, 0.03, 0.17), cal: crateres(260, 7, 0.02, 0.12),
    cer: crateres(90, 9, 0.04, 0.2), gan: crateres(60, 11, 0.03, 0.1)
  };
  const VOLCANES = Array.from({ length: 40 }, (_, i) => [hash(i, 1, 17) * Math.PI * 2, Math.asin(hash(i, 2, 17) * 1.6 - 0.8), (0.04 + 0.08 * hash(i, 3, 17)) * 2.4 / 1.3]);
  const PINTORES = {
    "Mercurio": (lo, la) => efectoCrateres(rampa([[0, "#5f5a55"], [0.5, "#8f8780"], [1, "#b8afa5"]], esf(lo, la, 3, 1, 5)), lo, la, CR.merc, 1, 55),
    "Venus": (lo, la) => {   // nubes de ácido sulfúrico con patrones en «Y» que viajan hacia el oeste
      const t = esf(lo + Math.sin(la * 3) * 0.6, la * 2.2, 2.2, 2, 5) + 0.25 * Math.sin(la * 7 + lo * 0.5);
      return rampa([[0, "#b8873e"], [0.45, "#ddb466"], [0.75, "#f0d898"], [1, "#fbeccb"]], t);
    },
    "Tierra": (lo, la) => {
      const tierra = esf(lo, la, 2.4, 3, 6), nube = esf(lo * 1.3, la * 1.6, 4, 4, 5), alt = Math.abs(la);
      let c;
      if (alt > 1.25) c = hex("#f4f8fb");   // casquetes polares
      else if (tierra > 0.53) {
        const seco = suave(0.15, 0.55, 1 - Math.abs(Math.abs(la) - 0.4) * 2.5);   // desiertos cerca de los trópicos
        c = mezcla(rampa([[0.53, "#4d7a33"], [0.7, "#6f8b45"], [1, "#9a8a64"]], tierra), hex("#c9a86a"), seco * 0.6);
      } else c = rampa([[0, "#0c2a5c"], [0.45, "#1a4f8f"], [0.53, "#2f78b0"]], tierra);
      return mezcla(c, hex("#ffffff"), suave(0.52, 0.72, nube) * 0.85);
    },
    "Luna": (lo, la) => {
      const mar = esf(lo, la, 1.6, 5, 4);   // mares de basalto oscuro (más en la cara visible)
      let c = rampa([[0, "#5b5a58"], [0.5, "#9c9a96"], [1, "#c6c3be"]], esf(lo, la, 4, 6, 5));
      c = mezcla(c, hex("#4a4946"), suave(0.5, 0.62, mar) * (0.6 + 0.4 * Math.cos(lo)));
      return efectoCrateres(c, lo, la, CR.luna, 1, 60);
    },
    "Marte": (lo, la) => {
      const t = esf(lo, la, 2.5, 7, 6), oscuro = esf(lo, la, 1.4, 8, 4);
      let c = rampa([[0, "#7a3418"], [0.45, "#b5552b"], [0.7, "#d07a45"], [1, "#e0a070"]], t);
      c = mezcla(c, hex("#5a2c1c"), suave(0.52, 0.66, oscuro) * 0.7);   // Syrtis Major y otras regiones oscuras
      const valle = Math.abs(la + 0.15 + 0.05 * Math.sin(lo * 4)) < 0.035 && lo > 4.2 && lo < 5.4;   // Valles Marineris
      if (valle) c = mezcla(c, hex("#4a2012"), 0.7);
      return mezcla(c, hex("#f6f1ea"), suave(1.22, 1.32, Math.abs(la) + 0.05 * ruido(lo * 6, 0, 9)));   // casquetes
    },
    "Titán": (lo, la) => rampa([[0, "#a8661f"], [0.5, "#d18f3c"], [1, "#e8b46a"]], 0.55 + 0.15 * Math.sin(la * 4) + 0.2 * (esf(lo, la, 2, 10, 3) - 0.5)),
    "Júpiter": (lo, la) => {
      const y = la / (Math.PI / 2), turb = (esf(lo, la, 3, 12, 4) - 0.5) * 0.25;
      const banda = Math.sin((y + turb) * Math.PI * 7.5);
      let c = banda > 0 ? mezcla(hex("#efe1c6"), hex("#f6ead6"), banda) : mezcla(hex("#c69a6d"), hex("#9b6a45"), -banda);
      if (Math.abs(y) > 0.75) c = mezcla(c, hex("#8a7a6a"), (Math.abs(y) - 0.75) * 2.5);
      const dx = ((lo - 2.2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI, dy = la + 0.38;   // Gran Mancha Roja
      const mancha = (dx / 0.32) ** 2 + (dy / 0.14) ** 2;
      if (mancha < 1) c = mezcla(c, hex("#c4553a"), (1 - mancha) ** 0.5 * 0.9);
      return c;
    },
    "Saturno": (lo, la) => {
      const y = la / (Math.PI / 2), turb = (esf(lo, la, 2, 13, 3) - 0.5) * 0.12;
      const banda = Math.sin((y + turb) * Math.PI * 9);
      let c = mezcla(hex("#d9bf86"), hex("#efe0b4"), banda * 0.5 + 0.5);
      if (y > 0.82) c = mezcla(c, hex("#9aa7a8"), (y - 0.82) * 4);   // polo norte (hexágono) más azulado
      return c;
    },
    "Urano": (lo, la) => mezcla(hex("#9fdde3"), hex("#c6eef0"), 0.5 + 0.18 * Math.sin(la * 6) + 0.1 * esf(lo, la, 2, 14, 3)),
    "Neptuno": (lo, la) => {
      let c = mezcla(hex("#2747a8"), hex("#3f6fd6"), 0.5 + 0.25 * Math.sin(la * 5) + 0.2 * (esf(lo, la, 2.5, 15, 4) - 0.5));
      const dx = ((lo - 1.2 + Math.PI * 3) % (Math.PI * 2)) - Math.PI, m = (dx / 0.28) ** 2 + ((la + 0.35) / 0.12) ** 2;
      if (m < 1) c = mezcla(c, hex("#122a6e"), (1 - m) * 0.85);   // gran mancha oscura
      if (Math.abs(la + 0.22) < 0.03 && Math.abs(dx) < 0.45) c = mezcla(c, hex("#ffffff"), 0.7);   // nubes altas de metano
      if (Math.abs(la - 0.45 - 0.05 * Math.sin(lo * 3)) < 0.02) c = mezcla(c, hex("#e8f0ff"), 0.6);
      return c;
    },
    "Ío": (lo, la) => {
      let c = rampa([[0, "#c9a227"], [0.5, "#e8cc4a"], [0.8, "#f2e48a"], [1, "#d8c9a0"]], esf(lo, la, 3, 16, 5));
      const cerca = indice(VOLCANES).get(`${((Math.floor(lo / CELDA) % 36) + 36) % 36},${Math.floor((la + Math.PI / 2) / CELDA)}`) || [];
      for (const [vlo, vla, rr] of cerca) {   // volcanes con depósitos rojizos y centros negros
        const r2 = rr * 1.3, d = distAng(lo, la, vlo, vla), r = r2 / 2.4;
        if (d < r2) c = mezcla(c, hex("#c4552a"), (1 - d / r2) * 0.55);
        if (d < r * 0.4) c = mezcla(c, hex("#1d140e"), 0.85);
      }
      return c;
    },
    "Europa": (lo, la) => {
      let c = rampa([[0, "#c9b79a"], [0.6, "#e9e1d0"], [1, "#f7f3ea"]], esf(lo, la, 2, 18, 4));
      for (let k = 0; k < 6; k++) {   // líneas (lineae) rojizas que cruzan el hielo
        const f = Math.sin(lo * (2 + k) + la * (3 - k * 0.7) + k * 1.7 + 0.6 * ruido(lo * 3, la * 3, k));
        if (Math.abs(f) < 0.035) c = mezcla(c, hex("#8b4a2c"), 0.75 * (1 - Math.abs(f) / 0.035));
      }
      return c;
    },
    "Ganímedes": (lo, la) => {
      const region = esf(lo, la, 1.8, 19, 4), surco = 0.5 + 0.5 * Math.sin((lo + la) * 40 + region * 20);
      let c = region > 0.5 ? mezcla(hex("#b9ad9c"), hex("#cfc5b5"), surco) : rampa([[0, "#4d4237"], [1, "#6f6252"]], esf(lo, la, 5, 20, 3));
      c = mezcla(c, hex("#eef0f2"), suave(1.15, 1.35, Math.abs(la)) * 0.7);
      return efectoCrateres(c, lo, la, CR.gan, 0.8, 70);
    },
    "Calisto": (lo, la) => {
      let c = rampa([[0, "#3b3128"], [0.6, "#5d4f40"], [1, "#776654"]], esf(lo, la, 4, 21, 5));
      c = efectoCrateres(c, lo, la, CR.cal, 0.7, 30);
      if (hash(Math.floor(lo * 60), Math.floor(la * 60), 22) > 0.985) c = hex("#e8e4dc");   // cráteres jóvenes brillantes
      return c;
    },
    "Encélado": (lo, la) => {
      let c = mezcla(hex("#e9eef2"), hex("#ffffff"), esf(lo, la, 3, 23, 4));
      if (la < -0.95) for (let k = 0; k < 4; k++) {   // «rayas de tigre» del polo sur, donde salen los géiseres
        const f = Math.sin(lo * 1.0 + k * 0.42 + la * 6);
        if (Math.abs(f) < 0.05) c = mezcla(c, hex("#5fa6c9"), 0.8);
      }
      return c;
    },
    "Tritón": (lo, la) => {
      const melon = 0.5 + 0.5 * Math.sin(lo * 30 + ruido(lo * 8, la * 8, 24) * 6) * Math.sin(la * 30);   // terreno «piel de melón»
      let c = mezcla(hex("#b9a89c"), hex("#cfc0b2"), melon * (la > -0.3 ? 1 : 0.3));
      return mezcla(c, hex("#f0c8b8"), suave(-0.2, -0.6, la) * 0.85);   // casquete sur rosado
    },
    "Plutón": (lo, la) => {
      let c = rampa([[0, "#7a5038"], [0.5, "#a7744f"], [1, "#d1a77d"]], esf(lo, la, 3, 25, 5));
      const dx = ((lo - 3.1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      const hx = dx / 0.5, hy = (la - 0.08) / 0.4 + (ruido(lo * 6, la * 6, 28) - 0.5) * 0.05;   // curva de corazón implícita
      const corazon = (hx * hx + hy * hy - 1) ** 3 - hx * hx * hy ** 3;
      if (corazon < 0) c = mezcla(c, hex("#f3e7d6"), 0.85 * suave(0, -0.08, corazon));   // Tombaugh Regio (región en forma de corazón)
      const oscura = Math.hypot((dx + 1.7) / 1.05, (la + 0.22) / 0.2) + (ruido(lo * 5, la * 5, 27) - 0.5) * 0.6;
      if (oscura < 1) c = mezcla(c, hex("#3d2418"), 0.75 * suave(1, 0.7, oscura));   // región oscura ecuatorial
      return c;
    },
    "Ceres": (lo, la) => {
      let c = efectoCrateres(rampa([[0, "#5a5754"], [1, "#8d8984"]], esf(lo, la, 3, 26, 5)), lo, la, CR.cer, 0.9, 40);
      if (distAng(lo, la, 4.2, 0.35) < 0.025 || distAng(lo, la, 4.26, 0.33) < 0.012) c = hex("#ffffff");   // manchas brillantes de Occator
      return c;
    },
  };
  const ATMOSFERA = { "Venus": "#f6dda0", "Tierra": "#7fb8ff", "Marte": "#e9a27a", "Titán": "#e3a24a", "Júpiter": "#e8d7b8",
    "Saturno": "#efe0b4", "Urano": "#b8f2f4", "Neptuno": "#6f9cff", "Plutón": "#b7c8e8", "Tritón": "#d8e6ff" };
  const ANILLOS = { "Saturno": { int: 1.25, ext: 2.25, color: "#d8c49a", alfa: 0.85 }, "Urano": { int: 1.6, ext: 1.95, color: "#9fb4b8", alfa: 0.35 },
    "Neptuno": { int: 1.5, ext: 2.0, color: "#8a96b0", alfa: 0.07 } };   // los anillos de Júpiter son casi invisibles: no se dibujan
  const INCLINACION = { "Saturno": 0.47, "Urano": 1.7, "Neptuno": 0.5 };
  // punto de vista de cada miniatura [longitud central, inclinación hacia el polo sur] para mostrar su rasgo típico
  const VISTA = { "Júpiter": [2.2, 0.25], "Neptuno": [1.2, 0.25], "Plutón": [3.1, 0], "Ceres": [4.2, -0.2], "Marte": [4.8, 0.15],
    "Encélado": [0.4, 0.75], "Tritón": [0, 0.45], "Tierra": [5.6, -0.15], "Luna": [0, 0], "Ío": [1, 0] };
  const FUERZA_ATM = { "Plutón": 0.35, "Tritón": 0.3 };

  const cacheTex = new Map(), cacheMini = new Map();
  function texturaCanvas(nombre, w = 512, h = 256, respaldo) {   // equirectangular: x = longitud, y = latitud
    const clave = `${nombre}|${w}`;
    if (cacheTex.has(clave)) return cacheTex.get(clave);
    const pintor = PINTORES[nombre] || ((lo, la) => respaldo ? rampa([[0, respaldo[3]], [0.5, respaldo[0]], [1, respaldo[2]]], esf(lo, la, 3, 30, 5)) : [128, 128, 128]);
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const g = cv.getContext("2d"), img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const la = (0.5 - (y + 0.5) / h) * Math.PI;
      for (let x = 0; x < w; x++) {
        const c = pintor((x + 0.5) / w * Math.PI * 2, la), i = (y * w + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0); cacheTex.set(clave, cv); return cv;
  }
  // Miniatura: la misma textura proyectada sobre una esfera iluminada desde arriba a la izquierda, con halo de
  // atmósfera y anillos cuando corresponde. Devuelve una URL de datos (PNG) lista para <img>.
  function miniatura(nombre, px = 96, respaldo) {
    const clave = `${nombre}|${px}`;
    if (cacheMini.has(clave)) return cacheMini.get(clave);
    const tex = texturaCanvas(nombre, 256, 128, respaldo), td = tex.getContext("2d").getImageData(0, 0, 256, 128).data;
    const cv = document.createElement("canvas"); cv.width = cv.height = px;
    const g = cv.getContext("2d"), anillo = ANILLOS[nombre], escala = anillo ? 0.27 : 0.4, R = px * escala, cx = px / 2, cy = px / 2;
    const inc = INCLINACION[nombre] ?? 0.4;
    const dibujarAnillo = (delante) => {
      if (!anillo) return;
      const pasos = 60;
      for (let k = 0; k < pasos; k++) {
        const t = k / pasos, r = R * (anillo.int + (anillo.ext - anillo.int) * t), banda = 0.6 + 0.4 * Math.sin(t * 40 + Math.sin(t * 9) * 3);
        g.strokeStyle = anillo.color; g.globalAlpha = anillo.alfa * banda * (t > 0.55 && t < 0.6 ? 0.15 : 1);   // división de Cassini
        g.lineWidth = (anillo.ext - anillo.int) * R / pasos + 0.6;
        g.beginPath(); g.ellipse(cx, cy, r, r * Math.abs(Math.sin(0.28)), -inc * 0.35, delante ? 0 : Math.PI, delante ? Math.PI : Math.PI * 2); g.stroke();
      }
      g.globalAlpha = 1;
    };
    dibujarAnillo(false);
    const img = g.getImageData(0, 0, px, px), d = img.data, L = [-0.55, 0.5, 0.67], [giro, tilt] = VISTA[nombre] || [0.6 + nombre.length * 0.7, 0];
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const nx = (x + 0.5 - cx) / R, ny = (cy - y - 0.5) / R, r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2), y2 = ny * ct - nz * st, z2 = ny * st + nz * ct;   // girar la esfera para mostrar el hemisferio elegido
      const la = Math.asin(Math.max(-1, Math.min(1, y2))), lo = Math.atan2(nx, z2) + giro;
      const u = Math.floor(((lo / (Math.PI * 2)) % 1 + 1) % 1 * 256), v = Math.min(127, Math.floor((0.5 - la / Math.PI) * 128)), j = (v * 256 + u) * 4;
      const luz = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), k = 0.12 + 0.95 * luz ** 0.9, borde = Math.min(1, (1 - Math.sqrt(r2)) * R * 1.4);   // antialias
      const i = (y * px + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * (1 - borde) + Math.min(255, td[j + c] * k) * borde;
      d[i + 3] = Math.max(d[i + 3], 255 * borde);
    }
    g.putImageData(img, 0, 0);
    const atm = ATMOSFERA[nombre];
    if (atm) {   // halo de atmósfera, más intenso del lado iluminado
      const gr = g.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.18);
      const a = Math.round((FUERZA_ATM[nombre] ?? 1) * 170).toString(16).padStart(2, "0");
      gr.addColorStop(0, atm + "00"); gr.addColorStop(0.35, atm + a); gr.addColorStop(1, atm + "00");
      g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 1.2, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = "source-over";
    }
    dibujarAnillo(true);
    const url = cv.toDataURL("image/png"); cacheMini.set(clave, url); return url;
  }
  __modPlanetas.instancia = { texturaCanvas, miniatura, tieneAspecto: n => n in PINTORES, ANILLOS, ATMOSFERA };
  return __modPlanetas.instancia;
}
