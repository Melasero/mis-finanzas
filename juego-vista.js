// La pantalla de la Arena. Dinero ficticio: solo lee precios públicos, no puede mandar órdenes.
import {
  CAPITAL, COSTOS, DUR, MONEDAS, RETO, RIVAL, VIEJO, aciertos, aplicarPrecio, aplicarVelas, comprar, cotizarCompra,
  cotizarVenta, crearMercado, elegirReto, esperar, leerPrecio, marcar, nuevoJuego, patrimonio, ponerNiveles, reto, rival,
  validarJuego, vender,
} from './juego.js';
import { parsearMonto } from './finanzas.js';

const CLAVE = 'misfinanzas-juego';
const CADA = 15_000;
const A_LA_VISTA = 60; // velas en el gráfico
const INTERVALOS = { '15m': '15 min', '1h': '1 hora', '4h': '4 horas', '1d': '1 día' };
const NS = 'http://www.w3.org/2000/svg';

const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = n => `${n < 0 ? '−' : ''}$${usd.format(Math.abs(n))}`;
const decimales = n => (n >= 100 ? 2 : n >= 1 ? 3 : 5);
const precioTxt = n => n.toLocaleString('en-US', { minimumFractionDigits: decimales(n), maximumFractionDigits: decimales(n) });
const signo = n => (n > 0 ? '+' : n < 0 ? '−' : '');
const conSigno = n => `${signo(n)}$${usd.format(Math.abs(n))}`;
const porciento = n => `${signo(n)}${Math.abs(n).toFixed(1)} %`;
const tono = n => (n > 0.004 ? 'sube' : n < -0.004 ? 'baja' : 'igual');
const flecha = n => ({ sube: '▲', baja: '▼', igual: '•' })[tono(n)];
const lima = opciones => new Intl.DateTimeFormat('es-PE', { ...opciones, timeZone: 'America/Lima' });
const HORA = lima({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const DIA = lima({ day: 'numeric', month: 'short' });
const FECHA = lima({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const LARGA = lima({ day: 'numeric', month: 'long', year: 'numeric' });
const cantidadTxt = n => Number(n.toPrecision(6)).toLocaleString('en-US', { maximumFractionDigits: 8 });
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function nodo(tipo, atributos = {}, ...hijos) {
  const n = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}

export function crearJuego({ h, $, abrirHoja, cerrarHoja, toast, chica, visible }) {
  const mercado = crearMercado();
  const raiz = h('div', { class: 'juego' });
  const series = new Map();     // 'BTC|1h' → velas
  let juego = null, roto = false;
  let moneda = 'BTC', intervalo = '1h';
  let precios = {}, momento = 0, falloRed = '', falloGrafico = '';
  let velasRival = [], rivalDe = 0;
  let ocupado = false, intento = 0;
  let prueba = null;            // el reto en curso
  let gesto = 'normal';
  let tocando = false, mirada = null, pulso = 0;
  let enHoja = null;            // repinta la cuenta de la hoja cuando llega un precio

  // ---------- guardado ----------
  function leer() {
    let crudo = null;
    try { crudo = localStorage.getItem(CLAVE); } catch { /* memoria bloqueada: se juega sin guardar */ }
    roto = false;
    if (crudo === null) return juego;
    try { return validarJuego(JSON.parse(crudo)); } catch { roto = true; return null; }
  }
  function guardar(nuevo) {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevo));
    } catch {
      toast('No se pudo guardar. Libera espacio en tu celular.');
      return false;
    }
    juego = nuevo;
    return true;
  }
  function empezar() {
    if (!guardar(nuevoJuego(Date.now()))) juego = nuevoJuego(Date.now());
    roto = false;
    gesto = 'normal';
    velasRival = [];
  }
  function cargar() {
    juego = leer();
    if (!juego && !roto) empezar();
  }
  // «Borrar todo»: fuera la partida guardada y la de la memoria; queda una nueva, como al estrenar la app.
  function borrar() {
    try { localStorage.removeItem(CLAVE); } catch { /* sin memoria no hay nada que borrar */ }
    juego = null;
    cargar();
  }

  const fresco = () => Date.now() - momento <= VIEJO && Boolean(precios[moneda]);

  // ---------- red ----------
  function avisarVentas(antes, despues) {
    for (const o of despues.ops) {
      if (o.motivo === 'tú' || antes.ops.some(x => x.id === o.id)) continue;
      gesto = o.ganancia > 0 ? 'feliz' : 'preocupada';
      toast(`Se vendió tu ${MONEDAS[o.moneda].nombre}: ${o.motivo === 'baja' ? 'bajó' : 'subió'} a tu precio (${conSigno(o.ganancia)})`);
    }
  }

  async function ciclo() {
    if (ocupado || !juego) return;
    ocupado = true;
    intento = Date.now();
    try {
      // primero lo que pasó mientras no mirabas; el precio de ahora, al final
      const pendientes = [];
      for (const [m, p] of Object.entries(juego.posiciones)) {
        if (p.baja !== null || p.sube !== null) pendientes.push([m, await mercado.desdeRevisado(m, p.revisado), Date.now()]);
      }
      const nuevos = await mercado.precios();
      const antes = leer(); // releído: pudiste operar mientras tanto
      if (antes) {
        let j = antes;
        for (const [m, velas, hasta] of pendientes) j = aplicarVelas(j, m, velas, hasta);
        for (const m of Object.keys(j.posiciones)) if (nuevos[m]) j = aplicarPrecio(j, m, nuevos[m].precio, Date.now());
        const valor = patrimonio(j, nuevos);
        if (valor !== null) j = marcar(j, valor);
        if (j === antes) juego = j;
        else if (guardar(j)) avisarVentas(antes, j);
        precios = nuevos;
        momento = Date.now();
        falloRed = '';
      }
    } catch {
      falloRed = 'No llegan los precios. Revisa tu internet.';
    }
    pintar();
    await Promise.all([traerGrafico(), traerRival()]);
    ocupado = false;
    pintar();
  }

  async function traerGrafico() {
    const m = moneda, i = intervalo;
    try {
      const velas = await mercado.velas(m, i);
      if (!velas.length) throw new Error('sin velas');
      series.set(`${m}|${i}`, velas);
      if (m === moneda && i === intervalo) falloGrafico = '';
    } catch {
      if (m === moneda && i === intervalo) falloGrafico = 'No pude traer el gráfico.';
    }
  }
  async function traerRival() {
    if (!juego) return;
    const { inicio } = juego, dur = DUR[RIVAL.intervalo];
    try {
      const desde = rivalDe === inicio && velasRival.length ? velasRival.at(-1).t : Math.floor(inicio / dur) * dur - (RIVAL.larga + 1) * dur;
      const nuevas = await mercado.historial(RIVAL.moneda, RIVAL.intervalo, desde);
      velasRival = rivalDe === inicio ? [...velasRival.filter(v => v.t < desde), ...nuevas] : nuevas;
      rivalDe = inicio;
    } catch { /* el marcador espera al siguiente turno */ }
  }

  const despierta = () => visible() && !document.hidden;
  setInterval(() => { if (despierta()) { ciclo(); pintar(); } }, CADA);
  document.addEventListener('visibilitychange', () => { if (despierta()) ciclo(); });
  addEventListener('resize', () => { if (visible()) pintar(); });

  // ---------- gráfico ----------
  function grafico({ velas, marcas = [], escala = 1, fechas = true, actual, titulo }) {
    const ancho = Math.min(innerWidth, 544) - 32;
    const alto = Math.round(Math.max(200, Math.min(320, innerHeight * .34)));
    const eje = 66, pie = fechas ? 18 : 4, volumen = 34;
    const util = ancho - eje, fondo = alto - pie, base = fondo - volumen - 6;
    const paso = util / Math.max(velas.length, A_LA_VISTA / 2), cuerpo = Math.max(2, paso * .7);
    let min = Math.min(...velas.map(v => v.l)), max = Math.max(...velas.map(v => v.h));
    const margen = (max - min || max * .01) * .07;
    min -= margen; max += margen;
    const x = i => i * paso + paso / 2;
    const y = p => 4 + (1 - (p - min) / (max - min)) * (base - 4);
    const vmax = Math.max(...velas.map(v => v.v)) || 1;
    const f = n => n.toFixed(1);
    const texto = (atributos, t) => nodo('text', atributos, t);

    const svg = nodo('svg', { viewBox: `0 0 ${ancho} ${alto}`, width: ancho, height: alto, 'aria-hidden': 'true', focusable: 'false' });
    for (let k = 0; k < 4; k++) {
      const p = min + ((k + .5) / 4) * (max - min);
      svg.append(nodo('line', { class: 'j-rejilla', x1: 0, x2: util, y1: f(y(p)), y2: f(y(p)) }));
      // sin número donde va la etiqueta del precio actual
      if (!actual || Math.abs(y(p) - y(actual)) > 14) svg.append(texto({ class: 'j-eje', x: util + 5, y: f(y(p) + 4) }, precioTxt(p * escala)));
    }
    velas.forEach((v, i) => {
      const sube = v.c >= v.o, clase = sube ? 'j-sube' : 'j-baja';
      const arriba = y(Math.max(v.o, v.c)), abajo = y(Math.min(v.o, v.c));
      svg.append(
        nodo('rect', { class: 'j-volumen ' + clase, x: f(x(i) - cuerpo / 2), y: f(fondo - (v.v / vmax) * volumen), width: f(cuerpo), height: f((v.v / vmax) * volumen) }),
        nodo('path', { class: 'j-mecha ' + clase, d: `M${f(x(i))} ${f(y(v.h))}V${f(arriba)}M${f(x(i))} ${f(abajo)}V${f(y(v.l))}` }),
        // sube: hueca; baja: llena
        nodo('rect', { class: 'j-cuerpo ' + clase, x: f(x(i) - cuerpo / 2 + .5), y: f(arriba), width: f(cuerpo - 1), height: f(Math.max(1, abajo - arriba)) }));
    });
    if (fechas) {
      const formato = velas.at(-1).t - velas[0].t > 1.5 * DUR['1d'] ? DIA : HORA;
      for (const i of [Math.floor(velas.length * .12), Math.floor(velas.length * .5), Math.floor(velas.length * .86)]) {
        svg.append(texto({ class: 'j-eje', x: f(x(i)), y: alto - 4, 'text-anchor': 'middle' }, formato.format(velas[i].t)));
      }
    }
    for (const o of marcas) {
      const i = velas.findIndex((v, k) => o.t >= v.t && o.t < (velas[k + 1]?.t ?? Infinity));
      if (i < 0) continue;
      const compra = o.tipo === 'compra';
      const py = compra ? Math.min(base - 4, y(velas[i].l) + 5) : Math.max(12, y(velas[i].h) - 5);
      svg.append(nodo('path', { class: compra ? 'j-marca compra' : 'j-marca venta', d: `M${f(x(i))} ${f(py)}l6 ${compra ? 10 : -10}h-12z` }));
    }
    if (actual) {
      const py = Math.max(9, Math.min(base - 9, y(actual)));
      svg.append(nodo('line', { class: 'j-actual', x1: 0, x2: util, y1: f(y(actual)), y2: f(y(actual)) }),
        nodo('rect', { class: 'j-etiqueta', x: util + 1, y: f(py - 9), width: eje - 1, height: 18, rx: 4 }),
        texto({ class: 'j-etiqueta-texto', x: util + 5, y: f(py + 4) }, precioTxt(actual * escala)));
    }
    const guia = nodo('line', { class: 'j-guia', y1: 0, y2: fondo, x1: -9, x2: -9 });
    svg.append(guia);

    const lectura = h('p', { class: 'j-lectura' });
    const zona = h('div', { class: 'j-grafico', role: 'slider', tabindex: 0, 'data-j': 'grafico', 'aria-label': titulo, 'aria-valuemin': 0, 'aria-valuemax': velas.length - 1 }, svg);
    let k = velas.length - 1;
    const ver = (i, guiar) => {
      k = Math.max(0, Math.min(velas.length - 1, i));
      const v = velas[k], p = n => precioTxt(n * escala);
      const cuando = fechas ? FECHA.format(v.t) : `Vela ${k + 1}`;
      lectura.replaceChildren(h('strong', {}, `${cuando} · ${v.c >= v.o ? '▲ sube' : '▼ baja'}`),
        h('span', {}, `Abre ${p(v.o)}`), h('span', {}, `Máx ${p(v.h)}`), h('span', {}, `Mín ${p(v.l)}`), h('span', {}, `Cierra ${p(v.c)}`));
      zona.setAttribute('aria-valuenow', k);
      zona.setAttribute('aria-valuetext', `${cuando}, abre ${p(v.o)}, máximo ${p(v.h)}, mínimo ${p(v.l)}, cierra ${p(v.c)}`);
      if (guiar) { guia.setAttribute('x1', f(x(k))); guia.setAttribute('x2', f(x(k))); }
    };
    const tocar = ev => {
      const r = svg.getBoundingClientRect();
      ver(Math.floor((ev.clientX - r.left) / paso), true);
      mirada = velas[k].t;
    };
    zona.addEventListener('pointerdown', ev => { tocando = true; tocar(ev); });
    zona.addEventListener('pointermove', ev => { if (tocando || ev.pointerType === 'mouse') tocar(ev); });
    zona.addEventListener('keydown', ev => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
      if (!d) return;
      ev.preventDefault();
      ver(k + d, true);
      mirada = velas[k].t;
    });
    const antes = velas.findIndex(v => v.t === mirada);
    ver(antes < 0 ? velas.length - 1 : antes, antes >= 0);
    return h('div', { class: 'j-marco' }, zona, lectura);
  }
  const soltar = () => { if (tocando) { tocando = false; setTimeout(pintar, 0); } };
  addEventListener('pointerup', soltar);
  addEventListener('pointercancel', soltar);

  // ---------- hojas ----------
  const botones = (...x) => h('div', { class: 'botones' }, x);
  const cancelar = () => h('button', { type: 'button', onclick: cerrarHoja }, 'Cancelar');
  const fila = (nombre, valor, clase) => [h('dt', {}, nombre), h('dd', { class: clase }, valor)];
  const entrada = (id, etiqueta, valor = '') => [
    h('label', { for: id }, etiqueta),
    h('input', { id, inputmode: 'decimal', autocomplete: 'off', maxlength: 14, value: valor, placeholder: 'Sin poner' }),
  ];
  const partes = (opciones, alElegir) => {
    const lista = opciones.map(([rotulo, parte]) => h('button', {
      type: 'button', 'aria-pressed': 'false', 'data-parte': parte,
      onclick: () => alElegir(parte),
    }, rotulo));
    return { nodo: h('div', { class: 'j-partes' }, lista), marcar: p => lista.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.parte) === p))) };
  };

  // Aplica una operación sobre lo guardado y solo si el precio es de ahora.
  function operar(fn, aviso) {
    if (!fresco()) { aviso.textContent = 'El precio está viejo. Espera a que vuelva la conexión.'; return false; }
    const actual = leer();
    if (!actual) { aviso.textContent = 'No puedo leer tu partida.'; return false; }
    try {
      if (!guardar(fn(actual, precios[moneda].precio, Date.now()))) return false;
    } catch (e) {
      aviso.textContent = e.message;
      return false;
    }
    cerrarHoja();
    pintar();
    return true;
  }
  const niveles = () => {
    const baja = leerPrecio($('#j-baja').value), sube = leerPrecio($('#j-sube').value);
    if (Number.isNaN(baja) || Number.isNaN(sube)) throw new Error('Escribe un precio válido, por ejemplo 0.25');
    return { baja, sube };
  };
  const camposNivel = p => [
    entrada('j-baja', 'Vender si baja a (para no perder más)', p?.baja ?? ''),
    entrada('j-sube', 'Vender si sube a (para asegurar ganancia)', p?.sube ?? ''),
  ];

  function hojaComprar() {
    const m = moneda, id = nuevoId(), tenia = juego.posiciones[m];
    let parte = 0;
    const monto = h('input', { id: 'j-monto', inputmode: 'decimal', autocomplete: 'off', maxlength: 10, placeholder: '100' });
    const cuenta = h('dl', { class: 'j-cuenta' }), aviso = h('p', { class: 'error', role: 'alert' });
    const usdElegido = () => (parte ? (parte === 1 ? juego.efectivo : Math.floor(juego.efectivo * parte * 100) / 100) : (parsearMonto(monto.value) ?? NaN) / 100);
    const elegir = partes([['25 %', .25], ['50 %', .5], ['Todo', 1]], p => { parte = p; monto.value = String(usdElegido()); actualizar(); });
    monto.addEventListener('input', () => { parte = 0; actualizar(); });
    function actualizar() {
      elegir.marcar(parte);
      const n = usdElegido(), p = precios[m]?.precio;
      if (!(n >= 1) || !p) { cuenta.replaceChildren(...fila('Precio de ahora', p ? precioTxt(p) : '—')); return; }
      const c = cotizarCompra(n, p);
      cuenta.replaceChildren(...[
        fila('Precio de ahora', precioTxt(p)),
        fila(`Pagas por unidad (+${COSTOS.deslizamiento * 100} % de deslizamiento)`, precioTxt(c.precio)),
        fila(`Comisión (${COSTOS.comision * 100} %)`, dinero(c.comision), 'baja'),
        fila('Recibes', `${cantidadTxt(c.cantidad)} ${m}`),
        fila('Entrar y salir te cuesta', dinero(n - cotizarVenta(c.cantidad, p).neto), 'baja'),
      ].flat());
    }
    abrirHoja(`Comprar ${MONEDAS[m].nombre}`,
      h('form', {
        class: 'juego-hoja', novalidate: true, onsubmit: ev => {
          ev.preventDefault();
          if (moneda !== m) return;
          const n = usdElegido();
          if (operar((j, precio, ahora) => comprar(j, { moneda: m, usd: n, precio, ahora, id, ...niveles() }), aviso)) {
            gesto = 'normal';
            toast(`Compraste ${MONEDAS[m].nombre} con dinero ficticio`);
            pintar();
          }
        },
      },
      h('p', { class: 'suave' }, `Efectivo para jugar: ${dinero(juego.efectivo)}`),
      elegir.nodo,
      h('label', { for: 'j-monto' }, 'O escribe cuántos dólares'), monto,
      h('details', { open: Boolean(tenia?.baja || tenia?.sube) }, h('summary', {}, 'Vender solo (opcional)'), camposNivel(tenia)),
      cuenta, aviso,
      botones(cancelar(), h('button', { class: 'principal' }, 'Comprar (ficticio)'))));
    enHoja = actualizar;
    actualizar();
  }

  function hojaVender() {
    const m = moneda, id = nuevoId();
    let parte = 1;
    const cuenta = h('dl', { class: 'j-cuenta' }), aviso = h('p', { class: 'error', role: 'alert' });
    const elegir = partes([['25 %', .25], ['50 %', .5], ['Todo', 1]], p => { parte = p; actualizar(); });
    function actualizar() {
      elegir.marcar(parte);
      const pos = juego.posiciones[m], p = precios[m]?.precio;
      if (!pos || !p) { cuenta.replaceChildren(...fila('Precio de ahora', p ? precioTxt(p) : '—')); return; }
      const v = cotizarVenta(pos.cantidad * parte, p), ganancia = v.neto - pos.costo * parte;
      cuenta.replaceChildren(...[
        fila('Precio de ahora', precioTxt(p)),
        fila(`Cobras por unidad (−${COSTOS.deslizamiento * 100} % de deslizamiento)`, precioTxt(v.precio)),
        fila(`Comisión (${COSTOS.comision * 100} %)`, dinero(v.comision), 'baja'),
        fila('Recibes', dinero(v.neto)),
        fila(ganancia >= 0 ? 'Ganas' : 'Pierdes', conSigno(ganancia), tono(ganancia)),
      ].flat());
    }
    abrirHoja(`Vender ${MONEDAS[m].nombre}`,
      h('form', {
        class: 'juego-hoja', novalidate: true, onsubmit: ev => {
          ev.preventDefault();
          if (moneda !== m) return;
          let ganancia = 0;
          if (operar((j, precio, ahora) => {
            const n = vender(j, { moneda: m, parte, precio, ahora, id });
            ganancia = n.ops.at(-1).ganancia;
            return n;
          }, aviso)) {
            gesto = ganancia > 0 ? 'feliz' : 'preocupada';
            toast(`Vendiste: ${ganancia >= 0 ? 'ganaste' : 'perdiste'} ${dinero(Math.abs(ganancia))} (ficticios)`);
            pintar();
          }
        },
      }, elegir.nodo, cuenta, aviso, botones(cancelar(), h('button', { class: 'principal' }, 'Vender (ficticio)'))));
    enHoja = actualizar;
    actualizar();
  }

  function hojaNiveles() {
    const m = moneda, aviso = h('p', { class: 'error', role: 'alert' });
    abrirHoja(`Vender solo · ${MONEDAS[m].nombre}`,
      h('form', {
        class: 'juego-hoja', novalidate: true, onsubmit: ev => {
          ev.preventDefault();
          if (moneda === m && operar((j, precio, ahora) => ponerNiveles(j, m, niveles(), precio, ahora), aviso)) toast('Guardado');
        },
      }, h('p', { class: 'suave' }, `Precio de ahora: ${precioTxt(precios[m]?.precio ?? 0)}. Deja vacío lo que no quieras.`),
      camposNivel(juego.posiciones[m]), aviso, botones(cancelar(), h('button', { class: 'principal' }, 'Guardar'))));
  }

  function hojaReiniciar() {
    abrirHoja('¿Empezar otra partida?',
      h('p', {}, `Vuelves a ${dinero(CAPITAL)} ficticios y se borra el historial de la Arena. Tus finanzas y tus bots no cambian.`),
      botones(cancelar(), h('button', {
        type: 'button', class: 'peligro', onclick: () => { empezar(); cerrarHoja(); pintar(); intento = 0; ciclo(); },
      }, 'Reiniciar')));
  }

  function hojaBot() {
    abrirHoja('¿Cómo juega el bot?', h('div', { class: 'juego-hoja' },
      h('p', {}, 'Sigue la tendencia: cada 4 horas compara el precio de los últimos días con el de las últimas semanas. Si va para arriba, tiene Bitcoin; si no, se sale y espera.'),
      h('p', {}, 'Acierta solo 27 de cada 100 operaciones, pero cuando acierta gana más de lo que pierde cuando falla.'),
      h('p', {}, 'En pruebas con cinco monedas, el resultado del medio de cada año fue:'),
      h('dl', {}, [['2023', '+48 %'], ['2024', '+67 %'], ['2025', '+4 %'], ['2026', '+2 %']].flatMap(([a, r]) => fila(a, r))),
      h('p', {}, 'Por el camino llegó a caer 44 % desde lo más alto en la moneda del medio, y 55 % en la peor.'),
      h('p', {}, 'También probamos comprar y vender todos los días con reglas de «inicio del día»: perdió más de 60 % al año por las comisiones.'),
      h('p', { class: 'suave' }, 'Son pruebas con precios pasados. No prometen ganancias.')));
  }

  const opFila = o => h('li', {},
    h('span', {}, h('strong', {}, `${o.tipo === 'compra' ? '▲ Compra' : '▼ Venta'} · ${MONEDAS[o.moneda].nombre}`),
      h('span', { class: 'suave' }, `${FECHA.format(o.t)} a ${precioTxt(o.precio)}${o.motivo === 'tú' ? '' : ' · automática'}`)),
    o.ganancia === null ? h('span', { class: 'j-valor suave' }, dinero(o.usd))
      : h('span', { class: `j-valor ${tono(o.ganancia)}` }, conSigno(o.ganancia)));
  const historial = ops => h('ul', { class: 'j-historial' }, [...ops].reverse().map(opFila));

  // ---------- reto ----------
  async function jugarReto() {
    mirada = null;
    const esta = prueba = { velas: null, decisiones: [], fallo: '' };
    pintar();
    scrollTo(0, 0);
    try {
      const e = elegirReto(Date.now());
      const velas = await mercado.velas(e.moneda, RETO.intervalo, { desde: e.desde, hasta: e.hasta, limite: RETO.vistas + RETO.pasos });
      if (velas.length !== RETO.vistas + RETO.pasos) throw new Error('tramo incompleto');
      Object.assign(esta, { moneda: e.moneda, velas });
    } catch {
      esta.fallo = 'No pude traer el tramo. Revisa tu internet.';
    }
    pintar();
  }
  function decidir(dentro) {
    if (Date.now() - pulso < 250 || prueba.decisiones.length >= RETO.pasos) return; // doble toque
    pulso = Date.now();
    mirada = null;
    prueba.decisiones.push(dentro);
    pintar();
    if (prueba.decisiones.length >= RETO.pasos) scrollTo(0, 0);
  }
  const salirReto = () => { prueba = null; mirada = null; pintar(); scrollTo(0, 0); };

  function marcadorDe(columnas) {
    const cifras = columnas.map(c => c[1] ?? -Infinity), mejor = Math.max(...cifras);
    const hayMejor = cifras.some(c => c !== mejor);
    return h('div', { class: 'j-marcador' }, columnas.map(([nombre, valor, nota]) => h('div', { class: hayMejor && valor === mejor ? 'mejor' : '' },
      h('span', {}, nombre),
      h('strong', {}, valor === null ? '—' : dinero(valor)),
      h('span', { class: valor === null ? 'suave' : tono(valor - CAPITAL) },
        valor === null ? 'Sin datos' : `${flecha(valor - CAPITAL)} ${porciento((valor / CAPITAL - 1) * 100)}`),
      nota && h('span', { class: 'suave' }, nota))));
  }

  function vistaReto() {
    const cabeza = h('header', { class: 'j-cabeza' }, h('h1', {}, 'Adivina la vela'), aviso(),
      h('button', { type: 'button', 'data-j': 'salir', onclick: salirReto }, 'Salir'));
    if (!prueba.velas) {
      return [cabeza, h('div', { class: 'j-caja' }, chica(prueba.fallo ? 'preocupada' : 'normal', 'media'),
        h('p', { role: 'status' }, prueba.fallo || 'Buscando un tramo antiguo…'),
        prueba.fallo && h('button', { type: 'button', class: 'principal', onclick: jugarReto }, 'Reintentar'))];
    }
    const r = reto(prueba.velas, prueba.decisiones);
    const hechos = prueba.decisiones.length;
    const escala = 100 / prueba.velas[RETO.vistas - 1].c; // sin precios reales, que delatan la moneda
    const tramo = r.vistas.slice(-RETO.vistas);
    return [
      cabeza,
      r.fin ? h('div', { class: 'j-caja', role: 'status' },
        chica(r.valor > r.esperar ? 'feliz' : 'preocupada', 'media'),
        h('h2', {}, r.valor > r.esperar ? '¡Le ganaste a comprar y esperar!' : r.valor < r.esperar ? 'Esta vez ganó comprar y esperar' : 'Empate'),
        h('p', {}, `Era ${MONEDAS[prueba.moneda].nombre}, del ${LARGA.format(prueba.velas[0].t)} al ${LARGA.format(prueba.velas.at(-1).t)}.`))
        : h('p', { class: 'suave' }, 'Moneda y fecha ocultas. Cada vela es 1 hora y los precios parten de 100. Decide antes de ver la siguiente.'),
      h('p', { class: 'j-paso' }, h('strong', {}, r.fin ? 'Terminado' : `Vela ${hechos + 1} de ${RETO.pasos}`),
        h('span', { class: 'suave' }, r.fin ? '' : r.dentro ? 'Estás dentro' : 'Estás fuera')),
      h('progress', { max: RETO.pasos, value: hechos, 'aria-label': 'Avance del reto' }),
      grafico({ velas: tramo, marcas: r.ops, escala, fechas: false, actual: tramo.at(-1).c, titulo: 'Velas del reto' }),
      marcadorDe([['Tú', r.valor], ['Comprar y esperar', r.esperar]]),
      h('p', { class: 'suave' }, `Pagaste ${dinero(r.comisiones)} en comisiones.`),
      h('div', { class: 'juego-acciones' }, r.fin
        ? [h('button', { type: 'button', onclick: salirReto }, 'Volver'),
          h('button', { type: 'button', class: 'j-comprar', 'data-j': 'otra', onclick: jugarReto }, 'Otra vez')]
        : [h('button', { type: 'button', class: 'j-comprar', 'data-j': 'compro', onclick: () => decidir(true) }, r.dentro ? 'Sigo dentro' : 'Compro'),
          h('button', { type: 'button', class: 'j-vender', 'data-j': 'paso', onclick: () => decidir(false) }, r.dentro ? 'Vendo' : 'Paso')]),
    ];
  }

  // ---------- pantalla ----------
  const aviso = () => h('p', { class: 'j-ficticio' }, 'Dinero ficticio');
  const elegirMoneda = m => {
    moneda = m;
    mirada = null;
    falloGrafico = '';
    pintar();
    traerGrafico().then(pintar);
  };

  function tuPosicion() {
    const p = juego.posiciones[moneda], precio = precios[moneda]?.precio;
    const otras = Object.keys(juego.posiciones).filter(m => m !== moneda);
    const ganancia = p && precio ? cotizarVenta(p.cantidad, precio).neto - p.costo : null;
    return [
      p && h('section', { class: 'j-caja j-posicion' },
        h('h2', {}, `Tienes ${MONEDAS[moneda].nombre}`),
        h('dl', {}, fila('Cantidad', `${cantidadTxt(p.cantidad)} ${moneda}`), fila('Pagaste', dinero(p.costo)),
          fila('Si vendes ahora', ganancia === null ? '—' : conSigno(ganancia), ganancia === null ? '' : tono(ganancia)),
          fila('Vender si baja a', p.baja === null ? 'Sin poner' : precioTxt(p.baja)),
          fila('Vender si sube a', p.sube === null ? 'Sin poner' : precioTxt(p.sube))),
        h('button', { type: 'button', 'data-j': 'niveles', disabled: !fresco(), onclick: hojaNiveles }, 'Cambiar «vender si…»')),
      otras.length > 0 && h('p', { class: 'j-otras' }, h('span', { class: 'suave' }, 'También tienes:'),
        otras.map(m => h('button', { type: 'button', 'data-j': `otra-${m}`, onclick: () => elegirMoneda(m) }, MONEDAS[m].nombre))),
    ];
  }

  function vistaMercado() {
    const c = precios[moneda];
    const velas = series.get(`${moneda}|${intervalo}`)?.slice(-A_LA_VISTA);
    const valor = patrimonio(juego, precios);
    const viejo = !fresco();
    const bot = rivalDe === juego.inicio && velasRival.length ? rival(velasRival, RIVAL, juego.inicio) : null;
    const quieto = bot && esperar(velasRival, juego.inicio);
    const pct = aciertos(juego);
    return [
      h('header', { class: 'j-cabeza' },
        chica(viejo && !c ? 'dormida' : gesto, 'chiquita'),
        h('p', {}, h('span', { class: 'suave' }, 'Tu patrimonio'),
          h('strong', {}, valor === null ? '—' : dinero(valor)),
          valor !== null && h('span', { class: tono(valor - CAPITAL) }, ` ${flecha(valor - CAPITAL)} ${porciento((valor / CAPITAL - 1) * 100)}`)),
        aviso()),
      h('div', { class: 'j-monedas', role: 'group', 'aria-label': 'Moneda' }, Object.entries(MONEDAS).map(([m, { nombre }]) => h('button', {
        type: 'button', 'aria-pressed': String(m === moneda), 'data-j': `moneda-${m}`, onclick: () => elegirMoneda(m),
      }, nombre, juego.posiciones[m] && h('span', { class: 'j-tengo' }, ' ●', h('span', { class: 'solo-lector' }, ' (la tienes)'))))),
      h('div', { class: 'j-precio' },
        h('p', { class: viejo ? 'j-grande viejo' : 'j-grande' }, c ? `$${precioTxt(c.precio)}` : '—'),
        h('p', { class: c ? tono(c.cambio) : 'suave' }, c ? `${flecha(c.cambio)} ${porciento(c.cambio)} en 24 h` : falloRed ? 'Sin precio' : 'Buscando precio…')),
      viejo && (falloRed || momento > 0) && h('p', { class: 'j-sinred', role: 'status' },
        h('strong', {}, falloRed || 'El precio está atrasado.'), ' No se puede comprar ni vender con precios viejos.',
        momento > 0 && ` Último: ${HORA.format(momento)}.`,
        h('button', { type: 'button', 'data-j': 'reintentar', onclick: () => ciclo() }, 'Reintentar')),
      h('div', { class: 'pestanas segmento j-intervalos', role: 'group', 'aria-label': 'Cuánto dura cada vela' },
        Object.entries(INTERVALOS).map(([i, t]) => h('button', {
          type: 'button', 'aria-pressed': String(i === intervalo), 'data-j': `intervalo-${i}`,
          onclick: () => { intervalo = i; mirada = null; falloGrafico = ''; pintar(); traerGrafico().then(pintar); },
        }, t))),
      velas ? grafico({ velas, marcas: juego.ops.filter(o => o.moneda === moneda), actual: c?.precio ?? velas.at(-1).c, titulo: `Velas de ${MONEDAS[moneda].nombre}` })
        : h('div', { class: 'j-caja j-hueco', role: 'status' }, falloGrafico || 'Cargando velas…'),
      velas && falloGrafico && h('p', { class: 'suave' }, `${falloGrafico} Este es el último que llegó.`),
      h('p', { class: 'j-leyenda suave' }, 'Vela hueca: subió. Llena: bajó. Los triángulos son tus compras y ventas. Hora de Lima.'),
      tuPosicion(),
      h('section', {}, h('h2', {}, 'Marcador'),
        marcadorDe([['Tú', valor], ['Bot', bot?.valor ?? null, bot && (bot.dentro ? 'dentro' : 'esperando')], ['Comprar y esperar', quieto?.valor ?? null]]),
        h('p', { class: 'suave' }, `Desde el ${FECHA.format(juego.inicio)}. El bot y «comprar y esperar» usan Bitcoin, pagan las mismas comisiones y deciden cada 4 horas.`),
        h('button', { type: 'button', class: 'enlace', 'data-j': 'como', onclick: hojaBot }, '¿Cómo juega el bot?')),
      h('button', { type: 'button', class: 'j-reto', 'data-j': 'reto', onclick: jugarReto },
        chica('normal', 'chiquita'), h('span', {}, h('strong', {}, 'Adivina la vela'), h('span', { class: 'suave' }, 'Practica con un tramo antiguo'))),
      h('section', {}, h('h2', {}, 'Tus números'),
        h('p', { class: 'j-comisiones' }, h('span', {}, 'Pagado en comisiones'), h('strong', {}, dinero(-juego.comisiones))),
        h('dl', {}, fila('Efectivo libre', dinero(juego.efectivo)),
          fila('Ventas con ganancia', pct === null ? 'Aún no vendes' : `${Math.round(pct)} % (${juego.ganadas} de ${juego.ventas})`),
          fila('Peor caída', juego.caida ? `−${(juego.caida * 100).toFixed(1)} %` : '0.0 %'))),
      h('section', {}, h('h2', {}, 'Historial'),
        juego.ops.length ? historial(juego.ops.slice(-5)) : h('p', { class: 'suave' }, 'Todavía no has operado.'),
        juego.ops.length > 5 && h('button', { type: 'button', class: 'enlace', 'data-j': 'todo', onclick: () => abrirHoja('Historial', h('div', { class: 'juego-hoja' }, historial(juego.ops))) }, 'Ver todo')),
      h('button', { type: 'button', class: 'peligro j-reiniciar', 'data-j': 'reiniciar', onclick: hojaReiniciar }, 'Reiniciar partida'),
      h('div', { class: 'juego-acciones' },
        h('button', { type: 'button', class: 'j-comprar', 'data-j': 'comprar', disabled: viejo || juego.efectivo < 1, onclick: hojaComprar }, 'Comprar'),
        h('button', { type: 'button', class: 'j-vender', 'data-j': 'vender', disabled: viejo || !juego.posiciones[moneda], onclick: hojaVender }, 'Vender')),
    ];
  }

  function pintar() {
    if (tocando) return;
    if ($('#hoja').open) enHoja?.();
    else enHoja = null;
    const foco = raiz.contains(document.activeElement) ? document.activeElement.dataset.j : null;
    const corrido = raiz.querySelector('.j-monedas')?.scrollLeft ?? 0;
    const cuerpo = roto ? [aviso(), h('div', { class: 'j-caja' }, chica('preocupada', 'media'), h('h2', {}, 'Tu partida se dañó'),
      h('p', { class: 'suave' }, 'No puedo leerla. Puedes empezar otra; tus finanzas no se tocan.'),
      h('button', { type: 'button', class: 'principal', 'data-j': 'reiniciar', onclick: () => { empezar(); pintar(); ciclo(); } }, 'Empezar de nuevo'))]
      : prueba ? vistaReto() : vistaMercado();
    raiz.replaceChildren(...cuerpo.flat(3).filter(Boolean));
    const carril = raiz.querySelector('.j-monedas');
    if (carril) carril.scrollLeft = corrido;
    if (foco) raiz.querySelector(`[data-j="${foco}"]`)?.focus({ preventScroll: true });
  }

  function vista() {
    juego = leer();
    if (!juego && !roto) empezar();
    pintar();
    if (Date.now() - intento >= CADA) ciclo();
    return raiz;
  }

  return { vista, cargar, borrar };
}
