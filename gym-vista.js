// Pantallas del gimnasio. Los cálculos viven en gym.js; aquí solo se pinta y se guarda.
import {
  RANGOS, vacioGym, validarGym, ejercicio, unRM, carga, rango, marcas, rangos, siguienteSerie, volumen,
  crearSesion, sugerir, marcaAnterior, terminar, minutos, calendario, racha, constancia, volumenSemanal, generar, costoPorEntreno,
  semanaActual, resumenSemana, momento, seriesPorMusculo, seriesSemana, logros, discos, calentamiento,
} from './gym.js';
import { anillo, barras, curva } from './graficas.js';
import { EJERCICIOS, GRUPOS, EQUIPOS, PROGRAMAS } from './ejercicios.js';
import { mapa, LADO } from './mapa.js';
import { demo, tieneDemo } from './demo.js';
import { sumarDias, diasEntre } from './finanzas.js';

const CLAVE = 'misfinanzas-gym';
const LUEGO = 'misfinanzas-gym-luego'; // "Ahora no" en los datos del perfil
const EJ_ACTUAL = 'misfinanzas-gym-ej';
const CRONO = 'misfinanzas-gym-crono';
const MUSCULOS = Object.assign({}, ...Object.values(GRUPOS).map(g => g.musculos));
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const ACENTO = '#9b7bf0';
const SECUNDARIO = '#4b3879';
const SVG = 'http://www.w3.org/2000/svg';
const META_SERIES = 10; // por músculo y semana
const GRANDES = ['cuadriceps', 'isquios', 'gluteos', 'pecho', 'dorsales']; // los mismos del logro «Semana completa»
const MEDIDOS = EJERCICIOS.filter(e => e.medido).length;
const ICONO_LOGRO = { primer: 'check', entrenos: 'check', racha: 'llama', kg: 'peso', banca: 'libre', sentadilla: 'libre', muerto: 'libre', primera: 'arriba', records: 'estrella', semana: 'reloj' };
const COLOR_DISCO = { 25: '#ff6f91', 20: '#86adf2', 15: '#f2b36b', 10: '#7fd8b4', 5: '#f6f2fb', 2.5: '#c4b0ff', 1.25: '#a79db8' };
const ALTO_DISCO = { 25: 128, 20: 118, 15: 102, 10: 88, 5: 70, 2.5: 56, 1.25: 46 };

const TRAZOS = {
  persona: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c1-4 4-6 8-6s7 2 8 6',
  peso: 'M5 4h14l2 17H3zM8 10c2-2 6-2 8 0M12 11l2-3',
  llama: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z',
  bajar: 'M6 9l6 6 6-6', mas: 'M12 5v14M5 12h14', check: 'M5 13l4 4 10-10',
  girar: 'M4 12c0-3 4-5 8-5s8 2 8 5-4 5-8 5M15 14l-3 3 3 3',
  cambiar: 'M4 8h13m-4-4 4 4-4 4M20 16H7m4-4-4 4 4 4',
  reloj: 'M12 8v5l3 2M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  guia: 'M7 5l12 7-12 7z', puntos: 'M12 5h.01M12 12h.01M12 19h.01', saltar: 'M6 6l6 6-6 6M13 6l6 6-6 6',
  cerrar: 'M6 6l12 12M18 6 6 18', arriba: 'M6 15l6-6 6 6', abajo: 'M6 9l6 6 6-6',
  libre: 'M3 10v4M6 7v10M18 7v10M21 10v4M6 12h12', preguntas: 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  crear: 'M9 4H6v16h12V4h-3M9 3h6v3H9zM12 10v6M9 13h6',
  menos: 'M5 12h14', estrella: 'M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z',
  compartir: 'M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8',
};

const num = v => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(v);
const reloj = seg => {
  const t = Math.max(0, Math.floor(seg));
  const m = Math.floor(t / 60) % 60;
  const s2 = String(t % 60).padStart(2, '0');
  return t >= 3600 ? `${Math.floor(t / 3600)}:${String(m).padStart(2, '0')}:${s2}` : `${m}:${s2}`;
};
const sinTildes = t => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const diaSemana = f => ((diasEntre('2024-01-01', f) % 7) + 7) % 7; // 0 = lunes
const posicion = r => RANGOS.findIndex(x => x.id === r.id);
const nombreRango = r => (r ? r.nombre + (r.escalon ? ' ' + 'I'.repeat(r.escalon) : '') : 'Sin rango');
const topTexto = t => `Top ${num(t < 10 ? Math.round(t * 10) / 10 : Math.round(t))} % estimado`;
const hechas = sesion => sesion.ejercicios.reduce((t, x) => t + x.series.filter(y => y.hecha).length, 0);
const totales = sesion => sesion.ejercicios.reduce((t, x) => t + x.series.length, 0);
const infoEj = id => ejercicio(id) ?? { id, nombre: id, tipo: 'reps', musculo: null, otros: [], equipo: 'ninguno', coef: 0, manos: 1, ref: null, guia: [] };
const objetivoDe = ej => (ej.tipo === 'tiempo' ? 30 : 10);
const serieTexto = (ej, y) => (ej.tipo === 'tiempo' ? `${y.kg ? num(y.kg) + ' kg · ' : ''}${y.n} s` : y.kg ? `${num(y.kg)} kg × ${y.n}` : `${y.n} reps`);
const objetivoTexto = x => `${x.series} × ${x.objetivo}${infoEj(x.ej).tipo === 'tiempo' ? ' s' : ' reps'}`;
const leerPeso = texto => {
  const n = Number(texto.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 20 && n <= 400 ? Math.round(n * 10) / 10 : null;
};

const coloresDe = lista => {
  const colores = {};
  for (const { ej } of lista) {
    const e = infoEj(ej);
    for (const m of e.otros) colores[m] ??= SECUNDARIO;
    if (e.musculo) colores[e.musculo] = ACENTO;
  }
  return colores;
};
const nombresMusculos = lista => [...new Set(lista.map(x => infoEj(x.ej).musculo).filter(Boolean))].map(m => MUSCULOS[m]).join(', ');
const ladoDe = m => LADO[m] ?? 'frente';
const miniMapa = id => mapa(coloresDe([{ ej: id }]), ladoDe(infoEj(id).musculo));

const memoria = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };
const recordar = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* no importa */ } };
const olvidar = k => { try { sessionStorage.removeItem(k); } catch { /* no importa */ } };
const borrarMemoria = () => { olvidar(EJ_ACTUAL); olvidar(CRONO); };
const pendiente = x => x.series.some(y => !y.hecha);
const conColor = (el, color) => { el.style.color = color; return el; };

function s(tipo, atributos = {}, ...hijos) {
  const n = document.createElementNS(SVG, tipo);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}
const icono = nombre => s('svg', { viewBox: '0 0 24 24', class: 'icono', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
  s('path', { d: TRAZOS[nombre] }));

// Gemas facetadas propias, sobre un lienzo de 100×104 con la gema centrada en (50, 44).
const regular = (n, rx, ry = rx) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2;
  return [50 + rx * Math.cos(a), 44 + ry * Math.sin(a)];
});
const GEMAS = {
  hierro: regular(6, 38),
  bronce: [[16, 12], [50, 5], [84, 12], [82, 50], [68, 72], [50, 84], [32, 72], [18, 50]],
  plata: [[50, 3], [69, 22], [89, 44], [69, 66], [50, 85], [31, 66], [11, 44], [31, 22]],
  oro: regular(12, 40),
  rubi: regular(6, 28, 32),
  esmeralda: [[36, 3], [64, 3], [77, 18], [77, 70], [64, 85], [36, 85], [23, 70], [23, 18]],
  diamante: [[28, 10], [72, 10], [94, 34], [72, 60], [50, 84], [28, 60], [6, 34]],
  campeon: [[27, 32], [50, 26], [73, 32], [76, 62], [50, 86], [24, 62]],
  titan: regular(6, 27, 35),
};
// Media ala; la otra es su espejo.
const ALAS = {
  rubi: 'M70 34C82 30 91 22 97 10C99 24 96 34 89 40L96 40C93 50 86 55 79 57L86 60C80 67 71 68 64 64Z',
  titan: 'M70 32C83 26 93 15 99 0C101 17 98 29 92 35L100 34C98 45 92 51 85 54L94 56C89 65 81 68 74 68L80 74C73 77 66 73 62 66Z',
};
const CORONA = 'M26 30L21 5L37 17L50 0L63 17L79 5L74 30L50 23Z';
const ESTRELLA = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 5 : 12;
  const a = (i / 10) * 2 * Math.PI - Math.PI / 2;
  return `${(50 + r * Math.cos(a)).toFixed(1)},${(45 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const puntos = lista => lista.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

let nInsignia = 0; // id único del degradado en cada instancia
function insignia(r, clase = '') {
  const svg = (...hijos) => s('svg', { viewBox: '0 0 100 104', class: 'insignia ' + clase, role: 'img', 'aria-label': nombreRango(r) }, ...hijos);
  if (!r) {
    return svg(s('polygon', { points: puntos(regular(6, 40)), fill: 'none', stroke: '#32284a', 'stroke-width': 4, 'stroke-linejoin': 'round' }),
      s('polygon', { points: ESTRELLA, fill: '#6f6488' }));
  }
  const { color, color2 } = RANGOS[posicion(r)];
  const id = 'g' + nInsignia++;
  const degradado = (nombre, a, b, desde, hasta) => s('linearGradient', { id: id + nombre, ...desde, ...hasta },
    s('stop', { offset: 0, 'stop-color': a }), s('stop', { offset: 1, 'stop-color': b }));
  const borde = GEMAS[r.id];
  const mesa = borde.map(([x, y]) => [50 + (x - 50) * .56, 44 + (y - 44) * .56]);
  // Cada faceta se aclara u oscurece según mire hacia la luz (arriba a la izquierda).
  const facetas = borde.map((a, i) => {
    const j = (i + 1) % borde.length;
    const b = borde[j];
    const x = (a[0] + b[0]) / 2 - 50, y = (a[1] + b[1]) / 2 - 44;
    const luz = (-.5 * x - .87 * y) / Math.hypot(x, y);
    return s('polygon', { points: puntos([a, b, mesa[j], mesa[i]]), fill: luz > 0 ? '#fff' : '#000', 'fill-opacity': (Math.abs(luz) * .42).toFixed(2), stroke: '#fff', 'stroke-opacity': .28, 'stroke-width': .8 });
  });
  const relleno = { fill: `url(#${id}a)`, stroke: color2, 'stroke-width': 2, 'stroke-linejoin': 'round' };
  const escalones = r.escalon ?? 0;
  return svg(
    s('defs', {}, degradado('a', color, color2, { x1: 0, y1: 0 }, { x2: .6, y2: 1 }), degradado('b', color, color2, { x1: 0, y1: 1 }, { x2: .4, y2: 0 })),
    ...(ALAS[r.id] ? ['', 'matrix(-1 0 0 1 100 0)'].map(t => s('path', { d: ALAS[r.id], transform: t, ...relleno })) : []),
    ...(r.id === 'campeon' ? [s('path', { d: CORONA, ...relleno })] : []),
    s('polygon', { points: puntos(borde), ...relleno }),
    ...facetas,
    s('polygon', { points: puntos(mesa), fill: `url(#${id}b)`, stroke: '#fff', 'stroke-opacity': .5, 'stroke-width': 1 }),
    s('path', { d: 'M37 32Q39 28 46 27', fill: 'none', stroke: '#fff', 'stroke-opacity': .7, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    s('polygon', { points: ESTRELLA, fill: '#fff', 'fill-opacity': .92 }),
    ...Array.from({ length: escalones }, (_, k) => {
      const x = 50 - (escalones - 1) * 7 + k * 14;
      return s('polygon', { points: `${x},92 ${x + 5},97 ${x},102 ${x - 5},97`, fill: color });
    }));
}

// Medalla de un logro: dorada si se consiguió; si no, apagada con su aro de avance.
function medalla(l, clase = '') {
  const aro = (extra) => s('circle', { cx: 50, cy: 50, r: 44, fill: 'none', 'stroke-width': 7, ...extra });
  return s('svg', { viewBox: '0 0 100 100', class: 'medalla ' + (l.hecho ? 'ganada ' : '') + clase, 'aria-hidden': 'true' },
    s('circle', { cx: 50, cy: 50, r: 40, fill: l.hecho ? '#4b3879' : '#1d1628' }),
    aro({ stroke: l.hecho ? '#ffd666' : '#32284a' }),
    !l.hecho && l.avance > 0 ? aro({ stroke: '#9b7bf0', 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': `${l.avance * 100} 100`, transform: 'rotate(-90 50 50)' }) : '',
    l.hecho ? s('circle', { cx: 50, cy: 50, r: 34, fill: 'none', stroke: '#c4b0ff', 'stroke-width': 1.5 }) : '',
    s('path', {
      d: TRAZOS[ICONO_LOGRO[l.id.split('-')[0]]], transform: 'translate(26 26) scale(2)', fill: 'none', stroke: l.hecho ? '#ffd666' : '#8d83a3',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }));
}

// Un lado de la barra con sus discos, del más grande (junto al tope) al más chico.
function dibujoBarra(lado) {
  const ancho = Math.max(300, 96 + lado.length * 28 + 30);
  const texto = (x, y, t) => {
    const el = s('text', { x, y, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 800, fill: '#120b1e' });
    el.textContent = t;
    return el;
  };
  return s('svg', { viewBox: `0 0 ${ancho} 140`, class: 'dibujo-barra', role: 'img', 'aria-label': lado.length ? `Un lado de la barra: discos de ${lado.map(num).join(', ')} kg` : 'Barra sin discos' },
    s('rect', { x: 0, y: 66, width: 78, height: 8, rx: 2, fill: '#6f6488' }),
    s('rect', { x: 78, y: 56, width: 12, height: 28, rx: 4, fill: '#a79db8' }),
    s('rect', { x: 90, y: 63, width: ancho - 98, height: 14, rx: 4, fill: '#6f6488' }),
    ...lado.flatMap((d, i) => [
      s('rect', { x: 94 + i * 28, y: 70 - ALTO_DISCO[d] / 2, width: 25, height: ALTO_DISCO[d], rx: 6, fill: COLOR_DISCO[d] }),
      texto(106.5 + i * 28, 74, num(d)),
    ]));
}

// Los ejercicios clasificados para el rango global, como hexágonos.
function hexagonos(hechos, r) {
  return s('svg', { viewBox: '0 0 218 22', class: 'hexagonos', role: 'img', 'aria-label': `Ejercicios clasificados: ${hechos} de 10` },
    ...Array.from({ length: 10 }, (_, i) => s('polygon', {
      points: regular(6, 9).map(([x, y]) => `${(x - 39 + i * 22).toFixed(1)},${(y - 33).toFixed(1)}`).join(' '),
      fill: i < hechos && r ? r.color : 'none', stroke: i < hechos && r ? r.color : '#32284a', 'stroke-width': 1.5, 'stroke-linejoin': 'round',
    })));
}
const conRango = (el, r) => {
  const x = r && RANGOS[posicion(r)];
  if (x) {
    el.style.setProperty('--rango', x.color);
    el.style.setProperty('--rango2', x.color2);
  }
  return el;
};

export function crearGimnasio({
  h, $, abrirHoja, cerrarHoja, toast, avisar, formulario, campo, selector, soles, fechaHoy, verFecha,
  plural, nuevoId, finanzas, anotarGasto, descargar, mostrar, repintar, chica,
}) {
  let gym = vacioGym();
  let danado = null; // texto guardado que no se pudo leer; mientras exista no se escribe nada
  let pantalla = 'entrenar';
  let enEntreno = false;
  let resultado = null;
  let pestanaBiblio = 'rutinas';
  let ladoRangos = 'frente';
  let ultimaPantalla = ''; // la entrada escalonada solo al cambiar de pantalla, no en cada repintado
  let recien = null; // serie recién marcada, para animarla una vez
  const abiertos = new Set(); // secciones plegadas que el usuario abrió
  const filtro = { texto: '', musculo: '', equipo: '' };

  // ---------- guardado ----------
  function cargar() {
    danado = null;
    let crudo = null;
    try {
      crudo = localStorage.getItem(CLAVE);
      gym = crudo === null ? vacioGym() : validarGym(JSON.parse(crudo));
    } catch {
      gym = vacioGym();
      danado = crudo;
    }
    if (!gym.activa) enEntreno = false;
  }

  // Aplica el cambio sobre una copia y solo lo acepta si se pudo guardar.
  function cambiar(fn, { pintar = true } = {}) {
    if (danado !== null) return false;
    const nuevo = structuredClone(gym);
    fn(nuevo);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevo));
    } catch {
      const mensaje = 'No se pudo guardar. Libera espacio en tu celular e inténtalo otra vez.';
      avisar(mensaje);
      toast(mensaje);
      return false;
    }
    gym = nuevo;
    if (pintar) redibujar();
    return true;
  }

  // Repinta sin perder el foco del botón que se tocó.
  function redibujar() {
    const foco = document.activeElement?.dataset?.foco;
    repintar();
    if (foco) document.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  // ---------- piezas ----------
  const conPerfil = () => Boolean(gym.perfil.sexo && gym.perfil.peso);
  const marcaDe = id => rango(marcas(gym).get(id)?.top);
  const plantilla = id => ({ ej: id, series: 3, objetivo: objetivoDe(infoEj(id)), descanso: gym.perfil.descanso });
  // En casa y sin peso corporal el volumen puede ser 0: entonces se cuentan las series.
  const volumenTexto = (kg, series) => (kg > 0 ? `${num(Math.round(kg))} kg` : plural(series, 'serie', 'series'));
  const botonIcono = (nombre, etiqueta, alTocar, atributos = {}) =>
    h('button', { type: 'button', class: 'redondo', 'aria-label': etiqueta, onclick: alTocar, ...atributos }, icono(nombre));
  const boton = (texto, alTocar, atributos = {}) => h('button', { type: 'button', onclick: alTocar, ...atributos }, texto);
  // Fila de lista: ícono, título y subtítulo. El nombre accesible sigue siendo solo el título.
  const filaAccion = (nombre, titulo, detalle, alTocar) => boton([icono(nombre), h('span', {}, titulo, h('small', {}, detalle))], alTocar,
    { class: 'accion', 'aria-label': titulo, 'aria-description': detalle });
  const foto = (nombre, clase) => h('img', { class: clase, src: `fotos/${nombre}.webp`, alt: '' });
  // Casa: dos fotos alternas. El resto: el grupo con más ejercicios principales del día.
  const grupoDe = ejercicios => {
    const cuenta = g => ejercicios.filter(x => infoEj(x.ej).musculo in GRUPOS[g].musculos).length;
    return Object.keys(GRUPOS).reduce((a, g) => (cuenta(g) > cuenta(a) ? g : a));
  };
  const fotoDe = (programa, indice) => (programa.equipo === 'casa' ? (indice % 2 ? 'casa2' : 'casa1') : grupoDe(programa.rutinas[indice].ejercicios));
  // Foto a sangre por detrás de la cabecera, en el entreno en curso y el resultado.
  const fondoEntreno = grupo => h('div', { class: 'escena-foto', 'aria-hidden': 'true' }, foto(grupo, 'escena-img'));
  const cabecera = (titulo, derecha, antes) => h('header', { class: 'cabecera' }, antes, h('h1', {}, titulo), derecha);
  const segmentos = (hechos, total, etiqueta) => h('div', { class: 'segmentos', role: 'img', 'aria-label': `${etiqueta}: ${hechos} de ${total}` },
    Array.from({ length: total }, (_, i) => h('span', { class: i < hechos ? 'lleno' : null })));
  const dosLados = (lista, clase) => h('div', { class: 'dos-lados ' + clase, role: 'img', 'aria-label': 'Músculos: ' + (nombresMusculos(lista) || 'ninguno') },
    mapa(coloresDe(lista), 'frente'), mapa(coloresDe(lista), 'espalda'));
  const filaEjercicio = (id, detalle) => [h('span', { class: 'mini' }, miniMapa(id)), h('span', {}, infoEj(id).nombre, h('small', {}, detalle))];
  const chipRacha = () => {
    const n = racha(gym, fechaHoy());
    return h('span', { class: 'racha' + (n ? ' viva' : ''), role: 'img', 'aria-label': `Racha: ${plural(n, 'semana', 'semanas')}` }, icono('llama'), String(n));
  };

  // Sección plegada que recuerda si estaba abierta al repintar.
  const plegado = (clave, titulo, ...contenido) => h('details', {
    class: 'tarjeta plegado', 'data-plegado': clave, open: abiertos.has(clave),
    ontoggle: ev => { abiertos[ev.target.open ? 'add' : 'delete'](clave); },
  }, h('summary', {}, icono(clave === 'peso' ? 'peso' : clave === 'musculos' ? 'libre' : 'persona'), h('span', {}, titulo), icono('bajar')), ...contenido);
  const cifrasFila = lista => h('dl', { class: 'marcador' },
    lista.map(([valor, rotulo]) => h('div', {}, h('dt', {}, rotulo), h('dd', { class: String(valor).length > 5 ? 'larga' : null }, String(valor)))));
  const vacio = (gesto, texto) => h('div', { class: 'vacio-chica' }, chica(gesto, 'chiquita'), h('p', {}, texto));
  // Barras de series por músculo frente a la meta semanal; el número siempre va escrito.
  const barrasMusculos = lista => h('ul', { class: 'musculos-semana' }, lista.map(([m, n]) => h('li', { class: n >= META_SERIES ? 'cumplido' : null },
    h('span', {}, MUSCULOS[m]), h('strong', {}, n >= META_SERIES && icono('check'), `${num(n)} / ${META_SERIES}`),
    h('progress', { max: META_SERIES, value: Math.min(n, META_SERIES), 'aria-label': `${MUSCULOS[m]}: ${num(n)} de ${META_SERIES} series` }))));
  // Mensaje junto a la chica, según lo que de verdad pasó.
  function frase(hoy, cal) {
    const n = racha(gym, hoy);
    const sig = cal?.siguiente;
    const rutina = sig && cal.programa.rutinas[sig.rutina].nombre;
    const vuelve = cal?.semanas.flat().find(d => d.fecha > hoy && d.estado === 'pendiente');
    return {
      hecho: ['feliz', 'Hoy ya cumpliste.', n > 1 ? `${n} semanas seguidas. ¡Qué nivel!` : 'Ahora toca descansar y comer bien.'],
      toca: ['feliz', 'Hoy toca entrenar.', `Te espero en «${rutina}».`],
      descanso: ['normal', 'Hoy descansas.', vuelve ? `Vuelves el ${DIAS[diaSemana(vuelve.fecha)].toLowerCase()} ${verFecha(vuelve.fecha)}` : 'Recupera fuerzas.'],
      completa: ['feliz', '¡Semana completa!', 'Descansa o haz un entreno libre.'],
      terminado: ['feliz', '¡Plan terminado!', '¿Vamos por el siguiente?'],
      racha: ['feliz', `Racha de ${plural(n, 'semana', 'semanas')}.`, 'No la cortes: elige tu programa.'],
      vuelta: ['normal', 'Qué bueno verte.', 'Retomemos: elige un programa.'],
      nuevo: ['feliz', 'Hola, soy tu guía.', 'Elige un programa y empezamos.'],
    }[momento(gym, hoy)];
  }
  function portadaPrograma(p, clase = '') {
    const tuyo = gym.plan?.programa === p.id;
    return boton([
      foto(p.foto, 'fondo'),
      tuyo && h('span', { class: 'dia-chip' }, '✓ Tu plan'),
      h('strong', {}, p.nombre),
      h('small', {}, `${EQUIPO_PROGRAMA[p.equipo]} · ${p.dias.length} días/semana`),
    ], () => hojaPrograma(p.id), { class: 'portada-prog ' + clase });
  }

  // Una sola serie. Cada marca se puede tocar o enfocar para leer su valor.
  function grafica(puntos, tipo, titulo) {
    if (!puntos.length) return h('p', { class: 'suave' }, 'Todavía no hay datos.');
    const ancho = 320, alto = 120;
    const max = Math.max(...puntos.map(p => p.valor));
    const min = tipo === 'barras' ? 0 : Math.min(...puntos.map(p => p.valor));
    const hueco = ancho / puntos.length;
    const x = i => hueco * i + hueco / 2;
    const y = v => alto - 8 - (max === min ? .5 : (v - min) / (max - min)) * (alto - 28);
    const ultimo = puntos.at(-1);
    const lectura = h('p', { class: 'lectura', 'aria-live': 'polite' }, `${ultimo.etiqueta}: ${ultimo.texto}`);
    const grosor = Math.min(24, hueco - 6);
    const dibujo = puntos.map((p, i) => (tipo === 'barras'
      ? s('rect', { x: x(i) - grosor / 2, y: p.valor ? y(p.valor) : alto - 9, width: grosor, height: p.valor ? Math.max(2, alto - 8 - y(p.valor)) : 1, rx: p.valor ? 4 : 0, fill: ACENTO })
      : s('circle', { cx: x(i), cy: y(p.valor), r: 4, fill: ACENTO, stroke: '#17111f', 'stroke-width': 2 })));
    const zonas = puntos.map((p, i) => {
      const z = s('rect', { x: x(i) - hueco / 2, y: 0, width: hueco, height: alto, fill: 'transparent', tabindex: 0, class: 'zona', role: 'img', 'aria-label': `${p.etiqueta}: ${p.texto}` });
      for (const ev of ['click', 'focus', 'pointerenter']) z.addEventListener(ev, () => { lectura.textContent = `${p.etiqueta}: ${p.texto}`; });
      return z;
    });
    return h('figure', { class: 'grafica' },
      h('figcaption', {}, titulo),
      s('svg', { viewBox: `0 0 ${ancho} ${alto}`, role: 'group', 'aria-label': titulo },
        s('line', { x1: 0, x2: ancho, y1: alto - 8, y2: alto - 8, stroke: '#2a2138' }),
        ...(tipo === 'linea' ? [s('polyline', { points: puntos.map((p, i) => `${x(i)},${y(p.valor)}`).join(' '), fill: 'none', stroke: ACENTO, 'stroke-width': 2 })] : []),
        ...dibujo, ...zonas),
      h('div', { class: 'eje' }, h('span', {}, puntos[0].etiqueta), h('span', {}, puntos.length > 1 ? ultimo.etiqueta : '')),
      lectura);
  }

  // ---------- sonido, vibración y pantalla encendida ----------
  let audio = null;
  function despertarAudio() { // solo desde un toque
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* sin sonido */ }
  }
  const vibrar = patron => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(patron); };
  function pitido() {
    if (audio?.state !== 'running') return;
    try {
      for (const t of [0, .25, .5]) {
        const osc = audio.createOscillator();
        const vol = audio.createGain();
        osc.frequency.value = t === .5 ? 1175 : 880;
        vol.gain.setValueAtTime(.25, audio.currentTime + t);
        vol.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .2);
        osc.connect(vol).connect(audio.destination);
        osc.start(audio.currentTime + t);
        osc.stop(audio.currentTime + t + .2);
      }
    } catch { /* sin sonido */ }
  }
  let centinela = null;
  let pidiendo = false;
  async function velar() {
    if (!enEntreno) {
      centinela?.release().catch(() => {});
      centinela = null;
      return;
    }
    if (centinela || pidiendo || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    pidiendo = true;
    try {
      centinela = await navigator.wakeLock.request('screen');
      centinela.addEventListener('release', () => { centinela = null; });
    } catch { /* el celular no lo permitió */ }
    pidiendo = false;
    if (!enEntreno) velar();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) velar(); });

  // ---------- reloj: solo cambia textos, nunca repinta ----------
  function tic() {
    const a = gym.activa;
    if (!a) return;
    const ahora = Date.now();
    for (const el of document.querySelectorAll('[data-reloj="total"]')) el.textContent = reloj((ahora - a.inicio) / 1000);
    const c = memoria(CRONO);
    if (c) for (const el of document.querySelectorAll('[data-reloj="serie"]')) el.textContent = reloj((ahora - c.inicio) / 1000);
    if (!a.descanso) return;
    const falta = Math.ceil((a.descanso.hasta - ahora) / 1000);
    if (falta > 0) {
      for (const el of document.querySelectorAll('[data-reloj="descanso"]')) el.textContent = reloj(falta);
      for (const el of document.querySelectorAll('[data-reloj="barra"]')) el.style.strokeDashoffset = 100 - Math.min(1, falta / el.dataset.total) * 100;
      return;
    }
    // Si terminó hace rato (app cerrada), se quita sin sonar.
    if (falta > -5) { vibrar([200, 100, 200]); pitido(); }
    cambiar(e => { e.activa.descanso = null; }, { pintar: false });
    document.querySelector('.descanso')?.remove();
    document.body.classList.remove('descansando');
  }
  setInterval(tic, 500);

  // ---------- navegación ----------
  function entrar() {
    pantalla = 'entrenar';
    resultado = null;
    mostrar('gym');
  }
  function abrirEntreno() {
    if (!gym.activa) return;
    enEntreno = true;
    resultado = null;
    // La entrada en el historial hace que "atrás" minimice en vez de salir.
    if (history.state?.hoja) history.replaceState({ entreno: true }, '');
    else if (!history.state?.entreno) history.pushState({ entreno: true }, '');
    mostrar('gym');
  }
  function minimizar() {
    enEntreno = false;
    if (history.state?.entreno) history.back();
    redibujar();
    scrollTo(0, 0);
  }
  addEventListener('popstate', () => {
    if ($('#hoja').open) return;
    if (history.state?.entreno) {
      if (!gym.activa) history.back(); // entrada que quedó de un entreno ya terminado
    } else if (enEntreno) {
      enEntreno = false;
      redibujar();
    }
  });
  function irA(destino) {
    pantalla = destino;
    resultado = null;
    mostrar('gym');
  }
  for (const b of document.querySelectorAll('[data-gym]')) {
    b.addEventListener('click', () => irA(b.dataset.gym));
  }
  $('#banda-gym').addEventListener('click', abrirEntreno);

  const temas = [...document.querySelectorAll('meta[name="theme-color"]')].map(m => [m, m.content]);
  // Todo lo que no es el contenido: tema, barra, banda del entreno minimizado y pantalla encendida.
  function marco(activo) {
    if (!activo) { enEntreno = false; ultimaPantalla = ''; }
    const cuerpo = document.body.classList;
    cuerpo.toggle('gym', activo);
    cuerpo.toggle('en-entreno', enEntreno);
    cuerpo.toggle('descansando', enEntreno && Boolean(gym.activa?.descanso));
    for (const [m, original] of temas) m.content = activo ? '#0e0a15' : original;
    $('#barra-gym').hidden = !activo || enEntreno || Boolean(resultado) || danado !== null;
    const banda = $('#banda-gym');
    banda.hidden = !activo || enEntreno || !gym.activa || Boolean(resultado);
    cuerpo.toggle('con-banda', !banda.hidden);
    if (!banda.hidden) {
      banda.replaceChildren(h('span', {}, gym.activa.nombre, h('small', {}, 'Entreno en curso · toca para volver')),
        h('strong', { 'data-reloj': 'total' }, reloj((Date.now() - gym.activa.inicio) / 1000)));
    }
    for (const b of document.querySelectorAll('[data-gym]')) {
      if (b.dataset.gym === pantalla) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    velar();
  }

  // ---------- empezar ----------
  function empezar({ nombre, origen = null, ejercicios }) {
    despertarAudio();
    if (gym.activa) {
      cerrarHoja();
      toast('Ya tienes un entreno en curso. Termínalo o descártalo primero.');
      abrirEntreno();
      return;
    }
    const sesion = crearSesion(gym, { nombre, origen, ejercicios }, Date.now(), fechaHoy());
    borrarMemoria();
    if (!cambiar(e => { e.activa = sesion; }, { pintar: false })) return;
    cerrarHoja();
    $('#toast').replaceChildren(); // que un aviso anterior no tape las series
    abrirEntreno();
    if (!ejercicios.length) elegirEjercicio('Añadir ejercicio', agregarAlEntreno);
  }

  // ---------- selector de ejercicios ----------
  function listaEjercicios(alElegir) {
    const lista = h('ul', { class: 'lista' });
    const pintar = () => {
      const q = sinTildes(filtro.texto.trim());
      const encontrados = EJERCICIOS.filter(e => (!q || sinTildes(e.nombre).includes(q))
        && (!filtro.musculo || e.musculo === filtro.musculo || e.otros.includes(filtro.musculo))
        && (!filtro.equipo || e.equipo === filtro.equipo));
      lista.replaceChildren(...(encontrados.length
        ? encontrados.map(e => h('li', {}, boton(filaEjercicio(e.id, `${MUSCULOS[e.musculo]} · ${EQUIPOS[e.equipo]}`), () => alElegir(e.id), { class: 'item' })))
        : [h('li', {}, h('p', { class: 'suave' }, 'No hay ejercicios con esos filtros.'))]));
    };
    const desplegable = (clave, etiqueta, opciones) => h('select', {
      'aria-label': etiqueta, value: filtro[clave], onchange: ev => { filtro[clave] = ev.target.value; pintar(); },
    }, h('option', { value: '' }, etiqueta), Object.entries(opciones).map(([v, t]) => h('option', { value: v }, t)));
    pintar();
    return [
      h('input', { type: 'search', 'aria-label': 'Buscar ejercicio', placeholder: 'Buscar ejercicio', autocomplete: 'off', value: filtro.texto, oninput: ev => { filtro.texto = ev.target.value; pintar(); } }),
      h('div', { class: 'dos' }, desplegable('musculo', 'Todos los músculos', MUSCULOS), desplegable('equipo', 'Todo el equipo', EQUIPOS)),
      lista,
    ];
  }
  function elegirEjercicio(titulo, alElegir, parecidoA) {
    Object.assign(filtro, { texto: '', musculo: parecidoA ? infoEj(parecidoA).musculo ?? '' : '', equipo: '' });
    abrirHoja(titulo, listaEjercicios(alElegir));
  }

  // ---------- entrenar ----------
  function ponerPeso(e, fecha, kg) {
    const previo = e.pesos.find(x => x.fecha === fecha);
    if (previo) previo.kg = kg;
    else e.pesos.push({ id: nuevoId(), fecha, kg });
    e.pesos.sort((a, b) => a.fecha.localeCompare(b.fecha));
    e.perfil.peso = e.pesos.at(-1).kg;
  }

  function formPerfil(textoBoton, completo) {
    const p = gym.perfil;
    return formulario([
      selector('sexo', 'Sexo', { '': 'Elegir…', h: 'Hombre', m: 'Mujer' }, p.sexo ?? ''),
      campo('peso', 'Peso corporal (kg)', { inputmode: 'decimal', value: p.peso ? String(p.peso) : '', placeholder: 'Ej.: 70' }),
      completo && campo('descanso', 'Descanso entre series (segundos)', { inputmode: 'numeric', value: String(p.descanso) }),
    ], textoBoton, v => {
      const peso = v.peso.trim() ? leerPeso(v.peso) : null;
      if (v.peso.trim() && peso === null) return 'Escribe tu peso en kg, entre 20 y 400.';
      const descanso = completo ? Number(v.descanso) : p.descanso;
      if (!Number.isInteger(descanso) || descanso < 0 || descanso > 900) return 'El descanso va de 0 a 900 segundos.';
      if (!completo && (!v.sexo || !peso)) return 'Elige el sexo y escribe tu peso, o toca «Ahora no».';
      const ok = cambiar(e => {
        Object.assign(e.perfil, { sexo: v.sexo || null, peso, descanso });
        if (peso && peso !== p.peso) ponerPeso(e, fechaHoy(), peso);
      });
      if (ok) toast('Guardado');
    });
  }
  const luego = () => { try { return localStorage.getItem(LUEGO); } catch { return null; } };

  // La portada del día: foto a sangre con la cabecera encima.
  const portadaDia = (imagen, clase, ...contenido) => h('section', { class: 'tarjeta proxima sangre ' + clase },
    foto(imagen, 'fondo'), cabecera('Entreno', chipRacha()), contenido);

  function tarjetaEntreno(programa, indice, rotulo) {
    const r = programa.rutinas[indice];
    const datos = { nombre: r.nombre, origen: { programa: programa.id, rutina: indice }, ejercicios: r.ejercicios };
    const series = r.ejercicios.reduce((t, x) => t + x.series, 0);
    const musculos = nombresMusculos(r.ejercicios).split(', ').filter(Boolean);
    return portadaDia(fotoDe(programa, indice), '',
      h('p', { class: 'dia-chip' }, rotulo),
      h('h2', {}, r.nombre),
      h('ul', { class: 'chips', 'aria-label': 'Resumen' },
        [`${minutos(r.ejercicios)} min`, plural(series, 'serie', 'series'), ...musculos.slice(0, 3), musculos.length > 3 && `+${musculos.length - 3}`]
          .filter(Boolean).map(t => h('li', {}, t))),
      boton('Empezar', () => empezar(datos), { class: 'principal' }),
      boton('Ver ejercicios', () => hojaDetalle(datos), { class: 'velado' }));
  }

  function tiraSemana(hoy) {
    const NOMBRES = { hecho: 'hecho', previsto: 'previsto', descanso: 'descanso' };
    return h('ol', { class: 'semana', 'aria-label': 'Tu semana' }, semanaActual(gym, hoy).map((d, i) => h('li', {
      class: `es-${d.estado}` + (d.hoy ? ' es-hoy' : ''), role: 'listitem', 'aria-current': d.hoy ? 'date' : null,
      'aria-label': `${DIAS[i]}${d.hoy ? ' (hoy)' : ''}: ${NOMBRES[d.estado]}`,
    }, h('span', { 'aria-hidden': 'true' }, DIAS[i][0]), h('i', { 'aria-hidden': 'true' }, d.estado === 'hecho' ? icono('check') : String(Number(d.fecha.slice(8)))))));
  }

  function cifrasSemana(hoy) {
    const r = resumenSemana(gym, hoy);
    return cifrasFila([
      [r.entrenos, 'Entrenos'],
      r.volumen > 0 ? [num(Math.round(r.volumen)), 'Kg movidos'] : [r.series, 'Series'],
      [racha(gym, hoy), 'Racha (sem.)'],
    ]);
  }

  const atajos = () => h('div', { class: 'acciones atajos' },
    filaAccion('libre', 'Entreno libre', 'Elige sobre la marcha', () => empezar({ nombre: 'Entreno libre', ejercicios: [] })),
    filaAccion('preguntas', 'Crear con preguntas', 'Según tu tiempo y equipo', () => generador()));

  function datosRangos() {
    if (conPerfil() || luego()) return null;
    return plegado('datos-inicio', 'Tus datos para los rangos',
      h('p', { class: 'suave' }, 'Con tu sexo y peso corporal calculo tus rangos de fuerza; puedes entrenar sin ellos.'),
      formPerfil('Guardar', false),
      boton('Ahora no', () => { try { localStorage.setItem(LUEGO, '1'); } catch { /* volverá a salir */ } redibujar(); }, { class: 'enlace volver' }));
  }

  function vistaEntrenar() {
    const hoy = fechaHoy();
    const cal = calendario(gym, hoy);
    const [gesto, titulo, detalle] = frase(hoy, cal);
    const saludo = h('div', { class: 'saludo' }, chica(gesto, 'guia'), h('p', { class: 'globo' }, h('strong', {}, titulo), detalle));
    if (!cal) {
      return [
        portadaDia('gimnasio', 'corta', saludo),
        h('section', { class: 'bloque' },
          h('div', { class: 'fila titulo-bloque' }, h('h2', {}, 'Elige un programa'), boton('Ver programas', hojaPlanes, { class: 'enlace' })),
          h('div', { class: 'carril' }, PROGRAMAS.map(p => portadaPrograma(p)))),
        gym.sesiones.length > 0 && cifrasSemana(hoy),
        atajos(),
        datosRangos(),
      ];
    }
    const { programa, siguiente: sig } = cal;
    return [
      sig
        ? tarjetaEntreno(programa, sig.rutina, `${sig.fecha === hoy ? 'Hoy' : sig.fecha < hoy ? 'Pendiente del ' + DIAS[diaSemana(sig.fecha)].toLowerCase() : DIAS[diaSemana(sig.fecha)]} · ${verFecha(sig.fecha)}`)
        : portadaDia('gimnasio', 'corta cierre', h('h2', {}, cal.terminado ? 'Plan terminado' : 'Semana completa'),
          h('p', {}, cal.terminado ? 'Buen trabajo. Elige el siguiente.' : 'Buen trabajo. Descansa o haz un entreno libre.'),
          cal.terminado && boton('Ver programas', hojaPlanes, { class: 'principal' })),
      saludo,
      tiraSemana(hoy),
      h('section', { class: 'tarjeta avance' },
        anillo({ parte: cal.hechos / cal.total, tam: 104, grosor: 10, color: 'var(--verde)', titulo: `Entrenos del plan: ${cal.hechos} de ${cal.total}` },
          h('strong', {}, String(cal.hechos)), h('small', {}, `de ${cal.total}`)),
        h('div', {}, h('p', { class: 'etiqueta' }, 'Tu plan'), h('h2', {}, programa.nombre),
          h('p', { class: 'suave' }, `Semana ${cal.semana} de ${programa.semanas} · ${plural(programa.dias.length, 'entreno', 'entrenos')}/semana`)),
        h('div', { class: 'enlaces' }, boton('Programación', hojaProgramacion, { class: 'enlace' }), boton('Más planes', hojaPlanes, { class: 'enlace' }))),
      cifrasSemana(hoy),
      atajos(),
      datosRangos(),
    ];
  }

  function hojaDetalle(datos) {
    const lista = datos.ejercicios;
    abrirHoja(datos.nombre,
      h('p', { class: 'suave' }, `${minutos(lista)} min · ${plural(lista.length, 'ejercicio', 'ejercicios')}`),
      dosLados(lista, 'medio-mapa'),
      h('p', {}, nombresMusculos(lista)),
      h('ul', { class: 'lista' }, lista.map((x, i) => {
        const e = infoEj(x.ej);
        return h('li', { class: 'item' },
          boton(filaEjercicio(x.ej, `${objetivoTexto(x)} · ${MUSCULOS[e.musculo] ?? ''}`), () => hojaEjercicio(x.ej, 'guia', () => hojaDetalle(datos)), { class: 'item' }),
          botonIcono('cambiar', `Reemplazar ${e.nombre}`, () => elegirEjercicio('Reemplazar ejercicio', id => {
            const nuevo = infoEj(id);
            hojaDetalle({ ...datos, ejercicios: lista.map((y, j) => (j === i ? { ...y, ej: id, objetivo: nuevo.tipo === e.tipo ? y.objetivo : objetivoDe(nuevo) } : y)) });
          }, x.ej)));
      })),
      boton('Empezar', () => empezar(datos), { class: 'principal pegada' }));
  }

  function hojaProgramacion() {
    const cal = calendario(gym, fechaHoy());
    if (!cal) return;
    const ESTADOS = { hecho: '✓ hecho', perdido: '✕ perdido', hoy: '● hoy', pendiente: '○ pendiente' };
    abrirHoja('Programación',
      h('p', { class: 'suave' }, 'Si entrenas en un día libre, cuenta por uno de esa semana.'),
      cal.semanas.flatMap((semana, i) => [h('h3', {}, `Semana ${i + 1}`), h('ul', { class: 'lista' }, semana.map(d => h('li', { class: 'fila dia ' + d.estado },
        h('span', {}, `${DIAS[diaSemana(d.fecha)].slice(0, 3)} ${verFecha(d.fecha)}`),
        h('span', { class: 'crece' }, cal.programa.rutinas[d.rutina].nombre),
        h('span', { class: 'estado' }, ESTADOS[d.estado]))))]));
  }

  // ---------- entreno en curso ----------
  function actual() {
    const lista = gym.activa.ejercicios;
    const i = memoria(EJ_ACTUAL);
    if (Number.isInteger(i) && i >= 0 && i < lista.length) return i;
    return Math.max(0, lista.findIndex(pendiente));
  }
  function verEjercicio(i) {
    recordar(EJ_ACTUAL, i);
    olvidar(CRONO);
    redibujar();
  }
  const seriesNuevas = (id, cuantas) => {
    const { kg, n } = sugerir(gym, id, objetivoDe(infoEj(id)));
    return Array.from({ length: cuantas }, () => ({ kg, n, hecha: false }));
  };

  function agregarAlEntreno(id) {
    const series = seriesNuevas(id, 3);
    const objetivo = objetivoDe(infoEj(id));
    if (cambiar(e => { e.activa.ejercicios.push({ ej: id, objetivo, descanso: e.perfil.descanso, series }); }, { pintar: false })) {
      recordar(EJ_ACTUAL, gym.activa.ejercicios.length - 1);
    }
    cerrarHoja();
    redibujar();
  }
  function reemplazarEnEntreno(i, id) {
    const x = gym.activa.ejercicios[i];
    const series = seriesNuevas(id, x.series.length);
    cambiar(e => { e.activa.ejercicios[i] = { ej: id, objetivo: objetivoDe(infoEj(id)), descanso: x.descanso, series }; }, { pintar: false });
    olvidar(CRONO);
    cerrarHoja();
    redibujar();
  }

  function marcar(i, j, fila) {
    despertarAudio();
    const x = gym.activa.ejercicios[i];
    if (x.series[j].hecha) {
      cambiar(e => { e.activa.ejercicios[i].series[j].hecha = false; e.activa.descanso = null; });
      return;
    }
    const e = infoEj(x.ej);
    const campoKg = fila.querySelector('[data-campo="kg"]');
    const campoN = fila.querySelector('[data-campo="n"]');
    const crono = memoria(CRONO);
    if (crono && crono.i === i && crono.j === j) {
      campoN.value = String(Math.max(1, Math.round((Date.now() - crono.inicio) / 1000)));
      olvidar(CRONO);
    }
    const kg = campoKg.value.trim() ? Number(campoKg.value.trim().replace(',', '.')) : 0;
    const n = Number(campoN.value.trim());
    const tope = e.tipo === 'tiempo' ? 3600 : 1000;
    const mal = !(Number.isFinite(kg) && kg >= 0 && kg <= 1000) ? [campoKg, 'El peso va de 0 a 1000 kg.']
      : !(Number.isInteger(n) && n >= 1 && n <= tope) ? [campoN, e.tipo === 'tiempo' ? 'Escribe los segundos (1 a 3600).' : 'Escribe las repeticiones (1 a 1000).']
        : null;
    if (mal) {
      mal[0].setAttribute('aria-invalid', 'true');
      mal[0].focus();
      toast(mal[1]);
      return;
    }
    recordar(EJ_ACTUAL, i);
    const total = x.descanso;
    const ok = cambiar(g => {
      Object.assign(g.activa.ejercicios[i].series[j], { kg, n, hecha: true });
      // El primer peso escrito pasa a las series siguientes que siguen en 0.
      for (const y of g.activa.ejercicios[i].series.slice(j + 1)) if (!y.hecha && !y.kg) y.kg = kg;
      g.activa.descanso = total ? { hasta: Date.now() + total * 1000, total } : null;
    }, { pintar: false });
    if (!ok) return;
    recien = { i, j };
    vibrar(40);
    const lista = gym.activa.ejercicios;
    if (!pendiente(lista[i])) {
      const despues = lista.findIndex((y, k) => k > i && pendiente(y));
      const sig = despues >= 0 ? despues : lista.findIndex(pendiente);
      if (sig >= 0) recordar(EJ_ACTUAL, sig);
    }
    redibujar();
  }

  function filaSerie(i, j) {
    const x = gym.activa.ejercicios[i];
    const serie = x.series[j];
    const e = infoEj(x.ej);
    const primera = x.series.findIndex(y => !y.hecha) === j;
    const entrada = (clave, etiqueta, modo) => h('input', {
      'data-campo': clave, 'data-foco': `${clave}-${j}`, inputmode: modo, autocomplete: 'off', maxlength: 7,
      'aria-label': `${etiqueta}, serie ${j + 1}`, value: serie[clave] ? String(serie[clave]) : clave === 'kg' ? '0' : '',
      onfocus: ev => ev.target.select(),
      oninput: ev => {
        ev.target.removeAttribute('aria-invalid');
        const t = ev.target.value.trim().replace(',', '.');
        const v = Number(t);
        const vale = clave === 'kg' ? /^\d*\.?\d*$/.test(t) && t !== '.' && v <= 1000 : /^\d*$/.test(t) && v <= (e.tipo === 'tiempo' ? 3600 : 1000);
        if (vale) cambiar(g => { g.activa.ejercicios[i].series[j][clave] = v; }, { pintar: false });
      },
    });
    const crono = memoria(CRONO);
    const corriendo = crono && crono.i === i && crono.j === j;
    const alternarCrono = () => {
      despertarAudio();
      if (!corriendo) {
        recordar(CRONO, { i, j, inicio: Date.now() });
        redibujar();
        return;
      }
      const seg = Math.min(3600, Math.max(1, Math.round((Date.now() - crono.inicio) / 1000)));
      olvidar(CRONO);
      cambiar(g => { g.activa.ejercicios[i].series[j].n = seg; });
    };
    // − / + escriben en la misma caja y guardan sin repintar.
    const ajustar = (clave, signo, salto) => {
      const caja = fila.querySelector(`[data-campo="${clave}"]`);
      const tope = clave === 'n' && e.tipo === 'tiempo' ? 3600 : 1000;
      const previo = Number(caja.value.trim().replace(',', '.')) || 0;
      const v = Math.min(tope, Math.max(0, Math.round((previo + signo * salto) * 100) / 100));
      if (!cambiar(g => { g.activa.ejercicios[i].series[j][clave] = v; }, { pintar: false })) return;
      caja.value = v ? String(v) : clave === 'kg' ? '0' : '';
      caja.removeAttribute('aria-invalid');
    };
    const pasos = (clave, salto, unidad, nombre) => h('div', { class: 'paso' },
      botonIcono('menos', `Bajar ${nombre}, serie ${j + 1}`, () => ajustar(clave, -1, salto), { 'data-foco': `${clave}-menos-${j}` }),
      h('span', { 'aria-hidden': 'true' }, `${num(salto)} ${unidad}`),
      botonIcono('mas', `Subir ${nombre}, serie ${j + 1}`, () => ajustar(clave, 1, salto), { 'data-foco': `${clave}-mas-${j}` }));
    const nueva = recien?.i === i && recien.j === j ? ' recien' : '';
    const fila = h('div', { class: 'serie' + (serie.hecha ? ' hecha' + nueva : primera ? ' siguiente' : ''), role: 'group', 'aria-label': `Serie ${j + 1}` },
      h('span', { class: 'numero' }, String(j + 1)),
      entrada('kg', 'Kilos', 'decimal'),
      h('div', { class: 'reps' }, entrada('n', e.tipo === 'tiempo' ? 'Segundos' : 'Repeticiones', 'numeric'),
        e.tipo === 'tiempo' && !serie.hecha && h('button', {
          type: 'button', class: 'crono', 'data-foco': `crono-${j}`,
          'aria-label': `${corriendo ? 'Parar cronómetro' : 'Cronómetro'}, serie ${j + 1}`, onclick: alternarCrono,
        }, corriendo ? h('span', { 'data-reloj': 'serie' }, reloj((Date.now() - crono.inicio) / 1000)) : icono('reloj'))),
      h('button', {
        type: 'button', class: 'check', 'data-foco': `check-${j}`, 'aria-pressed': String(serie.hecha),
        'aria-label': `Serie ${j + 1} hecha`, onclick: () => marcar(i, j, fila),
      }, icono('check')),
      primera && !serie.hecha && h('div', { class: 'pasos-serie' },
        pasos('kg', e.equipo === 'mancuernas' ? 1 : 2.5, 'kg', 'kilos'),
        e.tipo === 'tiempo' ? pasos('n', 5, 's', 'segundos') : pasos('n', 1, 'rep', 'repeticiones')));
    return fila;
  }

  // Por qué se propone ese peso, mirando solo el historial (la sesión en curso no está ahí).
  function porQue(x) {
    if (x.objetivo == null) return null;
    const e = infoEj(x.ej);
    const { motivo } = sugerir(gym, x.ej, x.objetivo);
    const sinPeso = e.equipo === 'ninguno' || e.equipo === 'barraFija';
    const textos = e.tipo === 'tiempo' ? {
      primera: 'Primera vez: para antes de perder la postura',
      sube: 'La última vez cumpliste todo: hoy aguantas 5 s más',
      doble: 'Te sobró tiempo: hoy sumas 10 s',
      repite: 'Repite el tiempo hasta completar todas',
      baja: 'Tres veces sin completar: baja un 10 % y vuelve a subir',
    } : {
      primera: sinPeso ? 'Primera vez: quédate con 2 repeticiones de reserva' : 'Primera vez: elige un peso que te deje 2 repeticiones de reserva',
      sube: sinPeso ? 'La última vez cumpliste todo: hoy haces una repetición más' : 'La última vez cumpliste todo: hoy subes',
      doble: sinPeso ? 'Te sobraron repeticiones: hoy sumas dos' : 'Te sobraron repeticiones: subes el doble',
      repite: sinPeso ? 'Repite hasta completar todas las series' : 'Repite el peso hasta completar todas',
      baja: 'Tres veces sin completar: baja un 10 % y vuelve a subir',
    };
    return h('p', { class: 'por-que' }, textos[motivo]);
  }

  function hojaBarra(i) {
    const x = gym.activa.ejercicios[i];
    const e = infoEj(x.ej);
    const kg = (x.series.find(y => !y.hecha) ?? x.series.at(-1)).kg;
    const d = discos(kg);
    const previas = calentamiento(kg, e);
    abrirHoja('Discos y calentamiento',
      h('p', { class: 'cifra-grande' }, `${num(kg)} kg`),
      dibujoBarra(d.lado),
      h('p', { class: 'cada-lado' }, d.bajoBarra ? 'Es menos que la barra sola (20 kg).' : d.lado.length ? `Cada lado: ${d.lado.map(num).join(' + ')}` : d.sobra ? 'Sin discos' : 'Solo la barra, sin discos.'),
      d.sobra > 0 && h('p', { class: 'aviso' }, `Sobran ${num(d.sobra)} kg que no se pueden armar con discos.`),
      h('p', { class: 'suave' }, 'Contando una barra de 20 kg y el peso de tu serie en curso.'),
      h('h3', {}, 'Calentamiento'),
      previas.length ? h('ol', { class: 'pasos' }, previas.map(c => h('li', {}, `${num(c.kg)} kg × ${c.n}`)))
        : h('p', { class: 'suave' }, 'Con menos de 40 kg no hace falta una subida aparte.'));
  }

  function barraDescanso() {
    const d = gym.activa.descanso;
    if (!d || d.hasta <= Date.now()) return null;
    const falta = Math.ceil((d.hasta - Date.now()) / 1000);
    const ajustar = seg => cambiar(e => {
      const x = e.activa.descanso;
      if (!x) return;
      x.hasta = Math.max(Date.now(), x.hasta + seg * 1000);
      x.total = Math.max(x.total + seg, Math.ceil((x.hasta - Date.now()) / 1000), 1);
    });
    const vuelta = clase => s('circle', { class: clase, cx: 60, cy: 60, r: 52, fill: 'none', 'stroke-width': 10, 'stroke-linecap': 'round', pathLength: 100 });
    const arco = vuelta('anillo-parte');
    arco.setAttribute('data-reloj', 'barra');
    arco.setAttribute('data-total', d.total);
    arco.setAttribute('stroke-dasharray', 100);
    arco.style.strokeDashoffset = 100 - Math.min(1, falta / d.total) * 100;
    return h('section', { class: 'descanso', 'aria-label': 'Descanso' },
      h('div', { class: 'descanso-anillo' },
        s('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, vuelta('anillo-fondo'), arco),
        h('div', {}, h('strong', { 'data-reloj': 'descanso', role: 'timer' }, reloj(falta)), h('small', {}, 'Descanso'))),
      boton('−15s', () => ajustar(-15), { class: 'redondo', 'data-foco': 'menos', 'aria-label': 'Quitar 15 segundos' }),
      boton('+15s', () => ajustar(15), { class: 'redondo', 'data-foco': 'mas15', 'aria-label': 'Sumar 15 segundos' }),
      botonIcono('saltar', 'Saltar descanso', () => cambiar(e => { e.activa.descanso = null; }), { class: 'redondo claro' }));
  }

  function hojaDescanso(i) {
    const opciones = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
    abrirHoja('Descanso de este ejercicio', h('div', { class: 'rejilla' }, opciones.map(seg => boton(seg ? reloj(seg) : 'Sin descanso',
      () => { cambiar(e => { e.activa.ejercicios[i].descanso = seg; }); cerrarHoja(); },
      { 'aria-pressed': String(gym.activa.ejercicios[i].descanso === seg) }))));
  }

  function menuEjercicio(i) {
    const lista = gym.activa.ejercicios;
    const mover = d => {
      cambiar(e => { const l = e.activa.ejercicios; [l[i], l[i + d]] = [l[i + d], l[i]]; }, { pintar: false });
      recordar(EJ_ACTUAL, i + d);
      olvidar(CRONO);
      cerrarHoja();
      redibujar();
    };
    abrirHoja(infoEj(lista[i].ej).nombre, h('div', { class: 'apiladas' },
      boton('Historial', () => hojaEjercicio(lista[i].ej, 'historial')),
      boton('Mover antes', () => mover(-1), { disabled: i === 0 }),
      boton('Mover después', () => mover(1), { disabled: i === lista.length - 1 }),
      boton('Quitar del entreno', () => {
        if (!confirm('¿Quitar este ejercicio del entreno?')) return;
        cambiar(e => { e.activa.ejercicios.splice(i, 1); }, { pintar: false });
        borrarMemoria();
        cerrarHoja();
        redibujar();
      }, { class: 'peligro' })));
  }

  function vistaEntreno() {
    const a = gym.activa;
    const lista = a.ejercicios;
    const i = actual();
    const x = lista[i];
    const agregar = () => elegirEjercicio('Añadir ejercicio', agregarAlEntreno);
    const arriba = h('header', { class: 'entreno-cabecera' },
      botonIcono('bajar', 'Minimizar entreno', minimizar),
      h('strong', { class: 'cronometro', 'data-reloj': 'total', role: 'timer' }, reloj((Date.now() - a.inicio) / 1000)),
      boton('Terminar', hojaTerminar));
    if (!x) {
      return [arriba, h('section', { class: 'tarjeta' }, h('h2', {}, 'Entreno vacío'), vacio('normal', 'Añade tu primer ejercicio y arrancamos.'),
        boton('Añadir ejercicio', agregar, { class: 'principal' }))];
    }
    const e = infoEj(x.ej);
    const r = marcaDe(x.ej);
    const listas = hechas(a), todas = totales(a);
    const avance = h('div', { class: 'progreso-entreno' },
      h('p', {}, h('strong', {}, `Ejercicio ${i + 1} de ${lista.length}`), h('span', {}, `${listas} de ${plural(todas, 'serie', 'series')}`)),
      h('progress', { max: Math.max(1, todas), value: listas, 'aria-label': 'Series hechas del entreno' }));
    const carrusel = h('nav', { class: 'carrusel', 'aria-label': 'Ejercicios del entreno' },
      lista.map((y, k) => {
        const completo = y.series.length > 0 && !pendiente(y);
        return h('button', {
          type: 'button', class: 'burbuja' + (completo ? ' completo' : ''), 'data-foco': `ej-${k}`, 'aria-current': k === i ? 'true' : null,
          'aria-label': `${infoEj(y.ej).nombre}${completo ? ', completado' : ''}`, onclick: () => verEjercicio(k),
        }, miniMapa(y.ej), completo && h('span', { class: 'sello' }, icono('check')));
      }),
      botonIcono('mas', 'Añadir ejercicio', agregar, { class: 'burbuja' }));
    requestAnimationFrame(() => {
      const el = carrusel.children[i];
      if (el) carrusel.scrollLeft = el.offsetLeft - carrusel.offsetLeft - (carrusel.clientWidth - el.offsetWidth) / 2;
    });
    const grupo = Object.keys(GRUPOS).find(g => e.musculo in GRUPOS[g].musculos);
    const meta = x.series.find(y => !y.hecha) ?? x.series.at(-1);
    const antes = marcaAnterior(gym, x.ej);
    return [
      grupo && fondoEntreno(grupo),
      arriba, avance, carrusel,
      h('section', { class: 'escena' },
        h('div', { class: 'escena-datos' },
          h('h1', {}, e.nombre),
          porQue(x),
          meta && h('p', { class: 'objetivo' }, 'Objetivo: ', h('strong', {}, objetivoTexto({ ej: x.ej, series: x.series.length, objetivo: meta.n }))),
          antes && h('p', { class: 'anterior' }, 'La última vez: ', h('span', {}, serieTexto(e, antes))),
          h('div', { class: 'escena-botones' },
            boton([insignia(r, 'chica'), h('span', {}, nombreRango(r))], () => hojaEjercicio(x.ej, 'rango'), { class: 'chip' }),
            botonIcono('puntos', 'Más opciones del ejercicio', () => menuEjercicio(i)))),
        h('div', { class: 'figura' }, mapa(coloresDe([x]), ladoDe(e.musculo), { etiqueta: `Músculo principal: ${MUSCULOS[e.musculo] ?? 'sin dato'}` }))),
      h('div', { class: 'pildoras' },
        e.equipo === 'barra' && boton([icono('libre'), 'Discos'], () => hojaBarra(i), { class: 'discos' }),
        boton([icono('guia'), 'Guía'], () => hojaEjercicio(x.ej, 'guia')),
        boton([icono('cambiar'), 'Reemplazar'], () => elegirEjercicio('Reemplazar ejercicio', id => reemplazarEnEntreno(i, id), x.ej)),
        boton([icono('reloj'), `Descanso ${reloj(x.descanso)}`], () => hojaDescanso(i))),
      h('div', { class: 'serie titulos', 'aria-hidden': 'true' },
        h('span', {}, 'Serie'), h('span', {}, e.manos === 2 ? 'KG c/u' : e.coef > 0 ? '+KG' : 'KG'), h('span', {}, e.tipo === 'tiempo' ? 'Segundos' : 'Repes'), h('span', {}, '✓')),
      h('div', { class: 'series' }, x.series.map((_, j) => filaSerie(i, j))),
      h('div', { class: 'series-botones' },
        boton([icono('mas'), 'Añadir serie'], () => cambiar(g => {
          const l = g.activa.ejercicios[i].series;
          const { kg, n } = l.at(-1) ?? sugerir(gym, x.ej, objetivoDe(e));
          l.push({ kg, n, hecha: false });
        }), { class: 'anadir', 'data-foco': 'mas-serie', disabled: x.series.length >= 20 }),
        boton('Quitar serie', () => { olvidar(CRONO); cambiar(g => { g.activa.ejercicios[i].series.pop(); }); },
          { class: 'quitar', 'data-foco': 'menos-serie', disabled: x.series.length <= 1 })),
      barraDescanso(),
    ];
  }

  function descartar() {
    if (!confirm('¿Descartar este entreno? Se pierde lo que marcaste.')) return;
    if (!cambiar(e => { e.activa = null; }, { pintar: false })) return;
    borrarMemoria();
    cerrarHoja();
    enEntreno = false;
    redibujar();
  }

  function hojaTerminar() {
    const a = gym.activa;
    const series = hechas(a);
    const sinMarcar = totales(a) - series;
    const kg = volumen(a);
    abrirHoja('Terminar entreno', formulario([
      campo('nombre', 'Nombre', { value: a.nombre, maxlength: 80 }),
      h('p', {}, plural(series, 'serie', 'series') + (kg > 0 ? ` · ${num(Math.round(kg))} kg de volumen` : '')),
      sinMarcar > 0 && h('p', { class: 'aviso' }, `Quedan ${plural(sinMarcar, 'serie', 'series')} sin marcar: no se guardarán.`),
    ], 'Guardar', v => {
      const antes = structuredClone(gym);
      antes.activa.nombre = v.nombre.trim() || a.nombre;
      let hecho;
      try {
        hecho = terminar(antes, Date.now());
      } catch (error) {
        return `${error.message}, o descarta el entreno.`;
      }
      if (!cambiar(g => Object.assign(g, hecho.estado), { pintar: false })) return 'No se pudo guardar.';
      borrarMemoria();
      resultado = hecho.resumen;
      enEntreno = false;
      cerrarHoja();
      redibujar();
      scrollTo(0, 0);
    }), h('div', { class: 'botones' }, boton('Descartar entreno', descartar, { class: 'peligro' })));
  }

  function vistaResultado() {
    const r = resultado;
    const textoRecord = x => {
      const unidad = x.tipo === 'tiempo' ? 's' : 'kg';
      const que = { rm: '1RM', tiempo: 'Tiempo', peso: 'Peso' }[x.tipo];
      return `${que} ${num(x.valor)} ${unidad}` + (x.antes != null ? ` (antes ${num(x.antes)})` : '');
    };
    const kg = Math.round(r.volumen);
    const hoy = fechaHoy();
    const antes = new Set(logros({ ...gym, sesiones: gym.sesiones.filter(x => x.id !== r.sesion.id) }, hoy).filter(l => l.hecho).map(l => l.id));
    const nuevas = logros(gym, hoy).filter(l => l.hecho && !antes.has(l.id));
    return [fondoEntreno(grupoDe(r.sesion.ejercicios)), h('div', { class: 'resultado' },
      chica('feliz', 'media'),
      h('header', {}, h('p', { class: 'etiqueta' }, 'Entreno guardado'), h('h1', {}, r.sesion.nombre)),
      nuevas.length > 0 && h('section', { class: 'medallas-nuevas' }, h('h2', {}, nuevas.length === 1 ? '¡Medalla nueva!' : '¡Medallas nuevas!'),
        h('ul', {}, nuevas.map(l => h('li', {}, medalla(l), h('span', {}, l.nombre))))),
      h('p', { class: 'gigante' }, h('strong', {}, kg > 0 ? num(kg) : String(r.series)),
        h('span', {}, kg > 0 ? 'kg movidos' : r.series === 1 ? 'serie completada' : 'series completadas')),
      r.subidas.map(u => conRango(h('section', { class: 'logro' },
        h('p', { class: 'pildora' }, u.antes ? 'Subiste de rango' : 'Rango conseguido'),
        h('p', { class: 'rango-nombre' }, nombreRango(u.ahora)),
        h('p', { class: 'logro-ejercicio' }, infoEj(u.ej).nombre),
        h('div', { class: 'aro' }, insignia(u.ahora, 'enorme'))), u.ahora)),
      r.records.length > 0 && h('section', { class: 'records' }, h('h2', {}, r.records.length === 1 ? 'Récord nuevo' : 'Récords nuevos'),
        h('ul', {}, r.records.map(x => {
          const suRango = marcaDe(x.ej);
          return conRango(h('li', { class: 'record' }, insignia(suRango),
            h('span', {}, infoEj(x.ej).nombre, h('strong', {}, textoRecord(x)))), suRango);
        }))),
      cifrasFila([
        kg > 0 ? [r.series, 'Series'] : [r.sesion.ejercicios.length, 'Ejercicios'],
        [r.minutos, 'Minutos'],
        [racha(gym, fechaHoy()), 'Racha (sem.)'],
      ]),
      boton([icono('compartir'), 'Compartir'], () => compartir(r, nuevas, textoRecord), { class: 'ancho compartir' }),
      boton('Continuar', () => {
        resultado = null;
        if (history.state?.entreno) history.back();
        redibujar();
        scrollTo(0, 0);
      }, { class: 'principal ancho' }))];
  }

  // Imagen vertical del entreno: sin dinero ni peso corporal.
  async function imagenResultado(r, nuevas, textoRecord) {
    const lienzo = h('canvas', { width: 1080, height: 1350 });
    const c = lienzo.getContext('2d');
    const cara = new Image();
    cara.src = 'chica/feliz.svg';
    await Promise.all([cara.decode().catch(() => {}), ...[600, 900].map(p => document.fonts.load(`${p} 40px Figtree`).catch(() => {}))]);
    const fondo = c.createLinearGradient(0, 0, 0, 1350);
    for (const [p, color] of [[0, '#2a1d4a'], [.45, '#17111f'], [1, '#0e0a15']]) fondo.addColorStop(p, color);
    c.fillStyle = fondo;
    c.fillRect(0, 0, 1080, 1350);
    c.textAlign = 'center';
    const escribir = (texto, y, px, color = '#f6f2fb', peso = 700, x = 540, ancho = 960) => {
      c.font = `${peso} ${px}px Figtree, system-ui, sans-serif`;
      c.fillStyle = color;
      let t = String(texto);
      if (c.measureText(t).width > ancho) {
        while (t.length > 1 && c.measureText(t + '…').width > ancho) t = t.slice(0, -1);
        t += '…';
      }
      c.fillText(t, x, y);
    };
    if (cara.naturalWidth) {
      c.save();
      c.beginPath();
      c.arc(540, 200, 130, 0, 2 * Math.PI);
      c.clip();
      c.drawImage(cara, 410, 70, 260, 260);
      c.restore();
    }
    escribir(`ENTRENO · ${verFecha(r.sesion.fecha)}`.toUpperCase(), 395, 32, '#a79db8');
    escribir(r.sesion.nombre.toUpperCase(), 470, 62, '#f6f2fb', 900);
    const kg = Math.round(r.volumen);
    escribir(kg > 0 ? num(kg) : r.series, 660, 190, '#c4b0ff', 900);
    escribir(kg > 0 ? 'KG MOVIDOS' : r.series === 1 ? 'SERIE COMPLETADA' : 'SERIES COMPLETADAS', 720, 34, '#a79db8');
    const cifras = [[r.minutos, 'MINUTOS'], [r.series, 'SERIES'], [r.records.length, r.records.length === 1 ? 'RÉCORD' : 'RÉCORDS']];
    cifras.forEach(([valor, rotulo], k) => {
      const x = 210 + k * 330;
      c.fillStyle = '#1d1628';
      c.beginPath();
      c.roundRect(x - 150, 770, 300, 170, 36);
      c.fill();
      escribir(valor, 862, 80, '#f6f2fb', 900, x, 270);
      escribir(rotulo, 910, 28, '#a79db8', 700, x, 270);
    });
    // En los ejercicios con peso corporal el 1RM lo delataría: solo se nombra el récord.
    const lineas = [
      ...nuevas.map(l => [`Medalla: ${l.nombre}`, '#ffd666']),
      ...r.records.map(x => [infoEj(x.ej).nombre + (x.tipo === 'rm' && infoEj(x.ej).coef > 0 ? ': récord' : `: ${textoRecord({ ...x, antes: null })}`), '#f6f2fb']),
    ];
    const caben = lineas.length > 5 ? 4 : lineas.length;
    lineas.slice(0, caben).forEach(([texto, color], k) => escribir(texto, 1020 + k * 55, 36, color));
    if (lineas.length > caben) escribir(`y ${lineas.length - caben} más`, 1020 + caben * 55, 32, '#a79db8');
    escribir('Mis Finanzas', 1315, 28, '#8d83a3');
    return new Promise((listo, fallo) => lienzo.toBlob(b => (b ? listo(b) : fallo(new Error('sin imagen'))), 'image/png'));
  }

  async function compartir(r, nuevas, textoRecord) {
    let blob;
    try {
      blob = await imagenResultado(r, nuevas, textoRecord);
    } catch {
      toast('No se pudo crear la imagen.');
      return;
    }
    const nombre = `entreno-${r.sesion.fecha}.png`;
    const archivo = new File([blob], nombre, { type: 'image/png' });
    if (navigator.canShare?.({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo] });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return; // la persona canceló
      }
    }
    // `descargar` de la app fuerza el tipo JSON, así que la imagen va con su propio enlace.
    const url = URL.createObjectURL(blob);
    h('a', { href: url, download: nombre }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Imagen guardada en Descargas');
  }

  // ---------- rangos ----------
  const escalera = actualR => h('ul', { class: 'lista' }, [...RANGOS].reverse().map(x => h('li', { class: 'fila' + (x.id === actualR?.id ? ' actual' : '') },
    insignia(x, 'chica'), h('span', { class: 'crece' }, x.nombre + (x.id === actualR?.id ? ' (tu rango)' : '')), h('span', { class: 'suave' }, `top ${num(x.top)} %`))));

  const hojaComo = () => abrirHoja('Cómo se calcula',
    h('p', {}, 'De cada serie se estima tu máximo para una repetición (1RM) y se compara con una referencia según tu sexo y peso corporal.'),
    h('p', {}, `${MEDIDOS} ejercicios se comparan con las marcas de Strength Level (gente que registra sus levantamientos, más fuerte que la población general) y el resto es estimación ajustada a esa escala. Por eso dice «Top … % estimado».`),
    h('p', {}, 'Un músculo promedia sus 3 mejores ejercicios, un grupo sus músculos y el rango global sus grupos. Con menos de 10 ejercicios clasificados, el global es «predicho».'),
    h('h3', {}, 'Escalera'),
    escalera(null));

  // Los 9 rangos en fila: alcanzados en color, el actual marcado y centrado.
  function escaleraHorizontal(r) {
    const tuyo = r ? posicion(r) : -1;
    const lista = h('ol', { class: 'escalera-h', 'aria-label': 'Escalera de rangos' }, RANGOS.map((x, i) => conRango(h('li', {
      class: i === tuyo ? 'actual' : i < tuyo ? 'logrado' : 'falta', 'aria-current': i === tuyo ? 'true' : null,
    }, insignia(x), h('span', {}, x.nombre)), x)));
    requestAnimationFrame(() => {
      const el = lista.children[Math.max(0, tuyo)];
      if (el) lista.scrollLeft = el.offsetLeft - lista.offsetLeft - (lista.clientWidth - el.offsetWidth) / 2;
    });
    return lista;
  }
  const barraRango = r => conRango(h('progress', { class: 'rango-avance', max: 100, value: r?.sp ?? 0, 'aria-label': 'Avance al siguiente escalón' }), r);

  function vistaRangos() {
    const todos = rangos(gym);
    const g = todos.global;
    const colores = Object.fromEntries(Object.entries(todos.musculos).filter(([, r]) => r).map(([m, r]) => [m, r.color]));
    return [
      cabecera('Rangos', boton('Cómo se calcula', hojaComo, { class: 'enlace' })),
      conRango(h('section', { class: 'global' },
        h('p', { class: 'etiqueta' }, todos.predicho ? 'Rango predicho' : 'Rango global'),
        insignia(g, 'gema'),
        h('p', { class: 'rango-nombre' }, nombreRango(g)),
        h('p', { class: 'suave' }, g ? topTexto(g.top) : 'Entrena y marca series para clasificar.'),
        g && [barraRango(g), h('p', { class: 'puntos-rango' }, `${g.sp} / 100 al siguiente escalón`)],
        todos.predicho && [hexagonos(todos.clasificados, g),
          h('p', { class: 'suave' }, `Faltan ${plural(10 - todos.clasificados, 'ejercicio', 'ejercicios')} por clasificar.`)]), g),
      !conPerfil() && h('section', { class: 'tarjeta' }, h('h2', {}, 'Faltan tus datos'),
        h('p', { class: 'suave' }, 'Los rangos necesitan tu sexo y peso corporal.'),
        boton('Completar en Perfil', () => {
          abiertos.add('datos');
          irA('perfil');
          document.querySelector('[data-plegado="datos"]')?.scrollIntoView({ block: 'start' });
        }, { class: 'principal' })),
      escaleraHorizontal(g),
      conRango(h('div', { class: 'cuerpo-rangos' },
        mapa(colores, ladoRangos, {
          etiqueta: `Cuerpo de ${ladoRangos === 'frente' ? 'frente' : 'espalda'} coloreado por rango`,
          alTocar: m => hojaGrupo(Object.keys(GRUPOS).find(k => m in GRUPOS[k].musculos)),
        }),
        botonIcono('girar', ladoRangos === 'frente' ? 'Ver espalda' : 'Ver de frente', () => { ladoRangos = ladoRangos === 'frente' ? 'espalda' : 'frente'; redibujar(); }, { 'data-foco': 'girar' })), g),
      h('ul', { class: 'grupos-rango' }, Object.entries(GRUPOS).map(([k, grupo]) => {
        const r = todos.grupos[k];
        return h('li', {}, conRango(boton([
          foto(k, 'fondo'),
          insignia(r),
          h('strong', {}, grupo.nombre),
          h('small', {}, nombreRango(r)),
          barraRango(r),
        ], () => hojaGrupo(k), { class: 'grupo-carta' }), r));
      })),
    ];
  }

  function hojaGrupo(k) {
    const grupo = GRUPOS[k];
    if (!grupo) return;
    const todos = rangos(gym);
    abrirHoja(grupo.nombre,
      h('p', {}, nombreRango(todos.grupos[k])),
      h('ul', { class: 'lista' }, Object.entries(grupo.musculos).map(([m, nombre]) => h('li', { class: 'fila' },
        insignia(todos.musculos[m], 'chica'), h('span', { class: 'crece' }, nombre), h('span', { class: 'suave' }, nombreRango(todos.musculos[m]))))),
      h('h3', {}, 'Ejercicios'),
      h('ul', { class: 'lista' }, EJERCICIOS.filter(e => e.musculo in grupo.musculos).map(e => {
        const r = marcaDe(e.id);
        return h('li', {}, boton([filaEjercicio(e.id, e.ref ? nombreRango(r) : 'Sin rango (por tiempo)'), r && insignia(r, 'chica')],
          () => hojaEjercicio(e.id, 'rango', () => hojaGrupo(k)), { class: 'item' }));
      })));
  }

  // ---------- ejercicio ----------
  function hojaEjercicio(id, pestana, volver) {
    const e = infoEj(id);
    const m = marcas(gym).get(id);
    const pasadas = gym.sesiones.flatMap(sesion => sesion.ejercicios.filter(x => x.ej === id).map(x => ({ sesion, series: x.series })))
      .sort((a, b) => a.sesion.inicio - b.sesion.inicio);
    const cuerpo = {
      rango: () => {
        if (!e.ref) return h('p', { class: 'suave' }, 'Los ejercicios por tiempo no tienen rango.');
        const r = rango(m?.top);
        const verEscalera = h('details', {}, h('summary', {}, 'Ver escalera'), escalera(r));
        if (!r) {
          return [h('p', {}, conPerfil() ? 'Marca una serie de este ejercicio para saber tu rango.' : 'Pon tu sexo y peso en Perfil para calcular tu rango.'), verEscalera];
        }
        const sig = siguienteSerie(e, m, gym.perfil);
        const avance = conRango(h('progress', { class: 'rango-avance', max: 100, value: r.sp, 'aria-label': 'Avance al siguiente escalón' }), r);
        return [
          conRango(h('div', { class: 'logro ficha' }, h('p', { class: 'rango-nombre' }, nombreRango(r)), insignia(r, 'enorme'), h('p', { class: 'top' }, topTexto(r.top))), r),
          h('p', { class: 'derecha' }, `${r.sp} / 100 puntos`), avance,
          h('dl', { class: 'detalles' },
            h('dt', {}, 'Mejor serie'), h('dd', {}, serieTexto(e, m)),
            h('dt', {}, '1RM estimado'), h('dd', {}, `${num(m.rm)} kg`),
            sig && [h('dt', {}, 'Serie para subir'), h('dd', {}, serieTexto(e, sig)),
              h('dt', {}, 'Siguiente escalón'), h('dd', {}, nombreRango(sig.rango))]),
          h('p', { class: 'suave' }, e.medido ? 'Comparado con las marcas de Strength Level.' : 'Referencia estimada, ajustada a la escala de Strength Level.'),
          verEscalera,
        ];
      },
      resumen: () => {
        if (!m) return h('p', { class: 'suave' }, 'Aún no haces este ejercicio.');
        const puntos = pasadas.map(p => {
          const v = Math.max(...p.series.map(y => (e.tipo === 'tiempo' ? y.n : unRM(carga(e, y.kg, p.sesion.peso ?? gym.perfil.peso), y.n))));
          return { etiqueta: verFecha(p.sesion.fecha), valor: v, texto: e.tipo === 'tiempo' ? `${v} s` : `${num(v)} kg` };
        });
        return [
          grafica(puntos, 'linea', e.tipo === 'tiempo' ? 'Mejor tiempo por entreno' : '1RM estimado por entreno'),
          h('h3', {}, 'Récords'),
          h('dl', { class: 'detalles' },
            m.rm ? [h('dt', {}, 'Mejor 1RM'), h('dd', {}, `${num(m.rm)} kg`)] : null,
            h('dt', {}, 'Mejor serie'), h('dd', {}, serieTexto(e, m)),
            m.maxKg ? [h('dt', {}, 'Más peso'), h('dd', {}, `${num(m.maxKg)} kg`)] : null,
            m.mejorVolumen ? [h('dt', {}, 'Mayor volumen en un entreno'), h('dd', {}, `${num(Math.round(m.mejorVolumen))} kg`)] : null,
            h('dt', {}, 'Veces hecho'), h('dd', {}, String(m.veces))),
        ];
      },
      guia: () => [
        tieneDemo(id) && demo(id),
        h('p', { class: 'suave' }, [MUSCULOS[e.musculo], ...e.otros.map(x => MUSCULOS[x]), EQUIPOS[e.equipo]].filter(Boolean).join(' · ')),
        h('ol', { class: 'pasos' }, e.guia.map(p => h('li', {}, p))),
        h('h3', {}, 'Músculos que trabaja'),
        h('div', { class: 'figura' }, mapa(coloresDe([{ ej: id }]), ladoDe(e.musculo))),
      ],
      historial: () => (pasadas.length
        ? [...pasadas].reverse().map(p => h('section', { class: 'tarjeta' }, h('h3', {}, `${verFecha(p.sesion.fecha)} · ${p.sesion.nombre}`),
          h('ol', { class: 'pasos' }, p.series.map(y => h('li', {}, serieTexto(e, y))))))
        : h('p', { class: 'suave' }, 'Aún no haces este ejercicio.')),
    };
    abrirHoja(e.nombre,
      volver && boton('‹ Volver', volver, { class: 'enlace volver' }),
      h('div', { class: 'pestanas texto' }, Object.entries({ rango: 'Rango', resumen: 'Resumen', guia: 'Guía', historial: 'Historial' }).map(([k, t]) =>
        boton(t, () => hojaEjercicio(id, k, volver), { 'aria-pressed': String(k === pestana) }))),
      h('div', {}, cuerpo[pestana]()));
  }

  // ---------- biblioteca ----------
  const itemRutina = (nombre, detalle, lista, alTocar) => h('li', {},
    boton([h('span', { class: 'mini' }, mapa(coloresDe(lista), 'frente')), h('span', {}, nombre, h('small', {}, detalle))], alTocar, { class: 'item' }));

  function vistaBiblioteca() {
    const tab = (k, t) => boton(t, () => { pestanaBiblio = k; redibujar(); }, { 'data-foco': 'tab-' + k, 'aria-pressed': String(pestanaBiblio === k) });
    const tuPlan = PROGRAMAS.find(p => p.id === gym.plan?.programa);
    return [
      cabecera('Biblioteca'),
      h('div', { class: 'pestanas' }, tab('rutinas', 'Rutinas'), tab('ejercicios', 'Ejercicios')),
      pestanaBiblio === 'ejercicios' ? listaEjercicios(id => hojaEjercicio(id, 'guia')) : [
        tuPlan && portadaPrograma(tuPlan, 'destacada'),
        h('div', { class: 'acciones atajos' }, filaAccion('crear', 'Crear rutina', 'Elige tus ejercicios, series y descansos', () => editarRutina())),
        h('h2', {}, 'Mis rutinas'),
        gym.rutinas.length
          ? h('ul', { class: 'lista tarjetas' }, gym.rutinas.map(r => itemRutina(r.nombre, plural(r.ejercicios.length, 'ejercicio', 'ejercicios'), r.ejercicios, () => hojaRutina(r.id))))
          : vacio('normal', 'Todavía no tienes rutinas propias.'),
        h('h2', {}, 'Programas'),
        listaProgramas(tuPlan?.id),
      ],
    ];
  }

  const EQUIPO_PROGRAMA = { casa: 'En casa', mancuernas: 'Mancuernas', gimnasio: 'Gimnasio' };
  const listaProgramas = sin => h('ul', { class: 'portadas' }, PROGRAMAS.filter(p => p.id !== sin).map(p => h('li', {}, portadaPrograma(p))));
  const hojaPlanes = () => abrirHoja('Programas', listaProgramas());

  function activarPlan(id) {
    if (gym.plan && !confirm('Ya tienes un plan activo. ¿Cambiarlo por este?')) return;
    const hoy = fechaHoy();
    const inicio = sumarDias(hoy, -diaSemana(hoy)); // lunes de esta semana
    if (!cambiar(e => { e.plan = { programa: id, inicio }; }, { pintar: false })) return;
    cerrarHoja();
    irA('entrenar');
    toast('Plan activado');
  }

  function hojaPrograma(id) {
    const p = PROGRAMAS.find(x => x.id === id);
    abrirHoja(p.nombre,
      foto(p.foto, 'portada'),
      h('p', {}, p.descripcion),
      h('p', { class: 'suave' }, `${p.semanas} semanas · ${p.dias.map(d => DIAS[d]).join(', ')}`),
      h('ul', { class: 'lista tarjetas' }, p.rutinas.map((r, i) => h('li', {}, boton([
        foto(fotoDe(p, i), 'portada-mini'),
        h('span', {}, r.nombre, h('small', {}, `${DIAS[p.dias[i]]} · ${minutos(r.ejercicios)} min · ${plural(r.ejercicios.length, 'ejercicio', 'ejercicios')}`)),
      ], () => hojaDetalle({ nombre: r.nombre, origen: { programa: p.id, rutina: i }, ejercicios: r.ejercicios }), { class: 'item' })))),
      h('h3', {}, 'Series por músculo a la semana'),
      // Cada semana del plan se hace cada rutina una vez.
      barrasMusculos(Object.entries(seriesPorMusculo(p.rutinas.flatMap(r => r.ejercicios))).sort((a, b) => b[1] - a[1])),
      h('p', { class: 'suave nota' }, 'Unas 10 series por músculo a la semana es lo que recomienda el ACSM (2026).'),
      gym.plan?.programa === id
        ? boton('Dejar plan', () => {
          if (!confirm('¿Dejar este plan? Tus entrenos se quedan.')) return;
          cambiar(e => { e.plan = null; });
          cerrarHoja();
        }, { class: 'peligro ancho' })
        : boton('Activar plan', () => activarPlan(id), { class: 'principal pegada' }));
  }

  const listaPlantillas = ejercicios => h('ul', { class: 'lista' }, ejercicios.map(x => h('li', { class: 'item' }, filaEjercicio(x.ej, objetivoTexto(x)))));

  function hojaRutina(id) {
    const r = gym.rutinas.find(x => x.id === id);
    if (!r) return;
    abrirHoja(r.nombre,
      h('p', { class: 'suave' }, `${minutos(r.ejercicios)} min · ${plural(r.ejercicios.length, 'ejercicio', 'ejercicios')}`),
      listaPlantillas(r.ejercicios),
      boton('Empezar', () => empezar({ nombre: r.nombre, origen: { rutina: r.id }, ejercicios: r.ejercicios }), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Editar', () => editarRutina(r)),
        boton('Duplicar', () => {
          const copia = { ...structuredClone(r), id: nuevoId(), nombre: `${r.nombre} (copia)`.slice(0, 80) };
          if (cambiar(e => { e.rutinas.push(copia); })) { cerrarHoja(); toast('Rutina duplicada'); }
        }),
        boton('Borrar', () => {
          if (!confirm(`¿Borrar la rutina "${r.nombre}"?`)) return;
          cambiar(e => { e.rutinas = e.rutinas.filter(x => x.id !== r.id); });
          cerrarHoja();
        }, { class: 'peligro' })));
  }

  function editarRutina(rutina, borrador) {
    const b = borrador ?? structuredClone(rutina ?? { id: nuevoId(), nombre: '', ejercicios: [] });
    const repetir = () => editarRutina(rutina, b);
    const error = h('p', { class: 'error', role: 'alert' });
    const nombre = h('input', { id: 'c-rutina', maxlength: 80, autocomplete: 'off', value: b.nombre, placeholder: 'Ej.: Empuje', oninput: () => { b.nombre = nombre.value; } });
    const numero = (x, clave, rotulo) => h('label', {}, rotulo, h('input', {
      inputmode: 'numeric', maxlength: 4, value: String(x[clave]),
      oninput: ev => { x[clave] = /^\d+$/.test(ev.target.value.trim()) ? Number(ev.target.value) : NaN; },
    }));
    const mover = (i, d) => { [b.ejercicios[i], b.ejercicios[i + d]] = [b.ejercicios[i + d], b.ejercicios[i]]; repetir(); };
    const malo = x => !(x.series >= 1 && x.series <= 10) || !(x.objetivo >= 1 && x.objetivo <= (infoEj(x.ej).tipo === 'tiempo' ? 3600 : 100)) || !(x.descanso >= 0 && x.descanso <= 900);
    const guardar = () => {
      error.textContent = !b.nombre.trim() ? 'Ponle un nombre a la rutina.'
        : !b.ejercicios.length ? 'Añade al menos un ejercicio.'
          : b.ejercicios.some(malo) ? 'Revisa los números: series 1–10, repes 1–100, descanso 0–900.' : '';
      if (error.textContent) return error.scrollIntoView({ block: 'nearest' });
      const limpia = { id: b.id, nombre: b.nombre.trim(), ejercicios: b.ejercicios };
      if (cambiar(g => {
        const i = g.rutinas.findIndex(x => x.id === limpia.id);
        if (i < 0) g.rutinas.push(limpia);
        else g.rutinas[i] = limpia;
      })) { cerrarHoja(); toast('Rutina guardada'); }
    };
    abrirHoja(rutina ? 'Editar rutina' : 'Nueva rutina',
      h('label', { for: 'c-rutina' }, 'Nombre'), nombre,
      b.ejercicios.map((x, i) => {
        const e = infoEj(x.ej);
        return h('section', { class: 'tarjeta' },
          h('div', { class: 'fila' }, h('h3', {}, e.nombre),
            h('div', { class: 'grupo' },
              botonIcono('arriba', `Subir ${e.nombre}`, () => mover(i, -1), { disabled: i === 0 }),
              botonIcono('abajo', `Bajar ${e.nombre}`, () => mover(i, 1), { disabled: i === b.ejercicios.length - 1 }),
              botonIcono('cerrar', `Quitar ${e.nombre}`, () => { b.ejercicios.splice(i, 1); repetir(); }))),
          h('div', { class: 'tres' }, numero(x, 'series', 'Series'), numero(x, 'objetivo', e.tipo === 'tiempo' ? 'Segundos' : 'Repes'), numero(x, 'descanso', 'Descanso (s)')));
      }),
      boton('Añadir ejercicio', () => elegirEjercicio('Añadir ejercicio', id => { b.ejercicios.push(plantilla(id)); repetir(); }), { class: 'ancho' }),
      error,
      boton('Guardar rutina', guardar, { class: 'principal pegada' }));
  }

  // ---------- generador ----------
  const PREGUNTAS = [
    ['objetivo', '¿Qué buscas?', [['fuerza', 'Fuerza'], ['musculo', 'Ganar músculo'], ['resistencia', 'Resistencia']]],
    ['minutos', '¿Cuánto tiempo tienes?', [[20, '20 minutos'], [30, '30 minutos'], [45, '45 minutos'], [60, '60 minutos']]],
    ['zona', '¿Qué quieres trabajar?', [['completo', 'Cuerpo completo'], ['superior', 'Tren superior'], ['inferior', 'Tren inferior'], ['empuje', 'Empuje'], ['traccion', 'Tracción']]],
    ['equipo', '¿Con qué cuentas?', [['casa', 'Solo mi cuerpo'], ['calistenia', 'Barra para colgarme'], ['mancuernas', 'Mancuernas'], ['gimnasio', 'Gimnasio']]],
  ];
  function generador(respuestas = {}) {
    const paso = Object.keys(respuestas).length;
    if (paso >= PREGUNTAS.length) return propuesta(respuestas, Date.now() % 100000);
    const [clave, pregunta, opciones] = PREGUNTAS[paso];
    abrirHoja('Crear entreno',
      segmentos(paso + 1, PREGUNTAS.length, 'Paso'),
      h('h3', {}, pregunta),
      h('div', { class: 'apiladas opciones' }, opciones.map(([v, t]) => boton(t, () => generador({ ...respuestas, [clave]: v })))));
  }
  function propuesta(respuestas, semilla) {
    const g = generar(respuestas, semilla);
    abrirHoja(g.nombre,
      h('p', { class: 'suave' }, `${minutos(g.ejercicios)} min · ${plural(g.ejercicios.length, 'ejercicio', 'ejercicios')}`),
      listaPlantillas(g.ejercicios),
      boton('Empezar', () => empezar({ nombre: g.nombre, ejercicios: g.ejercicios }), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Otra propuesta', () => propuesta(respuestas, semilla + 1)),
        boton('Guardar como rutina', () => {
          if (cambiar(e => { e.rutinas.push({ id: nuevoId(), nombre: g.nombre, ejercicios: structuredClone(g.ejercicios) }); })) { cerrarHoja(); toast('Guardada en Biblioteca'); }
        })),
      boton('Cambiar respuestas', () => generador(), { class: 'enlace volver' }));
  }

  // ---------- perfil ----------
  function hojaSesion(id) {
    const ses = gym.sesiones.find(x => x.id === id);
    if (!ses) return;
    abrirHoja(ses.nombre,
      h('p', { class: 'suave' }, `${verFecha(ses.fecha)} · ${Math.max(1, Math.round((ses.fin - ses.inicio) / 60000))} min · ${volumenTexto(volumen(ses), hechas(ses))}`),
      ses.ejercicios.map(x => h('section', { class: 'tarjeta' }, h('h3', {}, infoEj(x.ej).nombre),
        h('ol', { class: 'pasos' }, x.series.map(y => h('li', {}, serieTexto(infoEj(x.ej), y)))))),
      boton('Repetir', () => empezar({
        nombre: ses.nombre, origen: ses.origen,
        ejercicios: ses.ejercicios.map(x => ({ ej: x.ej, series: x.series.length, objetivo: x.series[0]?.n || objetivoDe(infoEj(x.ej)), descanso: x.descanso })),
      }), { class: 'principal ancho' }),
      h('div', { class: 'botones' }, boton('Borrar', () => {
        if (!confirm('¿Borrar este entreno del historial?')) return;
        cambiar(e => { e.sesiones = e.sesiones.filter(x => x.id !== id); });
        cerrarHoja();
      }, { class: 'peligro' })));
  }
  const filaSesion = ses => {
    const kg = volumen(ses);
    return h('li', {}, boton([
      h('span', { class: 'mini' }, mapa(coloresDe(ses.ejercicios), 'frente')),
      h('span', {}, ses.nombre, h('small', {}, `${verFecha(ses.fecha)} · ${plural(hechas(ses), 'serie', 'series')}${kg > 0 ? ` · ${num(Math.round(kg))} kg` : ''}`)),
    ], () => hojaSesion(ses.id), { class: 'item' }));
  };

  function graficaSemanal(hoy) {
    const semanas = volumenSemanal(gym, hoy, 8);
    const conKilos = semanas.some(x => x.volumen > 0);
    const puntos = semanas.map(({ lunes, volumen: kg }, k) => {
      const domingo = sumarDias(lunes, 6);
      const valor = conKilos ? kg : gym.sesiones.filter(x => x.fecha >= lunes && x.fecha <= domingo).reduce((t, x) => t + hechas(x), 0);
      return { etiqueta: verFecha(lunes), valor, texto: conKilos ? `${num(Math.round(valor))} kg` : plural(valor, 'serie', 'series'), actual: k === semanas.length - 1 };
    });
    if (!puntos.some(p => p.valor > 0)) return vacio('dormida', 'Sin entrenos en 8 semanas. Aquí verás tu avance.');
    return [h('p', { class: 'suave' }, conKilos ? 'Kilos movidos por semana' : 'Series por semana'), barras({ puntos, titulo: conKilos ? 'Volumen: kilos por semana, 8 semanas' : 'Series por semana, 8 semanas' })];
  }

  function graficaPeso() {
    const puntos = gym.pesos.slice(-20).map(x => ({ etiqueta: verFecha(x.fecha), valor: x.kg, texto: `${num(x.kg)} kg` }));
    if (!puntos.length) return vacio('normal', 'Registra tu peso para ver cómo cambia.');
    const ultimo = h('p', { class: 'cifra-grande' }, `${num(puntos.at(-1).valor)} kg`);
    return puntos.length < 2 ? [ultimo, h('p', { class: 'suave' }, 'Con un registro más se dibuja la curva.')]
      : [ultimo, curva({ puntos, titulo: 'Peso en kg', color: 'var(--azul)' })];
  }

  function resumenPerfil() {
    const g = rangos(gym).global;
    const kg = gym.sesiones.reduce((t, x) => t + volumen(x), 0);
    return conRango(h('section', { class: 'resumen' },
      h('div', { class: 'quien' }, chica(gym.sesiones.length ? 'feliz' : 'normal', 'guia'),
        h('div', {}, h('p', { class: 'etiqueta' }, 'Tu rango'), h('div', { class: 'fila' }, insignia(g), h('p', { class: 'rango-nombre' }, nombreRango(g))))),
      cifrasFila([
        [gym.sesiones.length, 'Entrenos'],
        kg > 0 ? [num(Math.round(kg)), 'Kg en total'] : [gym.sesiones.reduce((t, x) => t + hechas(x), 0), 'Series'],
        [racha(gym, fechaHoy()), 'Racha (sem.)'],
      ])), g);
  }

  function mapaCalor(hoy) {
    const dias = constancia(gym, hoy, 12);
    const activos = dias.filter(d => d.series > 0);
    const color = n => (!n ? '#2a2138' : n < 8 ? SECUNDARIO : n < 16 ? ACENTO : '#c4b0ff');
    return [
      h('p', { class: 'suave' }, `${plural(activos.length, 'día', 'días')} con entreno en las últimas 12 semanas.`),
      s('svg', { viewBox: `0 0 ${Math.ceil(dias.length / 7) * 20} 140`, class: 'calor', role: 'img', 'aria-label': activos.length ? 'Días entrenados: ' + activos.map(d => `${verFecha(d.fecha)}, ${d.series} series`).join('; ') : 'Sin entrenos en 12 semanas' },
        ...dias.map((d, i) => s('rect', { x: Math.floor(i / 7) * 20 + 1, y: (i % 7) * 20 + 1, width: 18, height: 18, rx: 4, fill: color(d.series) },
          s('title', {}, `${verFecha(d.fecha)}: ${d.series} series`)))),
      h('div', { class: 'leyenda' }, [['Nada', 0], ['1–7 series', 1], ['8–15', 8], ['16 o más', 16]].map(([t, n]) => {
        const punto = h('i');
        punto.style.background = color(n);
        return h('span', {}, punto, t);
      })),
    ];
  }

  function seccionDinero(hoy) {
    const fin = finanzas();
    const c = costoPorEntreno(fin, gym, hoy);
    const elegida = fin.gastosFijos.some(f => f.id === gym.perfil.fijoId) ? gym.perfil.fijoId : '';
    const [etiqueta, lista] = selector('mensualidad', 'Mensualidad (de tus gastos fijos)',
      { '': 'Ninguna', ...Object.fromEntries(fin.gastosFijos.map(f => [f.id, `${f.nombre} · ${soles(f.monto)}`])) }, elegida);
    lista.dataset.foco = 'mensualidad';
    lista.addEventListener('change', () => cambiar(e => { e.perfil.fijoId = lista.value || null; }));
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Tu gimnasio y tu dinero'),
      c ? [h('p', { class: 'cifra-grande' }, soles(c.costo)), h('p', { class: 'suave' }, `por entreno: ${soles(c.gasto)} en 30 días entre ${plural(c.entrenos, 'entreno', 'entrenos')}.`)]
        : h('p', { class: 'suave' }, 'Para ver cuánto te cuesta cada entreno: anota gastos en «Gimnasio» o elige tu mensualidad, y registra entrenos.'),
      etiqueta, lista,
      boton('Anotar gasto', anotarGasto, { class: 'ancho' }));
  }

  function seccionSemana(hoy) {
    const hechas = seriesSemana(gym, hoy);
    const porFalta = lista => lista.map(m => [m, hechas[m] ?? 0]).sort((a, b) => a[1] - b[1]);
    const grandes = porFalta(GRANDES);
    const [musculo, n] = grandes[0];
    const falta = META_SERIES - n;
    return h('section', { class: 'tarjeta' }, h('h2', {}, 'Series esta semana'),
      Object.keys(hechas).length === 0
        ? vacio('dormida', 'Aún no entrenas esta semana. Aquí verás qué músculos te faltan.')
        : [
          h('p', { class: 'consejo' }, falta > 0 ? `Te faltan ${num(falta)} series de ${MUSCULOS[musculo].toLowerCase()}.` : 'Vas completo en los músculos grandes.'),
          barrasMusculos(grandes),
          plegado('musculos', 'Los demás músculos', barrasMusculos(porFalta(Object.keys(MUSCULOS).filter(m => !GRANDES.includes(m))))),
        ],
      h('p', { class: 'suave nota' }, 'Unas 10 series por músculo a la semana es lo que recomienda el ACSM (2026).'));
  }

  function hojaLogro(l) {
    abrirHoja(l.nombre, h('div', { class: 'ficha-medalla' },
      medalla(l, 'grande'),
      h('p', {}, l.detalle),
      l.hecho ? h('p', { class: 'consejo' }, `Conseguida el ${verFecha(l.fecha)}`)
        : [h('progress', { max: 1, value: l.avance, 'aria-label': 'Avance de la medalla' }), h('p', { class: 'suave' }, `Llevas ${Math.floor(l.avance * 100)} %`)]));
  }

  function seccionMedallas(hoy) {
    const lista = logros(gym, hoy);
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Medallas'),
      h('p', { class: 'suave' }, `${lista.filter(l => l.hecho).length} de ${lista.length} conseguidas. Toca una para ver cómo ganarla.`),
      h('ul', { class: 'medallas' }, lista.map(l => h('li', { class: l.hecho ? 'ganada' : null }, boton([medalla(l), h('span', {}, l.nombre)], () => hojaLogro(l),
        { 'aria-label': `${l.nombre}: ${l.hecho ? 'conseguida' : `${Math.floor(l.avance * 100)} % de avance`}` })))));
  }

  function vistaPerfil() {
    const hoy = fechaHoy();
    const sesiones = [...gym.sesiones].sort((a, b) => b.inicio - a.inicio);
    const fechaPeso = h('input', { id: 'c-fecha-peso', name: 'fecha', type: 'date', value: hoy, max: hoy });
    return [
      cabecera('Perfil', chipRacha()),
      resumenPerfil(),
      seccionSemana(hoy),
      seccionMedallas(hoy),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Por semana'), graficaSemanal(hoy)),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Constancia'), mapaCalor(hoy)),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Peso corporal'), graficaPeso()),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Historial'),
        sesiones.length
          ? [h('ul', { class: 'lista' }, sesiones.slice(0, 5).map(filaSesion)),
            sesiones.length > 5 && boton(`Ver todos (${sesiones.length})`, () => abrirHoja('Historial', h('ul', { class: 'lista' }, sesiones.map(filaSesion))), { class: 'enlace' })]
          : vacio('dormida', 'Tus entrenos terminados aparecerán aquí.')),
      seccionDinero(hoy),
      plegado('datos', 'Tus datos', formPerfil('Guardar datos', true)),
      plegado('peso', 'Registrar peso', formulario([
        campo('kg', 'Registrar peso (kg)', { inputmode: 'decimal' }),
        h('label', { for: 'c-fecha-peso' }, 'Fecha'), fechaPeso,
      ], 'Registrar', v => {
        const kg = leerPeso(v.kg);
        if (kg === null) return 'Escribe tu peso en kg, entre 20 y 400.';
        if (cambiar(e => ponerPeso(e, v.fecha || hoy, kg))) toast('Peso guardado');
      })),
    ];
  }

  // ---------- datos dañados ----------
  function borrar() {
    localStorage.removeItem(CLAVE);
    try { localStorage.removeItem(LUEGO); } catch { /* no importa */ }
    borrarMemoria();
    gym = vacioGym();
    danado = null;
    enEntreno = false;
    resultado = null;
    pantalla = 'entrenar';
  }

  function vistaDanado() {
    return [
      h('h1', {}, 'No pude leer tus entrenos'),
      h('p', {}, 'No los he tocado. Tus finanzas siguen funcionando. Descarga lo que hay antes de empezar de cero.'),
      boton('Descargar datos dañados', () => descargar('mi-gimnasio-danado.json', danado), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Volver a finanzas', () => mostrar('finanzas')),
        boton('Empezar de cero', () => {
          if (!confirm('¿Borrar los datos del gimnasio y empezar de cero? No se puede deshacer.')) return;
          borrar();
          redibujar();
        }, { class: 'peligro' })),
    ];
  }

  function vista() {
    if (danado !== null) return vistaDanado();
    const clave = enEntreno && gym.activa ? 'entreno' : resultado ? 'resultado' : pantalla;
    const nodos = [{ entreno: vistaEntreno, resultado: vistaResultado, entrenar: vistaEntrenar, rangos: vistaRangos, biblioteca: vistaBiblioteca, perfil: vistaPerfil }[clave]()]
      .flat(3).filter(Boolean);
    recien = null;
    if (clave !== ultimaPantalla) {
      ultimaPantalla = clave;
      // Los elementos fijos o pegados se quedan fuera: una transformación los movería.
      for (const n of nodos) if (!n.matches('.descanso, .entreno-cabecera')) n.classList.add('sube');
    }
    return nodos;
  }

  function tarjetaInicio() {
    let linea = 'Registra tus entrenos y mira tus rangos.';
    if (danado !== null) linea = 'No pude leer tus entrenos.';
    else if (gym.activa) linea = gym.activa.nombre;
    else {
      const hoy = fechaHoy();
      const cal = calendario(gym, hoy);
      const sig = cal?.siguiente;
      if (sig) linea = `${sig.fecha === hoy ? 'Hoy toca' : `Siguiente (${verFecha(sig.fecha)})`}: ${cal.programa.rutinas[sig.rutina].nombre}`;
      if (gym.sesiones.length) linea += ` · racha de ${plural(racha(gym, hoy), 'semana', 'semanas')}`;
    }
    return h('button', { type: 'button', class: 'mosaico-gym', onclick: gym.activa ? abrirEntreno : entrar },
      foto('gimnasio', 'fondo'), h('strong', {}, 'Entreno'), h('span', {}, linea),
      h('span', { class: 'ir' }, gym.activa ? 'Entreno en curso · Volver' : 'Abrir'));
  }

  return {
    vista,
    marco,
    tarjetaInicio,
    cargar,
    borrar,
    entrar,
    abrirEntreno,
    hayActivo: () => Boolean(gym.activa),
    tieneDatos: () => gym.sesiones.length > 0 || gym.rutinas.length > 0 || gym.pesos.length > 0 || Boolean(gym.activa),
    danado: () => danado !== null,
    paraCopia: () => (danado === null ? gym : null),
    restaurar(limpio) {
      try { localStorage.setItem(CLAVE, JSON.stringify(limpio)); } catch { return false; }
      gym = limpio;
      danado = null;
      enEntreno = false;
      resultado = null;
      borrarMemoria();
      return true;
    },
  };
}
