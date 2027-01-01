// Los bots de la PC se leen y manejan por la red de la casa; los de la nube, por GitHub. De cada bot manda la nube.
// Nada de lo que llega se pinta sin validar.
import { curva, barras } from './graficas.js';
import { parsearMonto } from './finanzas.js';

const CLAVE = 'misfinanzas-bot';
// La primera lectura tras encender la PC tarda, y una acción puede ocuparla un minuto.
const ESPERA_GET = 15000, ESPERA_POST = 70000;
const PRONTO = 4000, INTENTOS = 5; // mientras un bot responde «Cargando…»
const CADA = 15000;
const CLAVE_NUBE = 'misfinanzas-nube';
const GITHUB = 'https://api.github.com/repos/Melasero/mis-bots/';
const NUEVA_LLAVE = 'https://github.com/settings/personal-access-tokens/new';
const CADA_NUBE = 300_000, CADA_ORDEN = 10_000, TOPE_ORDEN = 180_000, VIEJO = 86_400_000;
const FALLOS_NUBE = {
  401: 'La llave venció o está mal copiada.',
  403: 'La llave no tiene permiso para mis-bots (o GitHub pide esperar un rato).',
  404: 'La nube aún no ha publicado datos, o la llave no ve mis-bots.',
};
const textoNube = e => FALLOS_NUBE[e?.message] ?? (e?.message === 'respuesta rara' || e instanceof SyntaxError
  ? 'No entiendo lo que dejó la nube.' : 'No pude llegar a la nube. ¿Tienes internet?');
const TOPE = 500_000; // caracteres; la respuesta real pesa unas decenas de miles
const ALPACA = 'https://app.alpaca.markets/';
const CADA_NOTICIAS = 900_000, PRONTO_NOTICIAS = 5000;
const TEMAS = ['resultados', 'directivos', 'demandas/reguladores', 'compras y alianzas', 'economía', 'otro'];

// ---------- funciones puras ----------
export function validarEnlace(texto) {
  if (typeof texto !== 'string' || texto.length > 220) return null;
  const enlace = texto.trim();
  const m = /^http:\/\/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3}):([1-9]\d{0,4})\/[A-Za-z0-9_-]{16,128}\/$/.exec(enlace);
  if (!m) return null;
  const octetos = m.slice(1, 5);
  if (octetos.some(o => String(Number(o)) !== o || Number(o) > 255) || Number(m[5]) > 65535) return null;
  const [a, b] = octetos.map(Number);
  const privada = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || octetos.join('.') === '127.0.0.1';
  return privada ? enlace : null;
}

export function validarLlave(texto) {
  const llave = typeof texto === 'string' ? texto.trim() : '';
  return /^github_pat_[A-Za-z0-9_]{20,300}$/.test(llave) ? llave : null;
}

const mal = () => { throw new Error('respuesta rara'); };
const objeto = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : mal());
const cadena = v => (typeof v === 'string' && v.length <= 600 ? v : mal());
const numero = v => (Number.isFinite(v) ? v : mal());
const logico = v => (typeof v === 'boolean' ? v : mal());
const uno = opciones => v => (opciones.includes(v) ? v : mal());
const quiza = (v, f) => (v === null || v === undefined ? null : f(v));
const lista = (v, max, f) => (Array.isArray(v) && v.length <= max ? v.map(f) : mal());

function validarBot(crudo) {
  const b = objeto(crudo);
  const base = { id: uno(['actual', 'crecimiento'])(b.id), nombre: cadena(b.nombre), error: quiza(b.error, cadena) };
  if (base.error !== null) return base;
  const cuenta = objeto(b.cuenta), decision = objeto(b.decision);
  return {
    ...base,
    modo: quiza(b.modo, uno(['simulado', 'paper', 'live'])),
    parado: logico(b.parado),
    estado: uno(['trabajando', 'parado', 'falta_alpaca', 'freno'])(b.estado),
    mercado_abierto: quiza(b.mercado_abierto, logico),
    ultimo_mes: quiza(b.ultimo_mes, cadena),
    proxima_revision: quiza(b.proxima_revision, cadena),
    ultima_revision: quiza(b.ultima_revision, cadena),
    perdida_maxima_usd: quiza(b.perdida_maxima_usd, numero),
    cuenta: {
      conectada: logico(cuenta.conectada),
      desactualizado: quiza(cuenta.desactualizado, logico),
      error: quiza(cuenta.error, cadena),
      datos: quiza(cuenta.datos, d => ({
        capital: numero(objeto(d).capital),
        efectivo: numero(d.efectivo),
        ganancia: quiza(d.ganancia, numero),
        aviso_sin_compras: quiza(d.aviso_sin_compras, cadena),
        posiciones: lista(d.posiciones, 40, p => ({ nombre: cadena(objeto(p).nombre), valor: numero(p.valor), ganancia: quiza(p.ganancia, numero) })),
      })),
    },
    evolucion: lista(b.evolucion, 400, p => (Array.isArray(p) && p.length === 2 ? [cadena(p[0]), numero(p[1])] : mal())),
    decision: { titulo: cadena(decision.titulo), lineas: lista(decision.lineas, 60, cadena) },
    simbolos: lista(b.simbolos, 30, s => ({
      simbolo: cadena(objeto(s).simbolo), nombre: cadena(s.nombre), motivo: quiza(s.motivo, cadena),
      precio: quiza(s.precio, numero), cambio_pct: quiza(s.cambio_pct, numero), media200: quiza(s.media200, numero),
      distancia_pct: quiza(s.distancia_pct, numero), objetivo_pct: quiza(s.objetivo_pct, numero),
      desactualizado: quiza(s.desactualizado, logico),
    })),
    actividad: lista(b.actividad, 60, a => ({ hora: cadena(objeto(a).hora), texto: cadena(a.texto) })),
    avisos: lista(b.avisos, 30, cadena),
    actualizado: quiza(b.actualizado, numero),
    desactualizado: logico(b.desactualizado),
    real: quiza(b.real, r => lista(r, 8, p => ({ texto: cadena(objeto(p).texto), hecho: logico(p.hecho) }))),
    comprobaciones: opcional(b.comprobaciones, c => lista(c, 8, x => ({ id: cadena(objeto(x).id), ok: quiza(x.ok, logico), texto: cadena(x.texto) }))),
  };
}

// El bot de cripto va aparte: su dinero no entra en ningún total, y si viene mal no tumba a los otros.
function validarCripto(crudo) {
  try {
    const c = objeto(crudo);
    return {
      valor: numero(c.valor), ganancia_pct: numero(c.ganancia_pct), capital: numero(c.capital), parado: logico(c.parado),
      monedas: lista(c.monedas, 2, m => ({
        nombre: cadena(objeto(m).nombre), dentro: logico(m.dentro), valor: numero(m.valor), precio: numero(m.precio),
        ganancia_pct: quiza(m.ganancia_pct, numero), motivo: cadena(m.motivo),
      })),
      operaciones: lista(c.operaciones, 20, o => ({
        fecha: cadena(objeto(o).fecha), moneda: uno(['BTC', 'ETH'])(o.moneda), lado: uno(['compra', 'venta'])(o.lado),
        usd: numero(o.usd), resultado_pct: quiza(o.resultado_pct, numero),
      })),
      evolucion: lista(c.evolucion, 200, p => (Array.isArray(p) && p.length === 2 ? [cadena(p[0]), numero(p[1])] : mal())),
      revision: quiza(c.revision, cadena), aviso: quiza(c.aviso, cadena),
    };
  } catch {
    return null;
  }
}

const entero = v => (Number.isInteger(v) && v >= 0 ? v : mal());
const positivo = v => (numero(v) > 0 ? v : mal());
const ESTRATEGIAS = ['estable', 'crecimiento', 'impulso', 'spy', 'cripto_cruce', 'cripto_ruptura', 'btc', 'mezcla'];
const TOPE_ESTRATEGIAS = 30; // holgura: una cartera que esta versión no conoce se ignora, no tumba el laboratorio

function validarLaboratorio(crudo) {
  const l = objeto(crudo), i = objeto(l.incidencias);
  return {
    inicio: cadena(l.inicio), primer_balance: cadena(l.primer_balance), fin: cadena(l.fin),
    dia: entero(l.dia), dias_total: entero(l.dias_total), terminado: logico(l.terminado),
    capital: positivo(l.capital), revision: quiza(l.revision, cadena), aviso: quiza(l.aviso, cadena),
    estrategias: lista(l.estrategias, TOPE_ESTRATEGIAS, objeto).filter(e => typeof e.id !== 'string' || ESTRATEGIAS.includes(e.id)).map(e => ({
      id: uno(ESTRATEGIAS)(e.id), nombre: cadena(e.nombre), tipo: uno(['fondos', 'cripto'])(e.tipo), referencia: logico(e.referencia),
      estado: uno(['esperando', 'activa', 'detenida'])(e.estado), detenida_el: quiza(e.detenida_el, cadena),
      valor: numero(e.valor), ganancia_pct: numero(e.ganancia_pct), caida_pct: numero(e.caida_pct),
      freno_pct: quiza(e.freno_pct, numero), costes: numero(e.costes), operaciones: entero(e.operaciones),
      tiene: lista(e.tiene, 40, cadena), regla: cadena(e.regla), ...(e.desde && { desde: cadena(e.desde) }),
      evolucion: lista(e.evolucion, 200, p => (Array.isArray(p) && p.length === 2 ? [cadena(p[0]), numero(p[1])] : mal())),
    })),
    resumenes: lista(l.resumenes, 30, r => ({
      semana: cadena(objeto(r).semana),
      ranking: lista(r.ranking, TOPE_ESTRATEGIAS, p => ({
        id: cadena(objeto(p).id), nombre: cadena(p.nombre), tipo: cadena(p.tipo), valor: numero(p.valor),
        semana_pct: numero(p.semana_pct), ganancia_pct: numero(p.ganancia_pct), caida_pct: numero(p.caida_pct),
      })),
      aprendido: lista(r.aprendido, 100, cadena), incidencias: lista(r.incidencias, 100, cadena),
    })),
    incidencias: { errores: entero(i.errores), alpaca: entero(i.alpaca), horas_apagada: numero(i.horas_apagada) },
  };
}

// Lo que un panel viejo no trae, o llega mal, queda en null sin tumbar lo demás.
const opcional = (v, f) => { try { return quiza(v, f); } catch { return null; } };

const validarDisciplina = d => ({ dias: entero(objeto(d).dias), desde: cadena(d.desde), motivo: cadena(d.motivo) });
const validarCambio = c => ({ usdpen: positivo(objeto(c).usdpen) });
const validarDeposito = d => ({ usd: positivo(objeto(d).usd), dia: Number.isInteger(d.dia) && d.dia >= 1 && d.dia <= 31 ? d.dia : mal() });
const validarBots = v => {
  const bots = lista(v, 2, validarBot);
  return new Set(bots.map(b => b.id)).size === bots.length ? bots : mal();
};
const validarOrden = o => ({
  bot: uno(['cripto', 'actual', 'crecimiento'])(objeto(o).bot), accion: uno(['parar', 'reanudar', 'depositar'])(o.accion),
  ok: logico(o.ok), mensaje: cadena(o.mensaje), hora: positivo(o.hora),
});

// datos.json, lo que deja la nube tras cada revisión.
export function validarNube(crudo) {
  const n = objeto(crudo);
  return {
    generado: positivo(entero(n.generado)), cripto: validarCripto(n.cripto),
    laboratorio: opcional(n.laboratorio, validarLaboratorio),
    cambio: opcional(n.cambio, validarCambio),
    disciplina: opcional(n.disciplina, validarDisciplina),
    bots: opcional(n.bots, validarBots) ?? [],
    deposito: opcional(n.deposito, validarDeposito),
    telegram: opcional(n.telegram, logico),
    orden: opcional(n.orden, validarOrden),
  };
}

// De dónde sale cada cosa. La disciplina es la peor de las dos.
export function elegirFuentes(panel, nube) {
  const de = k => (nube?.[k] ? { fuente: 'nube', dato: nube[k] } : panel?.[k] ? { fuente: 'panel', dato: panel[k] } : null);
  return {
    cripto: de('cripto'), laboratorio: de('laboratorio'),
    // cada bot por separado: uno puede estar ya en la nube y el otro todavía en la PC
    bots: ['actual', 'crecimiento'].flatMap(id => {
      const enNube = nube?.bots?.find(b => b.id === id), dato = enNube ?? panel?.bots?.find(b => b.id === id);
      return dato ? [{ fuente: enNube ? 'nube' : 'panel', dato }] : [];
    }),
    cambio: nube?.cambio ?? panel?.cambio ?? null,
    deposito: nube?.deposito ?? panel?.deposito ?? null,
    disciplina: [panel?.disciplina, nube?.disciplina].filter(Boolean).sort((a, b) => a.dias - b.dias)[0] ?? null,
  };
}

export function validarRespuesta(crudo) {
  const bots = validarBots(objeto(crudo).bots);
  if (!bots.length) mal();
  return {
    bots, cripto: validarCripto(crudo.cripto),
    laboratorio: opcional(crudo.laboratorio, validarLaboratorio),
    disciplina: opcional(crudo.disciplina, validarDisciplina),
    cambio: opcional(crudo.cambio, validarCambio),
    telegram: opcional(crudo.telegram, logico),
    deposito: opcional(crudo.deposito, validarDeposito),
  };
}

// Noticias: texto de internet. Lo que no cuadra se descarta, titular por titular.
function enlaceNoticia(v) {
  if (typeof v !== 'string' || v.length > 2000) return mal();
  const u = new URL(v);
  return u.protocol === 'https:' && u.host === 'news.google.com' && !u.username && !u.password ? u.href : mal();
}
const corto = (v, max) => (typeof v === 'string' && v && v.length <= max ? v : mal());

export function validarNoticias(crudo) {
  const r = objeto(crudo);
  if (r.version !== 1) mal();
  const cada = (v, max, f) => lista(v, max, x => { try { return f(objeto(x)); } catch { return null; } }).filter(Boolean);
  return {
    momento: numero(r.momento),
    noticias: cada(r.noticias, 50, n => ({
      titulo: corto(n.titulo, 600), fuente: corto(n.fuente, 100), enlace: enlaceNoticia(n.enlace),
      fecha: numero(n.fecha), nombre: corto(n.nombre, 40), tema: TEMAS.includes(n.tema) ? n.tema : 'otro',
    })).sort((a, b) => b.fecha - a.fecha),
    movimientos: cada(r.movimientos, 30, m => ({ nombre: corto(m.nombre, 40), cambio: numero(m.cambio), fuerte: logico(m.fuerte) }))
      .sort((a, b) => Math.abs(b.cambio) - Math.abs(a.cambio)),
    error: quiza(r.error, cadena),
  };
}

// «Cargando…» llega como error, pero no es una falla.
const cargando = b => /^Cargando/.test(b.error ?? '');

export function conservar(nuevos, viejos) {
  return { ...nuevos, bots: nuevos.bots.map(b => (cargando(b) && viejos?.bots.find(v => v.id === b.id && v.error === null)) || b) };
}

// El de crecimiento va primero cuando opera en Alpaca.
const alFrente = b => b.id === 'crecimiento' && (b.modo === 'paper' || b.modo === 'live' || cargando(b));
export const ordenarBots = bots => [...bots].sort((a, b) =>
  Number(alFrente(b)) - Number(alFrente(a)));

// ¿Se puede confiar en el bot ahora? Junta lo que mira el panel con lo que solo sabe el celular.
// null con un panel viejo: no hay tarjeta. Sin conexión nunca dice «Listo».
// Con `nube`, momento es cuándo revisó la nube: no se espera a la PC.
export function listoParaOperar(b, { nube, enLinea, momento, cargandoAlguno, telegram }, ahora = Date.now()) {
  if (!b.comprobaciones?.length) return null;
  const items = [...b.comprobaciones];
  if (telegram !== null && telegram !== undefined) {
    items.push({ id: 'telegram', ok: telegram, texto: telegram ? 'Te aviso por Telegram' : 'Sin avisos por Telegram' });
  }
  const atrasado = b.desactualizado && b.comprobaciones.every(c => c.id !== 'precios' || c.ok !== false);
  const [ok, texto] = nube ? (ahora - momento > VIEJO ? [false, `La nube no revisa desde ${hace(momento, ahora)}`]
    : atrasado ? [false, 'Los datos de este bot están atrasados'] : [true, `La nube revisó ${hace(momento, ahora)}`])
    : enLinea === false ? [false, `Sin conexión con tu PC: datos de ${hace(momento, ahora)}`]
    : atrasado ? [false, 'Los datos de este bot están atrasados']
      : enLinea !== true || cargandoAlguno || ahora - momento > 120_000 ? [null, 'Esperando datos nuevos de tu PC']
        : [true, 'Los datos de tu PC son recientes'];
  items.push({ id: 'panel', ok, texto });
  const fallos = items.filter(i => i.ok === false);
  const [tono, titulo] = fallos.length ? ['falla', 'Revisa esto antes de operar']
    : items.some(i => i.ok === null) ? ['espera', nube ? 'Hay algo sin comprobar' : 'Comprobando…'] : ['bien', 'Listo para operar'];
  return { tono, titulo, items, fallos };
}

// Pasos para pasar a dinero real; el último es activarlo.
export const camino = pasos => ({
  hechos: pasos.filter(p => p.hecho).length,
  listo: pasos.length > 1 && pasos.slice(0, -1).every(p => p.hecho),
});

// Con algún bot en dinero real solo se suma ese: nunca se mezcla con el ficticio.
export function resumen(todos) {
  const bots = todos.some(b => b.modo === 'live') ? todos.filter(b => b.modo === 'live') : todos;
  const con = bots.filter(b => b.cuenta?.datos);
  if (!con.length) return null;
  const capital = con.reduce((s, b) => s + b.cuenta.datos.capital, 0);
  const ganancia = con.some(b => b.cuenta.datos.ganancia === null) ? null : con.reduce((s, b) => s + b.cuenta.datos.ganancia, 0);
  return {
    capital, ganancia,
    pct: ganancia === null || capital - ganancia <= 0 ? null : (ganancia / (capital - ganancia)) * 100,
    real: con.filter(b => b.modo === 'live').length, total: con.length,
    sin: bots.filter(b => !b.cuenta?.datos && !cargando(b)).map(b => b.nombre),
  };
}

export function hace(momento, ahora = Date.now()) {
  const min = Math.floor(Math.max(0, ahora - momento) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  if (min < 1440) return `hace ${Math.floor(min / 60)} h`;
  const dias = Math.floor(min / 1440);
  return `hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

// Las frases del bot traen montos; con los montos ocultos se tapan.
export const tapar = texto => texto.replace(
  /(?:US)?\$\s?-?\d(?:[\d.,]*\d)?|-?\d(?:[\d.,]*\d)?(?=\s?(?:USD|dólares))/g,
  m => (m.includes('$') ? '$ ••••' : '••••'));

// ---------- piezas de dibujo ----------
const TRAZOS = {
  pc: 'M4 5h16v11H4zM2 20h20M9 16v4M15 16v4',
  wifi: 'M2.5 9a14 14 0 0 1 19 0M6 12.5a9 9 0 0 1 12 0M9.5 16a4 4 0 0 1 5 0M12 19.5h.01',
  enlace: 'M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1.600 1.600M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1.600-1.600',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  alerta: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  chispa: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.500 2.500M15.500 15.500L18 18M18 6l-2.500 2.500M8.500 15.500L6 18',
  semilla: 'M12 21v-9M12 12C12 8 9 6 4 6c0 4 3 6 8 6zM12 14c0-3 3-5 8-5 0 3-3 5-8 5z',
  pausa: 'M9 5v14M15 5v14',
  seguir: 'M7 5l12 7-12 7z',
  mas: 'M12 5v14M5 12h14',
  flecha: 'M9 5l7 7-7 7',
  ok: 'M5 12.500l5 5 9-10',
  pendiente: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
};
const NS = 'http://www.w3.org/2000/svg';
function svg(clase, caja, d) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ class: clase, viewBox: caja, 'aria-hidden': 'true', focusable: 'false' })) s.setAttribute(k, v);
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const icono = nombre => svg('bot-icono', '0 0 24 24', TRAZOS[nombre]);

function minicurva(valores) {
  const min = Math.min(...valores), rango = Math.max(...valores) - min;
  const d = valores.map((v, i) => `${i ? 'L' : 'M'}${(i / (valores.length - 1)) * 100} ${rango ? 28 - ((v - min) / rango) * 26 : 15}`).join('');
  const s = svg('bot-mini', '0 0 100 30', d); // neutra: es de un bot y el porcentaje, de la suma
  s.setAttribute('preserveAspectRatio', 'none');
  return s;
}

const miles = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signo = n => (n > 0 ? '+' : n < 0 ? '−' : '');
const sentido = n => (n > 0 ? 'sube' : n < 0 ? 'baja' : 'igual');
const flecha = n => (n > 0 ? '▲' : n < 0 ? '▼' : '•');
const porciento = n => `${signo(n)}${Math.abs(n).toFixed(1)} %`;

// Simulación con precios pasados, sin depósitos: rendimiento de cada año desde 2006. `antes` es 1986-2005.
export const HISTORIA = {
  crecimiento: { media: 15.8, caida: -38.6, antes: -59.5,
    anios: [16.2, 13.9, -10.1, 45.3, 7.8, -10.8, 18.2, 74.0, 30.0, -15.0, 12.3, 55.4, -2.6, 26.3, 44.9, 53.8, -30.2, 39.0, 41.0, 14.1, -17.2] },
  actual: { media: 10.1, caida: -55.2, antes: -47.4, // es el índice: lo único que compra
    anios: [15.1, 4.5, -36.9, 25.2, 14.2, 1.3, 15.1, 31.3, 12.7, 0.6, 11.2, 20.9, -5.1, 30.4, 17.6, 28.1, -18.5, 25.5, 24.4, 17.3, 8.8] },
};

export function movimientosCartera(b) {
  const posiciones = b.cuenta?.datos?.posiciones ?? [];
  const filas = posiciones.flatMap(p => {
    const s = b.simbolos.find(x => x.nombre === p.nombre);
    return !s || s.desactualizado || s.cambio_pct === null || s.cambio_pct <= -100 ? []
      : [{ nombre: p.nombre, usd: p.valor - p.valor / (1 + s.cambio_pct / 100) }];
  }).sort((x, y) => Math.abs(y.usd) - Math.abs(x.usd));
  return filas.length ? { total: filas.reduce((t, f) => t + f.usd, 0), filas, faltan: posiciones.length - filas.length } : null;
}

const ESTADOS = {
  trabajando: ['bien', 'Trabajando'], parado: ['rojo', 'Parado'], freno: ['ambar', 'Freno de seguridad'],
  falta_alpaca: ['ambar', 'Falta conectar su cuenta'], error: ['rojo', 'Con problemas'],
};
const estadoDe = b => (cargando(b) ? ['gris', 'Cargando…'] : ESTADOS[b.error !== null ? 'error' : b.estado]);
// El gesto de la chica según el tono de la portada: sin datos o parado duerme, un problema la preocupa.
export const gestoBot = (tono, b) => (tono === 'gris' || (b.error === null && b.estado === 'parado') ? 'dormida' : tono === 'bien' ? 'feliz' : 'preocupada');

export function crearBot({ h, $, abrirHoja, cerrarHoja, toast, formulario, campo, plural, oculto, repintar, mostrar, visible, escena, tarjetas }) {
  let conexion = null;      // { url, ultimo, momento }
  let enLinea = null;       // null: todavía no se sabe
  let fallo = '';
  let permiso = null;       // 'granted' | 'prompt' | 'denied' | null si el navegador no lo dice
  let elegido = null;
  let pedido = null;        // control del pedido en vuelo: nunca hay dos
  let entrando = false;
  let pintado = '';
  let atrasados = false;    // algún bot sigue cargando en la PC
  const abiertos = new Set(); // plegados abiertos de la tarjeta de cripto: el repintado no los cierra
  let intentos = 0, reloj = 0, intento = 0;
  let mercado = null;       // { url, datos }: las noticias no se guardan en el celular
  let pidiendoNoticias = null, proximasNoticias = 0, intentosNoticias = 0, relojNoticias = 0;
  let nube = null;          // { llave, ultimo, momento }: la llave no sale de aquí ni de localStorage
  let falloNube = '';
  let pedidoNube = null, intentoNube = 0;
  let orden = null;         // la única orden a la nube: { bot, accion, estado: 'enviando' | 'esperando' | 'fin', texto, ok, antes, horaAntes, limite }
  let relojOrden = 0;

  const fuentes = () => elegirFuentes(conexion?.ultimo, nube?.ultimo);
  const enNube = b => Boolean(nube?.ultimo?.bots.some(x => x.id === b.id));
  const misBots = () => ordenarBots(fuentes().bots.map(v => v.dato));
  const ordenEnCurso = () => Boolean(orden && orden.estado !== 'fin');

  const dinero = n => (oculto() ? '$ ••••' : `${n < 0 ? '−' : ''}$${miles.format(Math.abs(n))}`);
  const conSigno = n => (oculto() ? '$ ••••' : `${signo(n)}$${miles.format(Math.abs(n))}`);
  const dicho = s => (oculto() ? tapar(s) : s);

  // ---------- guardado y red ----------
  function cargar() {
    cargarNube();
    soltar();
    conexion = null;
    enLinea = null;
    try {
      const c = JSON.parse(localStorage.getItem(CLAVE));
      const url = validarEnlace(c?.url);
      if (!url) return;
      conexion = { url, ultimo: null, momento: 0 };
      if (Number.isFinite(c.momento)) conexion = { url, ultimo: validarRespuesta(c.ultimo), momento: c.momento };
    } catch { /* memoria bloqueada o dañada: se sigue sin lo guardado */ }
  }
  function guardar() {
    try { localStorage.setItem(CLAVE, JSON.stringify(conexion)); } catch {
      toast('No pude guardar en tu celular. La conexión dura hasta que cierres la app.');
    }
  }
  function soltar() {
    pedido?.abort();
    pedido = null;
  }
  function borrarPC() {
    soltar();
    conexion = null;
    enLinea = null;
    elegido = null;
    try { localStorage.removeItem(CLAVE); } catch { /* sin memoria no hay nada que borrar */ }
  }
  function borrar() {
    borrarPC();
    borrarNube();
  }

  // ---------- la nube ----------
  function soltarNube() {
    pedidoNube?.abort();
    pedidoNube = null;
  }
  function olvidarOrden() {
    clearInterval(relojOrden);
    orden = null;
  }
  function cargarNube() {
    const antes = nube?.llave;
    soltarNube();
    nube = null;
    falloNube = '';
    try {
      const c = JSON.parse(localStorage.getItem(CLAVE_NUBE));
      const llave = validarLlave(c?.llave);
      if (llave) {
        nube = { llave, ultimo: null, momento: 0 };
        if (Number.isFinite(c.momento)) nube = { llave, ultimo: validarNube(c.ultimo), momento: c.momento };
      }
    } catch { /* memoria bloqueada o dañada: se sigue sin lo guardado */ }
    if (nube?.llave !== antes) olvidarOrden();
  }
  function guardarNube() {
    try { localStorage.setItem(CLAVE_NUBE, JSON.stringify(nube)); } catch {
      toast('No pude guardar en tu celular. La nube dura hasta que cierres la app.');
    }
  }
  function borrarNube() {
    soltarNube();
    olvidarOrden();
    nube = null;
    falloNube = '';
    try { localStorage.removeItem(CLAVE_NUBE); } catch { /* sin memoria no hay nada que borrar */ }
  }

  // Es internet: sin permiso de red local. Los errores solo llevan el código, nunca la llave.
  async function github(llave, control, ruta, cuerpo) {
    const reloj = setTimeout(() => control.abort(), ESPERA_GET);
    try {
      const res = await fetch(GITHUB + ruta, {
        cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: control.signal,
        headers: {
          Accept: cuerpo ? 'application/vnd.github+json' : 'application/vnd.github.raw+json',
          Authorization: `Bearer ${llave}`, 'X-GitHub-Api-Version': '2022-11-28',
        },
        ...(cuerpo && { method: 'POST', body: JSON.stringify(cuerpo) }),
      });
      if (!res.ok) throw new Error(String(res.status));
      if (cuerpo) return '';
      const texto = await res.text();
      return texto.length > TOPE ? mal() : texto;
    } finally {
      clearTimeout(reloj);
    }
  }
  const leerNube = (llave, control) => github(llave, control, 'contents/datos.json').then(t => validarNube(JSON.parse(t)));

  function pedirNube() {
    if (!nube || pedidoNube) return;
    const control = pedidoNube = new AbortController();
    const { llave } = nube;
    intentoNube = Date.now();
    leerNube(llave, control).then(datos => {
      if (pedidoNube !== control) return;
      nube = { llave, ultimo: datos, momento: Date.now() };
      falloNube = '';
      guardarNube();
    }, e => {
      if (pedidoNube === control) falloNube = textoNube(e);
    }).then(() => {
      if (pedidoNube !== control) return;
      pedidoNube = null;
      revisarOrden();
      refrescar();
    });
  }

  // Confirma la respuesta `orden` de la nube; una nube que no la manda solo permite mirar si cripto cambió.
  function revisarOrden() {
    if (orden?.estado !== 'esperando') return;
    const u = nube?.ultimo, r = u?.orden;
    const respuesta = r && r.bot === orden.bot && r.accion === orden.accion && r.hora !== orden.horaAntes;
    const parar = orden.accion === 'parar';
    const cambio = !r && orden.bot === 'cripto' && u?.generado > orden.antes && u.cripto?.parado === parar;
    if (!respuesta && !cambio && Date.now() < orden.limite) return;
    clearInterval(relojOrden);
    Object.assign(orden, { estado: 'fin', ok: respuesta ? r.ok : cambio },
      { texto: respuesta ? r.mensaje : cambio ? `Hecho: el bot de cripto quedó ${parar ? 'parado' : 'reanudado'}.`
        : `No pude confirmar que la nube lo hiciera. No lo des por hecho: mira más tarde${orden.accion === 'depositar' ? ' antes de repetirlo' : ''}.` });
    toast(dicho(orden.texto));
  }

  async function llamar(url, control, cuerpo) {
    const reloj = setTimeout(() => control.abort(), cuerpo ? ESPERA_POST : ESPERA_GET);
    try {
      const res = await fetch(url, {
        // Chrome rechaza el pedido si el espacio no coincide: 127.0.0.1 es «loopback», no «local»
        targetAddressSpace: url.startsWith('http://127.') ? 'loopback' : 'local', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: control.signal,
        ...(cuerpo && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }),
      });
      if (!res.ok) mal();
      const texto = await res.text();
      return texto.length > TOPE ? mal() : texto;
    } finally {
      clearTimeout(reloj);
    }
  }

  async function mirarPermiso() {
    const nombres = conexion?.url.startsWith('http://127.') ? ['loopback-network'] : ['local-network'];
    for (const name of [...nombres, 'local-network-access']) {
      try {
        permiso = (await navigator.permissions.query({ name })).state;
        return;
      } catch { /* este navegador no conoce ese nombre */ }
    }
    permiso = null;
  }

  // Se llama directo desde el toque: así Chrome puede pedir permiso para la red local.
  function pedir() {
    if (!conexion || pedido) return;
    const control = pedido = new AbortController();
    const respuesta = llamar(conexion.url + 'bots', control);
    respuesta.then(texto => {
      if (pedido !== control) return;
      try {
        const nuevos = validarRespuesta(JSON.parse(texto));
        atrasados = nuevos.bots.some(cargando);
        conexion = { url: conexion.url, ultimo: conservar(nuevos, conexion.ultimo), momento: Date.now() };
        enLinea = true;
        guardar();
        clearTimeout(reloj);
        if (!atrasados) intentos = 0;
        else if (intentos++ < INTENTOS) reloj = setTimeout(() => { if (visible() && !document.hidden && !$('#hoja').open) pedir(); }, PRONTO);
      } catch {
        enLinea = false;
        fallo = 'No entiendo la respuesta del bot.';
      }
    }, e => {
      if (pedido !== control) return;
      enLinea = false;
      fallo = e?.message === 'respuesta rara' ? 'No entiendo la respuesta del bot.' : 'No encuentro tu PC. ¿Está encendida y en el mismo wifi?';
    }).then(async () => {
      if (pedido !== control) return;
      pedido = null;
      intento = Date.now();
      await mirarPermiso();
      refrescar();
      if (enLinea) pedirNoticias();
    });
  }

  // Aparte de los bots: si falla (o el panel es viejo y no tiene noticias) la pantalla sigue igual.
  function pedirNoticias() {
    const url = conexion?.url;
    if (!url || pidiendoNoticias === url || visible() !== 'bot' || document.hidden) return;
    if (mercado?.url === url && Date.now() < proximasNoticias) return;
    pidiendoNoticias = url;
    if (mercado?.url !== url) intentosNoticias = 0;
    clearTimeout(relojNoticias);
    llamar(url + 'noticias', new AbortController()).then(texto => validarNoticias(JSON.parse(texto))).catch(() => null).then(datos => {
      if (pidiendoNoticias !== url) return;
      pidiendoNoticias = null;
      if (conexion?.url !== url) return;
      const falta = /^Cargando/.test(datos?.error ?? '');
      // un fallo no borra los titulares que ya había
      mercado = { url, datos: datos ?? (mercado?.url === url && !/^Cargando/.test(mercado.datos?.error ?? '') ? mercado.datos : null) };
      if (!falta) intentosNoticias = 0;
      const pronto = falta && intentosNoticias++ < INTENTOS;
      proximasNoticias = Date.now() + (pronto ? PRONTO_NOTICIAS : CADA_NOTICIAS);
      if (pronto) relojNoticias = setTimeout(() => { proximasNoticias = 0; if (!$('#hoja').open) pedirNoticias(); }, PRONTO_NOTICIAS);
      refrescar();
    });
  }

  // Repinta solo si algo visible cambió, sin mover la página ni perder el foco.
  function huella() {
    const g = nube?.ultimo && nube.ultimo.generado * 1000;
    return JSON.stringify([enLinea, permiso, fallo, atrasados, oculto(), conexion && hace(conexion.momento), conexion?.ultimo, mercado,
      Boolean(nube), nube?.ultimo, g && hace(g), falloNube, orden?.bot, orden?.estado, orden?.texto],
      (k, v) => (k === 'actualizado' ? undefined : v));
  }
  function refrescar() {
    if (!visible() || $('#hoja').open || huella() === pintado) return;
    const foco = document.activeElement?.closest?.('[data-bot]')?.dataset.bot;
    const y = window.scrollY, x = $('.bot-movimientos')?.scrollLeft;
    repintar();
    pintado = huella();
    if (x) $('.bot-movimientos')?.scrollTo(x, 0);
    if (foco) $(`[data-bot="${foco}"]`)?.focus({ preventScroll: true });
    window.scrollTo(window.scrollX, y);
  }

  async function entrar() {
    entrando = true;
    if (orden?.estado === 'fin') orden = null;
    pedirNube();
    await mirarPermiso();
    if (permiso === 'prompt' || permiso === 'denied') refrescar();
    else pedir();
  }
  // El mosaico de Inicio pide una sola vez al entrar; sus repintados seguidos no repiten.
  async function alDia() {
    if (nube && Date.now() - intentoNube >= CADA_NUBE) pedirNube();
    if (!conexion || pedido || Date.now() - intento < CADA) return;
    intento = Date.now();
    await mirarPermiso();
    if (permiso === 'granted' || permiso === null) pedir();
  }
  setInterval(() => {
    if (visible() !== 'bot' || document.hidden || $('#hoja').open) return;
    if (Date.now() - intentoNube >= CADA_NUBE) pedirNube();
    // sin nombre de permiso, solo se sigue sondeando si ya se logró conectar
    if (conexion && (permiso === 'granted' || (permiso === null && enLinea))) pedir();
    else refrescar();
  }, CADA);

  // ---------- conectar ----------
  const botones = (...hijos) => h('div', { class: 'botones' }, hijos);
  const cancelar = () => h('button', { type: 'button', onclick: cerrarHoja }, 'Cancelar');

  function conectar(enlace) {
    let crudo = enlace;
    try { if (/^http%3A/i.test(crudo)) crudo = decodeURIComponent(crudo); } catch { /* se valida tal cual */ }
    const url = validarEnlace(crudo);
    if (!url) {
      abrirHoja('Ese enlace no sirve', h('p', {}, 'Copia el enlace completo desde el panel del bot en tu PC. Empieza con http:// y termina en /.'),
        botones(h('button', { type: 'button', class: 'principal', onclick: cerrarHoja }, 'Entendido')));
      return;
    }
    abrirHoja('¿Conectar con el bot de tu PC?',
      h('p', {}, conexion && conexion.url !== url ? 'Reemplazará la conexión que tienes ahora.'
        : 'Vas a ver y manejar el bot desde este celular.'),
      h('p', { class: 'suave' }, 'Acepta solo si tú abriste este enlace. Si Chrome pide permiso para la red local, toca «Permitir».'),
      botones(cancelar(), h('button', {
        type: 'button', class: 'principal',
        onclick: () => {
          soltar();
          if (conexion?.url !== url) conexion = { url, ultimo: null, momento: 0 };
          enLinea = null;
          guardar();
          pedir();
          cerrarHoja();
          mostrar('bot');
        },
      }, 'Conectar')));
  }

  const formEnlace = () => formulario(
    campo('enlace', 'Enlace del panel', { type: 'url', inputmode: 'url', maxlength: 220, placeholder: 'http://…', autocapitalize: 'off', spellcheck: 'false', 'data-bot': 'enlace' }),
    'Conectar', ({ enlace }) => (validarEnlace(enlace) ? void conectar(enlace) : 'Ese enlace no sirve. Cópialo completo desde el panel del bot.'));

  function sinConectar() {
    const paso = (dibujo, titulo, detalle) => h('li', {}, h('span', { class: 'bot-circulo' }, icono(dibujo)),
      h('span', {}, h('strong', {}, titulo), h('span', { class: 'suave' }, detalle)));
    return [
      h('header', { class: 'bot-portada sangre bien' },
        escena('dormida'),
        h('h1', {}, 'Conecta tu bot'),
        h('p', { class: 'suave' }, 'Míralo y manéjalo desde aquí, con la nube o con tu PC.')),
      h('ol', { class: 'bot-pasos' },
        paso('pc', 'Tu PC encendida', 'Si tu bot corre en ella.'),
        paso('wifi', 'Mismo wifi', 'El celular y la PC en la red de tu casa.'),
        paso('enlace', 'Abre el panel del bot', 'Toca «Conectar con Mis Finanzas».')),
      h('details', { class: 'bot-pegar' }, h('summary', { 'data-bot': 'pegar' }, 'Pegar el enlace'), formEnlace()),
      nube ? [h('p', { class: 'suave bot-nota' }, 'La nube ya está conectada: mira Cripto y Lab. Tus bots saldrán aquí cuando la nube los publique.'), estadoNube(), enlaceConexion()]
        : botones(botonNube()),
    ];
  }

  // ---------- manejo ----------
  function idNuevo() {
    return Array.from(crypto.getRandomValues(new Uint8Array(20)), n => (n % 36).toString(36)).join('');
  }

  function hojaAccion(b, accion, deNube) {
    let id = idNuevo();
    let enviando = false;
    const deposita = accion === 'depositar';
    const rotulo = { depositar: 'Depositar', parar: 'Parar el bot', reanudar: 'Reanudar el bot' }[accion];
    const aviso = h('p', { class: 'bot-envio', role: 'status' });
    const boton = h('button', { class: accion === 'parar' ? 'principal bot-parar' : 'principal' }, rotulo);
    let montos = null, entrada = null, sugeridos = [];
    if (deposita) {
      montos = campo('monto', 'Cuántos dólares (máximo 10,000)', { inputmode: 'decimal', placeholder: '100', class: 'dinero', maxlength: 9 });
      entrada = montos[1];
      sugeridos = [50, 100, 200].map(n => h('button', {
        type: 'button', 'aria-pressed': 'false',
        onclick: () => { entrada.value = String(n); marcar(); },
      }, `$${n}`));
      entrada.addEventListener('input', () => marcar());
    }
    const marcar = () => sugeridos.forEach(s => s.setAttribute('aria-pressed', String(s.textContent === `$${entrada.value}`)));
    const bloquear = si => { for (const el of [entrada, ...sugeridos]) if (el) el.disabled = si; };

    const enviar = ev => {
      ev.preventDefault();
      if (enviando) return;
      const cuerpo = { id, bot: b.id, accion };
      if (deposita) {
        const centimos = parsearMonto(entrada.value);
        if (centimos === null || centimos < 100 || centimos > 1_000_000) {
          aviso.textContent = 'Escribe un monto entre 1 y 10,000.';
          return;
        }
        cuerpo.monto = (centimos / 100).toFixed(2);
      }
      if (deNube) return void ordenar(cuerpo.monto);
      if (!conexion) return;
      soltar(); // un pedido anterior traería datos viejos
      enviando = boton.disabled = true;
      bloquear(true); // el reintento debe repetir exactamente lo mismo
      aviso.textContent = 'Enviando…';
      llamar(conexion.url + 'accion', new AbortController(), cuerpo).then(texto => {
        const r = objeto(JSON.parse(texto));
        const ok = logico(r.ok), mensaje = dicho(cadena(r.mensaje));
        enviando = boton.disabled = false;
        if (ok) {
          if (boton.isConnected && $('#hoja').open) cerrarHoja();
          toast(mensaje);
        } else {
          aviso.textContent = mensaje;
          id = idNuevo(); // respuesta definitiva: un nuevo intento es otra orden
          boton.textContent = rotulo;
          bloquear(false);
        }
        soltar();
        pedir();
      }).catch(() => {
        enviando = boton.disabled = false;
        aviso.textContent = 'Se cortó la conexión: no sé si llegó. «Reintentar» no lo repite dos veces.';
        boton.textContent = 'Reintentar';
      });
    };

    // «Recibido» no es «hecho»: se confirma leyendo datos.json. Una orden nunca se reenvía sola.
    function ordenar(monto) {
      if (!nube?.ultimo || ordenEnCurso()) {
        aviso.textContent = 'Hay otra orden en camino: espera a que termine.';
        return;
      }
      const { llave } = nube;
      const mia = orden = { bot: b.id, accion, estado: 'enviando', texto: 'Enviando…' };
      const abierta = () => boton.isConnected && $('#hoja').open;
      const fallar = texto => {
        orden = null;
        enviando = boton.disabled = false;
        bloquear(false);
        aviso.textContent = texto;
        if (!abierta()) toast(texto);
        refrescar();
      };
      const esperar = texto => {
        Object.assign(mia, { estado: 'esperando', texto, limite: Date.now() + TOPE_ORDEN });
        relojOrden = setInterval(pedirNube, CADA_ORDEN);
        if (abierta()) cerrarHoja();
        toast(texto);
        refrescar();
      };
      enviando = boton.disabled = true;
      bloquear(true);
      aviso.textContent = mia.texto;
      // se lee justo antes para no confundir la respuesta de una orden vieja con la de esta
      leerNube(llave, new AbortController()).then(datos => {
        if (orden !== mia) return;
        if (!abierta()) { orden = null; return void refrescar(); } // canceló antes de enviar
        soltarNube();
        nube = { llave, ultimo: datos, momento: Date.now() };
        guardarNube();
        Object.assign(mia, { antes: datos.generado, horaAntes: datos.orden?.hora });
        return github(llave, new AbortController(), 'actions/workflows/bots.yml/dispatches',
          { ref: 'main', inputs: { accion, bot: b.id, ...(monto && { monto }) } }).then(() => {
          if (orden === mia) esperar('Enviado. La nube tarda uno o dos minutos.');
        }, e => {
          if (orden !== mia) return;
          // sin un «no» claro, un depósito pudo haber llegado: se espera en vez de ofrecer repetirlo
          if (deposita && !/^4/.test(e?.message)) return esperar('No sé si llegó. Espero a la nube: no lo repitas todavía.');
          fallar(e?.message === '403' || e?.message === '404' ? 'La llave no tiene permiso para dar órdenes. «Actions» debe estar en «Read and write».'
            : e?.message === '422' ? 'La nube todavía no sabe hacer esa orden. No se hizo nada.'
              : FALLOS_NUBE[e?.message] ?? 'No sé si llegó: revisa tu internet e inténtalo de nuevo.');
        });
      }, e => {
        if (orden === mia) fallar(`${textoNube(e)} No envié nada.`);
      });
    }

    const explica = {
      parar: [`${b.nombre} no comprará ni venderá nada${b.modo === 'live' ? ' con tu dinero real' : ''} hasta que lo reanudes.`, 'Lo que tiene se queda. Si tiene freno de seguridad, tampoco actuará.'],
      reanudar: [`${b.nombre} volverá a revisar y operar${b.modo === 'live' ? ' con dinero real' : ''} en su próximo turno.`, b.modo === 'live' ? (deNube ? 'Si el freno de seguridad espera tu revisión, puede que esto no baste.' : 'Si el freno de seguridad espera tu revisión, tendrás que hacerlo desde tu PC.') : 'Si lo detuvo el freno de seguridad, esto lo libera.'],
      depositar: [`Se suma dinero a ${b.nombre}. Lo invertirá en sus próximas revisiones.`,
        b.modo === 'paper' ? 'Es dinero ficticio: sale de la reserva de su cuenta de práctica.' : 'Es dinero ficticio: no sale de tu bolsillo.'],
    }[accion];
    abrirHoja(`${rotulo.replace(' el bot', '')} · ${b.nombre}`,
      h('form', { novalidate: true, onsubmit: enviar },
        h('p', {}, explica[0]), h('p', { class: 'suave' }, explica[1]),
        deposita && [h('div', { class: 'bot-sugeridos', role: 'group', 'aria-label': 'Montos sugeridos' }, sugeridos), montos],
        aviso, botones(cancelar(), boton)));
  }

  const botonNube = (rotulo = 'Conectar la nube') => h('button', { type: 'button', class: 'principal', 'data-bot': 'nube', onclick: hojaLlave }, rotulo);
  const enlaceConexion = () => h('button', { type: 'button', class: 'enlace bot-conexion', 'data-bot': 'conexion', onclick: hojaConexion }, 'Conexión');

  // La llave se comprueba leyendo la nube antes de guardarla.
  function hojaLlave() {
    const control = new AbortController();
    const filas = campo('llave', 'Pega aquí la llave', { type: 'password', autocomplete: 'off', maxlength: 400, autocapitalize: 'off', spellcheck: 'false' });
    const entrada = filas[1];
    const aviso = h('p', { class: 'bot-envio', role: 'status' });
    const boton = h('button', { class: 'principal' }, 'Conectar');
    const form = h('form', {
      novalidate: true,
      onsubmit: ev => {
        ev.preventDefault();
        if (boton.disabled) return;
        const llave = validarLlave(entrada.value);
        if (!llave) {
          aviso.textContent = 'Eso no parece la llave. Empieza con github_pat_: cópiala completa.';
          return;
        }
        boton.disabled = true;
        aviso.textContent = 'Comprobando…';
        leerNube(llave, control).then(datos => {
          if (!form.isConnected || !$('#hoja').open) return; // se cerró la hoja: no se guarda
          soltarNube();
          olvidarOrden();
          nube = { llave, ultimo: datos, momento: Date.now() };
          intentoNube = Date.now();
          falloNube = '';
          guardarNube();
          entrada.value = '';
          cerrarHoja();
          toast('Nube conectada');
          repintar();
        }, e => {
          boton.disabled = false;
          aviso.textContent = `${textoNube(e)} No la guardé.`;
        });
      },
    }, filas, aviso, botones(cancelar(), boton));
    abrirHoja('Conectar la nube',
      enlaceFuera(NUEVA_LLAVE, { class: 'boton bot-abrir' }, 'Abrir GitHub'),
      h('ol', { class: 'bot-receta' }, [
        'Nombre: «Mis Finanzas».',
        'Vencimiento (Expiration): el más largo que ofrezca.',
        'Marca «Only select repositories» y elige mis-bots.',
        'En permisos: «Contents» = Read-only y «Actions» = Read and write.',
        'Toca «Generate token», copia la llave y pégala aquí.',
      ].map(t => h('li', {}, t))),
      h('p', { class: 'bot-cripto-aviso' }, 'No la mandes por ningún chat. Solo sirve para mis-bots.'),
      form);
  }

  function hojaConexion() {
    const olvidar = (titulo, texto, borrarla) => () => abrirHoja(titulo, h('p', {}, texto),
      botones(cancelar(), h('button', { type: 'button', class: 'peligro', onclick: () => { borrarla(); cerrarHoja(); repintar(); } }, 'Olvidar')));
    const bloque = (titulo, ...hijos) => h('section', { class: 'bot-modulo' }, h('h3', {}, titulo), hijos);
    abrirHoja('Conexión',
      bloque('Tu PC',
        h('p', { class: 'suave' }, conexion?.momento ? `Última respuesta de tu PC ${hace(conexion.momento)}.` : 'Tu PC todavía no ha respondido.'),
        formEnlace(),
        conexion && botones(h('button', {
          type: 'button', class: 'peligro',
          onclick: olvidar('¿Olvidar la conexión?', 'Este celular dejará de ver lo de tu PC. Lo que corre en ella sigue funcionando.', borrarPC),
        }, 'Olvidar conexión'))),
      bloque('La nube', nube ? [
        h('p', { class: 'suave' }, nube.ultimo ? `La nube revisó ${hace(nube.ultimo.generado * 1000)}.` : 'La nube todavía no ha respondido.'),
        falloNube && h('p', {}, falloNube),
        botones(h('button', { type: 'button', onclick: hojaLlave }, 'Cambiar la llave'),
          h('button', {
            type: 'button', class: 'peligro',
            onclick: olvidar('¿Olvidar la nube?', 'Este celular borrará la llave y dejará de ver la nube. Los bots siguen funcionando.', borrarNube),
          }, 'Olvidar la nube')),
      ] : [h('p', { class: 'suave' }, 'Tus bots sin depender de tu PC.'), botones(botonNube())]));
  }

  const hojaTexto = (titulo, ...parrafos) => abrirHoja(titulo, parrafos);

  // ---------- pantalla ----------
  function cifra(n, clase) {
    const texto = dinero(n), corte = oculto() ? -1 : texto.lastIndexOf('.');
    return h('p', { class: clase }, corte < 0 ? texto : [texto.slice(0, corte), h('small', {}, texto.slice(corte))]);
  }
  const variacion = (ganancia, pct) => ganancia === null ? h('p', { class: 'suave' }, 'Ganancia: aún sin registro')
    : h('p', { class: `bot-variacion ${sentido(ganancia)}` },
      h('span', { 'aria-hidden': 'true' }, flecha(ganancia)), ` ${conSigno(ganancia)}`, pct !== null && ` (${porciento(pct)})`);

  const modulo = (titulo, ...hijos) => h('section', { class: 'bot-modulo' }, h('h2', {}, titulo), hijos);
  const filaBoton = (foco, alTocar, ...hijos) => h('button', { type: 'button', class: 'bot-fila', 'data-bot': foco, onclick: alTocar }, hijos);
  const enlaceFuera = (href, atributos, ...hijos) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...atributos }, hijos);

  // Por qué no se puede pedir o no llega respuesta, con el botón para volver a intentar.
  function estadoRed() {
    if (permiso === 'denied') {
      return h('div', { class: 'bot-red' },
        h('p', {}, h('strong', {}, 'Chrome bloqueó la red local.')),
        h('p', { class: 'suave' }, 'Toca el candado junto a la dirección (o Ajustes del sitio) y permite «Red local».'));
    }
    const boton = rotulo => h('button', { type: 'button', class: 'principal', 'data-bot': 'pedir', onclick: () => { pedir(); toast('Buscando tu PC…'); } }, rotulo);
    if (enLinea === false) return h('div', { class: 'bot-red' }, h('p', {}, fallo), boton('Reintentar'));
    if (permiso === 'prompt') return h('div', { class: 'bot-red' }, h('p', { class: 'suave' }, 'Chrome te pedirá permiso para la red local.'), boton('Actualizar'));
    return null;
  }

  function estadoNube() {
    if (!nube || !falloNube) return null;
    const conLlave = /llave/.test(falloNube);
    return h('div', { class: 'bot-red' },
      h('p', {}, falloNube, nube.ultimo && ` Datos de ${hace(nube.ultimo.generado * 1000)}.`),
      botones(h('button', { type: 'button', class: conLlave ? null : 'principal', 'data-bot': 'pedir', onclick: () => { pedirNube(); toast('Buscando en la nube…'); } }, 'Reintentar'),
        conLlave && botonNube('Cambiar la llave')));
  }
  // El estado que se muestra es el de la fuente del dato.
  const estadoDeFuente = fuente => (fuente === 'nube' || (!fuente && nube) ? estadoNube() : conexion && estadoRed());
  function sinRevisar(fuente) {
    const g = fuente === 'nube' && nube.ultimo.generado * 1000;
    return g && Date.now() - g > VIEJO && h('p', { class: 'bot-cripto-aviso' }, `La nube no revisa desde ${hace(g)}.`);
  }
  const sinDatos = (deLaNube, delPanel) => [
    h('p', { class: 'suave' }, nube ? deLaNube : !conexion ? 'Para verlo, conecta la nube.'
      : !conexion.ultimo ? 'Todavía no hay datos de tu PC.' : delPanel),
    !nube && botones(botonNube()),
  ];

  // El aviso de la orden sale solo en su bot.
  function avisoOrden(id) {
    if (orden?.bot === id) return h('p', { class: orden.ok === false ? 'bot-envio bot-cripto-aviso' : 'bot-envio', role: 'status' }, dicho(orden.texto));
    return ordenEnCurso() && h('p', { class: 'suave' }, 'Hay otra orden en camino: espera a que termine.');
  }

  function manejo(b, sinRed, deNube) {
    const parado = b.estado === 'parado';
    const boton = (accion, dibujo, rotulo, clase) => h('button', {
      type: 'button', class: clase, disabled: sinRed || (deNube && ordenEnCurso()), 'data-bot': accion, onclick: () => hojaAccion(b, accion, deNube),
    }, icono(dibujo), rotulo);
    const real = b.modo === 'live';
    return h('div', { class: 'bot-manejo' },
      botones(real ? enlaceFuera(ALPACA, { class: 'boton bot-depositar', 'data-bot': 'depositar' }, icono('mas'), 'Depositar en Alpaca')
        : boton('depositar', 'mas', 'Depositar', 'principal'),
      parado ? boton('reanudar', 'seguir', 'Reanudar', '') : boton('parar', 'pausa', 'Parar')),
      deNube && avisoOrden(b.id),
      sinRed && h('p', { class: 'suave' }, 'Para manejarlo, conéctate con tu PC.'),
      real && h('p', { class: 'suave' }, 'El bot detecta tu depósito solo y lo invierte.'));
  }

  function caminoReal(bots) {
    const conPasos = bots.filter(b => b.real?.length && b.modo !== 'live');
    return conPasos.length > 0 && modulo('Camino a dinero real', conPasos.map(b => {
      const { hechos, listo } = camino(b.real);
      return [
        h('p', { class: 'suave' }, bots.length > 1 && `${b.nombre} · `, `${hechos} de ${b.real.length}`),
        h('ol', { class: 'bot-pasos' }, b.real.map(p => h('li', {},
          h('span', { class: `bot-circulo ${p.hecho ? 'hecho' : ''}` }, icono(p.hecho ? 'ok' : 'pendiente')),
          h('span', {}, dicho(p.texto), h('span', { class: 'solo-lector' }, p.hecho ? ' (hecho)' : ' (pendiente)'))))),
        listo && h('p', {}, h('strong', {}, 'Todo listo. Cuando quieras, pídele a Claude que lo active.')),
      ];
    }), h('p', { class: 'suave' }, 'Con dinero real puedes perder: en crisis pasadas esta estrategia llegó a caer más de la mitad.'));
  }

  function misCuentas() {
    const fila = (foco, url, nombre, detalle) => h('li', {}, enlaceFuera(url, { class: 'bot-fila', 'data-bot': foco },
      h('span', {}, nombre, h('span', { class: 'suave' }, detalle)), icono('flecha')));
    return modulo('Mis cuentas', h('ul', { class: 'bot-lista' },
      fila('cuenta-alpaca', ALPACA, 'Alpaca', 'Depositar, retirar y ver tu cuenta'),
      fila('cuenta-etoro', 'https://www.etoro.com/', 'eToro', 'Abrir tu cuenta'),
      navigator.userAgent.includes('Android') && fila('cuenta-yape', 'intent://yape.com.pe/#Intent;scheme=yape;package=com.bcp.innovacxion.yapeapp;end', 'Yape', 'Abrir la app')));
  }

  function posiciones(b) {
    const d = b.cuenta.datos, total = d.capital > 0 ? d.capital : 1, m = movimientosCartera(b);
    const fila = (nombre, valor, ganancia) => {
      const barra = h('span', {});
      barra.style.width = `${Math.max(0, Math.min(100, (valor / total) * 100))}%`;
      return [
        h('span', { class: 'bot-linea' }, h('span', {}, nombre), h('strong', {}, dinero(valor))),
        h('span', { class: 'bot-barra', 'aria-hidden': 'true' }, barra),
        h('span', { class: 'bot-linea suave' }, h('span', {}, `${Math.round((valor / total) * 100)} % del total`),
          ganancia !== null && h('span', { class: sentido(ganancia) }, `${flecha(ganancia)} ${conSigno(ganancia)}`))];
    };
    return modulo('En qué está',
      m && h('p', { class: 'suave' }, b.mercado_abierto ? 'Hoy: ' : 'Último día de bolsa: ',
        h('strong', { class: sentido(m.total) }, `${flecha(m.total)} ${conSigno(m.total)}`),
        `. Lo que más movió: ${dicho(m.filas[0].nombre)}.${m.faltan ? ` Faltan datos de ${m.faltan}.` : ''}`),
      h('ul', { class: 'bot-lista' },
        d.posiciones.map((p, i) => h('li', {}, h('button', {
          type: 'button', class: 'bot-posicion', 'data-bot': `posicion-${i}`, onclick: () => hojaPosicion(b, p, total),
        }, fila(dicho(p.nombre), p.valor, p.ganancia)))),
        h('li', { class: 'efectivo' }, fila('Efectivo sin invertir', d.efectivo, null))));
  }

  const dato = (titulo, texto) => [h('dt', { class: 'suave' }, titulo), h('dd', {}, texto)];

  function hojaPosicion(b, p, total) {
    const s = b.simbolos.find(x => x.nombre === p.nombre), coste = p.ganancia === null ? null : p.valor - p.ganancia;
    const noticias = (conexion && mercado?.url === conexion.url && mercado.datos?.noticias || []).filter(n => n.nombre === p.nombre).slice(0, 2);
    abrirHoja(dicho(p.nombre), h('div', { class: 'bot lab-hoja' },
      cifra(p.valor, 'bot-cifra-media'),
      variacion(p.ganancia, coste > 0 ? (p.ganancia / coste) * 100 : null),
      h('dl', {},
        coste !== null && dato('Lo que costó', dinero(coste)),
        dato('Parte de tu cartera', `${Math.round((p.valor / total) * 100)} %`),
        s && s.cambio_pct !== null && dato('Cambio del último día', `${flecha(s.cambio_pct)} ${porciento(s.cambio_pct)}`)),
      s && textoPrecio(s),
      noticias.length > 0 && [h('h3', {}, 'Noticias'), h('ul', { class: 'bot-lista' }, noticias.map((n, i) => titular(n, `posicion-${i}`)))]));
  }

  function hojaHistoria(b) {
    const { media, caida, antes, anios } = HISTORIA[b.id], indice = HISTORIA.actual;
    const grafico = barras({
      puntos: anios.map((valor, i) => ({ etiqueta: String(2006 + i), valor, texto: porciento(valor) })),
      titulo: 'Ganancia o pérdida de cada año, 2006 a 2026',
    });
    abrirHoja(b.nombre, h('div', { class: 'bot lab-hoja bot-historia' },
      h('p', { class: 'suave' }, 'Simulación con precios pasados, sin depósitos. No es dinero ganado por este bot ni promete lo que viene.'),
      grafico,
      h('dl', {},
        dato('Promedio al año', porciento(media)),
        dato('Años que ganó', `${anios.filter(x => x > 0).length} de ${anios.length}`),
        dato('Peor caída', porciento(caida)),
        dato('Peor caída entre 1986 y 2005', porciento(antes)),
        b.id === 'crecimiento' && dato('El índice S&P 500, para comparar',
          `${porciento(indice.media)} al año, peor caída ${porciento(indice.caida)}. El bot le ganó ${anios.filter((x, i) => x > indice.anios[i]).length} de ${anios.length} años.`))));
  }

  function textoPrecio(s) {
    const d = s.distancia_pct;
    return [
      d !== null && h('p', {}, `Está ${Math.abs(d).toFixed(1)} % ${d >= 0 ? 'por encima' : 'por debajo'} de su media.`),
      h('p', { class: 'suave' }, `La media es el precio promedio de los últimos 200 días de mercado${s.media200 !== null ? ` (${dinero(s.media200)})` : ''}. Por encima suele ir en subida; por debajo, en bajada.`),
      s.motivo && h('p', {}, dicho(s.motivo)),
      s.objetivo_pct !== null && h('p', { class: 'suave' }, `Parte que le toca ahora: ${s.objetivo_pct} %.`),
      s.desactualizado && h('p', { class: 'suave' }, 'Este precio está atrasado.')];
  }

  const hojaPrecio = s => hojaTexto(s.nombre, s.precio !== null && h('p', { class: 'bot-cifra-media' }, dinero(s.precio)), textoPrecio(s));

  function precios(b) {
    return modulo('Precios que vigila', h('ul', { class: 'bot-lista' }, b.simbolos.map(s => h('li', {},
      filaBoton(`precio-${s.simbolo}`, () => hojaPrecio(s),
        h('span', {}, s.nombre, h('span', { class: 'suave' }, s.distancia_pct === null ? 'Sin datos todavía'
          : s.distancia_pct >= 0 ? 'Sobre su media' : 'Bajo su media')),
        s.cambio_pct === null ? h('span', { class: 'suave' }, '—')
          : h('span', { class: `bot-cambio ${sentido(s.cambio_pct)}` }, `${flecha(s.cambio_pct)} ${porciento(s.cambio_pct)}`))))));
  }

  function actividad(b) {
    const fila = a => h('li', {}, h('span', { class: 'suave' }, a.hora), h('span', {}, dicho(a.texto)));
    return modulo('Actividad reciente',
      h('ul', { class: 'bot-tiempo' }, b.actividad.slice(0, 3).map(fila)),
      b.actividad.length > 3 && h('button', {
        type: 'button', class: 'enlace', 'data-bot': 'actividad',
        onclick: () => hojaTexto('Actividad', h('ul', { class: 'bot-tiempo' }, b.actividad.map(fila))),
      }, 'Ver todo'));
  }

  const titular = (n, i) => h('li', {}, enlaceFuera(n.enlace, { class: 'bot-fila bot-titular', 'data-bot': `noticia-${i}` },
    h('span', {}, h('span', { class: 'bot-tres' }, n.titulo),
      h('span', { class: 'suave' }, `${n.fuente} · ${hace(n.fecha * 1000)}`, n.tema !== 'otro' && h('span', { class: 'bot-tema' }, n.tema))),
    icono('flecha')));

  function hojaNoticias(noticias) {
    const filas = h('ul', { class: 'bot-lista' });
    const chips = ['Todas', ...new Set(noticias.map(n => n.nombre))].map(nombre => h('button', {
      type: 'button', onclick: () => filtrar(nombre),
    }, nombre));
    function filtrar(nombre) {
      chips.forEach(c => c.setAttribute('aria-pressed', String(c.textContent === nombre)));
      filas.replaceChildren(...noticias.filter(n => nombre === 'Todas' || n.nombre === nombre).map(titular));
    }
    filtrar('Todas');
    abrirHoja('Noticias', h('div', { class: 'bot bot-noticias' },
      h('div', { class: 'bot-filtros', role: 'group', 'aria-label': 'Filtrar por nombre' }, chips), filas));
  }

  function hoyMercado() {
    const d = conexion && mercado?.url === conexion.url && mercado.datos;
    if (!d) return null;
    const falta = /^Cargando/.test(d.error ?? '');
    if (!d.noticias.length && !d.movimientos.length && !d.error) return null;
    return h('section', { class: 'bot-modulo bot-noticias' }, h('h2', {}, 'Hoy en el mercado'),
      d.movimientos.length > 0 && h('ul', { class: 'bot-movimientos', tabindex: 0, 'aria-label': 'Movimientos de hoy' },
        d.movimientos.map(m => h('li', { class: m.fuerte ? 'fuerte' : null },
          h('span', {}, m.nombre),
          h('strong', { class: sentido(m.cambio) }, `${flecha(m.cambio)} ${porciento(m.cambio * 100)}`),
          m.fuerte && h('span', { class: 'solo-lector' }, ' (movimiento fuerte)')))),
      falta && !d.noticias.length ? h('div', { class: 'bot-esqueleto', role: 'status' },
        h('p', { class: 'suave' }, 'Cargando las noticias…'), h('span', {}), h('span', {}))
        : [!falta && d.error && h('p', { class: 'suave' }, d.error),
          h('ul', { class: 'bot-lista' }, d.noticias.slice(0, 4).map(titular)),
          d.noticias.length > 4 && h('button', { type: 'button', class: 'enlace', 'data-bot': 'noticias', onclick: () => hojaNoticias(d.noticias) }, 'Ver todos')],
      h('p', { class: 'suave bot-nota' }, 'Solo informativas: el bot no compra por noticias.'));
  }

  const MARCAS = { true: ['ok', 'hecho', 'bien'], false: ['alerta', 'falla', 'falla'], null: ['reloj', '', 'sin saber todavía'] };
  function tarjetaListo(r) {
    const abrir = () => hojaTexto(r.titulo, h('div', { class: 'bot' }, h('ul', { class: 'bot-pasos' }, r.items.map(i => {
      const [dibujo, clase, dicha] = MARCAS[i.ok];
      return h('li', {}, h('span', { class: `bot-circulo ${clase}` }, icono(dibujo)),
        h('span', {}, dicho(i.texto), h('span', { class: 'solo-lector' }, ` (${dicha})`)));
    }))));
    const dibujo = { bien: 'ok', falla: 'alerta', espera: 'reloj' }[r.tono];
    return h('div', { class: `bot-listo ${r.tono}` }, filaBoton('listo', abrir, icono(dibujo),
      h('span', {}, h('strong', {}, r.titulo), r.fallos.map(f => h('span', { class: 'bot-falta' }, dicho(f.texto)))),
      icono('flecha')));
  }

  function detalle(b) {
    const deNube = enNube(b), sinRed = !deNube && enLinea !== true;
    if (cargando(b)) {
      return h('div', { class: 'bot-esqueleto', role: 'status' }, h('p', { class: 'suave' }, `Cargando ${b.nombre}…`), h('span', {}), h('span', {}), h('span', {}));
    }
    if (b.error !== null) {
      return h('div', { class: 'bot-vacio' },
        h('h2', {}, `${b.nombre} no responde bien`), h('p', { class: 'suave' }, dicho(b.error)));
    }
    const d = b.cuenta.datos;
    const [tono, rotulo] = estadoDe(b);
    const chip = (texto, clase) => h('li', { class: `bot-chip ${clase ?? ''}` }, texto);
    const inicio = b.evolucion[0]?.[1], fin = b.evolucion.at(-1)?.[1];
    const sinCompras = d && !d.posiciones.length;
    const listo = listoParaOperar(b, deNube ? { nube: true, momento: nube.ultimo.generado * 1000, telegram: nube.ultimo.telegram } : {
      // sin permiso de red local no se piden datos: es como no tener conexión
      enLinea: permiso === 'denied' || (permiso === 'prompt' && enLinea !== true) ? false : enLinea, momento: conexion.momento,
      cargandoAlguno: atrasados, telegram: conexion.ultimo.telegram,
    });
    // lo que ya dice la tarjeta no se repite en los avisos
    const avisos = [...b.avisos, b.cuenta.error].filter(a => a && !listo?.fallos.some(f => f.texto === a));
    return [
      h('ul', { class: 'bot-chips', 'aria-label': 'Estado' },
        chip(rotulo, `punto ${tono}`),
        b.modo && chip(b.modo === 'live' ? 'DINERO REAL' : 'Dinero ficticio', b.modo === 'live' ? 'real' : ''),
        b.mercado_abierto !== null && chip(b.mercado_abierto ? 'Mercado abierto' : 'Mercado cerrado')),
      b.proxima_revision && h('p', { class: 'bot-proxima suave' }, icono('reloj'),
        h('span', {}, dicho(b.proxima_revision.replace(' (lunes a viernes)', '')))),
      listo && tarjetaListo(listo),
      manejo(b, sinRed, deNube),
      avisos.length > 0 && h('ul', { class: 'bot-avisos' }, avisos.map((a, i) => h('li', {},
        filaBoton(`aviso-${i}`, () => hojaTexto('Aviso', h('p', {}, dicho(a))), icono('alerta'), h('span', { class: 'bot-dos' }, dicho(a)))))),
      !d ? h('div', { class: 'bot-vacio' },
        h('h2', {}, 'Todavía sin datos de la cuenta'), h('p', { class: 'suave' }, 'Aparecerán cuando el bot pueda leerla.'))
        : sinCompras && b.evolucion.length < 2 ? h('div', { class: 'bot-vacio' },
          h('h2', {}, 'Todavía no ha comprado'), cifra(d.capital, 'bot-cifra-media'),
          h('p', { class: 'suave' }, dicho((d.aviso_sin_compras ?? 'Comprará en su próxima revisión.').replace(/^Aún no ha comprado\. /, '').replace(' (lunes a viernes)', ''))))
          : [modulo(b.nombre, cifra(d.capital, 'bot-cifra-media'), variacion(d.ganancia, d.ganancia === null || d.capital <= d.ganancia ? null : (d.ganancia / (d.capital - d.ganancia)) * 100),
            curva({
              puntos: b.evolucion.map(([etiqueta, valor]) => ({ etiqueta, valor, texto: dinero(valor) })),
              titulo: `Evolución de ${b.nombre}`, color: fin < inicio ? 'var(--rojo)' : 'var(--bien)',
            })), posiciones(b)],
      h('button', {
        type: 'button', class: 'bot-decision', 'data-bot': 'decision',
        onclick: () => hojaTexto('Qué decidió', h('p', {}, h('strong', {}, dicho(b.decision.titulo))),
          b.decision.lineas.length ? h('ul', { class: 'bot-lineas' }, b.decision.lineas.map(l => h('li', {}, dicho(l))))
            : h('p', { class: 'suave' }, 'Aún no hay detalle.'),
          b.perdida_maxima_usd !== null && h('p', { class: 'suave' }, `Freno de seguridad: se activa si pierde ${dinero(b.perdida_maxima_usd)} desde su mejor momento.`)),
      }, h('span', { class: 'bot-circulo' }, icono('chispa')),
      h('span', {}, h('strong', {}, 'Qué decidió'), h('span', { class: 'suave bot-dos' }, dicho(b.decision.titulo))), icono('flecha')),
      HISTORIA[b.id] && h('button', { type: 'button', class: 'bot-decision', 'data-bot': 'historia', onclick: () => hojaHistoria(b) },
        h('span', { class: 'bot-circulo' }, icono('reloj')),
        h('span', {}, h('strong', {}, 'Cómo le habría ido'), h('span', { class: 'suave bot-dos' }, 'Año por año, con precios pasados')), icono('flecha')),
      b.simbolos.length > 0 && precios(b),
      b.actividad.length > 0 && actividad(b),
    ];
  }

  function conectado() {
    const bots = misBots();
    if (!bots.length) { // solo pasa con la PC enlazada y sin haber respondido
      return [h('header', { class: 'bot-portada sangre gris' },
        escena('dormida'),
        h('h1', {}, enLinea === false || permiso === 'denied' || permiso === 'prompt' ? 'Sin datos todavía' : 'Buscando tu PC…'),
        estadoRed()), enlaceConexion()];
    }
    const actual = bots.find(b => b.id === elegido) ?? bots[0];
    const r = resumen(bots);
    const deNube = enNube(actual), hayPC = bots.some(b => !enNube(b));
    // la PC importa si tiene algún bot, o si aún no ha respondido y puede que tenga el que falta
    const usaPC = conexion && (hayPC || (bots.length < 2 && !conexion.ultimo));
    const gris = b => !enNube(b) && enLinea === false;
    const tono = !deNube && (enLinea === false || permiso === 'denied') ? 'gris' : estadoDe(actual)[0];
    const cuando = deNube
      ? `Datos de ${hace(nube.ultimo.generado * 1000)}${actual.desactualizado ? ' · precios atrasados' : ''}${hayPC && enLinea !== true ? ` · lo de tu PC, de ${hace(conexion.momento)}` : ''}`
      : enLinea !== true ? `Datos de ${hace(conexion.momento)}`
        : `Actualizado ${hace(conexion.momento)}${atrasados ? ' · actualizando…' : bots.some(b => !enNube(b) && b.desactualizado) ? ' · precios atrasados' : ''}`;
    return [
      h('header', { class: `bot-portada sangre ${tono}` },
        escena(gestoBot(tono, actual)),
        h('p', { class: 'etiqueta' }, r && r.total > 1 ? 'Capital de tus bots' : 'Capital de tu bot'),
        r ? [cifra(r.capital, 'bot-cifra'), variacion(r.ganancia, r.pct)] : h('p', { class: 'bot-cifra' }, '—'),
        r?.real > 0 && h('p', { class: 'bot-chip real' }, 'DINERO REAL'),
        r?.sin.length > 0 && h('p', { class: 'suave' }, `Sin contar: ${r.sin.join(', ')}.`),
        h('p', { class: 'bot-cuando suave' }, cuando),
        bots.some(enNube) && [sinRevisar('nube'), estadoNube()],
        usaPC && estadoRed()),
      bots.length > 1 && h('div', { class: 'bot-selector', role: 'group', 'aria-label': plural(bots.length, 'bot', 'bots') }, bots.map(b => h('button', {
        type: 'button', 'aria-pressed': String(b === actual), 'data-bot': `elegir-${b.id}`,
        onclick: () => { elegido = b.id; repintar(); pintado = huella(); $(`[data-bot="elegir-${b.id}"]`)?.focus({ preventScroll: true }); },
      }, h('span', { class: `bot-punto ${gris(b) ? 'gris' : estadoDe(b)[0]}`, 'aria-hidden': 'true' }), b.nombre))),
      h('div', { class: gris(actual) ? 'bot-detalle viejo' : 'bot-detalle' }, detalle(actual)),
      hoyMercado(),
      caminoReal(bots),
      enlaceConexion(),
    ];
  }

  function vista() {
    const clase = entrando ? 'bot entra' : 'bot';
    entrando = false;
    pintado = huella();
    return [h('div', { class: clase }, conexion || misBots().length ? conectado() : sinConectar(), tarjetas(fuentes()), misCuentas())];
  }

  function mosaico() {
    const bots = misBots();
    const r = resumen(bots);
    pintado = huella();
    alDia();
    const vacio = !conexion && !bots.length, deNube = bots.some(enNube);
    const sinPC = enLinea === false && bots.some(b => !enNube(b));
    const [tono, rotulo] = vacio ? ['gris', 'Sin conectar'] : enLinea === false && !deNube ? ['gris', 'Sin conexión']
      : !bots.length ? ['gris', 'Sin datos'] : bots.map(estadoDe).find(e => e[0] !== 'bien') ?? ESTADOS.trabajando;
    const curvaDe = bots.find(b => b.evolucion?.length > 1 && (b.modo === 'live' || !bots.some(x => x.modo === 'live')));
    const g = deNube && nube.ultimo.generado * 1000;
    return h('button', { type: 'button', class: 'bot-mosaico', 'data-bot': 'mosaico', onclick: () => mostrar('bot') },
      h('span', { class: 'bot-mosaico-nombre' }, h('span', { class: `bot-punto ${tono}`, 'aria-hidden': 'true' }), 'Tu bot'),
      vacio ? [h('strong', {}, 'Conecta tu bot'), h('span', { class: 'suave' }, 'Míralo desde aquí')]
        : [h('strong', {}, r ? dinero(r.capital) : '—'),
          r?.ganancia != null && h('span', { class: `bot-variacion ${sentido(r.ganancia)}` },
            `${flecha(r.ganancia)} ${r.pct === null ? conSigno(r.ganancia) : porciento(r.pct)}`),
          curvaDe && minicurva(curvaDe.evolucion.map(p => p[1])),
          h('span', { class: 'suave' }, sinPC ? `Datos de ${hace(conexion.momento)}` : g && Date.now() - g > VIEJO ? `Datos de ${hace(g)}` : rotulo)]);
  }

  // ---------- cripto ----------
  function plegado(clave, titulo, ...hijos) {
    const d = h('details', { open: abiertos.has(clave) }, h('summary', { 'data-bot': clave }, titulo), hijos);
    d.addEventListener('toggle', () => { if (d.open) abiertos.add(clave); else abiertos.delete(clave); });
    return d;
  }

  function datosCripto(c, fuente) {
    const deNube = fuente === 'nube';
    const sinRed = !deNube && enLinea !== true;
    const apagado = deNube ? ordenEnCurso() : sinRed;
    const nombre = { BTC: 'Bitcoin', ETH: 'Ethereum' };
    const pct = n => h('span', { class: sentido(n) }, `${flecha(n)} ${porciento(n)}`);
    return [
      cifra(c.valor, 'bot-cifra-media'),
      variacion(c.valor - c.capital, c.ganancia_pct),
      c.parado && h('p', { class: 'bot-chip punto rojo' }, 'Parado'),
      c.aviso && h('p', { class: 'bot-cripto-aviso' }, c.aviso),
      c.evolucion.length > 1 && curva({
        puntos: c.evolucion.map(([etiqueta, valor]) => ({ etiqueta, valor, texto: dinero(valor) })),
        titulo: 'Evolución del bot de cripto', color: c.evolucion.at(-1)[1] < c.evolucion[0][1] ? 'var(--rojo)' : 'var(--bien)', alto: 80,
      }),
      h('ul', { class: 'bot-lista' }, c.monedas.map(m => h('li', {},
        h('div', { class: 'bot-linea' }, h('strong', {}, m.nombre), h('strong', {}, m.dentro ? dinero(m.valor) : 'Fuera')),
        h('div', { class: 'bot-linea suave' }, h('span', {}, `Precio ${dinero(m.precio)}`), m.ganancia_pct !== null && pct(m.ganancia_pct)),
        h('p', { class: 'suave' }, m.motivo)))),
      plegado('cripto-operaciones', 'Últimas operaciones', c.operaciones.length
        ? h('ul', { class: 'bot-lista' }, c.operaciones.map(o => h('li', {},
          h('div', { class: 'bot-linea' }, h('span', {}, `${o.lado === 'compra' ? 'Compra' : 'Venta'} de ${nombre[o.moneda]}`), h('strong', {}, dinero(o.usd))),
          h('div', { class: 'bot-linea suave' }, h('span', {}, o.fecha), o.resultado_pct !== null && pct(o.resultado_pct)))))
        : h('p', { class: 'suave' }, 'Todavía no ha comprado ni vendido.')),
      c.revision && h('p', { class: 'suave bot-cuando' }, `Última revisión: ${c.revision}${sinRed ? ` · datos de ${hace(conexion.momento)}` : ''}`),
      h('div', { class: 'bot-manejo' }, botones(h('button', {
        type: 'button', disabled: apagado, 'data-bot': c.parado ? 'reanudar' : 'parar',
        onclick: () => hojaAccion({ id: 'cripto', nombre: 'Bot de cripto', modo: 'simulado' }, c.parado ? 'reanudar' : 'parar', deNube),
      }, icono(c.parado ? 'seguir' : 'pausa'), c.parado ? 'Reanudar' : 'Parar')),
        deNube && avisoOrden('cripto'),
        sinRed && h('p', { class: 'suave' }, 'Para manejarlo, conéctate con tu PC.')),
    ];
  }

  function cripto() {
    pintado = huella();
    const v = fuentes().cripto;
    return h('section', { class: 'bot bot-cripto' },
      h('h2', {}, 'Bot de cripto · dinero ficticio'),
      sinRevisar(v?.fuente),
      v ? datosCripto(v.dato, v.fuente)
        : sinDatos('La nube todavía no tiene datos del bot de cripto.', 'Tu PC todavía no tiene datos del bot de cripto.'),
      estadoDeFuente(v?.fuente),
      plegado('cripto-bueno', 'Qué tan bueno es',
        h('p', {}, 'Probado con precios de 2022 a 2026 y costes incluidos: +18 % al año de media, pero llegó a caer 42 %. En 2022 perdió 20 %. En años de gran subida (2023 y 2024) ganó menos que comprar y esperar. Con otras 15 monedas la misma regla perdió dinero desde 2022: por eso solo usa Bitcoin y Ethereum. Esa prueba usó un freno del 50 %; con el de ahora, 35 %, se habría detenido en esa caída. El pasado no garantiza nada.')));
  }

  // ---------- laboratorio ----------
  const GRUPOS = [['fondos', 'Fondos', 'Comparados con comprar SPY (las 500 grandes de EE. UU.) y no tocar.'],
    ['cripto', 'Cripto', 'Comparadas con comprar Bitcoin y no tocar.']];
  const estadoLab = e => (e.estado === 'detenida' ? `Detenida${e.detenida_el ? ` el ${e.detenida_el}` : ''}`
    : e.estado === 'activa' ? 'Activa' : 'Esperando');
  const conPct = n => h('span', { class: sentido(n) }, `${flecha(n)} ${porciento(n)}`);
  function contra(e, ref) {
    if (e.referencia) return 'Referencia: comprar y no tocar';
    if (!ref) return null;
    if (e.desde) return `Empezó el ${e.desde}, después: no se compara`;
    const puntos = Math.round((e.ganancia_pct - ref.ganancia_pct) * 10) / 10;
    return `${signo(puntos)}${Math.abs(puntos).toFixed(1)} puntos contra ${ref.nombre}`;
  }

  function hojaEstrategia(e, ref, capital) {
    abrirHoja(e.nombre, h('div', { class: 'bot lab-hoja' },
      h('p', { class: 'suave' }, `${estadoLab(e)} · Dinero ficticio`),
      cifra(e.valor, 'bot-cifra-media'),
      variacion(e.valor - capital, e.ganancia_pct),
      h('p', {}, contra(e, ref)),
      e.evolucion.length > 1 && curva({
        puntos: e.evolucion.map(([etiqueta, valor]) => ({ etiqueta, valor, texto: dinero(valor) })),
        titulo: `Evolución de ${e.nombre}`, color: e.evolucion.at(-1)[1] < e.evolucion[0][1] ? 'var(--rojo)' : 'var(--bien)',
      }),
      h('dl', {},
        dato('Regla', dicho(e.regla)),
        dato('Qué tiene', e.tiene.length ? e.tiene.map(dicho).join(', ') : 'Nada: está en efectivo.'),
        dato('Freno', e.freno_pct === null ? 'No tiene freno.' : `Si cae ${e.freno_pct} % desde su mejor momento, pasa a efectivo y se detiene.`),
        dato('Peor caída', porciento(e.caida_pct)),
        dato('Costes ya descontados', `${dinero(e.costes)} en comisiones y deslizamiento`),
        dato('Operaciones', String(e.operaciones)))));
  }

  function resumenSemana(r) {
    const textos = (titulo, filas, vacio) => [h('h3', {}, titulo), filas.length
      ? h('ul', { class: 'lab-textos' }, filas.map(t => h('li', {}, dicho(t)))) : h('p', { class: 'suave' }, vacio)];
    return [
      h('ol', { class: 'bot-lista' }, r.ranking.map((p, i) => h('li', {},
        h('div', { class: 'bot-linea' }, h('strong', {}, `${i + 1}. ${p.nombre}`), h('strong', {}, dinero(p.valor))),
        h('div', { class: 'lab-menor' }, 'Semana ', conPct(p.semana_pct), ' · total ', conPct(p.ganancia_pct)),
        h('div', { class: 'suave lab-menor' }, `Peor caída ${porciento(p.caida_pct)}`)))),
      textos('Qué se aprendió', r.aprendido, 'Nada nuevo esta semana.'),
      textos('Incidencias', r.incidencias, 'Sin incidencias.'),
    ];
  }

  function datosLab(l) {
    const grupos = GRUPOS.map(([tipo, titulo, explica]) => {
      const filas = l.estrategias.filter(e => e.tipo === tipo);
      const ref = filas.find(e => e.referencia);
      return filas.length > 0 && modulo(titulo, h('p', { class: 'suave lab-menor' }, explica),
        h('ul', { class: 'bot-lista' }, filas.map(e => h('li', {}, h('button', {
          type: 'button', class: 'bot-fila lab-fila', 'data-bot': `lab-${e.id}`, onclick: () => hojaEstrategia(e, ref, l.capital),
        },
        h('span', { class: 'bot-linea' }, h('strong', {}, e.nombre), h('strong', {}, dinero(e.valor))),
        h('span', { class: 'bot-linea lab-menor' }, h('span', { class: 'suave' }, estadoLab(e)), conPct(e.ganancia_pct)),
        h('span', { class: 'suave lab-menor' }, `Peor caída ${porciento(e.caida_pct)}`),
        h('span', { class: 'suave lab-menor' }, contra(e, ref)))))));
    });
    const [ultimo, ...antes] = l.resumenes;
    const { errores, alpaca, horas_apagada } = l.incidencias;
    return [
      (!l.estrategias.length || l.estrategias.every(e => e.estado === 'esperando'))
        && h('div', { class: 'bot-vacio' }, h('h2', {}, 'Todavía no ha empezado'), h('p', { class: 'suave' }, 'Las estrategias arrancan en la próxima revisión.')),
      grupos,
      h('section', { class: 'bot-modulo' }, h('h2', {}, 'Resumen de la semana'),
        ultimo ? [h('p', { class: 'suave' }, `Semana ${ultimo.semana}`), resumenSemana(ultimo),
          antes.map(r => plegado(`lab-semana-${r.semana.replace(/[^0-9a-z]/gi, '-')}`, `Semana ${r.semana}`, resumenSemana(r)))]
          : h('p', { class: 'suave' }, 'El primero sale al cerrar la semana.')),
      modulo('Registro', h('ul', { class: 'bot-lista' },
        [['Errores', errores], ['Desconexiones de Alpaca', alpaca], ['Horas sin revisar', horas_apagada]]
          .map(([nombre, n]) => h('li', { class: 'bot-linea' }, h('span', {}, nombre), h('strong', {}, String(n)))))),
    ];
  }

  function lab() {
    pintado = huella();
    const v = fuentes().laboratorio;
    const l = v?.dato;
    const dia = l && Math.min(l.dia, l.dias_total);
    return h('div', { class: 'bot bot-lab' },
      h('section', { class: 'bot-cripto' },
        h('h2', {}, 'Laboratorio demo'),
        h('p', { class: 'bot-chip' }, 'Dinero ficticio'),
        sinRevisar(v?.fuente),
        l ? [
          h('p', {}, h('strong', {}, `Día ${dia} de ${l.dias_total}`)),
          h('progress', { max: l.dias_total || 1, value: dia, 'aria-label': 'Avance de la prueba' }),
          h('p', { class: 'suave' }, `Primer balance: ${l.primer_balance} · Final: ${l.fin}`),
          l.terminado && h('p', {}, 'Ya pasó la fecha final. Las estrategias siguen corriendo igual.'),
          l.aviso && h('p', { class: 'bot-cripto-aviso' }, dicho(l.aviso)),
          h('p', { class: 'suave lab-menor' }, `Empezó el ${l.inicio} con ${dinero(l.capital)} ficticios por estrategia.`,
            l.revision && ` Última revisión: ${l.revision}.`, v.fuente === 'panel' && enLinea !== true && ` Datos de ${hace(conexion.momento)}.`),
        ] : sinDatos('La nube todavía no tiene el laboratorio. Aparecerá cuando empiece.',
          'Tu PC todavía no tiene el laboratorio. Aparecerá cuando actualices el panel y empiece.'),
        estadoDeFuente(v?.fuente)),
      l && datosLab(l),
      h('p', { class: 'suave bot-nota' }, 'Seis meses sirven para ver cómo se comportan y detectar fallos; no demuestran que una estrategia gane.'));
  }

  return { vista, mosaico, cargar, borrar, entrar, conectar, cripto, lab };
}
