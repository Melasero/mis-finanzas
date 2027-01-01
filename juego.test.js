import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CAPITAL, DUR, RIVAL, RETO, aciertos, aplicarPrecio, aplicarVelas, comprar, cotizarCompra, crearMercado, elegirReto, esperar,
  leerPrecio, marcar, nuevoJuego, patrimonio, ponerNiveles, reto, rival, salida, validarJuego, velasBinance, velasCoinbase, vender, MONEDAS, rachaArena,
} from './juego.js';

const T = Date.UTC(2026, 11, 31, 22); // cerca del cambio de año
const M = DUR['1m'], H = DUR['1h'];
let n = 0;
const id = () => `op${++n}`;
const nueva = () => nuevoJuego(T);
const compra = (j, cambios = {}) => comprar(j, { moneda: 'BTC', usd: 1000, precio: 100, ahora: T, id: id(), ...cambios });
const venta = (j, cambios = {}) => vender(j, { moneda: 'BTC', precio: 100, ahora: T + M, id: id(), ...cambios });
const vela = (t, o, h, l, c, dur = M) => ({ t, o, h, l, c, v: 1, dur });
const cerca = (a, b, e = 0.011) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('comisión y deslizamiento se cobran en cada lado', () => {
  const j = compra(nueva());
  assert.equal(j.efectivo, 0);
  assert.equal(j.comisiones, 2.5);
  cerca(j.posiciones.BTC.cantidad, 997.5 / 100.05, 1e-9);
  const k = venta(j);
  // 997.5/100.05 · 99.95 = 996.50 ; comisión 2.49 ; quedan 994.01
  assert.equal(k.efectivo, 994.01);
  assert.equal(k.comisiones, 4.99);
  assert.equal(k.ops.at(-1).ganancia, -5.99);
  assert.deepEqual(k.posiciones, {});
  assert.equal(k.ventas, 1);
  assert.equal(aciertos(k), 0);
  assert.equal(aciertos(nueva()), null);
  validarJuego(JSON.parse(JSON.stringify(k)));
});

test('compras seguidas suman cantidad y costo (precio medio)', () => {
  let j = compra(nueva(), { usd: 250 });
  j = compra(j, { usd: 250, precio: 200 });
  const p = j.posiciones.BTC;
  cerca(p.cantidad, cotizarCompra(250, 100).cantidad + cotizarCompra(250, 200).cantidad, 1e-12);
  assert.equal(p.costo, 500);
  assert.equal(j.efectivo, 500);
  cerca(p.costo / p.cantidad, 100 * 1.0005 * (4 / 3) / .9975, 0.01); // media armónica de 100 y 200, con costos (la comisión se redondea al centavo)
});

test('venta parcial reparte el costo y los redondeos no crean ni pierden centavos', () => {
  let j = compra(nueva());
  j = venta(j, { parte: .25, precio: 120 });
  assert.equal(j.posiciones.BTC.costo, 750);
  assert.equal(j.ganadas, 1);
  j = venta(j, { parte: .5, precio: 120 });
  j = venta(j, { precio: 120 });
  assert.deepEqual(j.posiciones, {});
  const ganado = j.ops.filter(o => o.tipo === 'venta').reduce((s, o) => s + o.ganancia, 0);
  assert.equal(Math.round((1000 + ganado) * 100), Math.round(j.efectivo * 100));
  for (const x of [j.efectivo, j.comisiones]) assert.equal(x, Math.round(x * 100) / 100);
});

test('lo que quedaría en menos de un dólar se vende todo', () => {
  const j = compra(nueva(), { usd: 2 });
  assert.deepEqual(venta(j, { parte: .75 }).posiciones, {});
});

test('doble toque: la misma orden no se repite', () => {
  const j = compra(nueva(), { usd: 100, id: 'a' });
  assert.equal(compra(j, { usd: 100, id: 'a' }), j);
  const k = venta(j, { parte: .5, id: 'b' });
  assert.equal(venta(k, { parte: .5, id: 'b' }), k);
});

test('sin saldo, montos raros y niveles al revés se rechazan', () => {
  assert.throws(() => compra(nueva(), { usd: 1000.01 }), /alcanza/);
  assert.throws(() => compra(compra(nueva()), { usd: 1 }), /alcanza/);
  for (const usd of [0, -5, .5, NaN, Infinity]) assert.throws(() => compra(nueva(), { usd }));
  assert.throws(() => compra(nueva(), { precio: 0 }));
  assert.throws(() => compra(nueva(), { baja: 100 }), /menor/);
  assert.throws(() => compra(nueva(), { sube: 100 }), /mayor/);
  assert.throws(() => venta(nueva()), /No tienes/);
  assert.throws(() => venta(compra(nueva()), { parte: 1.5 }));
  assert.throws(() => ponerNiveles(compra(nueva()), 'BTC', { baja: NaN, sube: null }, 100, T), /válido/);
});

test('salida dentro de una vela: el malo gana y el hueco va a la apertura', () => {
  const p = { baja: 90, sube: 110 };
  assert.equal(salida(p, vela(T, 100, 109, 91, 100)), null);
  assert.deepEqual(salida(p, vela(T, 100, 120, 80, 100)), { motivo: 'baja', precio: 90 });
  assert.deepEqual(salida(p, vela(T, 85, 120, 80, 100)), { motivo: 'baja', precio: 85 });
  assert.deepEqual(salida(p, vela(T, 115, 120, 80, 100)), { motivo: 'sube', precio: 115 });
  assert.deepEqual(salida(p, vela(T, 100, 111, 99, 100)), { motivo: 'sube', precio: 110 });
  assert.equal(salida({ baja: null, sube: null }, vela(T, 1, 9, 1, 2)), null);
});

test('revisa las velas de cuando la app estuvo cerrada, también al cambiar de año', () => {
  const j = compra(nueva(), { baja: 90, sube: 130 });
  const quietas = [vela(T - M, 100, 200, 1, 100), vela(T + M, 100, 101, 99, 100), vela(T + 2 * M, 100, 101, 99, 100)];
  // la vela de antes de comprar no cuenta; la que se está formando no adelanta la revisión
  const k = aplicarVelas(j, 'BTC', quietas, T + 2 * M + 5000);
  assert.equal(k.posiciones.BTC.revisado, T + 2 * M);
  assert.equal(k.ops.length, 1);
  assert.equal(aplicarVelas(k, 'BTC', quietas, T + 2 * M + 5000), k);
  const enero = Date.UTC(2027, 0, 1, 3);
  const v = aplicarVelas(k, 'BTC', [vela(enero, 70, 75, 60, 72, DUR['15m'])], enero + H);
  assert.deepEqual(v.posiciones, {});
  assert.equal(v.ops.at(-1).motivo, 'baja');
  cerca(v.ops.at(-1).precio, 70 * .9995, 1e-9);
  assert.equal(v.ops.at(-1).t, enero);
  validarJuego(v);
});

test('el precio en vivo también dispara la venta', () => {
  const j = compra(nueva(), { sube: 110 });
  assert.equal(aplicarPrecio(j, 'BTC', 109.9, T + M), j);
  assert.equal(aplicarPrecio(j, 'BTC', 111, T + M).ops.at(-1).motivo, 'sube');
  assert.equal(aplicarPrecio(j, 'ETH', 1, T + M), j);
});

test('patrimonio y peor caída', () => {
  const j = compra(nueva(), { usd: 500 });
  assert.equal(patrimonio(j, {}), null);
  cerca(patrimonio(j, { BTC: { precio: 100 } }), 998.5);
  let m = marcar(j, 1200);
  m = marcar(m, 900);
  m = marcar(m, 1100);
  assert.equal(m.pico, 1200);
  cerca(m.caida, .25, 1e-9);
});

test('partida dañada o manipulada no se acepta', () => {
  const bien = compra(nueva(), { usd: 100 });
  validarJuego(bien);
  const malos = [
    null, 7, {}, { ...bien, v: 2 }, { ...bien, efectivo: -1 }, { ...bien, efectivo: '5' }, { ...bien, posiciones: [] },
    { ...bien, posiciones: { PEPE: bien.posiciones.BTC } }, { ...bien, posiciones: { BTC: { ...bien.posiciones.BTC, cantidad: -1 } } },
    { ...bien, ops: 'x' }, { ...bien, ops: [{ ...bien.ops[0], precio: null }] }, { ...bien, ops: [null] }, { ...bien, ganadas: 3 },
    JSON.parse('{"v":1,"inicio":1,"efectivo":1,"posiciones":{"__proto__":{}},"ops":[],"comisiones":0,"ventas":0,"ganadas":0,"pico":0,"caida":0}'),
  ];
  for (const x of malos) assert.throws(() => validarJuego(x), JSON.stringify(x));
});

test('velas inválidas se rechazan enteras', () => {
  const fila = (t, o = '2', h = '3', l = '1', c = '2', v = '5') => [t, o, h, l, c, v];
  assert.equal(velasBinance([fila(1000), fila(2000)])[1].h, 3);
  const malas = [
    'no', [[1]], [fila(1000, 'abc')], [fila(1000, '2', '1', '1')], [fila(1000, '2', '3', '2.5')], [fila(1000, '2', 'Infinity')],
    [fila(1000, '0')], [fila(2000), fila(1000)], [fila(1000), fila(1000)], [fila(1000, '2', '3', '1', '2', '-1')], Array(1001).fill(fila(1)),
  ];
  for (const m of malas) assert.throws(() => velasBinance(m));
  // Coinbase: de nueva a vieja, [s, mín, máx, apertura, cierre, volumen]
  const c = velasCoinbase([[120, 1, 4, 2, 3, 9], [60, 1, 3, 2, 2, 9]]);
  assert.deepEqual(c.map(v => [v.t, v.h, v.c]), [[60000, 3, 2], [120000, 4, 3]]);
});

const respuesta = cuerpo => ({ ok: true, text: async () => JSON.stringify(cuerpo) });
test('si falla Binance usa Coinbase; no hay respaldo para 4 h', async () => {
  const pedidas = [];
  const mercado = crearMercado(async url => {
    pedidas.push(url);
    if (url.includes('binance')) throw new Error('caído');
    if (url.endsWith('/stats')) return respuesta({ open: '100', last: '110' });
    return respuesta([[3600, 1, 3, 2, 2, 9]]);
  }, () => 7_200_000);
  assert.equal((await mercado.velas('BTC', '1h'))[0].t, 3_600_000);
  assert.match(pedidas.at(-1), /coinbase\.com\/products\/BTC-USD\/candles\?granularity=3600/);
  await assert.rejects(mercado.velas('BTC', '4h'));
  cerca((await mercado.precios()).SOL.cambio, 10, 1e-9);
  assert.ok(pedidas.every(u => /^https:\/\/(data-api\.binance\.vision|api\.exchange\.coinbase\.com)\//.test(u)));
});

test('las velas para revisar van de 1 minuto y, si pasó mucho, de 15', async () => {
  const pedidas = [];
  const mercado = crearMercado(async url => { pedidas.push(new URL(url).searchParams); return respuesta([]); }, () => T + 10 * H);
  await mercado.desdeRevisado('BTC', T + 10 * H - 30 * M);
  assert.deepEqual(pedidas.map(q => q.get('interval')), ['1m']);
  pedidas.length = 0;
  await mercado.desdeRevisado('BTC', T + 90_000);
  assert.equal(pedidas[0].get('interval'), '1m');
  assert.equal(Number(pedidas[0].get('endTime')), T + DUR['15m'] - 1);
  assert.equal(pedidas[1].get('interval'), '15m');
  assert.equal(Number(pedidas[1].get('startTime')), T + DUR['15m']);
});

// 60 velas planas y luego lo que se pida, una por hora
const serie = (extra, base = T - 60 * H) => [...Array(60).fill([100, 101, 99, 100]), ...extra].map(([o, h, l, c], i) => ({ t: base + i * H, o, h, l, c, v: 1 }));
// para el rival: 200 velas de 4 h a 100 y luego los cierres que se pidan (cada apertura = cierre anterior + 1)
const F = DUR['4h'];
const serie4h = cierres => [...Array(200).fill(100), ...cierres].map((c, i, todos) => {
  const o = i ? todos[i - 1] + 1 : 100;
  return { t: T + (i - 200) * F, o, h: Math.max(o, c), l: Math.min(o, c), c, v: 1 };
});

test('rival: cruce de medias 10/200 en 4 h, comprobado a mano', () => {
  assert.deepEqual(RIVAL, { moneda: 'BTC', intervalo: '4h', corta: 10, larga: 200 });
  // todo a 100: medias iguales, fuera
  // cierra 110: media10 = (900+110)/10 = 101 > media200 = (19900+110)/200 = 100.05 -> compra en la apertura siguiente (111)
  // cierra 95:  media10 = (800+110+95)/10 = 100.5 > media200 = (19800+205)/200 = 100.025 -> sigue
  // cierra 80:  media10 = (700+285)/10 = 98.5 < media200 = (19700+285)/200 = 99.925 -> vende en la apertura siguiente (81)
  const r = rival(serie4h([110, 95, 80, 80]), RIVAL, T);
  assert.deepEqual(r.ops.map(o => [o.tipo, o.t]), [['compra', T + F], ['venta', T + 3 * F]]);
  cerca(r.ops[0].precio, 111 * 1.0005, 1e-9);
  cerca(r.ops[1].precio, 81 * .9995, 1e-9);
  assert.equal(r.dentro, false);
  assert.ok(r.comisiones > 0 && r.valor < CAPITAL);
});

test('rival: sin 200 velas no decide, y si ya iba dentro compra al empezar la partida', () => {
  const subiendo = Array.from({ length: 205 }, (_, i) => ({ t: T + (i - 202) * F, o: 100 + i, h: 101 + i, l: 100 + i, c: 101 + i, v: 1 }));
  assert.equal(rival(subiendo.slice(0, 200), RIVAL, 0).ops.length, 0);
  const r = rival(subiendo, RIVAL, T);
  assert.deepEqual(r.ops.map(o => [o.tipo, o.t]), [['compra', T]]);
  assert.equal(r.dentro, true);
});

test('el rival no mira el futuro', () => {
  const velas = serie4h([110, 95, 80, 200, 210]);
  for (let fin = 200; fin < velas.length; fin++) {
    const corto = rival(velas.slice(0, fin), RIVAL, T).ops, largo = rival(velas, RIVAL, T).ops;
    assert.deepEqual(corto, largo.slice(0, corto.length));
  }
  // la última vela puede dar señal, pero sin apertura siguiente no se ejecuta
  assert.equal(rival(serie4h([110]), RIVAL, T).ops.length, 0);
});

test('partida recién empezada: nadie ha operado', () => {
  for (const velas of [[], serie([])]) {
    assert.equal(rival(velas, RIVAL, T).valor, CAPITAL);
    assert.equal(esperar(velas, T).valor, CAPITAL);
  }
});

test('comprar y esperar entra en la primera apertura de la partida', () => {
  const r = esperar(serie([[200, 221, 199, 220], [220, 230, 210, 230]]), T);
  cerca(r.valor, cotizarCompra(1000, 200).cantidad * 230);
  assert.equal(r.ops.length, 1);
});

test('el reto ejecuta en la apertura siguiente, solo mira lo destapado y cierra al final', () => {
  const velas = serie(Array(30).fill([100, 111, 99, 110]));
  assert.equal(reto(velas, []).valor, CAPITAL);
  assert.equal(reto(velas, []).vistas.length, RETO.vistas);
  const uno = reto(velas, [true]);
  assert.equal(uno.vistas.length, RETO.vistas + 1);
  cerca(uno.valor, cotizarCompra(1000, 100).cantidad * 110);
  assert.equal(uno.dentro, true);
  const fin = reto(velas, Array(30).fill(true));
  assert.ok(fin.fin);
  assert.equal(fin.ops.length, 2);
  assert.equal(fin.valor, fin.esperar);
  assert.equal(fin.comisiones, 5.24);
  const nada = reto(velas, Array(30).fill(false));
  assert.equal(nada.valor, CAPITAL);
  assert.equal(nada.comisiones, 0);
});

test('el reto elige un tramo antiguo completo', () => {
  const ahora = Date.UTC(2026, 11, 31);
  for (const a of [0, .5, .999999]) {
    const e = elegirReto(ahora, () => a);
    assert.ok(e.desde >= MONEDAS[e.moneda].desde && e.hasta < ahora - 20 * DUR['1d']);
    assert.equal((e.hasta - e.desde) / H, 89);
  }
});

test('lee precios escritos con punto, coma o miles', () => {
  assert.equal(leerPrecio('49,166.50'), 49166.5);
  assert.equal(leerPrecio(' 0,25 '), .25);
  assert.equal(leerPrecio('$ 120'), 120);
  assert.equal(leerPrecio(''), null);
  for (const t of ['abc', '-3', '0', '1.2.3', '1e5']) assert.ok(Number.isNaN(leerPrecio(t)), t);
});

test('la Arena no puede mandar órdenes ni el service worker guardar precios', () => {
  const fuente = f => readFileSync(new URL(f, import.meta.url), 'utf8');
  for (const f of ['juego.js', 'juego-vista.js']) {
    assert.doesNotMatch(fuente(f), /alpaca|bot-vista|misfinanzas-bot|method:|POST|localStorage\.clear/i, f);
  }
  const sw = fuente('sw.js');
  assert.match(sw, /origin !== location\.origin\) return;/);
  for (const a of ['juego.js', 'juego-vista.js', 'juego.css']) assert.ok(sw.includes(`'${a}'`), a);
  assert.match(fuente('index.html'), /connect-src 'self' http: https:\/\/data-api\.binance\.vision https:\/\/api\.exchange\.coinbase\.com https:\/\/api\.github\.com"/);
});

test('racha de la Arena: semanas seguidas jugando; la semana en curso no corta y lo automático no cuenta', () => {
  const op = (dia, motivo = 'tú') => ({ t: new Date(2026, 11, dia, 12).getTime(), motivo });
  const j = ops => ({ ops });
  assert.equal(rachaArena(nueva(), '2026-12-31'), 0);
  assert.equal(rachaArena(j([op(15), op(22), op(29)]), '2026-12-31'), 3);
  assert.equal(rachaArena(j([op(15), op(22)]), '2026-12-31'), 2); // esta semana aún no jugó
  assert.equal(rachaArena(j([op(15)]), '2026-12-31'), 0);
  assert.equal(rachaArena(j([op(22), op(29, 'baja')]), '2026-12-31'), 1);
});
