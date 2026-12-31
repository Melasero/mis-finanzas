// Demostraciones animadas de la Guía: una figura de cápsulas por patrón de movimiento.
// Ángulos en grados: 0 = derecha, 90 = arriba. De lado, la figura mira a la derecha.
import { EJERCICIOS } from './ejercicios.js';

export const ANCHO = 200, ALTO = 200, SUELO = 188;
const TORSO = 42, BRAZO = 24, ANTEBRAZO = 22, MUSLO = 34, PIERNA = 33, PIE = 11, MANO = 8;
const CUERPO = MUSLO + PIERNA + TORSO;

const rad = g => g * Math.PI / 180;
const polar = (p, g, l) => [p[0] + l * Math.cos(rad(g)), p[1] - l * Math.sin(rad(g))];
const mas = (p, x, y) => [p[0] + x, p[1] + y];
const m = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => m(v, b[i], t)) : a + (b - a) * t);

// Cinemática inversa de dos huesos; s elige hacia qué lado dobla la articulación.
function ik(raiz, meta, l1, l2, s) {
  const dx = meta[0] - raiz[0], dy = meta[1] - raiz[1], largo = Math.hypot(dx, dy) || 1;
  const d = Math.min(Math.max(largo, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const ux = dx / largo, uy = dy / largo, a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  return [[raiz[0] + ux * a - uy * h * s, raiz[1] + uy * a + ux * h * s], [raiz[0] + ux * d, raiz[1] + uy * d]];
}
// Miembro: [ángulo1, ángulo2] | { to, s } (punto fijo) | { rel, s } (respecto a su raíz).
function miembro(raiz, def, l1, l2) {
  if (Array.isArray(def)) { const codo = polar(raiz, def[0], l1); return [codo, polar(codo, def[1], l2)]; }
  return ik(raiz, def.to ?? mas(raiz, ...def.rel), l1, l2, def.s);
}
const espejo = (def, cx) => (Array.isArray(def) ? def.map(g => 180 - g)
  : { s: -def.s, ...(def.to ? { to: [2 * cx - def.to[0], def.to[1]] } : { rel: [-def.rel[0], def.rel[1]] }) });

function esqueleto(d, p) {
  const frente = d.v === 'frente', { torso = TORSO, muslo = MUSLO, pierna = PIERNA } = d;
  const cadera = p.h, cuello = polar(cadera, p.t, torso);
  const cabeza = polar(cuello, p.n ?? p.t, 14);
  const ah = frente ? 14 : 0, ac = frente ? 8 : 0;
  const lado = polar([0, 0], p.t - 90, 1); // perpendicular al torso
  const sh = p.sh ?? 0;
  const j = {
    cadera, cuello, cabeza,
    hombro: [cuello[0] + lado[0] * ah, cuello[1] + lado[1] * ah - sh],
    hombro2: [cuello[0] - lado[0] * ah, cuello[1] - lado[1] * ah - sh],
    cadera1: mas(cadera, ac, 0), cadera2: mas(cadera, -ac, 0),
  };
  const l2 = p.l2 ?? (frente ? espejo(p.l, cadera[0]) : p.l.to ? { ...p.l, to: mas(p.l.to, -6, 0) } : p.l);
  const a2 = p.a2 ?? (frente ? espejo(p.a, cuello[0]) : p.a);
  [j.rodilla, j.pie] = miembro(j.cadera1, p.l, muslo, pierna);
  [j.rodilla2, j.pie2] = miembro(j.cadera2, l2, muslo, pierna);
  [j.codo, j.mano] = miembro(j.hombro, p.a, BRAZO, ANTEBRAZO);
  [j.codo2, j.mano2] = miembro(j.hombro2, a2, BRAZO, ANTEBRAZO);
  const f = p.f ?? 0, f2 = p.f2 ?? (frente ? 180 - f : f), largoPie = frente ? 7 : PIE;
  j.punta = polar(j.pie, f, largoPie);
  j.punta2 = polar(j.pie2, f2, largoPie);
  if (p.mu !== undefined) { j.dedos = polar(j.mano, p.mu, MANO); j.dedos2 = polar(j.mano2, p.mu, MANO); }
  return j;
}

export const HUESOS = [['cadera', 'cuello'], ['cadera1', 'rodilla'], ['rodilla', 'pie'], ['cadera2', 'rodilla2'], ['rodilla2', 'pie2'],
  ['hombro', 'codo'], ['codo', 'mano'], ['hombro2', 'codo2'], ['codo2', 'mano2']];

// ---------- utilería ----------
const linea = (a, b, clase, ancho) => ['line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: clase, ...(ancho && { 'stroke-width': ancho }) }];
const circulo = (c, r, clase) => ['circle', { cx: c[0], cy: c[1], r, class: clase }];
const caja = (x, y, w, h, clase = 'mueble', rx = 3) => ['rect', { x, y, width: w, height: h, rx, class: clase }];
const PISO = SUELO + 1.5;
const banca = (x1, x2, y) => [linea([x1 + 6, y + 6], [x1 + 6, PISO], 'fierro'), linea([x2 - 6, y + 6], [x2 - 6, PISO], 'fierro'), caja(x1, y, x2 - x1, 7)];
const pared = x => [caja(x, 8, 7, PISO - 8, 'mueble', 1)];
const mesa = (x1, x2, y) => [linea([x1 + 4, y + 4], [x1 + 4, PISO], 'fierro'), linea([x2 - 4, y + 4], [x2 - 4, PISO], 'fierro'), caja(x1, y - 3, x2 - x1, 7)];
const poste = (x, y) => [linea([x, y], [x, PISO], 'fierro'), linea([x - 9, PISO], [x + 9, PISO], 'fierro')];
const polea = (x, y) => [...poste(x, y), circulo([x, y], 5, 'fierro')];
const cable = (desde, hasta) => [linea(desde, hasta, 'cable'), circulo(hasta, 3, 'agarre')];
const disco = (c, r = 14) => [circulo(c, r, 'disco'), circulo(c, 3, 'agarre')];
const barraFrente = j => {
  const y = (j.mano[1] + j.mano2[1]) / 2, x1 = j.mano2[0] - 22, x2 = j.mano[0] + 22;
  return [linea([x1, y], [x2, y], 'fierro'), caja(x1, y - 13, 7, 26, 'disco'), caja(x2 - 7, y - 13, 7, 26, 'disco')];
};
// Mancuerna: 'punta' (eje hacia quien mira), 'h' horizontal, 'v' vertical.
const pesa = (c, tipo = 'h') => {
  if (tipo === 'punta') return disco(c, 7);
  const [dx, dy, w, h] = tipo === 'v' ? [0, 8, 13, 5] : [8, 0, 5, 13];
  return [linea(mas(c, -dx, -dy), mas(c, dx, dy), 'fierro'), caja(c[0] - dx - w / 2, c[1] - dy - h / 2, w, h, 'pesa', 2),
    caja(c[0] + dx - w / 2, c[1] + dy - h / 2, w, h, 'pesa', 2)];
};
const barra = j => disco(j.mano);
const pesas = tipo => j => pesa(j.mano, tipo);
const pesas2 = tipo => j => [...pesa(j.mano2, tipo), ...pesa(j.mano, tipo)];
const nada = () => [];

// ---------- patrones ----------
// Cada demostración: { pose(t), atras(j), delante(j), v: 'frente', tira, tiempo }. t: 0 inicio, 1 final.
const D = {};
const def = (id, pose, extra = {}) => { D[id] = { atras: nada, delante: nada, ...extra, pose }; };
const pies = (x, s = -1, y = 184) => ({ to: [x, y], s });
const COLGANDO = [-88, -88];

// De pie y sentadillas
const sentadilla = (t, a) => ({ h: m([100, 117.5], [78, 148], t), t: m(88, 55, t), l: pies(102), a });
def('sentadilla', t => sentadilla(t, m([-85, -80], [2, 6], t)));
def('sentadilla-barra', t => ({ ...sentadilla(t, { rel: [-6, 4], s: -1 }), n: m(88, 70, t) }), { delante: barra });
def('sentadilla-goblet', t => ({ ...sentadilla(t, { rel: [15, 12], s: 1 }), t: m(89, 66, t) }), { delante: pesas('v') });
def('sentadilla-pared', t => ({ h: [72, 150 - 0.8 * t], t: 90, l: pies(106), a: [-90, -88] }), { atras: () => pared(55), tiempo: true });

const zancada = (t, a) => ({ h: m([96, 122], [96, 148], t), t: 89, l: pies(124), l2: pies(64, -1, 178), f2: -55, a });
def('zancada', t => zancada(t, { rel: [3, 38], s: 1 }));
def('zancada-mancuernas', t => zancada(t, COLGANDO), { delante: pesas('punta') });
def('sentadilla-bulgara', t => ({
  h: m([98, 121], [90, 149], t), t: m(84, 74, t), l: pies(120), l2: { to: [50, 148], s: -1 }, f2: 185, a: { rel: [3, 38], s: 1 },
}), { atras: () => banca(24, 58, 153) });

def('sentadilla-cosaco', t => ({ h: m([100, 133], [124, 160], t), t: m(90, 82, t), l: pies(150), l2: pies(50, 1), a: { rel: [-12, 20], s: 1 } }), { v: 'frente' });

// Cadera: bisagra, peso muerto y puente
def('peso-muerto', t => ({ h: m([71, 130], [100, 117.5], t), t: m(25, 89, t), n: m(34, 89, t), l: pies(100), a: { to: m([111, 174], [103, 120], t), s: 1 } }),
  { delante: barra, tira: true });
const rumano = t => ({ h: m([100, 117.5], [78, 123], t), t: m(89, 10, t), n: m(89, 22, t), l: pies(100), a: m([-87, -87], [-90, -90], t) });
def('peso-muerto-rumano', rumano, { delante: barra });
def('rumano-mancuernas', rumano, { delante: pesas('punta') });

const HOMBRO_SUELO = [60, 179];
const supino = (alza, extra) => ({ h: polar(HOMBRO_SUELO, alza, TORSO), t: alza + 180, n: 178, a: [-5, -1], ...extra });
def('puente-gluteos', t => supino(m(3, 30, t), { l: pies(128) }), { brazoAtras: true, tira: true });
def('puente-una-pierna', t => { const g = m(3, 30, t); return supino(g, { l: [g + 40, g + 40], f: g + 100, l2: pies(128) }); }, { brazoAtras: true, tira: true });
def('curl-femoral-deslizante', t => supino(m(26, 7, t), { l: { to: [m(128, 166, t), 182], s: -1 }, f: 60 }),
  { atras: j => [caja(j.pie[0] - 9, 184, 18, 4, 'toalla', 2)], brazoAtras: true });
def('hip-thrust', t => {
  const g = m(-33, 0, t);
  return { h: polar([62, 146], g, TORSO), t: g + 180, n: m(150, 170, t), l: pies(138), a: { to: mas(polar([62, 146], g, TORSO), -2, -11), s: -1 } };
}, { atras: () => banca(30, 64, 152), delante: j => disco(mas(j.cadera, 0, -12)), tira: true });

def('curl-nordico', t => {
  const g = m(89, 38, t);
  return { h: polar([82, 182], g, MUSLO), t: g, l: [g - 180, 180], f: 180, a: m([-75, 35], [-62, -15], t) };
}, { atras: () => [caja(28, 160, 34, 16), linea([31, 176], [31, PISO], 'fierro')] });

// Cuatro apoyos
def('patada-gluteo', t => ({ h: [92, 148], t: 11, n: 8, l: m([-90, -180], [-193, -268], t), l2: [-90, -180], f: m(180, 90, t), f2: 180, a: { to: [134, 184], s: 1 } }), { tira: true });
def('flexion-munecas', t => {
  const g = m(0, -68, t), muneca = polar([144, 185], g + 180, MANO), y = muneca[1] - 45;
  return { h: [92, 148], t: Math.asin((148 - y) / TORSO) * 180 / Math.PI, n: 8, l: [-90, -180], f: 180, a: { to: muneca, s: 1 }, mu: g };
}, { tira: true });

// Gemelos
const talones = (t, extra) => {
  const f = m(22, -55, t), pie = polar([108, 174], f + 180, PIE), h = mas(pie, -2, -66.8);
  return { h, t: 89, l: { to: pie, s: -1 }, f, a: { to: [140, 100], s: 1 }, ...extra(h) };
};
const escalon = () => [caja(104, 176, 40, PISO - 176, 'mueble', 1), ...poste(146, 92)];
def('elevacion-talones', t => talones(t, () => ({})), { atras: escalon, tira: true });
def('elevacion-talon-una-pierna', t => talones(t, () => ({ l2: [-78, -160], f2: 200 })), { atras: escalon, tira: true });
def('gemelos-maquina', t => ({ ...talones(t, () => ({})), a: { rel: [9, -3], s: 1 } }), {
  atras: j => [...poste(52, 40), linea([52, j.cuello[1] - 8], [j.cuello[0] - 8, j.cuello[1] - 8], 'fierro'), caja(104, 176, 34, PISO - 176, 'mueble', 1)],
  delante: j => [caja(j.cuello[0] - 14, j.cuello[1] - 12, 22, 8, 'almohada', 4)], tira: true,
});

// Aductores acostado
def('aductor-acostado', t => ({ h: [98, 179], t: 166, n: 160, l: m([0, 0], [22, 22], t), l2: [48, -62], a: [224, 82], a2: [-18, 8] }), { brazoAtras: true, tira: true });
def('plancha-copenhague', t => ({ h: [94, 157 - t], t: 178, n: 172, l: [2, 2], l2: [-17, -17], a: [-90, 0], a2: { rel: [34, -6], s: -1 } }),
  { atras: () => banca(146, 186, 160), tiempo: true });

// Remos colgado bajo apoyo: talones fijos y cuerpo recto
const colgadoBajo = (x, y1, y2) => t => {
  const y = m(y1, y2, t), g = 180 - Math.asin((183 - y) / CUERPO) * 180 / Math.PI;
  return { h: polar([166, 183], g, MUSLO + PIERNA), t: g, l: [g - 180, g - 180], f: 75, a: { to: [x, 118], s: -1 } };
};
def('remo-mesa', colgadoBajo(62, 162, 137), { atras: () => mesa(32, 92, 116), delante: j => [circulo(j.mano, 3.5, 'agarre')], tira: true });
def('curl-mesa', colgadoBajo(46, 160, 130), { atras: () => mesa(20, 76, 116), delante: j => [circulo(j.mano, 3.5, 'agarre')], tira: true });
def('remo-invertido', colgadoBajo(62, 162, 133), { atras: () => [...poste(34, 112), linea([34, 118], [62, 118], 'fierro')], delante: j => [circulo(j.mano, 4.5, 'agarre')], tira: true });

// Boca abajo
const prono = (torso, brazos, piernas) => ({ h: [84, 180], t: torso, n: torso + 4, l: [piernas, piernas], f: 182, a: brazos });
def('jalon-toalla', t => ({ ...prono(m(7, 13, t), { rel: m([45, -2], [6, -7], t), s: -1 }, 182) }), {
  delante: j => [linea(mas(j.mano, -3, -5), mas(j.mano, 3, 5), 'toalla-l')], tira: true,
});
def('superman', t => prono(m(2, 19, t), m([2, 2], [24, 24], t), m(181, 164, t)), { tira: true });
def('extension-lumbar-suelo', t => prono(m(2, 26, t), { rel: m([10, -3], [7, -10], t), s: -1 }, 182), { tira: true });
def('elevacion-y-suelo', t => ({ ...prono(6, m([-2, -2], [30, 30], t), 182), a2: m([-6, -6], [20, 20], t) }), { tira: true });
// En T: vista desde la cabeza; torso y piernas quedan escorzados.
def('elevacion-t-suelo', t => ({ h: [100, 180], t: 90, n: 90, sh: m(0, 4, t), l: [-30, -5], a: m([-3, -3], [28, 28], t) }),
  { v: 'frente', torso: 8, muslo: 10, pierna: 8, tira: true });

// Flexiones: puntas fijas y cuerpo recto
const tabla = (ankle, g, extra) => ({ h: polar(ankle, g, MUSLO + PIERNA), t: g, n: g + 6, l: [g + 180, g + 180], f: -90, ...extra });
const flexion = (mano, y1, y2, ankleY = 174) => t => {
  const g = Math.asin((ankleY - m(y1, y2, t)) / CUERPO) * 180 / Math.PI;
  return tabla([40, ankleY], g, { a: { to: mano, s: 1 } });
};
def('flexion', flexion([143, 184], 139, 170));
def('flexion-diamante', flexion([132, 184], 141, 168), { delante: j => [['path', { d: `M${j.mano[0] - 7} 186l7-4 7 4-7 2z`, class: 'marca' }]] });
def('flexion-inclinada', flexion([128, 140], 96, 118), { atras: () => mesa(120, 176, 142) });
def('flexion-pica', t => ({ h: m([86, 113], [101, 122], t), t: m(-52, -44, t), n: m(-15, -32, t), l: pies(56, -1, 176), f: -55, a: { to: [140, 184], s: 1 } }));
def('flexion-pino', t => ({ h: m([139, 97], [140, 122], t), t: -92, n: -58, l: [76, 76], f: 90, a: { to: [134, 184], s: 1 } }), { atras: () => pared(166) });

def('elevacion-lateral-pared', t => ({ h: m([108, 119], [100, 117.5], t), t: m(70, 89, t), l: pies(92, -1), l2: pies(78, 1), a: { to: [158, 92], s: 1 }, a2: [-95, -92] }),
  { v: 'frente', atras: () => pared(162), tira: true });

def('fondos-banco', t => {
  const s = m([84, 100], [82, 124], t), h = polar(s, -88, TORSO);
  return { h, t: 92, n: 90, l: { to: [139, 183], s: -1 }, f: 60, a: { to: [80, 145], s: 1 } };
}, { atras: () => banca(42, 84, 148) });

// Planchas
def('plancha', t => tabla([36, 174], 7.8 + 0.6 * t, { a: [-90, 0] }), { tiempo: true });
def('plancha-lateral', t => {
  const g = 168 - 0.6 * t;
  return { h: polar([168, 182], g, MUSLO + PIERNA), t: g, n: g - 6, l: [g - 180, g - 180], f: 80, a: [-90, 0], a2: [92, 92] };
}, { tiempo: true });

// Abdomen en el piso
const acostado = (torso, extra) => ({ h: [103, 179], t: torso, n: torso, ...extra });
def('crunch', t => acostado(m(178, 140, t), { l: pies(142), a: { rel: m([-12, -4], [-10, -9], t), s: 1 } }), { tira: true });
def('elevacion-piernas', t => ({ h: [96, 179], t: 180, l: m([3, 3], [90, 90], t), f: m(70, 160, t), a: [-4, 0] }), { brazoAtras: true, tira: true });
def('bicicleta', t => acostado(150, { l: m([118, -5], [28, 24], t), l2: m([28, 24], [118, -5], t), f: 70, a: { rel: m([-6, -11], [-9, -6], t), s: 1 } }), { tira: true });
def('giro-ruso', t => ({
  h: [100, 174], t: m(97, 83, t), n: m(95, 85, t), l: [36, -100], f: 0, a: { to: [m(64, 142, t), 164], s: 1 },
  a2: { to: [m(58, 136, t), 164], s: -1 },
}), { v: 'frente', torso: 34, muslo: 30, pierna: 27, delante: j => [circulo([(j.mano[0] + j.mano2[0]) / 2, j.mano[1]], 7, 'pesa')] });

// Barra fija y paralelas
const barraAlta = () => [...poste(36, 30), ...poste(164, 30), linea([36, 32], [164, 32], 'fierro')];
def('dominada', t => {
  const cuello = [100, m(77, 39, t)];
  return { h: mas(cuello, 0, TORSO), t: 90, l: { rel: [2, 62], s: -1 }, f: -60, a: { to: [128, 32], s: 1 } };
}, { v: 'frente', atras: barraAlta, delante: j => [circulo(j.mano, 4, 'agarre'), circulo(j.mano2, 4, 'agarre')], tira: true });
const colgar = (s, t, piernas) => ({ h: polar(s, t + 180, TORSO), t, l: piernas, f: -50, a: { to: [104, 32], s: 1 } });
const barraPunta = () => [linea([150, 32], [104, 32], 'fierro'), ...poste(150, 32)];
const barraMano = j => [circulo(j.mano, 4.5, 'agarre')];
def('dominada-supina', t => ({ ...colgar(m([102, 77], [92, 45], t), m(90, 80, t), [-70, -128]), n: m(92, 104, t) }),
  { atras: barraPunta, delante: barraMano, tira: true });
def('colgado', t => colgar([102, 77.5 - t], 90, [-70, -124]), { atras: barraPunta, delante: barraMano, tiempo: true });
def('elevacion-rodillas-colgado', t => colgar([102, 77.5], m(90, 100, t), m([-68, -124], [28, -84], t)),
  { atras: barraPunta, delante: barraMano, tira: true });
def('fondos-paralelas', t => {
  const s = m([99, 73], [111, 99], t), g = m(86, 66, t);
  return { h: polar(s, g + 180, TORSO), t: g, l: [-72, -165], f: -125, a: { to: [100, 118], s: 1 } };
}, { atras: () => [...poste(122, 118), linea([80, 118], [124, 118], 'fierro')], delante: barraMano });

// Press acostado
const enBanca = mano => t => ({ h: [108, 141], t: 180, l: pies(142), a: { to: m(...mano, t), s: 1 } });
const bancaPlana = () => banca(38, 122, 150);
def('press-banca', enBanca([[68, 96], [76, 128]]), { atras: bancaPlana, delante: barra });
def('press-cerrado', enBanca([[66, 96], [86, 130]]), { atras: bancaPlana, delante: barra });
def('press-mancuernas', enBanca([[66, 96], [69, 134]]), { atras: bancaPlana, delante: pesas('h') });
def('press-inclinado-mancuernas', t => ({ h: [108, 153], t: 147, n: 147, l: pies(142), a: { to: m([74, 87], [84, 121], t), s: 1 } }), {
  atras: () => [linea([108, 163], [64, 134.5], 'respaldo'), linea([80, 147], [80, PISO], 'fierro'), ...banca(102, 128, 160)],
  delante: pesas('h'),
});

// De pie con peso
const dePie = extra => ({ h: [96, 117.5], t: 89, l: pies(98), ...extra });
def('press-militar', t => ({ ...dePie({ a: { rel: m([13, 1], [3, -45], t), s: 1 } }), n: m(104, 88, t) }), { delante: barra, tira: true });
def('press-hombro-mancuernas', t => ({ h: [100, 117.5], t: 90, l: pies(111), a: { rel: m([21, -10], [4, -45], t), s: 1 } }),
  { v: 'frente', delante: pesas2('h'), tira: true });
const curl = t => dePie({ a: m([-88, -84], [-94, 62], t) });
def('curl-barra', curl, { delante: barra, tira: true });
def('curl-mancuernas', curl, { delante: pesas('punta'), tira: true });
def('curl-martillo', curl, { delante: j => pesa(j.mano, 'v'), tira: true });
def('extension-triceps-mancuerna', t => dePie({ a: m([88, 92], [100, 232], t) }), { delante: pesas('v') });
const encoger = t => ({ h: [100, 117.5], t: 90, sh: m(0, 9, t), l: pies(110), a: [-80, -87] });
def('encogimiento-barra', encoger, { v: 'frente', delante: barraFrente, tira: true });
def('encogimiento-mancuernas', t => ({ ...encoger(t), a: [-76, -84] }), { v: 'frente', delante: pesas2('punta'), tira: true });
def('elevaciones-laterales', t => ({ h: [100, 117.5], t: 90, l: pies(108), a: m([-78, -84], [3, 0], t) }), { v: 'frente', delante: pesas2('punta'), tira: true });
def('pajaros', t => ({ h: [100, 120], t: 90, n: -90, l: pies(110), a: m([-96, -100], [14, -4], t) }),
  { v: 'frente', torso: 18, delante: pesas2('punta'), tira: true });
def('inclinacion-lateral', t => ({ h: m([100, 117.5], [96, 118], t), t: m(90, 62, t), l: pies(111), a: [-86, -90], a2: { rel: [6, 36], s: 1 } }),
  { v: 'frente', delante: pesas('punta') });

// Remos y muñeca
def('remo-barra', t => ({ h: [80, 128], t: 24, n: 32, l: pies(96), a: { to: m([118, 156], [103, 131], t), s: 1 } }), { delante: barra, tira: true });
def('remo-mancuerna', t => ({ h: [84, 119], t: 9, n: 14, l: pies(78), l2: [-90, -180], f2: 180, a: { to: m([125, 157], [104, 128], t), s: 1 }, a2: { to: [132, 153], s: 1 } }),
  { atras: () => banca(46, 146, 157), delante: pesas('h'), tira: true });
const sentadoMuneca = t => ({ h: [76, 147], t: 58, n: 62, l: pies(114), a: { to: [114, 141], s: 1 }, mu: m(-48, 52, t) });
def('curl-muneca-barra', sentadoMuneca, { atras: () => banca(56, 92, 155), delante: j => disco(j.dedos, 10), tira: true });
def('curl-muneca-mancuerna', sentadoMuneca, { atras: () => banca(56, 92, 155), delante: j => pesa(j.dedos, 'punta'), tira: true });

// Máquinas
def('prensa', t => ({ h: [78, 162], t: 134, n: 120, l: { to: polar([78, 162], 42, m(65, 37, t)), s: -1 }, f: 132, a: [-64, -10] }), {
  atras: () => [linea([80, 172], [40, 131], 'respaldo'), linea([66, 172], [96, 174], 'respaldo'), linea([68, 176], [68, PISO], 'fierro'), linea([94, 178], [158, 114], 'guia')],
  delante: j => { const c = polar(mas(j.pie, 0, 0), 42, 7); return [linea(polar(c, 132, 20), polar(c, -48, 20), 'plataforma')]; },
});
const sillon = () => [linea([66, 93], [71, 145], 'respaldo'), ...banca(66, 108, 142)];
def('extension-cuadriceps', t => ({ h: [80, 135], t: 96, l: [0, m(-94, -3, t)], f: m(0, 80, t), a: [-84, -40] }), {
  atras: sillon, delante: j => [linea(j.rodilla, mas(j.pie, 0, 0), 'guia'), circulo(polar(j.pie, m(0, 90, (j.rodilla[1] - j.pie[1] + 33) / 33), 7), 6, 'almohada')], tira: true,
});
def('curl-femoral', t => ({ h: [100, 133], t: 2, n: 8, l: [180, m(180, 72, t)], f: m(200, 110, t), a: [-78, -10] }), {
  atras: () => banca(58, 144, 142), delante: j => [linea(j.rodilla, j.pie, 'guia'), circulo(polar(j.pie, m(90, 0, (j.rodilla[1] - j.pie[1]) / 32), 7), 6, 'almohada')], tira: true,
});
def('press-pecho-maquina', t => ({ h: [76, 141], t: 93, l: pies(114), a: { rel: m([13, 9], [45, 5], t), s: 1 } }), {
  atras: j => [...banca(62, 96, 148), linea([63, 96], [66, 146], 'respaldo'), ...poste(150, 40), linea([150, 44], j.mano, 'guia')],
  delante: j => [circulo(j.mano, 5, 'agarre')], tira: true,
});
const sentadoFrente = extra => ({ h: [100, 139], t: 90, l: m([-22, -88], [-22, -88], 0), ...extra });
const piernasSentado = { muslo: 24, pierna: 24 };
const maquinaPecho = () => [...poste(38, 36), ...poste(162, 36), linea([38, 40], [162, 40], 'fierro'), ...banca(78, 122, 144)];
const manoFrente = (a, b) => t => sentadoFrente({ a: { to: m(a, b, t), s: 1 } });
const manijas = j => [linea(mas(j.mano, 0, -9), mas(j.mano, 0, 9), 'plataforma'), linea(mas(j.mano2, 0, -9), mas(j.mano2, 0, 9), 'plataforma')];
def('contractora', manoFrente([140, 75], [103, 100]), {
  v: 'frente', ...piernasSentado, atras: () => [caja(80, 84, 40, 58, 'mueble', 8), ...maquinaPecho()], delante: manijas, tira: true,
});
def('pajaros-maquina', manoFrente([103, 98], [151, 95]), {
  v: 'frente', ...piernasSentado, atras: maquinaPecho,
  delante: j => [caja(92, 104, 16, 30, 'almohada', 6), ...manijas(j)], tira: true,
});
def('aductor-maquina', t => ({ h: [100, 140], t: 90, l: m([-22, -86], [-78, -92], t), a: [-68, -92] }), {
  v: 'frente', muslo: 24, pierna: 24, atras: () => [caja(84, 80, 32, 60, 'mueble', 8), ...banca(76, 124, 146)],
  delante: j => [caja(j.rodilla[0] - 10, j.rodilla[1] - 9, 7, 18, 'almohada', 3), caja(j.rodilla2[0] + 3, j.rodilla2[1] - 9, 7, 18, 'almohada', 3)], tira: true,
});
def('hiperextension', t => {
  const g = m(52, -38, t);
  return { h: [103, 123], t: g, n: g, l: { to: [62, 174], s: -1 }, f: -30, a: { rel: polar([0, 0], g - 75, 15), s: 1 } };
}, { atras: () => [linea([62, 184], [118, 126], 'guia'), linea([90, 156], [96, PISO], 'fierro'), linea([50, 164], [66, 186], 'plataforma'), circulo([111, 132], 8, 'almohada')] });

// Poleas
def('jalon-pecho', t => ({ h: [88, 149], t: m(93, 101, t), n: 95, l: pies(124), a: { rel: m([14, -43], [15, 8], t), s: 1 } }), {
  atras: () => [...banca(72, 104, 156), ...poste(150, 20), linea([150, 20], [106, 20], 'fierro'), circulo([106, 22], 5, 'fierro')],
  delante: j => [...cable([106, 24], j.mano), circulo([j.rodilla[0] - 5, j.rodilla[1] - 9], 6, 'almohada')], tira: true,
});
def('remo-polea', t => ({ h: [66, 150], t: m(84, 93, t), l: { to: [125, 168], s: -1 }, f: 75, a: { to: m([113, 122], [77, 132], t), s: 1 } }), {
  atras: () => [...banca(48, 92, 157), linea([134, 154], [131, 184], 'plataforma'), ...polea(178, 134)], delante: j => cable([178, 134], j.mano), tira: true,
});
def('face-pull', t => ({ h: [78, 117.5], t: 91, l: pies(92), l2: pies(64), a: { rel: m([45, -6], [8, -14], t), s: -1 } }),
  { atras: () => polea(178, 58), delante: j => cable([178, 58], j.mano), tira: true });
def('triceps-polea', t => ({ h: [86, 118], t: 83, l: pies(90), a: m([-86, 28], [-91, -84], t) }),
  { atras: () => polea(150, 24), delante: j => cable([150, 24], j.mano), tira: true });
def('crunch-polea', t => {
  const g = m(82, 18, t);
  return { h: [97, 148], t: g, n: g - 8, l: [-85, -180], f: 180, a: { rel: polar([0, 0], g + m(5, -15, t), 13), s: -1 } };
}, { atras: () => polea(162, 24), delante: j => cable([162, 24], j.mano), tira: true });
def('lenador-polea', t => ({ h: [102, 119], t: m(100, 74, t), l: pies(128), l2: pies(78, 1), a: { to: m([72, 56], [138, 128], t), s: 1 }, a2: { to: m([68, 58], [132, 130], t), s: -1 } }),
  { v: 'frente', atras: () => polea(22, 30), delante: j => cable([22, 30], j.mano), tira: true });

// ---------- cálculo y dibujo ----------
const INFO = new Map(EJERCICIOS.map(x => [x.id, x]));
export const tieneDemo = id => Object.hasOwn(D, id);
export const posiciones = (id, t) => esqueleto(D[id], D[id].pose(t));

// Qué parte se pinta con el color de acento según el músculo principal.
const MIEMBRO = { cuadriceps: 'muslo', isquios: 'muslo', aductores: 'muslo', gemelos: 'pierna', biceps: 'brazo', triceps: 'brazo', antebrazo: 'antebrazo' };
const TRAMO = { dorsales: [0.3, 0.85], trapecio: [0.78, 1], lumbar: [0.08, 0.45], pecho: [0.55, 0.9], abdominales: [0.12, 0.58], oblicuos: [0.12, 0.58] };

export function dibujo(id, t) {
  const d = D[id], j = posiciones(id, t), mus = INFO.get(id)?.musculo, frente = d.v === 'frente';
  const parte = (p, lejos) => (MIEMBRO[mus] === p ? 'acento' : 'piel') + (lejos ? ' lejos' : '');
  const extremidad = (puntos, anchos, clases) => [
    ...anchos.map((w, i) => linea(puntos[i], puntos[i + 1], 'contorno', w + 2.5)),
    ...anchos.map((w, i) => linea(puntos[i], puntos[i + 1], clases[i], w)),
  ];
  const piernaDe = (n, lejos) => extremidad([j[n ? 'cadera2' : 'cadera1'], j['rodilla' + n], j['pie' + n], j['punta' + n]],
    [13, 9.5, 6.5], [parte('muslo', lejos), parte('pierna', lejos), parte('pie', lejos)]);
  const brazoDe = (n, lejos) => {
    const puntos = [j['hombro' + n], j['codo' + n], j['mano' + n]], anchos = [9.5, 7.5], clases = [parte('brazo', lejos), parte('antebrazo', lejos)];
    if (j.dedos) { puntos.push(j['dedos' + n]); anchos.push(6.5); clases.push(parte('mano', lejos)); }
    return [...extremidad(puntos, anchos, clases),
      ...(mus?.startsWith('hombro') ? [circulo(j['hombro' + n], 6.5, 'relleno-acento' + (lejos ? ' lejos' : ''))] : [])];
  };
  const en = k => m(j.cadera, j.cuello, k);
  const ancho = frente ? 22 : 17;
  const torso = [
    linea(j.cadera, j.cuello, 'contorno', ancho + 2.5), linea(j.cadera, j.cuello, 'piel', ancho),
    ...(frente ? [linea(j.hombro2, j.hombro, 'piel', 11), linea(j.cadera2, j.cadera1, 'piel', 13)] : []),
    ...(TRAMO[mus] ? [linea(en(TRAMO[mus][0]), en(TRAMO[mus][1]), 'acento', ancho - 7)] : []),
  ];
  const cabeza = [circulo(j.cabeza, 9.5, 'cabeza')];
  const cuerpo = frente
    ? [...piernaDe('2'), ...piernaDe(''), ...torso, ...cabeza, ...brazoDe('2'), ...brazoDe('')]
    : [...piernaDe('2', true), ...brazoDe('2', true), ...(d.brazoAtras ? brazoDe('') : []), ...torso, ...cabeza, ...piernaDe(''), ...(d.brazoAtras ? [] : brazoDe(''))];
  const gluteo = mus === 'gluteos' ? [circulo(j.cadera, 8, 'relleno-acento')] : [];
  return [linea([4, PISO], [196, PISO], 'suelo'), ...d.atras(j), ...cuerpo, ...gluteo, ...d.delante(j)];
}

// Fase de la animación: ms → t (0..1). Subir con carga dura ~1 s y bajar ~1,6 s.
export function fase(ms, id) {
  const { tira, tiempo } = D[id];
  if (tiempo) return (1 - Math.cos(ms / 3600 * 2 * Math.PI)) / 2;
  const ida = tira ? 1000 : 1600, vuelta = tira ? 1600 : 1000, x = ms % (ida + 400 + vuelta + 300);
  const suave = p => (1 - Math.cos(Math.PI * Math.min(Math.max(p, 0), 1))) / 2;
  return x < ida + 400 ? suave(x / ida) : 1 - suave((x - ida - 400) / vuelta);
}

const SVG = 'http://www.w3.org/2000/svg';
const nodo = (tag, attrs = {}) => {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
};

// Aire de sobra por arriba que se recorta (los ejercicios de piso no llenan el cuadro).
export function techo(id) {
  if (!tieneDemo(id)) return 0;
  const ys = [0, 0.25, 0.5, 0.75, 1].flatMap(t => dibujo(id, t).map(([tag, a]) =>
    (tag === 'line' ? Math.min(a.y1, a.y2) - 6 : tag === 'circle' ? a.cy - a.r : tag === 'rect' ? a.y : ALTO)));
  return Math.max(0, Math.min(90, Math.floor(Math.min(...ys)) - 14));
}

export function demo(id) {
  const y = techo(id);
  const svg = nodo('svg', { viewBox: `0 ${y} ${ANCHO} ${ALTO - y}`, class: 'demo', role: 'img', 'aria-label': `Demostración: ${INFO.get(id)?.nombre ?? id}` });
  if (!tieneDemo(id)) return svg;
  const capa = (t, clase) => {
    const g = nodo('g', clase ? { class: clase } : {});
    g.append(...dibujo(id, t).map(([tag, attrs]) => nodo(tag, attrs)));
    svg.append(g);
    return g;
  };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    capa(0, 'tenue');
    capa(1);
    return svg;
  }
  const g = capa(0);
  let cuadro = 0, inicio;
  const paso = ahora => {
    if (!svg.isConnected) { cuadro = 0; return; }
    inicio ??= ahora;
    dibujo(id, fase(ahora - inicio, id)).forEach(([, attrs], i) => { for (const k in attrs) g.children[i].setAttribute(k, attrs[k]); });
    cuadro = requestAnimationFrame(paso);
  };
  // El observador avisa al entrar, salir de pantalla o quitarse del documento.
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) cuadro ||= requestAnimationFrame(paso);
    else { cancelAnimationFrame(cuadro); cuadro = 0; }
  }).observe(svg);
  return svg;
}
