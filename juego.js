// Arena: juego de trading con dinero FICTICIO. Lógica pura y precios públicos; aquí no existen órdenes reales.
import { racha } from './gym.js';

export const CAPITAL = 1000;
export const COSTOS = { comision: 0.0025, deslizamiento: 0.0005 };
// El rival: cruce de medias. Sus parámetros viven solo aquí.
export const RIVAL = Object.freeze({ moneda: 'BTC', intervalo: '4h', corta: 10, larga: 200 });
export const RETO = Object.freeze({ intervalo: '1h', vistas: 60, pasos: 30 });
export const VIEJO = 60_000; // con un precio más viejo no se opera
export const DUR = { '1m': 60_000, '15m': 900_000, '1h': 3_600_000, '4h': 14_400_000, '1d': 86_400_000 };
export const MONEDAS = {
  BTC: { nombre: 'Bitcoin', desde: Date.UTC(2018, 0, 1) },
  ETH: { nombre: 'Ethereum', desde: Date.UTC(2018, 0, 1) },
  SOL: { nombre: 'Solana', desde: Date.UTC(2021, 6, 1) },
  DOGE: { nombre: 'Dogecoin', desde: Date.UTC(2021, 6, 1) },
  BNB: { nombre: 'BNB', desde: Date.UTC(2018, 0, 1) },
};
const BINANCE = 'https://data-api.binance.vision/api/v3/';
const COINBASE = 'https://api.exchange.coinbase.com/products/';
const GRANOS = ['1m', '15m', '1h', '1d']; // Coinbase no tiene velas de 4 h
const PAGINA = 300;
const MAX_OPS = 500;

export const centavos = n => Math.round(n * 100) / 100;

// ---------- validación de precios ----------
const mal = () => { throw new Error('respuesta rara'); };
const positivo = n => Number.isFinite(n) && n > 0;

export function validarVelas(velas) {
  let antes = 0;
  for (const { t, o, h, l, c, v } of velas) {
    if (!Number.isInteger(t) || t <= antes || ![o, h, l, c].every(positivo) || !(v >= 0 && v < Infinity)
      || h < Math.max(o, c, l) || l > Math.min(o, c)) mal();
    antes = t;
  }
  return velas;
}
const filas = (crudo, f) => (Array.isArray(crudo) && crudo.length <= 1000 ? validarVelas(crudo.map(x => (Array.isArray(x) && x.length >= 6 ? f(x) : mal()))) : mal());
export const velasBinance = crudo => filas(crudo, ([t, o, h, l, c, v]) => ({ t, o: Number(o), h: Number(h), l: Number(l), c: Number(c), v: Number(v) }));
// Coinbase: [segundos, mín, máx, apertura, cierre, volumen], de la más nueva a la más vieja.
export const velasCoinbase = crudo => filas(Array.isArray(crudo) ? [...crudo].reverse() : crudo,
  ([t, l, h, o, c, v]) => ({ t: t * 1000, o, h, l, c, v }));

const cotizacion = (ultimo, abierto) => (positivo(ultimo) && positivo(abierto) ? { precio: ultimo, cambio: (ultimo / abierto - 1) * 100 } : mal());

// ---------- red (con respaldo) ----------
export function crearMercado(pedirUrl = (...a) => fetch(...a), ahora = Date.now) {
  async function json(url) {
    const res = await pedirUrl(url, { signal: AbortSignal.timeout(8000), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) mal();
    const texto = await res.text();
    return texto.length > 500_000 ? mal() : JSON.parse(texto);
  }

  async function velas(moneda, intervalo, { desde, hasta, limite = 500 } = {}) {
    const q = new URLSearchParams({ symbol: moneda + 'USDT', interval: intervalo, limit: limite });
    if (desde !== undefined) q.set('startTime', desde);
    if (hasta !== undefined) q.set('endTime', hasta);
    try {
      return velasBinance(await json(`${BINANCE}klines?${q}`));
    } catch (e) {
      if (!GRANOS.includes(intervalo)) throw e;
      const dur = DUR[intervalo], n = Math.min(limite, PAGINA);
      const fin = Math.min(hasta ?? ahora(), desde === undefined ? Infinity : desde + (n - 1) * dur);
      const inicio = desde ?? fin - (n - 1) * dur;
      return velasCoinbase(await json(`${COINBASE}${moneda}-USD/candles?granularity=${dur / 1000}&start=${new Date(inicio).toISOString()}&end=${new Date(fin).toISOString()}`))
        .filter(v => v.t >= inicio && v.t <= fin);
    }
  }

  // Todas las velas entre dos momentos, por páginas.
  async function historial(moneda, intervalo, desde, hasta = ahora()) {
    const paso = PAGINA * DUR[intervalo], todas = [];
    for (let a = desde; a <= hasta; a += paso) {
      todas.push(...await velas(moneda, intervalo, { desde: a, hasta: Math.min(hasta, a + paso - DUR[intervalo]), limite: PAGINA }));
    }
    return validarVelas(todas);
  }

  // Para revisar los «vender si…»: velas de 1 min; si pasó mucho tiempo, de 15 min.
  async function desdeRevisado(moneda, revisado) {
    const fin = ahora(), con = (i, lista) => lista.map(v => ({ ...v, dur: DUR[i] }));
    if (fin - revisado < PAGINA * DUR['1m']) return con('1m', await historial(moneda, '1m', revisado, fin));
    const corte = Math.ceil(revisado / DUR['15m']) * DUR['15m'];
    const antes = corte > revisado ? await historial(moneda, '1m', revisado, corte - 1) : [];
    return [...con('1m', antes), ...con('15m', await historial(moneda, '15m', corte, fin))];
  }

  async function precios() {
    const ids = Object.keys(MONEDAS);
    try {
      const q = encodeURIComponent(JSON.stringify(ids.map(m => m + 'USDT')));
      const lista = await json(`${BINANCE}ticker/24hr?type=MINI&symbols=${q}`);
      return Object.fromEntries(ids.map(m => {
        const t = lista.find(x => x.symbol === m + 'USDT') ?? mal();
        return [m, cotizacion(Number(t.lastPrice), Number(t.openPrice))];
      }));
    } catch {
      const r = await Promise.allSettled(ids.map(async m => {
        const s = await json(`${COINBASE}${m}-USD/stats`);
        return [m, cotizacion(Number(s.last), Number(s.open))];
      }));
      const bien = r.filter(x => x.status === 'fulfilled').map(x => x.value);
      return bien.length ? Object.fromEntries(bien) : mal();
    }
  }

  return { velas, historial, desdeRevisado, precios };
}

// ---------- el juego ----------
const diaLocal = t => { const d = new Date(t); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())).toISOString().slice(0, 10); };
// Semanas seguidas jugando, con el mismo criterio que la racha de Entreno. Las ventas automáticas no cuentan.
// shortcut: solo mira las últimas MAX_OPS operaciones; guardar las semanas aparte si alguna racha se queda corta.
export const rachaArena = (j, hoy) => racha({ sesiones: j.ops.filter(o => o.motivo === 'tú').map(o => ({ fecha: diaLocal(o.t) })) }, hoy);

export const nuevoJuego = ahora => ({ v: 1, inicio: ahora, efectivo: CAPITAL, posiciones: {}, ops: [], comisiones: 0, ventas: 0, ganadas: 0, pico: CAPITAL, caida: 0 });

const nivel = n => n === null || positivo(n);
export function validarJuego(j) {
  const num = n => Number.isFinite(n) && n >= 0;
  const entero = n => Number.isInteger(n) && n >= 0;
  if (!j || j.v !== 1 || !entero(j.inicio) || !num(j.efectivo) || !num(j.comisiones) || !entero(j.ventas) || !entero(j.ganadas)
    || j.ganadas > j.ventas || !num(j.pico) || !num(j.caida) || j.caida > 1
    || !j.posiciones || typeof j.posiciones !== 'object' || Array.isArray(j.posiciones) || !Array.isArray(j.ops) || j.ops.length > MAX_OPS) mal();
  for (const [m, p] of Object.entries(j.posiciones)) {
    if (!Object.hasOwn(MONEDAS, m) || !p || !positivo(p.cantidad) || !positivo(p.costo) || !nivel(p.baja) || !nivel(p.sube) || !entero(p.revisado)) mal();
  }
  for (const o of j.ops) {
    if (!o || !entero(o.t) || !Object.hasOwn(MONEDAS, o.moneda) || !['compra', 'venta'].includes(o.tipo) || !['tú', 'baja', 'sube'].includes(o.motivo)
      || ![o.precio, o.cantidad].every(positivo) || !num(o.usd) || !num(o.comision) || !(o.tipo === 'venta' ? Number.isFinite(o.ganancia) : o.ganancia === null)
      || typeof o.id !== 'string') mal();
  }
  return j;
}

export function cotizarCompra(usd, precio) {
  const comision = centavos(usd * COSTOS.comision), pagado = precio * (1 + COSTOS.deslizamiento);
  return { usd, comision, precio: pagado, cantidad: (usd - comision) / pagado };
}
export function cotizarVenta(cantidad, precio) {
  const cobrado = precio * (1 - COSTOS.deslizamiento);
  const bruto = centavos(cantidad * cobrado), comision = centavos(bruto * COSTOS.comision);
  return { precio: cobrado, comision, neto: centavos(bruto - comision) };
}

const error = m => { throw new Error(m); };
function revisarNiveles(baja, sube, precio) {
  if (!nivel(baja) || !nivel(sube)) error('Escribe un precio válido.');
  if (baja !== null && baja >= precio) error('«Vender si baja a» debe ser menor que el precio de ahora.');
  if (sube !== null && sube <= precio) error('«Vender si sube a» debe ser mayor que el precio de ahora.');
}
const anotar = (ops, op) => [...ops, op].slice(-MAX_OPS);

export function comprar(j, { moneda, usd, precio, ahora, baja = null, sube = null, id }) {
  if (j.ops.some(o => o.id === id)) return j; // doble toque
  usd = centavos(usd);
  if (!positivo(precio)) error('Sin precio.');
  if (!(usd >= 1)) error('Lo mínimo es $1.');
  if (usd > j.efectivo) error('No te alcanza el efectivo.');
  revisarNiveles(baja, sube, precio);
  const c = cotizarCompra(usd, precio), antes = j.posiciones[moneda];
  return {
    ...j,
    efectivo: centavos(j.efectivo - usd),
    comisiones: centavos(j.comisiones + c.comision),
    posiciones: { ...j.posiciones, [moneda]: { cantidad: (antes?.cantidad ?? 0) + c.cantidad, costo: centavos((antes?.costo ?? 0) + usd), baja, sube, revisado: ahora } },
    ops: anotar(j.ops, { id, t: ahora, moneda, tipo: 'compra', precio: c.precio, cantidad: c.cantidad, usd, comision: c.comision, ganancia: null, motivo: 'tú' }),
  };
}

export function vender(j, { moneda, parte = 1, precio, ahora, motivo = 'tú', id }) {
  if (j.ops.some(o => o.id === id)) return j;
  const p = j.posiciones[moneda];
  if (!p) error('No tienes esa moneda.');
  if (!positivo(precio)) error('Sin precio.');
  if (!(parte > 0 && parte <= 1)) error('Elige cuánto vender.');
  // si lo que quedaría vale menos de un dólar, se vende todo
  const todo = parte === 1 || p.cantidad * (1 - parte) * precio < 1;
  const cantidad = todo ? p.cantidad : p.cantidad * parte;
  const costo = todo ? p.costo : centavos(p.costo * parte);
  const v = cotizarVenta(cantidad, precio), ganancia = centavos(v.neto - costo);
  const posiciones = { ...j.posiciones };
  if (todo) delete posiciones[moneda];
  else posiciones[moneda] = { ...p, cantidad: p.cantidad - cantidad, costo: centavos(p.costo - costo) };
  return {
    ...j,
    efectivo: centavos(j.efectivo + v.neto),
    comisiones: centavos(j.comisiones + v.comision),
    ventas: j.ventas + 1,
    ganadas: j.ganadas + (ganancia > 0 ? 1 : 0),
    posiciones,
    ops: anotar(j.ops, { id, t: ahora, moneda, tipo: 'venta', precio: v.precio, cantidad, usd: v.neto, comision: v.comision, ganancia, motivo }),
  };
}

export function ponerNiveles(j, moneda, { baja, sube }, precio, ahora) {
  const p = j.posiciones[moneda];
  if (!p) error('No tienes esa moneda.');
  revisarNiveles(baja, sube, precio);
  return { ...j, posiciones: { ...j.posiciones, [moneda]: { ...p, baja, sube, revisado: ahora } } };
}

// ¿A qué precio se habría vendido dentro de esta vela? Si se tocan los dos, cuenta el malo.
export function salida({ baja, sube }, { o, h, l }) {
  if (baja !== null && o <= baja) return { motivo: 'baja', precio: o }; // hueco: a la apertura
  if (sube !== null && o >= sube) return { motivo: 'sube', precio: o };
  if (baja !== null && l <= baja) return { motivo: 'baja', precio: baja };
  if (sube !== null && h >= sube) return { motivo: 'sube', precio: sube };
  return null;
}

// Recorre las velas ocurridas desde la última revisión; devuelve el mismo juego si no cambió nada.
// shortcut: compara con el reloj del celular; con un reloj muy atrasado podría mirar velas de antes de comprar.
export function aplicarVelas(j, moneda, velas, ahora) {
  const p = j.posiciones[moneda];
  if (!p || (p.baja === null && p.sube === null)) return j;
  let revisado = p.revisado;
  for (const v of velas) {
    if (v.t < p.revisado) continue;
    const s = salida(p, v);
    if (s) return vender(j, { moneda, precio: s.precio, motivo: s.motivo, ahora: v.t, id: `auto-${moneda}-${v.t}` });
    if (v.t + v.dur <= ahora) revisado = v.t + v.dur;
  }
  return revisado === p.revisado ? j : { ...j, posiciones: { ...j.posiciones, [moneda]: { ...p, revisado } } };
}
export function aplicarPrecio(j, moneda, precio, ahora) {
  const p = j.posiciones[moneda];
  const s = p && salida(p, { o: precio, h: precio, l: precio });
  return s ? vender(j, { moneda, precio: s.precio, motivo: s.motivo, ahora, id: `auto-${moneda}-${ahora}` }) : j;
}

// null si falta el precio de algo que tienes.
export function patrimonio(j, precios) {
  let total = j.efectivo;
  for (const [m, p] of Object.entries(j.posiciones)) {
    if (!precios[m]) return null;
    total += p.cantidad * precios[m].precio;
  }
  return centavos(total);
}
// shortcut: la peor caída solo mira los momentos con la app abierta.
export function marcar(j, valor) {
  const pico = Math.max(j.pico, valor), caida = Math.max(j.caida, 1 - valor / pico);
  return pico === j.pico && caida === j.caida ? j : { ...j, pico, caida };
}
export const aciertos = j => (j.ventas ? (j.ganadas / j.ventas) * 100 : null);

// ---------- rival, comprar y esperar, y reto ----------
// Solo compra o fuera. Se decide con la vela i ya cerrada y se ejecuta al abrir la i+1.
function correr(velas, desde, quiere) {
  let efectivo = CAPITAL, cantidad = 0, comisiones = 0;
  const ops = [];
  const operar = (compra, precio, t) => {
    const c = compra ? cotizarCompra(efectivo, precio) : cotizarVenta(cantidad, precio);
    comisiones = centavos(comisiones + c.comision);
    efectivo = compra ? 0 : centavos(efectivo + c.neto);
    cantidad = compra ? c.cantidad : 0;
    ops.push({ t, tipo: compra ? 'compra' : 'venta', precio: c.precio });
  };
  for (let i = 0; i < velas.length - 1; i++) {
    const sig = velas[i + 1];
    if (sig.t < desde) continue;
    const q = quiere(i, cantidad > 0);
    if (q !== cantidad > 0) operar(q, sig.o, sig.t);
  }
  const valor = centavos(efectivo + cantidad * (velas.at(-1)?.c ?? 0));
  const cerrar = () => { // vende al último cierre
    if (cantidad) operar(false, velas.at(-1).c, velas.at(-1).t);
    return { valor: efectivo, comisiones };
  };
  return { valor, ops, comisiones, dentro: cantidad > 0, cerrar };
}

// Dentro mientras la media de los últimos `corta` cierres supere a la de los últimos `larga`.
export function rival(velas, p = RIVAL, desde = 0) {
  const media = (i, n) => velas.slice(i - n + 1, i + 1).reduce((s, v) => s + v.c, 0) / n;
  return correr(velas, desde, i => i >= p.larga - 1 && media(i, p.corta) > media(i, p.larga));
}
export const esperar = (velas, desde) => correr(velas, desde, () => true);

// «Adivina la vela»: decisiones[k] = quiero estar dentro durante la vela vistas+k. Solo mira lo ya destapado.
export function reto(velas, decisiones) {
  const vistas = velas.slice(0, RETO.vistas + decisiones.length);
  const desde = velas[RETO.vistas]?.t ?? Infinity;
  const tu = correr(vistas, desde, i => decisiones[i - RETO.vistas + 1]);
  const solo = esperar(vistas, desde);
  const fin = decisiones.length >= RETO.pasos;
  const { valor, comisiones } = fin ? tu.cerrar() : tu;
  return { vistas, fin, dentro: !fin && tu.dentro, valor, comisiones, esperar: (fin ? solo.cerrar() : solo).valor, ops: tu.ops };
}

export function elegirReto(ahora, azar = Math.random) {
  const ids = Object.keys(MONEDAS), moneda = ids[Math.floor(azar() * ids.length)];
  const min = MONEDAS[moneda].desde, max = ahora - 30 * DUR['1d'];
  const desde = Math.floor((min + azar() * (max - min)) / DUR[RETO.intervalo]) * DUR[RETO.intervalo];
  return { moneda, desde, hasta: desde + (RETO.vistas + RETO.pasos - 1) * DUR[RETO.intervalo] };
}

export function leerPrecio(texto) {
  let t = String(texto).replace(/[\s$]/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  if (t === '') return null;
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) && Number(t) > 0 ? Number(t) : NaN;
}
