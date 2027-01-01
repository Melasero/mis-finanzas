import {
  vacio, validar, ciclo, disponible, simular, ordenar, hormiga, efectoExtra, proximosPagos,
  parsearMonto, saldoMeta, diasEntre, sumarDias, cuadreVigente, repartoCuota, soloMinimos,
  dineroExtra, frecuentes, gastoPorDia, gastoPorCategoria, ritmo, excedenteBot,
} from './finanzas.js';
import { leerArchivo, interpretar } from './importar.js';
import { icono } from './iconos.js';
import { curva, anillo, barras } from './graficas.js';
import { crearBot } from './bot-vista.js';
import { crearJuego } from './juego-vista.js';
import { crearGimnasio } from './gym-vista.js';
import { validarGym, racha } from './gym.js';
import { validarJuego, rachaArena } from './juego.js';

const CLAVE = 'misfinanzas';
// icono, nombre, ¿es hormiga por defecto?, color del círculo
const CATEGORIAS = {
  cafe: ['cafe', 'Café y snacks', true, '#d9a06b'], delivery: ['moto', 'Delivery', true, '#f9914a'], taxi: ['taxi', 'Taxi', true, '#f2c94c'],
  antojos: ['dona', 'Antojos', true, '#f28bb2'], suscripciones: ['tv', 'Suscripciones', true, '#b197f5'], vicios: ['cerveza', 'Cigarros y alcohol', true, '#ff8a80'],
  mercado: ['carrito', 'Mercado', false, '#4fd39a'], transporte: ['bus', 'Transporte', false, '#5cc8e0'], salud: ['pastilla', 'Salud', false, '#ff9bb0'],
  casa: ['casa', 'Casa', false, '#86adf2'], ropa: ['camisa', 'Ropa', false, '#d491e8'], gym: ['mancuerna', 'Gimnasio', false, '#a9c7f5'], otros: ['caja', 'Otros', false, '#b4b4bb'],
};
const INGRESO = ['entra', 'Ingreso extra', false, '#3ecf8e'];
const categoria = k => CATEGORIAS[k] ?? CATEGORIAS.otros;
const TIPOS = { tarjeta: 'Tarjeta de crédito', prestamo: 'Préstamo bancario', personal: 'Familiar o amigo', tienda: 'Tienda o app' };
const ICONOS_DEUDA = { tarjeta: 'tarjeta', prestamo: 'banco', personal: 'personas', tienda: 'tienda' };

let estado = vacio();
let danado = null; // texto guardado que no se pudo leer; mientras exista no se escribe nada
let vista = 'inicio';
let paso = 1;

// ---------- utilidades ----------
const $ = s => document.querySelector(s);

// Todo el texto entra como nodo de texto: nunca se interpreta como HTML.
function h(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked') continue;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false && x !== ''));
  if ('value' in atributos) el.value = atributos.value;
  if ('checked' in atributos) el.checked = atributos.checked;
  return el;
}

const formato = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const soles = c => (estado.ajustes.ocultar ? 'S/ ••••' : formato.format(c / 100));
const texto = c => (c ? String(c / 100) : '');
const fechaHoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const verFecha = f => new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(f + 'T00:00:00Z'));
const mesDentroDe = n => {
  const d = new Date();
  return new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(new Date(d.getFullYear(), d.getMonth() + n, 1));
};
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const porId = (lista, id) => lista.find(x => x.id === id);
const corta = (f, opciones) => new Intl.DateTimeFormat('es-PE', { ...opciones, timeZone: 'UTC' }).format(new Date(f + 'T00:00:00Z'));
const mesCorto = n => { const d = new Date(); return corta(new Date(Date.UTC(d.getFullYear(), d.getMonth() + n, 1)).toISOString().slice(0, 10), { month: 'short', year: 'numeric' }); };
const enCuanto = dias => (dias === 0 ? 'Hoy' : `En ${plural(dias, 'día', 'días')}`);

// ---------- piezas ----------
// El color entra por el.style: la CSP no deja usar style="".
function punto(nombre, color) {
  const el = h('span', { class: 'circulo', 'aria-hidden': 'true' }, icono(nombre));
  if (color) el.style.setProperty('--c', color);
  return el;
}
// La cifra protagonista: moneda y céntimos más pequeños; --n achica la letra cuando el monto es largo.
function cifra(c) {
  const t = soles(c).replace(/^(-?)S\/\s*/, '$1');
  const corte = estado.ajustes.ocultar ? -1 : t.lastIndexOf('.');
  const el = h('strong', { class: 'cifrota' }, h('span', { class: 'moneda' }, 'S/ '), corte < 0 ? t : t.slice(0, corte),
    corte >= 0 && h('span', { class: 'moneda' }, t.slice(corte)));
  el.style.setProperty('--n', Math.max(5, t.length));
  return el;
}
const portada = (estadoColor, ...hijos) => h('section', { class: 'heroe ' + estadoColor }, hijos);
function modulo(titulo, accion, ...hijos) {
  return h('section', { class: 'modulo' },
    h('header', {}, h('h2', {}, titulo), accion && h('button', { type: 'button', class: 'enlace', onclick: accion[1] }, accion[0])),
    hijos);
}
// Fila de lista: círculo, título y detalle, valor y flecha. Con alTocar es un botón.
function fila({ ic, color, titulo, sub, valor, alTocar, claseSub = 'suave', atributos = {} }) {
  return h('li', {}, h(alTocar ? 'button' : 'div', { ...(alTocar && { type: 'button', onclick: alTocar }), class: 'fila', ...atributos },
    ic && punto(ic, color),
    h('span', { class: 'detalle' }, titulo, sub && h('span', { class: claseSub }, sub)),
    valor !== undefined && h('span', { class: 'valor' }, valor),
    alTocar && h('span', { class: 'flecha', 'aria-hidden': 'true' }, icono('flecha'))));
}
const lista = (...filas) => h('ul', { class: 'lista' }, filas);
const grupo = (titulo, ...filas) => h('section', { class: 'modulo' }, h('h2', { class: 'etiqueta' }, titulo), h('ul', { class: 'lista bloques' }, filas));
// La chica acompaña; el dato siempre va además en texto.
const chica = (gesto, clase = '') => h('img', { class: 'chica ' + clase, src: `chica/${gesto}.svg`, alt: '', width: 400, height: 400, decoding: 'async' });
// La misma chica a sangre (cielo completo, sin círculo), para las portadas.
const escena = gesto => h('img', { class: 'escena-chica', src: `chica/escena-${gesto}.svg`, alt: '', width: 520, height: 530, decoding: 'async' });
const vacioCaja = (gesto, titulo, detalle, ...acciones) => h('section', { class: 'vacio' },
  gesto && chica(gesto, 'media'), h('h2', {}, titulo), h('p', { class: 'suave' }, detalle), acciones);
const boton = (rotulo, alTocar, clase, ic) => h('button', { type: 'button', class: clase, onclick: alTocar }, ic && icono(ic), rotulo);

// ---------- guardado ----------
function cargar() {
  danado = null;
  let crudo = null;
  try {
    crudo = localStorage.getItem(CLAVE);
    estado = crudo === null ? vacio() : validar(JSON.parse(crudo));
  } catch {
    estado = vacio();
    if (crudo === null) avisar('No puedo usar la memoria del celular en este navegador. Lo que anotes no se guardará.');
    else danado = crudo;
  }
}

function avisar(mensaje) {
  $('#avisos').replaceChildren(h('div', { class: 'tarjeta ojo' }, h('p', {}, mensaje),
    h('button', { type: 'button', onclick: () => $('#avisos').replaceChildren() }, 'Entendido')));
  $('#avisos').scrollIntoView();
}

// Aplica el cambio sobre una copia y solo lo acepta si se pudo guardar.
function cambiar(fn) {
  const nuevo = structuredClone(estado);
  fn(nuevo);
  nuevo.creado ??= fechaHoy();
  try {
    localStorage.setItem(CLAVE, JSON.stringify(nuevo));
  } catch {
    const mensaje = 'No se pudo guardar. Libera espacio en tu celular e inténtalo otra vez.';
    avisar(mensaje);
    toast(mensaje);
    return false;
  }
  estado = nuevo;
  render();
  return true;
}

const guardarItem = (lista, item) => cambiar(e => {
  const i = e[lista].findIndex(x => x.id === item.id);
  if (i < 0) e[lista].push(item);
  else e[lista][i] = item;
});
const quitar = (lista, id) => cambiar(e => { e[lista] = e[lista].filter(x => x.id !== id); });

// ---------- hoja, aviso y formularios ----------
const hoja = $('#hoja');
let alCerrarHoja = null;

function abrirHoja(titulo, ...contenido) {
  $('#hoja-titulo').textContent = titulo;
  $('#hoja-cuerpo').replaceChildren(...contenido.flat().filter(Boolean));
  if (!hoja.open) {
    hoja.showModal();
    // Para que el botón "atrás" de Android cierre la hoja en vez de salir.
    if (!history.state?.hoja) history.pushState({ hoja: true }, '');
  }
  hoja.scrollTop = 0;
}
const cerrarHoja = () => hoja.close();
hoja.addEventListener('close', () => {
  if (hoja.open) return;
  if (history.state?.hoja) history.back();
  alCerrarHoja?.();
});
addEventListener('popstate', () => { if (hoja.open) hoja.close(); });
hoja.addEventListener('click', ev => { if (ev.target === hoja) cerrarHoja(); });
$('#cerrar').addEventListener('click', cerrarHoja);

let relojToast;
function toast(mensaje, deshacer) {
  clearTimeout(relojToast);
  $('#toast').replaceChildren(h('div', {}, h('span', {}, mensaje),
    deshacer && h('button', { type: 'button', onclick: () => { $('#toast').replaceChildren(); deshacer(); } }, 'Deshacer')));
  relojToast = setTimeout(() => $('#toast').replaceChildren(), 6000);
}

function campo(nombre, etiqueta, atributos = {}, ayuda) {
  const id = 'c-' + nombre;
  return [
    h('label', { for: id }, etiqueta, ayuda && h('small', {}, ayuda)),
    h('input', { id, name: nombre, autocomplete: 'off', maxlength: 80, ...atributos }),
  ];
}
const campoMonto = (nombre, etiqueta, valor, ayuda, extra = {}) =>
  campo(nombre, etiqueta, { inputmode: 'decimal', value: valor, placeholder: '0.00', ...extra, class: 'dinero ' + (extra.class ?? '') }, ayuda);
function selector(nombre, etiqueta, opciones, valor) {
  const id = 'c-' + nombre;
  return [
    h('label', { for: id }, etiqueta),
    h('select', { id, name: nombre, value: valor }, Object.entries(opciones).map(([v, t]) => h('option', { value: v }, t))),
  ];
}

// alGuardar recibe los valores y devuelve un mensaje de error, o nada si todo salió bien.
function formulario(hijos, rotulo, alGuardar) {
  const error = h('p', { class: 'error', role: 'alert' });
  return h('form', {
    novalidate: true,
    onsubmit: ev => {
      ev.preventDefault();
      error.textContent = alGuardar(Object.fromEntries(new FormData(ev.target)), ev.target) || '';
      if (error.textContent) error.scrollIntoView({ block: 'nearest' });
    },
  }, hijos, error, h('div', { class: 'botones' }, h('button', { class: 'principal' }, rotulo)));
}

function montoDe(valor, nombre, cero = false) {
  if (cero && !valor.trim()) return 0;
  const c = parsearMonto(valor, { cero });
  if (c === null) throw new Error(`Revisa ${nombre}: escribe solo el número, por ejemplo 25 o 25.50.`);
  return c;
}
function diaDe(valor) {
  const d = Number(valor);
  if (!Number.isInteger(d) || d < 1 || d > 31) throw new Error('El día debe ser un número del 1 al 31.');
  return d;
}
const intentar = fn => (datos, form) => { try { return fn(datos, form); } catch (e) { return e.message; } };

const botonBorrar = (pregunta, accion) => h('div', { class: 'botones' },
  h('button', { type: 'button', class: 'peligro', onclick: () => { if (confirm(pregunta)) { accion(); cerrarHoja(); } } }, 'Borrar'));

const barra = (valor, max, etiqueta, alerta) =>
  h('progress', { max: max || 1, value: Math.min(valor, max || 1), 'aria-label': etiqueta, class: alerta ? 'alerta' : null });

// ---------- anotar ----------
function hojaMovimiento(mov, sugerida, inicial = 'gasto') {
  let tipo = mov?.tipo ?? inicial;
  const hoy = fechaHoy();
  const monto = h('input', { id: 'c-monto', class: 'monto dinero', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: mov ? texto(mov.monto) : '', autofocus: true });
  const nota = h('input', { id: 'c-nota', maxlength: 80, autocomplete: 'off', value: mov?.nota ?? '' });
  const ayer = sumarDias(hoy, -1);
  const fecha = h('input', { id: 'c-fecha', type: 'date', value: mov?.fecha ?? hoy, max: hoy, 'aria-label': 'Fecha' });
  let cuando = !mov || mov.fecha === hoy ? 'hoy' : mov.fecha === ayer ? 'ayer' : 'otra';
  fecha.hidden = cuando !== 'otra';
  const botonesFecha = Object.entries({ hoy: 'Hoy', ayer: 'Ayer', otra: 'Otra fecha' }).map(([k, rotulo]) => h('button', {
    type: 'button', 'aria-pressed': String(cuando === k),
    onclick: ev => {
      cuando = k;
      for (const b of botonesFecha) b.setAttribute('aria-pressed', String(b === ev.currentTarget));
      if (k !== 'otra') fecha.value = k === 'hoy' ? hoy : ayer;
      fecha.hidden = k !== 'otra';
    },
  }, rotulo));
  const marca = h('select', { id: 'c-hormiga', value: mov ? (mov.hormiga ? 'si' : 'no') : '' },
    h('option', { value: '' }, 'Según la categoría'), h('option', { value: 'si' }, 'Sí'), h('option', { value: 'no' }, 'No'));
  const error = h('p', { class: 'error', role: 'alert' });
  const cuerpo = h('div');

  const guardar = (categoria, rapido) => {
    const c = rapido ? rapido.monto : parsearMonto(monto.value);
    if (c === null) {
      error.textContent = 'Primero escribe el monto, por ejemplo 8 o 8.50.';
      monto.focus();
      return;
    }
    const esGasto = tipo === 'gasto';
    const nuevo = {
      id: mov?.id ?? nuevoId(), tipo, monto: c, categoria: esGasto ? categoria : 'extra',
      hormiga: esGasto && (rapido ? rapido.hormiga : marca.value ? marca.value === 'si' : CATEGORIAS[categoria][2]),
      nota: nota.value.trim(), fecha: fecha.value || hoy, creado: mov?.creado ?? Date.now(),
    };
    if (!guardarItem('movimientos', nuevo)) return;
    cerrarHoja();
    toast(`Guardado: ${soles(c)}`, () => (mov ? guardarItem('movimientos', mov) : quitar('movimientos', nuevo.id)));
  };

  const pintar = () => {
    const esGasto = tipo === 'gasto';
    const repetidos = esGasto && !mov ? frecuentes(estado, hoy).filter(f => CATEGORIAS[f.categoria]) : [];
    cuerpo.replaceChildren(...[
      repetidos.length > 0 && h('div', { class: 'repetir', role: 'group', 'aria-label': 'Repetir de un toque' },
        repetidos.map(f => h('button', { type: 'button', onclick: () => guardar(f.categoria, f) },
          punto(CATEGORIAS[f.categoria][0], CATEGORIAS[f.categoria][3]), h('span', {}, `${CATEGORIAS[f.categoria][1]} · ${soles(f.monto)}`)))),
      esGasto && h('div', { class: 'categorias', role: 'group', 'aria-label': 'Toca una categoría para guardar' },
        Object.entries(CATEGORIAS).sort(([a], [b]) => (b === sugerida) - (a === sugerida)).map(([k, [ic, nombre, , color]]) => h('button', {
          type: 'button', 'aria-current': (mov?.categoria ?? sugerida) === k ? 'true' : null, onclick: () => guardar(k),
        }, punto(ic, color), nombre))),
      h('details', {},
        h('summary', {}, esGasto ? 'Más opciones (nota, hormiga)' : 'Agregar una nota'),
        h('label', { for: 'c-nota' }, 'Nota'), nota,
        esGasto && h('label', { for: 'c-hormiga' }, '¿Es gasto hormiga?'), esGasto && marca),
      !esGasto && h('div', { class: 'botones' }, h('button', { type: 'button', class: 'principal', onclick: () => guardar() }, 'Guardar ingreso')),
    ].filter(Boolean));
  };

  const pestana = (valor, rotulo) => h('button', {
    type: 'button', 'aria-pressed': String(tipo === valor),
    onclick: ev => {
      tipo = valor;
      for (const b of ev.target.parentNode.children) b.setAttribute('aria-pressed', String(b === ev.target));
      pintar();
      monto.focus();
    },
  }, rotulo);

  pintar();
  abrirHoja(mov ? 'Editar' : 'Anotar',
    h('div', { class: 'pestanas segmento' }, pestana('gasto', 'Gasto'), pestana('ingreso', 'Ingreso extra')),
    h('div', { class: 'importe' }, h('label', { for: 'c-monto' }, 'Monto en soles'), h('span', { 'aria-hidden': 'true' }, 'S/'), monto), error,
    h('div', { class: 'fechas', role: 'group', 'aria-label': '¿Cuándo?' }, botonesFecha), fecha, cuerpo,
    mov && botonBorrar('¿Borrar este movimiento?', () => quitar('movimientos', mov.id)));
  monto.focus(); // dentro del mismo toque, así Android abre el teclado
}

const filaMovimiento = m => {
  const [ic, nombre, , color] = m.tipo === 'ingreso' ? INGRESO : categoria(m.categoria);
  return fila({ ic, color, titulo: nombre, sub: [m.nota, m.hormiga && 'Hormiga'].filter(Boolean).join(' · '),
    valor: h('span', { class: m.tipo === 'ingreso' ? 'bien' : null }, (m.tipo === 'ingreso' ? '+ ' : '') + soles(m.monto)),
    alTocar: () => hojaMovimiento(m) });
};
const recientes = () => [...estado.movimientos].reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));
function porDia(movs) {
  const hoy = fechaHoy();
  const dias = new Map();
  for (const m of movs) dias.set(m.fecha, [...dias.get(m.fecha) ?? [], m]);
  return [...dias].flatMap(([f, del]) => [
    h('h3', { class: 'fecha-grupo' }, f === hoy ? 'Hoy' : f === sumarDias(hoy, -1) ? 'Ayer' : corta(f, { weekday: 'long', day: 'numeric', month: 'short' })),
    lista(del.map(filaMovimiento)),
  ]);
}

// ---------- importar de Yape o banco ----------
const VISIBLES = 200;

function hojaImportar() {
  const error = h('p', { class: 'error', role: 'alert' });
  const archivo = h('input', {
    id: 'c-reporte', type: 'file', accept: '.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,text/comma-separated-values',
    onchange: async () => {
      const elegido = archivo.files[0];
      archivo.value = '';
      if (!elegido) return;
      error.textContent = 'Leyendo…';
      try {
        const leido = interpretar(await leerArchivo(elegido), estado.movimientos);
        if (hoja.open && archivo.isConnected) vistaPrevia(leido); // si cerraste la hoja, no la reabro
      } catch (e) {
        error.textContent = e.message;
      }
    },
  });
  abrirHoja('Importar de Yape o banco',
    h('p', {}, 'En Yape: entra a tus movimientos, toca el icono de correo y envíatelos. Descarga el Excel y elígelo aquí.'),
    h('p', { class: 'suave' }, 'Si tu Yape se ve distinto, busca “movimientos” o “reporte”. También sirve el Excel o CSV de tu banco. El archivo no sale de tu celular.'),
    h('label', { for: 'c-reporte' }, 'Tu reporte (.xlsx o .csv)'), archivo, error);
}

function vistaPrevia({ movimientos, omitidas }) {
  const guardados = new Set(estado.movimientos.map(m => m.id));
  // Cada movimiento anotado a mano explica como mucho uno del reporte.
  const aMano = new Map();
  const clave = m => `${m.fecha}|${m.monto}|${m.tipo}`;
  for (const m of estado.movimientos) if (!m.id.startsWith('imp-')) aMano.set(clave(m), (aMano.get(clave(m)) ?? 0) + 1);
  const items = movimientos.filter(m => !guardados.has(m.id))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
    .map(mov => {
      const quizas = aMano.get(clave(mov)) > 0;
      if (quizas) aMano.set(clave(mov), aMano.get(clave(mov)) - 1);
      return { mov, quizas, marcado: mov.tipo === 'gasto' && !quizas, casilla: null };
    });

  const guardar = h('button', { type: 'button', class: 'principal' });
  const contar = () => {
    const n = items.filter(x => x.marcado).length;
    guardar.textContent = `Guardar ${plural(n, 'movimiento', 'movimientos')}`;
    guardar.disabled = !n;
  };
  guardar.addEventListener('click', () => {
    const elegidos = items.filter(x => x.marcado).map(x => x.mov).reverse(); // del más antiguo al más nuevo
    const ids = new Set();
    if (!cambiar(e => {
      const ya = new Set(e.movimientos.map(m => m.id));
      for (const m of elegidos) if (!ya.has(m.id)) { e.movimientos.push(m); ids.add(m.id); }
    })) return;
    cerrarHoja();
    toast(`Guardados ${ids.size}`, () => cambiar(e => { e.movimientos = e.movimientos.filter(m => !ids.has(m.id)); }));
  });

  const renglon = x => {
    const { mov } = x;
    const gasto = mov.tipo === 'gasto';
    x.casilla = h('input', { type: 'checkbox', checked: x.marcado, onchange: () => { x.marcado = x.casilla.checked; contar(); } });
    const elegir = gasto && h('select', {
      'aria-label': `Categoría de ${mov.nota || 'este gasto'}`, value: CATEGORIAS[mov.categoria] ? mov.categoria : 'otros',
      onchange: () => { mov.categoria = elegir.value; mov.hormiga = CATEGORIAS[elegir.value][2]; },
    }, Object.entries(CATEGORIAS).map(([k, [, nombre]]) => h('option', { value: k }, nombre)));
    return h('li', {},
      h('label', { class: 'importado' }, x.casilla,
        h('span', { class: 'detalle' }, mov.nota || (gasto ? 'Gasto' : 'Ingreso'),
          h('span', { class: 'suave' }, verFecha(mov.fecha) + (x.quizas ? ' · quizá ya lo anotaste' : ''))),
        h('span', { class: gasto ? 'valor' : 'valor bien' }, (gasto ? '− ' : '+ ') + soles(mov.monto))),
      elegir);
  };

  const gastos = items.filter(x => x.mov.tipo === 'gasto');
  const ingresos = items.length - gastos.length;
  const repetidos = movimientos.length - items.length;
  const motivos = new Map();
  for (const o of omitidas) motivos.set(o.motivo, [...motivos.get(o.motivo) ?? [], o.fila]);
  const todos = ingresos > 0 && h('input', {
    type: 'checkbox',
    onchange: () => {
      for (const x of items) if (x.mov.tipo === 'ingreso' && !x.quizas) {
        x.marcado = todos.checked;
        if (x.casilla) x.casilla.checked = x.marcado;
      }
      contar();
    },
  });
  contar();
  abrirHoja('Revisa antes de guardar',
    h('p', {}, h('strong', {}, items.length
      ? `${plural(gastos.length, 'gasto', 'gastos')} por ${soles(gastos.reduce((t, x) => t + x.mov.monto, 0))} · ${plural(ingresos, 'ingreso', 'ingresos')}`
      : 'No hay movimientos nuevos.')),
    repetidos > 0 && h('p', { class: 'suave' }, `${plural(repetidos, 'ya estaba guardado', 'ya estaban guardados')}.`),
    omitidas.length > 0 && h('div', { class: 'suave' },
      h('p', {}, `${plural(omitidas.length, 'fila no se pudo leer', 'filas no se pudieron leer')}:`),
      [...motivos].map(([motivo, filas]) => h('p', {}, `${motivo}: ${filas.length === 1 ? 'fila' : 'filas'} ${filas.slice(0, 5).join(', ')}${filas.length > 5 ? '…' : ''}`))),
    gastos.length > 0 && h('p', { class: 'suave' }, 'Si pagas gastos fijos o deudas por Yape, desmárcalos para no contarlos dos veces.'),
    todos && [h('label', { class: 'opcion' }, todos, 'Incluir ingresos'),
      h('p', { class: 'suave' }, 'No marques tu sueldo: ya está en Ajustes.')],
    h('ul', { class: 'lista' }, items.slice(0, VISIBLES).map(renglon)),
    items.length > VISIBLES && h('p', { class: 'suave' }, `Se muestran los ${VISIBLES} más recientes. Los otros ${items.length - VISIBLES} no se ven, pero se guardan igual si son gastos nuevos (o ingresos, si los incluyes).`),
    items.length > 0 && h('div', { class: 'botones guardar-importados' }, guardar));
}

// ---------- inicio ----------
function hojaMes(d) {
  abrirHoja('Cómo va tu mes',
    d.disponible < 0
      ? h('p', {}, 'Con lo anotado, el sueldo no cubre todo lo de este mes. Tranquilo: revisa tus cuotas, tu ahorro reservado y lo que se puede recortar.')
      : d.hoy < 0 && h('p', {}, 'No pasa nada: el resto del mes todavía alcanza. Mañana se reparte de nuevo.'),
    h('p', {}, d.disponible < 0 ? '' : `Te quedan ${soles(d.disponible)} hasta tu próximo sueldo. `, `Faltan ${plural(d.dias, 'día', 'días')} (${verFecha(d.fin)}).`),
    h('h3', {}, '¿Cómo se calcula?'),
    h('dl', {}, [
      [d.cuadre ? `Tu dinero el ${verFecha(d.cuadre.fecha)}` : 'Sueldo', d.base], ['+ Ingresos extra', d.ingresos], ['− Gastos fijos', d.fijos],
      ['− Cuotas y pago extra de deudas', d.reservaDeudas], ['− Ahorro apartado', d.reservaAhorro],
      ['− Gastos anotados', d.gastos], ['= Te queda', d.disponible],
    ].map(([t, v]) => [h('dt', {}, t), h('dd', {}, soles(v))])),
    h('p', { class: 'suave' }, `Lo que te queda se reparte entre los ${plural(d.dias, 'día', 'días')} que faltan (contando hoy) y se resta lo que ya gastaste hoy.` + (d.cuadre ? ' Solo cuentan lo anotado y lo pendiente después de tu ajuste.' : '')),
    h('p', { class: 'suave' }, 'El arco es el dinero libre que te queda; la rayita, los días que faltan.'),
    boton('¿No cuadra? Ajustar con mi dinero real', hojaCuadre, 'enlace'));
}
const hojaCuadre = () => abrirHoja('Ajustar con mi dinero real', formCuadre('Guardar', () => { cerrarHoja(); toast('Ajustado con tu dinero real'); }));

function portadaInicio(hoy) {
  const d = disponible(estado, hoy);
  // El arco va junto a la cifra; en el centro, qué parte del dinero libre queda.
  const halo = (opciones, ...centro) => {
    const el = anillo({ arco: true, tam: 80, grosor: 8, ...opciones }, ...centro);
    el.classList.add('halo');
    return el;
  };
  if (!d.cuadre && !estado.ajustes.sueldo && !d.ingresos) {
    return portada('sangre azul', escena('normal'), h('h2', { class: 'globo ritmo' }, 'Falta tu sueldo'),
      h('p', { class: 'suave' }, 'Con él te digo cuánto gastar cada día.'),
      boton('Poner mi sueldo', () => { ir('ajustes'); hojaSueldo(); }, 'principal'));
  }
  const noAlcanza = d.disponible < 0;
  const pasado = !noAlcanza && d.hoy < 0;
  const { parte, marca } = ritmo(d);
  const [tono, color] = noAlcanza ? ['rojo', 'var(--rojo)'] : pasado ? ['ambar', 'var(--mostaza)'] : ['azul', 'var(--azul)'];
  const rotulo = noAlcanza ? 'Este mes te faltan' : pasado ? 'Hoy te pasaste por' : 'Hoy puedes gastar';
  const monto = noAlcanza ? -d.disponible : Math.abs(d.hoy);
  const frase = noAlcanza ? 'No alcanza para todo' : pasado ? 'Mañana se reparte de nuevo' : parte < marca - 0.1 ? 'Vas un poco rápido' : 'Vas bien';
  return portada('sangre ' + tono + (frase === 'Vas bien' ? ' va-bien' : ''),
    escena(noAlcanza || pasado ? 'preocupada' : frase === 'Vas bien' ? 'feliz' : 'normal'),
    h('p', { class: 'globo ritmo' }, frase),
    h('span', { class: 'etiqueta' }, rotulo), cifra(monto),
    h('div', { class: 'fila-halo' },
      halo({ parte, marca, color, titulo: `${rotulo} ${soles(monto)}. ${frase}.` },
        h('strong', {}, `${Math.round(parte * 100)}%`), h('small', {}, 'libre')),
      h('div', {},
        h('p', { class: 'suave' }, noAlcanza ? '' : `Quedan ${soles(d.disponible)} · `, `${noAlcanza ? (d.dias === 1 ? 'Falta' : 'Faltan') : d.dias === 1 ? 'falta' : 'faltan'} ${plural(d.dias, 'día', 'días')}`),
        boton('Ver detalle', () => hojaMes(d), 'enlace'))));
}

// Con una sola opción se va directo; con varias se elige; sin ninguna, a la sección donde se crea.
function elegir(titulo, opciones, usar, seccionVacia) {
  if (!opciones.length) return ir(seccionVacia);
  if (opciones.length === 1) return usar(opciones[0].x);
  abrirHoja(titulo, lista(opciones.map(o => fila({ ...o, alTocar: () => usar(o.x) }))));
}

function accesos() {
  const pagar = () => elegir('¿Qué deuda pagaste?', estado.deudas.filter(d => d.saldo > 0).map(d => ({ x: d.id, ic: ICONOS_DEUDA[d.tipo], titulo: d.nombre, valor: soles(d.saldo) })), hojaPago, 'deudas');
  const aportar = () => elegir('¿A qué meta?', estado.metas.map(m => ({ x: m, ic: 'objetivo', titulo: m.nombre, valor: soles(saldoMeta(estado, m.id)) })), m => hojaAporte(m, 1), 'ahorro');
  return h('div', { class: 'accesos', role: 'group', 'aria-label': 'Accesos rápidos' }, [
    ['Gasto', 'sale', () => hojaMovimiento()], ['Ingreso', 'entra', () => hojaMovimiento(null, null, 'ingreso')],
    ['Pagar', 'billete', pagar], ['Aportar', 'hucha', aportar], ['Importar', 'recibo', hojaImportar],
  ].map(([rotulo, ic, alTocar]) => h('button', { type: 'button', onclick: alTocar }, punto(ic), rotulo)));
}

function semana(hoy) {
  const d = disponible(estado, hoy);
  const diario = d.hoy + d.gastadoHoy; // lo que tocaba gastar hoy antes de anotar nada
  const puntos = gastoPorDia(estado, hoy).map(x => ({
    valor: x.total, texto: soles(x.total), actual: x.fecha === hoy,
    etiqueta: x.fecha === hoy ? 'Hoy' : corta(x.fecha, { weekday: 'short' }).replace('.', ''),
  }));
  return modulo('Últimos 7 días', null, barras({
    puntos, titulo: 'Gasto de los últimos 7 días', alto: 120,
    limite: estado.ajustes.sueldo || d.cuadre ? Math.max(0, diario) || null : null,
    textoLimite: `Por día ${soles(diario)}`,
  }));
}

function enQueSeVa(hoy) {
  const todas = gastoPorCategoria(estado, hoy);
  if (!todas.length) return null;
  const filas = cuantas => h('ul', { class: 'reparto' }, todas.slice(0, cuantas).map(([k, v]) => {
    const [ic, nombre, , color] = categoria(k);
    const raya = h('span', { class: 'raya', 'aria-hidden': 'true' }, h('span'));
    raya.firstChild.style.width = `${(v / todas[0][1]) * 100}%`;
    return h('li', {}, punto(ic, color), h('span', { class: 'detalle' }, h('span', { class: 'linea' }, h('span', {}, nombre), h('strong', {}, soles(v))), raya));
  }));
  return modulo('En qué se va', todas.length > 5 && ['Ver todo', () => abrirHoja('En qué se va este mes', filas(todas.length))], filas(5));
}

function proximos(hoy) {
  const pagos = proximosPagos(estado, hoy);
  return pagos.length > 0 && modulo('Próximos pagos', null, h('ul', { class: 'pagos' }, pagos.map(p => h('li', {},
    h('button', { type: 'button', class: p.vencido ? 'vencido' : null, onclick: () => hojaPago(p.id) },
      punto(ICONOS_DEUDA[porId(estado.deudas, p.id).tipo], p.vencido ? 'var(--rojo)' : null),
      h('span', {}, p.nombre), h('strong', {}, soles(p.falta)),
      h('span', { class: p.vencido ? 'error' : 'suave' },
        p.vencido ? `Vencido (era el ${verFecha(p.fecha)})` : p.dias === 0 ? 'Vence hoy' : `${enCuanto(p.dias)} · ${verFecha(p.fecha)}`))))));
}

let masMes = false; // «Más de este mes» sigue abierto al repintar
function vistaInicio() {
  const hoy = fechaHoy();
  const hayDatos = estado.ajustes.sueldo || estado.movimientos.length || estado.deudas.length || estado.metas.length || estado.gastosFijos.length;
  const desdeCopia = estado.ultimaCopia ?? estado.creado;
  const movs = recientes();
  const extras = [movs.length > 0 && semana(hoy), enQueSeVa(hoy), estado.movimientos.length > 0 && moduloHormiga(hoy)].filter(Boolean);
  return [
    h('h1', { class: 'solo-lector' }, 'Mis Finanzas'),
    portadaInicio(hoy),
    accesos(),
    (hayDatos || gym.tieneDatos()) && desdeCopia && diasEntre(desdeCopia, hoy) >= 14 && h('section', { class: 'aviso-copia' },
      punto('alerta', 'var(--mostaza)'), h('p', {}, 'Hace rato que no guardas una copia.'), boton('Guardar copia', guardarCopia)),
    proximos(hoy),
    h('div', { class: 'mosaicos' }, bot.mosaico(), gym.tarjetaInicio()),
    extras.length > 0 && h('details', { class: 'mas-mes', open: masMes, ontoggle: e => { masMes = e.target.open; } }, h('summary', {}, 'Más de este mes'), extras),
    modulo('Movimientos', movs.length > 0 && [`Ver todos (${movs.length})`, () => abrirHoja('Todos los movimientos', porDia(recientes()))],
      movs.length ? porDia(movs.slice(0, 3))
        : vacioCaja(null, 'Sin movimientos todavía', 'Toca el botón + cada vez que gastes.', boton('Anotar un gasto', () => hojaMovimiento(), 'principal'))),
  ];
}

function moduloHormiga(hoy) {
  const x = hormiga(estado, hoy);
  const limite = estado.ajustes.limiteHormiga;
  const avance = () => [barra(x.total, limite, 'Gasto hormiga frente a tu límite', x.total > limite),
    h('span', { class: x.total > limite ? 'error' : 'suave' }, x.total > limite ? `Pasaste tu límite de ${soles(limite)} por ${soles(x.total - limite)}.` : `Te quedan ${soles(limite - x.total)} de tu límite de ${soles(limite)}.`)];
  return h('button', { type: 'button', class: 'hormiga', onclick: () => hojaHormiga(hoy, x, limite > 0 && avance()) },
    punto('bicho', 'var(--mostaza)'),
    h('span', { class: 'detalle' }, 'Gastos hormiga', h('span', { class: 'suave' }, `${plural(x.veces, 'gasto', 'gastos')} este mes`)),
    h('strong', {}, soles(x.total)),
    limite > 0 && h('span', { class: 'ancho' }, avance()));
}

function hojaHormiga(hoy, x, avance) {
  const alMes = x.anual ? Math.round(x.anual / 12) : 0;
  let efecto = null;
  if (alMes && estado.deudas.some(d => d.saldo > 0)) {
    const r = efectoExtra(estado, alMes);
    const antes = `Si esos ${soles(alMes)} al mes fueran a tus deudas, `;
    if (r.meses > 0 || r.interes > 0) {
      efecto = antes + [r.meses > 0 && `terminarías ${plural(r.meses, 'mes', 'meses')} antes`, r.interes > 0 && `ahorrarías ${soles(r.interes)} de interés`].filter(Boolean).join(' y ') + '.';
    } else if (r.antes.estado === 'nunca' && r.despues.estado === 'ok') {
      efecto = antes + `terminarías de pagarlas en ${mesDentroDe(r.despues.meses)}.`;
    }
  }
  abrirHoja('Gastos hormiga',
    h('p', {}, h('strong', { class: 'mostaza' }, soles(x.total)), ` este mes, en ${plural(x.veces, 'gasto', 'gastos')}`),
    avance,
    x.top.length > 0 && [h('h3', {}, 'Lo que más suma'), lista(x.top.map(([k, v]) => fila({ ic: categoria(k)[0], color: categoria(k)[3], titulo: categoria(k)[1], valor: soles(v) })))],
    x.anual === null
      ? h('p', { class: 'suave' }, 'Anota durante una semana y te diré cuánto suma en un año.')
      : x.anual > 0 && h('p', {}, 'A este ritmo son ', h('strong', {}, soles(x.anual)), ' al año.'),
    efecto && h('p', {}, h('strong', {}, efecto)));
}

// ---------- deudas ----------
const leerTea = v => Number(v.trim().replace(',', '.').replace('%', '') || 0);

function notaCuota(d) {
  const { interes, capital } = repartoCuota(d);
  if (capital < 0) return h('p', { class: 'error' }, `Con esta cuota la deuda crece: el interés es ${soles(interes)} al mes.`);
  if (capital === 0 && interes > 0) return h('p', { class: 'error' }, 'Con esta cuota la deuda no baja: todo se va en intereses.');
  return d.cuota > 0 && d.saldo > 0 && h('p', {}, `De tu cuota de ${soles(d.cuota)}, ${soles(interes)} son intereses y ${soles(capital)} bajan la deuda.`);
}

function hojaDeuda(deuda) {
  const aviso = h('div', { role: 'status' });
  const revisarCuota = form => {
    const v = Object.fromEntries(new FormData(form));
    const saldo = parsearMonto(v.saldo, { cero: true });
    const cuota = v.cuota.trim() ? parsearMonto(v.cuota, { cero: true }) : null;
    const tea = leerTea(v.tea);
    const listo = saldo !== null && cuota !== null && tea >= 0 && tea <= 1000;
    aviso.replaceChildren(...[listo && notaCuota({ saldo, cuota, tea })].filter(Boolean));
  };
  const form = formulario([
    deuda && h('p', { class: 'suave' }, 'La app no suma intereses sola: copia el saldo de tu estado de cuenta para mantenerlo al día.'),
    campo('nombre', 'Nombre', { value: deuda?.nombre ?? '', placeholder: 'Ej.: Tarjeta del banco' }),
    selector('tipo', 'Tipo', TIPOS, deuda?.tipo ?? 'tarjeta'),
    campoMonto('saldo', 'Cuánto debes hoy', deuda ? String(deuda.saldo / 100) : ''),
    campoMonto('cuota', 'Cuota mensual o pago mínimo', texto(deuda?.cuota), 'Si no tiene cuota fija, deja 0.'),
    campo('tea', 'TEA (% al año)', { inputmode: 'decimal', value: deuda ? String(deuda.tea) : '', placeholder: '0' },
      'Está en tu estado de cuenta, contrato o cronograma de pagos. Si no la sabes, deja 0 (el cálculo saldrá optimista).'),
    aviso,
    campo('diaPago', 'Día de pago (opcional)', { inputmode: 'numeric', value: deuda?.diaPago ?? '', placeholder: '1 a 31' }),
  ], 'Guardar', intentar(v => {
    if (!v.nombre.trim()) return 'Ponle un nombre a la deuda.';
    const saldo = montoDe(v.saldo, 'cuánto debes', Boolean(deuda));
    if (!v.saldo.trim()) return 'Escribe cuánto debes hoy.';
    const tea = leerTea(v.tea);
    if (!Number.isFinite(tea) || tea < 0 || tea > 1000) return 'La TEA debe ser un número entre 0 y 1000.';
    const ok = guardarItem('deudas', {
      id: deuda?.id ?? nuevoId(), nombre: v.nombre.trim(), tipo: v.tipo, saldo,
      inicial: Math.max(saldo, deuda?.inicial ?? 0), tea, cuota: montoDe(v.cuota, 'la cuota', true),
      diaPago: v.diaPago.trim() ? diaDe(v.diaPago) : null,
    });
    if (ok) { cerrarHoja(); toast('Deuda guardada'); }
  }));
  form.addEventListener('input', () => revisarCuota(form));
  revisarCuota(form);
  abrirHoja(deuda ? 'Editar deuda' : 'Nueva deuda', form, deuda && botonBorrar(`¿Borrar la deuda "${deuda.nombre}"? Los pagos que ya hiciste este mes se siguen contando como gastados.`,
    () => quitar('deudas', deuda.id)));
}

function hojaPago(id) {
  const deuda = porId(estado.deudas, id);
  const hoy = fechaHoy();
  const c = ciclo(hoy, estado.ajustes.diaPago);
  const pagado = estado.pagos.filter(p => p.deudaId === id && p.fecha >= c.inicio && p.fecha < c.fin).reduce((t, p) => t + p.monto, 0);
  const sugerido = Math.min(Math.max(0, deuda.cuota - pagado), deuda.saldo);
  abrirHoja(`Pagar ${deuda.nombre}`, formulario([
    h('p', {}, `Debes ${soles(deuda.saldo)}.`),
    campoMonto('monto', 'Cuánto pagaste', texto(sugerido), null, { class: 'monto' }),
    campo('fecha', 'Fecha', { type: 'date', value: hoy, max: hoy }),
  ], 'Registrar pago', intentar(v => {
    const monto = montoDe(v.monto, 'el monto');
    if (monto > deuda.saldo) return `No puedes pagar más de lo que debes (${soles(deuda.saldo)}).`;
    const pago = { id: nuevoId(), deudaId: id, monto, fecha: v.fecha || hoy, creado: Date.now() };
    const ok = cambiar(e => {
      e.pagos.push(pago);
      porId(e.deudas, id).saldo -= monto;
    });
    if (ok) { cerrarHoja(); toast(`Pago de ${soles(monto)} guardado`, () => borrarPago(pago.id)); }
  })));
}

function borrarPago(id) {
  cambiar(e => {
    const pago = porId(e.pagos, id);
    if (!pago) return;
    const deuda = porId(e.deudas, pago.deudaId);
    if (deuda) {
      deuda.saldo += pago.monto;
      deuda.inicial = Math.max(deuda.inicial, deuda.saldo);
    }
    e.pagos = e.pagos.filter(p => p !== pago);
  });
}

function tarjetaDeuda(d) {
  return h('li', {}, h('button', { type: 'button', class: `deuda ${d.tipo}`, onclick: () => hojaDetalleDeuda(d.id) },
    h('span', { class: 'cabeza' }, punto(ICONOS_DEUDA[d.tipo]), h('span', { class: 'detalle' }, d.nombre, h('span', { class: 'suave' }, TIPOS[d.tipo]))),
    h('strong', {}, soles(d.saldo)),
    barra(d.inicial - d.saldo, d.inicial, `Avance de ${d.nombre}`),
    h('span', { class: 'pie' }, d.saldo
      ? [h('span', {}, `Cuota ${soles(d.cuota)}`), d.diaPago && h('span', {}, `Vence el día ${d.diaPago}`)]
      : h('span', { class: 'bien' }, '¡Pagada!'))));
}

function hojaDetalleDeuda(id) {
  const d = porId(estado.deudas, id);
  if (!d) return cerrarHoja();
  const pagos = estado.pagos.filter(p => p.deudaId === d.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  abrirHoja(d.nombre,
    h('div', { class: 'resumen' }, h('span', { class: 'etiqueta' }, d.saldo ? 'Debes' : '¡Pagada!'), cifra(d.saldo),
      h('p', { class: 'suave' }, `${TIPOS[d.tipo]} · TEA ${d.tea}%${d.diaPago ? ` · paga el día ${d.diaPago}` : ''}`)),
    barra(d.inicial - d.saldo, d.inicial, `Avance de ${d.nombre}`),
    h('p', { class: 'suave' }, `Pagado ${soles(d.inicial - d.saldo)} de ${soles(d.inicial)} · cuota ${soles(d.cuota)}`),
    d.saldo > 0 && notaCuota(d),
    h('div', { class: 'botones' },
      d.saldo > 0 && boton('Pagar', () => hojaPago(d.id), 'principal'),
      boton('Actualizar / Editar', () => hojaDeuda(d))),
    pagos.length > 0 && [h('h3', {}, `Pagos (${pagos.length})`),
      h('ul', { class: 'lista' }, pagos.map(p => h('li', { class: 'fila' },
        h('span', {}, `${verFecha(p.fecha)} · ${soles(p.monto)}`),
        h('button', {
          type: 'button', class: 'peligro', 'aria-label': `Borrar pago de ${soles(p.monto)}`,
          onclick: () => { if (confirm('¿Borrar este pago? La deuda vuelve a subir.')) { borrarPago(p.id); hojaDetalleDeuda(id); } },
        }, 'Borrar'))))]);
}

// Los planes que se comparan salen todos de las deudas vivas y del pago extra guardado.
function planes() {
  const { extraDeuda, metodo } = estado.ajustes;
  const vivas = estado.deudas.filter(d => d.saldo > 0);
  return { vivas, plan: simular(vivas, extraDeuda, metodo), extraDeuda, metodo };
}

function textosPlan() {
  const { vivas, plan, extraDeuda, metodo } = planes();
  const avalancha = simular(vivas, extraDeuda, 'avalancha');
  const bola = simular(vivas, extraDeuda, 'bolaNieve');
  let diferencia = '';
  if (avalancha.estado === 'ok' && bola.estado === 'ok') {
    const interes = bola.interes - avalancha.interes;
    const meses = bola.meses - avalancha.meses;
    diferencia = interes || meses
      ? `Con «Ahorra más intereses» pagas ${soles(avalancha.interes)} de interés; con «Termina primero las pequeñas», ${soles(bola.interes)}.` + (meses ? ` Diferencia de tiempo: ${plural(Math.abs(meses), 'mes', 'meses')}.` : '')
      : 'Con tus deudas, las dos formas dan el mismo resultado.';
  }
  const minimos = soloMinimos(vivas);
  let comparacion = '';
  if (plan.estado === 'ok' && minimos.estado === 'nunca') {
    comparacion = 'Si pagas solo lo mínimo, no terminas de pagar nunca. Con tu plan sí sales.';
  } else if (plan.estado === 'ok') {
    const meses = minimos.meses - plan.meses;
    const interes = minimos.interes - plan.interes;
    comparacion = meses > 0 || interes > 0
      ? 'Frente a pagar solo lo mínimo, tu plan ' + [meses > 0 && `termina ${plural(meses, 'mes', 'meses')} antes`, interes > 0 && `te ahorra ${soles(interes)} de interés`].filter(Boolean).join(' y ') + '.'
      : 'Por ahora tu plan termina igual que pagando solo lo mínimo. Con un pago extra saldrías antes.';
  }
  const optimista = vivas.filter(d => d.tea === 0 && d.tipo !== 'personal').map(d => d.nombre);
  return [
    plan.estado === 'ok' && h('p', {}, `En ${plural(plan.meses, 'mes', 'meses')}, pagando ${soles(plan.interes)} de interés. ${comparacion}`),
    diferencia && h('p', {}, diferencia),
    optimista.length > 0 && h('p', { class: 'suave' }, `Falta la TEA de: ${optimista.join(', ')}. Por eso el cálculo sale optimista.`),
    h('p', { class: 'suave' }, 'Paga la cuota de todas y manda a la primera del orden lo que te sobre.'),
  ];
}

function hojaPlan() {
  const salida = h('div', { role: 'status' });
  const pintar = () => salida.replaceChildren(...textosPlan().filter(Boolean));
  const opcion = (valor, rotulo) => h('label', { class: 'opcion' }, h('input', {
    type: 'radio', name: 'metodo', checked: estado.ajustes.metodo === valor,
    onchange: () => { if (cambiar(e => { e.ajustes.metodo = valor; })) pintar(); },
  }), rotulo);
  // La hoja no se redibuja al guardar, así que el teclado no se pierde.
  const extra = h('input', {
    id: 'c-extra', class: 'dinero', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: texto(estado.ajustes.extraDeuda),
    oninput: () => {
      const c = extra.value.trim() ? parsearMonto(extra.value, { cero: true }) : 0;
      if (c !== null && cambiar(e => { e.ajustes.extraDeuda = c; })) pintar();
    },
  });
  pintar();
  abrirHoja('Plan de pago',
    h('fieldset', {}, h('legend', {}, '¿Cómo quieres salir?'),
      opcion('avalancha', 'Ahorra más intereses'), opcion('bolaNieve', 'Termina primero las pequeñas')),
    h('label', { for: 'c-extra' }, 'Pago extra al mes (opcional)', h('small', {}, 'Lo que puedas poner además de las cuotas. Se aparta de lo que puedes gastar.')), extra,
    salida);
}

function ordenDePago() {
  const { vivas, plan, metodo } = planes();
  const primera = ordenar(vivas, metodo)[0];
  const orden = plan.estado === 'ok' ? [...plan.orden].sort((a, b) => a.mes - b.mes) : ordenar(vivas, metodo);
  return modulo('Orden de pago', ['Cambiar plan', hojaPlan],
    h('p', {}, h('strong', {}, `Ataca primero: ${primera.nombre}`), h('span', { class: 'suave bloque' }, metodo === 'avalancha'
      ? `Es la que más interés cobra (TEA ${primera.tea}%).`
      : `Es la más pequeña (${soles(primera.saldo)}): la terminas pronto.`)),
    h('ol', { class: 'tiempo' }, orden.map(o => h('li', { class: o.id === primera.id ? 'primera' : null },
      h('span', {}, o.nombre), o.mes && h('span', { class: 'suave' }, `termina en ${mesDentroDe(o.mes)}`)))));
}

function portadaDeudas(total) {
  const { vivas, plan } = planes();
  const rotulo = [h('span', { class: 'etiqueta' }, 'Debes en total'), cifra(total)];
  if (!vivas.length) return portada('azul', rotulo, h('h2', {}, '¡No debes nada!'));
  if (plan.estado !== 'ok') {
    const malas = vivas.filter(d => plan.sinCubrir.includes(d.id)).map(d => d.nombre);
    return portada('rojo', rotulo,
      h('h2', {}, 'Así como va, no se termina de pagar'),
      h('p', { class: 'suave' }, malas.length ? `La cuota no cubre ni el interés en: ${malas.join(', ')}.` : 'Tardaría más de 50 años.'),
      boton('Ver qué hacer', () => abrirHoja('Qué puedes hacer',
        h('p', {}, 'Prueba poner un pago extra, o pregunta a tu banco por una cuota mayor o una reprogramación.'),
        boton('Cambiar plan', hojaPlan, 'principal')), 'enlace'));
  }
  return portada('azul', rotulo,
    h('p', { class: 'salida' }, 'Sales en ', h('strong', {}, mesDentroDe(plan.meses))),
    curva({
      puntos: plan.historia.map((v, i) => ({ valor: v, etiqueta: mesCorto(i), texto: soles(v) })),
      titulo: 'Deuda proyectada mes a mes', alto: 120, desdeCero: true,
    }),
    boton('Ver detalle', () => abrirHoja('Tu plan', textosPlan()), 'enlace'));
}

function vistaDeudas() {
  const total = estado.deudas.reduce((t, d) => t + d.saldo, 0);
  const titulo = h('h1', { class: 'solo-lector' }, 'Deudas');
  if (!estado.deudas.length) {
    return [titulo, vacioCaja('normal', 'Sin deudas anotadas', 'Anota lo que debes y te armo un plan para salir.',
      boton('Agregar deuda', () => hojaDeuda(), 'principal', 'mas'))];
  }
  const vivas = estado.deudas.some(d => d.saldo > 0);
  return [
    titulo,
    portadaDeudas(total),
    h('div', { class: 'botones' },
      vivas && boton('Dinero extra', hojaDineroExtra, null, 'regalo'),
      boton('Agregar deuda', () => hojaDeuda(), null, 'mas')),
    modulo('Tus deudas', null, h('ul', { class: 'deudas' }, estado.deudas.map(tarjetaDeuda))),
    vivas && ordenDePago(),
  ];
}

function hojaDineroExtra() {
  const salida = h('div', { role: 'status' });
  const monto = h('input', {
    id: 'c-bono', class: 'monto dinero', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', autofocus: true,
    oninput: () => {
      const c = parsearMonto(monto.value);
      const r = c === null ? null : dineroExtra(estado, c);
      if (!r) return salida.replaceChildren();
      const libre = r.despues.estado === 'sinDeudas';
      const ganancia = [r.meses > 0 && `terminas ${plural(r.meses, 'mes', 'meses')} antes`, r.interes > 0 && `ahorras ${soles(r.interes)} de interés`].filter(Boolean).join(' y ');
      salida.replaceChildren(h('section', { class: 'tarjeta' },
        h('h3', {}, 'Conviene ponerlo así'),
        h('ul', { class: 'lista' }, r.reparto.map(x => h('li', { class: 'fila' }, h('span', {}, x.nombre), h('span', { class: 'cifra' }, soles(x.monto))))),
        libre && h('p', {}, '¡Quedas libre de deudas!' + (r.sobra ? ` Y te sobran ${soles(r.sobra)}.` : '')),
        ganancia && h('p', {}, h('strong', {}, `Así ${ganancia}.`)),
        r.antes.estado === 'nunca' && !libre && h('p', {}, r.despues.estado === 'ok'
          ? `Con esto sí terminas de pagar: en ${mesDentroDe(r.despues.meses)}.`
          : 'Ayuda a bajar la deuda, pero con las cuotas actuales todavía no terminarías de pagar.')));
    },
  });
  abrirHoja('Me llegó un dinero extra',
    h('label', { for: 'c-bono' }, '¿Cuánto es?', h('small', {}, 'Gratificación, CTS, bono… Aquí solo se calcula, no se guarda nada.')),
    monto, salida);
  monto.focus();
}

// ---------- ahorro ----------
function hojaMeta(meta) {
  abrirHoja(meta ? 'Editar meta' : 'Nueva meta', formulario([
    campo('nombre', 'Nombre', { value: meta?.nombre ?? '', placeholder: 'Ej.: Viaje' }),
    campoMonto('objetivo', 'Cuánto quieres juntar', texto(meta?.objetivo)),
  ], 'Guardar', intentar(v => {
    if (!v.nombre.trim()) return 'Ponle un nombre a la meta.';
    if (guardarItem('metas', { id: meta?.id ?? nuevoId(), nombre: v.nombre.trim(), objetivo: montoDe(v.objetivo, 'el monto') })) cerrarHoja();
  })),
  meta && botonBorrar(`¿Borrar la meta "${meta.nombre}"? Su dinero deja de estar apartado.`, () => cambiar(e => {
    e.metas = e.metas.filter(m => m.id !== meta.id);
    e.aportes = e.aportes.filter(a => a.metaId !== meta.id);
  })));
}

function hojaAporte(meta, signo) {
  const tiene = saldoMeta(estado, meta.id);
  abrirHoja(`${signo > 0 ? 'Aportar a' : 'Retirar de'} ${meta.nombre}`, formulario([
    h('p', {}, `Tienes ${soles(tiene)} guardados.`),
    campoMonto('monto', 'Monto', '', null, { class: 'monto', autofocus: true }),
  ], signo > 0 ? 'Aportar' : 'Retirar', intentar(v => {
    const monto = montoDe(v.monto, 'el monto');
    if (signo < 0 && monto > tiene) return `Solo puedes retirar hasta ${soles(tiene)}.`;
    const aporte = { id: nuevoId(), metaId: meta.id, monto: signo * monto, fecha: fechaHoy(), creado: Date.now() };
    if (guardarItem('aportes', aporte)) { cerrarHoja(); toast(signo > 0 ? '¡Bien! Aporte guardado' : 'Retiro guardado'); }
  })));
}

const porciento = (tiene, objetivo) => Math.min(100, Math.floor((tiene / objetivo) * 100));
function anilloMeta(m, tam) {
  const tiene = saldoMeta(estado, m.id);
  const lista = tiene >= m.objetivo;
  const cuanto = estado.ajustes.ocultar ? '••' : `${porciento(tiene, m.objetivo)}%`;
  return anillo({ parte: tiene / m.objetivo, tam, grosor: tam > 100 ? 14 : 8, color: lista ? 'var(--bien)' : 'var(--azul)', titulo: `${m.nombre}: ${cuanto}` },
    h('strong', {}, cuanto));
}

function hojaDetalleMeta(m) {
  const tiene = saldoMeta(estado, m.id);
  abrirHoja(m.nombre,
    h('div', { class: 'resumen' }, anilloMeta(m, 160), cifra(tiene),
      h('p', { class: 'suave' }, tiene >= m.objetivo ? '¡Meta cumplida!' : `de ${soles(m.objetivo)} · faltan ${soles(m.objetivo - tiene)}`)),
    h('div', { class: 'botones' },
      boton('Aportar', () => hojaAporte(m, 1), 'principal'),
      h('button', { type: 'button', disabled: tiene <= 0, onclick: () => hojaAporte(m, -1) }, 'Retirar')),
    boton('Editar meta', () => hojaMeta(m), 'enlace'));
}

function hojaReserva() {
  abrirHoja('Ahorro de cada mes', formulario(
    campoMonto('ahorroMensual', 'Ahorro reservado cada mes', texto(estado.ajustes.ahorroMensual),
      'Se aparta antes de decirte cuánto puedes gastar. Cuando lo guardes de verdad, anótalo con «Aportar».'),
    'Guardar', intentar(v => {
      const c = montoDe(v.ahorroMensual, 'el monto', true);
      if (cambiar(e => { e.ajustes.ahorroMensual = c; })) { cerrarHoja(); toast('Guardado'); }
    })));
}
const filaReserva = () => fila({ ic: 'hucha', titulo: 'Apartado cada mes', sub: 'Se descuenta antes de calcular tu día', valor: soles(estado.ajustes.ahorroMensual), alTocar: hojaReserva });

function vistaAhorro() {
  const total = estado.aportes.reduce((t, a) => t + a.monto, 0);
  const objetivo = estado.metas.reduce((t, m) => t + m.objetivo, 0);
  return [
    h('h1', { class: 'solo-lector' }, 'Ahorro'),
    portada('azul', h('span', { class: 'etiqueta' }, 'Tienes guardado'), cifra(total),
      objetivo > 0 && h('p', { class: 'suave' }, `de ${soles(objetivo)} en ${plural(estado.metas.length, 'meta', 'metas')}`)),
    estado.metas.length
      ? modulo('Tus metas', ['Nueva meta', () => hojaMeta()], h('ul', { class: 'metas' }, estado.metas.map(m => {
        const tiene = saldoMeta(estado, m.id);
        return h('li', {},
          h('button', { type: 'button', class: 'meta', onclick: () => hojaDetalleMeta(m) },
            anilloMeta(m, 92), h('span', {}, m.nombre), h('strong', {}, soles(tiene)), h('span', { class: 'suave' }, `de ${soles(m.objetivo)}`)),
          h('button', { type: 'button', class: 'aportar', 'aria-label': `Aportar a ${m.nombre}`, onclick: () => hojaAporte(m, 1) }, icono('mas'), 'Aportar'));
      })))
      : vacioCaja('normal', 'Tu primer paso: un fondo de emergencia', 'Con S/ 1,000 guardados, un imprevisto no se vuelve deuda.',
        boton('Crear esta meta', () => guardarItem('metas', { id: nuevoId(), nombre: 'Fondo de emergencia', objetivo: 100000 }), 'principal'),
        boton('Otra meta', () => hojaMeta(), 'enlace')),
    h('ul', { class: 'lista bloques' }, filaReserva()),
  ];
}

// ---------- ajustes y copias ----------
function formSueldo(rotulo, alTerminar, conLimite) {
  const a = estado.ajustes;
  return formulario([
    campoMonto('sueldo', 'Tu sueldo mensual (lo que recibes)', texto(a.sueldo)),
    campo('diaPago', '¿Qué día te pagan?', { inputmode: 'numeric', value: a.sueldo ? a.diaPago : '', placeholder: '1 a 31' },
      'Si te pagan a fin de mes, pon 31.'),
    conLimite && campoMonto('limite', 'Límite de gastos hormiga al mes (opcional)', texto(a.limiteHormiga)),
  ], rotulo, intentar(v => {
    const sueldo = montoDe(v.sueldo, 'el sueldo', true);
    const diaPago = v.diaPago.trim() ? diaDe(v.diaPago) : a.diaPago;
    const limite = conLimite ? montoDe(v.limite, 'el límite', true) : a.limiteHormiga;
    if (cambiar(e => Object.assign(e.ajustes, { sueldo, diaPago, limiteHormiga: limite }))) alTerminar();
  }));
}

function hojaFijo(fijo) {
  abrirHoja(fijo ? 'Editar gasto fijo' : 'Nuevo gasto fijo', formulario([
    campo('nombre', 'Nombre', { value: fijo?.nombre ?? '', placeholder: 'Ej.: Alquiler, luz, internet' }),
    campoMonto('monto', 'Cuánto es al mes', texto(fijo?.monto)),
  ], 'Guardar', intentar(v => {
    if (!v.nombre.trim()) return 'Ponle un nombre.';
    if (guardarItem('gastosFijos', { id: fijo?.id ?? nuevoId(), nombre: v.nombre.trim(), monto: montoDe(v.monto, 'el monto') })) cerrarHoja();
  })),
  fijo && botonBorrar('¿Borrar este gasto fijo?', () => quitar('gastosFijos', fijo.id)));
}

const seccionFijos = () => h('div', {},
  h('p', { class: 'suave' }, 'Se apartan solos cada mes: no los anotes como gasto. Las cuotas van en Deudas.'),
  estado.gastosFijos.length > 0 && h('ul', { class: 'lista bloques' }, estado.gastosFijos.map(f => fila({ ic: 'recibo', titulo: f.nombre, valor: soles(f.monto), alTocar: () => hojaFijo(f) }))),
  h('div', { class: 'botones' }, boton('Agregar gasto fijo', () => hojaFijo(), null, 'mas')));

const hojaSueldo = () => abrirHoja('Sueldo y límite', formSueldo('Guardar', () => { cerrarHoja(); toast('Guardado'); }, true));

function descargar(nombre, contenido) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
  h('a', { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function guardarCopia() {
  const nombre = `mis-finanzas-${fechaHoy()}.json`;
  const delGym = gym.paraCopia(); // null si sus datos están dañados
  const contenido = JSON.stringify({ ...estado, ultimaCopia: fechaHoy(), gym: delGym ?? undefined });
  const archivo = new File([contenido], nombre, { type: 'application/json' });
  let compartido = false;
  if (navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: 'Copia de Mis Finanzas' });
      compartido = true;
    } catch (e) {
      if (e.name === 'AbortError') return; // la persona canceló
    }
  }
  if (!compartido) descargar(nombre, contenido);
  cambiar(e => { e.ultimaCopia = fechaHoy(); });
  toast(compartido ? 'Copia enviada' : 'Copia guardada en Descargas');
  if (!delGym) avisar('La copia NO incluye el gimnasio porque sus datos están dañados.');
}

async function restaurar(input) {
  const archivo = input.files[0];
  input.value = '';
  if (!archivo) return;
  let copia, delGym;
  // Las dos partes se validan antes de escribir nada.
  try {
    if (archivo.size > 1e7) throw new Error('muy grande');
    const datos = JSON.parse(await archivo.text());
    copia = validar(datos);
    delGym = datos.gym === undefined ? null : validarGym(datos.gym);
  } catch {
    avisar('Ese archivo no es una copia válida de Mis Finanzas. No cambié nada.');
    return;
  }
  if (!confirm('¿Reemplazar todo lo que tienes ahora con esta copia?')) return;
  try {
    const anterior = localStorage.getItem(CLAVE);
    localStorage.setItem(CLAVE, JSON.stringify(copia));
    if (delGym && !gym.restaurar(delGym)) {
      if (anterior === null) localStorage.removeItem(CLAVE);
      else localStorage.setItem(CLAVE, anterior);
      throw new Error('sin espacio');
    }
  } catch {
    avisar('No se pudo restaurar: no hay espacio para guardar.');
    return;
  }
  estado = copia;
  danado = null;
  vista = 'inicio';
  cerrarHoja();
  render();
  toast('Copia restaurada');
}

const campoRestaurar = () => [
  h('label', { for: 'c-copia' }, 'Restaurar una copia'),
  h('input', { id: 'c-copia', type: 'file', accept: '.json,application/json', onchange: ev => restaurar(ev.target) }),
];

function borrarTodo() {
  // Desde la pantalla de datos dañados solo se borra finanzas: el gimnasio está sano.
  const todo = !danado;
  if (!confirm(todo ? '¿Borrar TODOS tus datos de este celular: finanzas, gimnasio y juego, y desconectar los bots? No se puede deshacer.'
    : '¿Borrar tus finanzas y empezar de cero? El gimnasio se queda. No se puede deshacer.')) return;
  localStorage.removeItem(CLAVE);
  if (todo) {
    gym.borrar();
    bot.borrar();
    juego.borrar();
  }
  estado = vacio();
  danado = null;
  vista = 'inicio';
  paso = 1;
  render();
}

function vistaAjustes() {
  const { sueldo, diaPago, limiteHormiga, ocultar } = estado.ajustes;
  const fijos = estado.gastosFijos.reduce((t, f) => t + f.monto, 0);
  return [
    h('h1', {}, 'Ajustes'),
    grupo('Perfil e ingresos',
      fila({ ic: 'billetera', titulo: 'Sueldo', sub: sueldo ? `Te pagan el día ${diaPago}` : 'Sin poner todavía', valor: soles(sueldo), alTocar: hojaSueldo }),
      fila({ ic: 'bicho', color: 'var(--mostaza)', titulo: 'Límite de gastos hormiga', valor: limiteHormiga ? soles(limiteHormiga) : 'No', alTocar: hojaSueldo }),
      fila({ ic: 'recibo', titulo: 'Gastos fijos', sub: plural(estado.gastosFijos.length, 'gasto', 'gastos'), valor: soles(fijos), alTocar: () => abrirHoja('Gastos fijos', seccionFijos()) }),
      filaReserva(),
      fila({ ic: 'billete', titulo: 'Ajustar con mi dinero real', sub: 'Si las cuentas no cuadran', alTocar: hojaCuadre })),
    grupo('Traer mis gastos',
      fila({ ic: 'recibo', titulo: 'Importar de Yape o banco', sub: 'Desde el Excel que te llega al correo', alTocar: hojaImportar })),
    grupo('Seguridad y privacidad',
      fila({ ic: ocultar ? 'ojoCerrado' : 'ojo', titulo: 'Ocultar montos', valor: ocultar ? 'Sí' : 'No', alTocar: alternarOjo, atributos: { 'aria-pressed': String(ocultar) } }),
      fila({ ic: 'candado', titulo: 'Tus datos', sub: 'Todo se queda en este celular' })),
    grupo('Copia de seguridad',
      fila({ ic: 'descargar', titulo: 'Guardar copia', sub: estado.ultimaCopia ? `Última copia: ${verFecha(estado.ultimaCopia)}` : 'Aún no guardas ninguna copia', alTocar: guardarCopia }),
      fila({ ic: 'restaurar', titulo: 'Restaurar una copia', alTocar: () => abrirHoja('Restaurar', h('p', { class: 'suave' }, 'Reemplaza lo que tienes ahora. Te lo preguntaré antes.'), campoRestaurar()) })),
    h('div', { class: 'botones borrar' }, boton('Borrar todo', borrarTodo, 'peligro', 'basura')),
  ];
}

function formCuadre(rotulo, alTerminar) {
  const hoy = fechaHoy();
  const previo = cuadreVigente(estado, hoy);
  const c = ciclo(hoy, estado.ajustes.diaPago);
  const yaPagada = d => previo?.deudasPagadas.includes(d.id) || (d.cuota > 0
    && estado.pagos.filter(p => p.deudaId === d.id && p.fecha >= c.inicio && p.fecha < c.fin).reduce((t, p) => t + p.monto, 0) >= d.cuota);
  const casilla = (name, texto, checked) => h('label', { class: 'opcion' }, h('input', { type: 'checkbox', name, checked }), texto);
  const casillas = [
    ...estado.gastosFijos.map(f => casilla('fijo:' + f.id, `${f.nombre} (${soles(f.monto)})`, previo?.fijosPagados.includes(f.id) ?? false)),
    ...estado.deudas.filter(d => d.saldo > 0).map(d => casilla('deuda:' + d.id, `Cuota de ${d.nombre} (${soles(d.cuota)})`, yaPagada(d))),
  ];
  return formulario([
    campoMonto('dinero', '¿Cuánto dinero tienes hoy?', '', 'Suma efectivo y cuentas. No cuentes lo que ya tienes guardado como ahorro.', { class: 'monto' }),
    casillas.length > 0 && h('fieldset', {}, h('legend', {}, '¿Qué ya pagaste este mes?'), casillas),
  ], rotulo, intentar(v => {
    if (!v.dinero.trim()) return 'Escribe cuánto dinero tienes hoy.';
    const dinero = montoDe(v.dinero, 'el monto', true);
    const marcados = prefijo => Object.keys(v).filter(k => k.startsWith(prefijo)).map(k => k.slice(prefijo.length));
    const cuadre = { momento: Date.now(), fecha: hoy, dinero, fijosPagados: marcados('fijo:'), deudasPagadas: marcados('deuda:') };
    if (cambiar(e => { e.cuadre = cuadre; })) alTerminar();
  }));
}

// ---------- primera vez y datos dañados ----------
function vistaBienvenida() {
  const avanzar = () => {
    if (paso < 4) { paso++; render(); scrollTo(0, 0); }
    else cambiar(e => { e.bienvenida = true; });
  };
  const saltar = boton('Saltar por ahora', avanzar, 'enlace saltar');
  const siguiente = h('div', { class: 'botones' }, boton('Siguiente', avanzar, 'principal'));
  const cabeza = (gesto, titulo) => h('header', { class: 'heroe sangre azul bienvenida' },
    h('div', { class: 'pasos-barra', 'aria-hidden': 'true' }, [1, 2, 3, 4].map(n => h('span', { class: n <= paso ? 'hecho' : null }))),
    escena(gesto), h('p', { class: 'etiqueta' }, `Paso ${paso} de 4`), h('h1', { class: 'titular' }, titulo));
  if (paso === 1) {
    return [cabeza('feliz', 'Hola. Vamos a ordenar tu plata, sin complicarnos.'), formSueldo('Siguiente', avanzar, false), saltar];
  }
  if (paso === 2) return [cabeza('normal', '¿Qué pagas fijo cada mes?'), seccionFijos(), siguiente, saltar];
  if (paso === 4) return [cabeza('feliz', 'Último paso: tu dinero de hoy'), formCuadre('Empezar', avanzar), saltar];
  return [cabeza('normal', '¿A quién le debes?'),
    estado.deudas.length > 0 && h('ul', { class: 'lista bloques' }, estado.deudas.map(d => fila({ ic: ICONOS_DEUDA[d.tipo], titulo: d.nombre, valor: soles(d.saldo), alTocar: () => hojaDeuda(d) }))),
    h('div', { class: 'botones' }, boton('Agregar deuda', () => hojaDeuda(), null, 'mas')),
    siguiente, saltar];
}

function vistaDanado() {
  return [
    vacioCaja('preocupada', 'No pude leer tus datos', 'No los he tocado. Primero descarga lo que hay y después restaura una copia que hayas guardado antes.',
      boton('Descargar datos dañados', () => descargar('mis-finanzas-danado.json', danado), 'principal', 'descargar')),
    campoRestaurar(),
    h('div', { class: 'botones borrar' }, boton('Empezar de cero', borrarTodo, 'peligro')),
  ];
}

// ---------- gimnasio y bot ----------
let seccion = 'finanzas'; // área de arriba: finanzas, bot o gym
const listo = () => !danado && estado.bienvenida;
const areaActual = () => (danado ? 'finanzas' : seccion); // bot y entreno no necesitan la bienvenida de finanzas
function mostrar(destino) {
  const entra = destino === 'bot' && seccion !== 'bot';
  seccion = destino;
  render();
  scrollTo(0, 0);
  if (entra && !danado && apartado !== 'arena') bot.entrar();
}
const gym = crearGimnasio({
  h, $, abrirHoja, cerrarHoja, toast, avisar, formulario, campo, selector, soles, fechaHoy, verFecha,
  plural, nuevoId, descargar, repintar: render,
  finanzas: () => estado,
  anotarGasto: () => hojaMovimiento(null, 'gym'),
  chica, mostrar,
});
// ---------- tarjetas de «Mis bots»: salen de este celular, nada se envía al panel ----------
function elegirFondo() {
  const usar = id => { cerrarHoja(); cambiar(e => { e.ajustes.metaEmergencia = id; }); };
  abrirHoja('Fondo de emergencia', estado.metas.length
    ? [h('p', { class: 'suave' }, 'Elige la meta que no quieres tocar.'),
      lista(estado.metas.map(m => fila({ ic: 'hucha', titulo: m.nombre, sub: `${soles(saldoMeta(estado, m.id))} de ${soles(m.objetivo)}`, alTocar: () => usar(m.id) })))]
    : [h('p', {}, 'Primero crea una meta en Ahorro para tu fondo de emergencia.'),
      boton('Ir a Ahorro', () => { cerrarHoja(); mostrar('finanzas'); ir('ahorro'); }, 'principal')]);
}

function tarjetaExcedente(cambio, deposito, hoy) {
  const x = excedenteBot(estado, hoy);
  const usd = x.libre !== null && cambio ? x.libre / 100 / cambio.usdpen : null;
  return h('section', { class: 'bot-modulo bot-excedente' }, h('h2', {}, 'Excedente de este mes'),
    x.libre !== null && [
      h('p', { class: 'bot-cifra-media' }, soles(x.libre)),
      usd !== null && h('p', {}, estado.ajustes.ocultar ? '≈ $ ••••' : `≈ $${usd.toFixed(2)}`),
      deposito && h('p', {}, h('strong', {}, usd === null ? 'Falta el tipo de cambio para compararlo con el depósito.'
        : `${usd >= deposito.usd ? 'Alcanza' : 'No alcanza'} para el depósito ficticio de $${deposito.usd} del día ${deposito.dia}.`)),
      x.falta > 0 && h('p', { class: 'suave' }, `Primero se descuenta lo que le falta a «${x.meta.nombre}»: ${soles(x.falta)}.`),
    ],
    !x.meta && h('p', { class: 'suave' }, 'Elige qué meta es tu fondo de emergencia. Solo cuenta como excedente lo que sobre después de completarla.'),
    x.sinIngreso && [h('p', { class: 'suave' }, 'Falta tu sueldo para calcularlo.'),
      boton('Poner mi sueldo', () => { mostrar('finanzas'); if (listo()) { ir('ajustes'); hojaSueldo(); } }, 'enlace')],
    boton(x.meta ? 'Cambiar fondo de emergencia' : 'Elegir fondo de emergencia', elegirFondo, 'enlace'),
    h('p', { class: 'suave bot-nota' }, 'El depósito es ficticio: aquí no se mueve dinero.'));
}

function tarjetaRachas(disciplina, hoy) {
  const entreno = gym.paraCopia(); // null si sus datos están dañados
  let arena = 0;
  try {
    const crudo = localStorage.getItem('misfinanzas-juego');
    if (crudo !== null) arena = rachaArena(validarJuego(JSON.parse(crudo)), hoy);
  } catch { arena = null; } // memoria bloqueada o juego dañado
  const cifraDe = (nombre, n, uno, varios) => h('li', {},
    h('strong', { class: 'bot-cifra-media' }, n ?? '—'), h('span', {}, nombre), h('span', { class: 'suave' }, n === 1 ? uno : varios));
  return h('section', { class: 'bot-modulo' }, h('h2', {}, 'Rachas'),
    h('ul', { class: 'bot-rachas' },
      cifraDe('Disciplina', disciplina?.dias, 'día sin tocar', 'días sin tocar'),
      cifraDe('Entreno', entreno && racha(entreno, hoy), 'semana', 'semanas'),
      cifraDe('Arena', arena, 'semana', 'semanas')),
    h('p', { class: 'suave bot-nota' }, 'Depositar no rompe la disciplina; parar o reanudar un bot a mano sí.'));
}

const bot = crearBot({
  h, $, abrirHoja, cerrarHoja, toast, formulario, campo, plural, repintar: render, escena,
  tarjetas: datos => {
    const hoy = fechaHoy();
    return [!danado && tarjetaExcedente(datos?.cambio, datos?.deposito, hoy), tarjetaRachas(datos?.disciplina, hoy)];
  },
  // lo que abre el bot (mosaico, enlace del panel) siempre va a «Mis bots»
  mostrar: destino => { apartado = 'bots'; mostrar(destino); },
  oculto: () => estado.ajustes.ocultar,
  visible: () => (areaActual() === 'bot' ? (apartado === 'arena' ? null : 'bot') : listo() && seccion === 'finanzas' && vista === 'inicio' ? 'inicio' : null),
});

// El área Bot tiene cuatro apartados: los bots de inversión, el de cripto y el laboratorio (ficticios) y la Arena, un juego.
let apartado = 'bots';
const juego = crearJuego({ h, $, abrirHoja, cerrarHoja, toast, chica, visible: () => areaActual() === 'bot' && apartado === 'arena' });
function cambiarApartado(destino) {
  apartado = destino;
  render();
  scrollTo(0, 0);
  $(`[data-apartado="${destino}"]`)?.focus({ preventScroll: true });
  if (destino !== 'arena') bot.entrar();
}
const vistaBot = () => [
  h('div', { class: 'pestanas segmento apartados', role: 'group', 'aria-label': 'Apartado' },
    [['bots', 'Mis bots'], ['cripto', 'Cripto'], ['lab', 'Lab'], ['arena', 'Arena']].map(([id, rotulo]) => h('button', {
      type: 'button', 'aria-pressed': String(apartado === id), 'data-apartado': id, onclick: () => cambiarApartado(id),
    }, rotulo))),
  apartado === 'arena' ? juego.vista() : apartado === 'cripto' ? bot.cripto() : apartado === 'lab' ? bot.lab() : bot.vista(),
];

// ---------- pantalla ----------
const VISTAS = { inicio: vistaInicio, deudas: vistaDeudas, ahorro: vistaAhorro, ajustes: vistaAjustes };
let pantalla = ''; // para animar solo al cambiar de pantalla, no en cada repintado

const alternarOjo = () => cambiar(e => { e.ajustes.ocultar = !e.ajustes.ocultar; });

function render() {
  const { ocultar } = estado.ajustes;
  document.body.classList.toggle('oculto', ocultar);
  const area = areaActual();
  const bienvenida = !danado && !estado.bienvenida && area === 'finanzas';
  const fn = danado ? vistaDanado : bienvenida ? vistaBienvenida : area === 'gym' ? gym.vista : area === 'bot' ? vistaBot : VISTAS[vista];
  const main = $('#vista');
  const carrusel = $('.pagos')?.scrollLeft;
  main.replaceChildren(...[fn()].flat(3).filter(Boolean));
  if (carrusel && $('.pagos')) $('.pagos').scrollLeft = carrusel;
  const nueva = [area, vista, bienvenida && paso, Boolean(danado)].join();
  if (nueva !== pantalla) {
    pantalla = nueva;
    main.classList.remove('entra');
    void main.offsetWidth; // reinicia la animación
    main.classList.add('entra');
  }
  gym.marco(area === 'gym');
  $('#areas').hidden = Boolean(danado);
  $('#barra').hidden = !listo() || area !== 'finanzas';
  $('#ojo').setAttribute('aria-pressed', String(ocultar));
  $('#ojo').setAttribute('aria-label', ocultar ? 'Mostrar montos' : 'Ocultar montos');
  $('#ojo').replaceChildren(icono(ocultar ? 'ojoCerrado' : 'ojo'));
  for (const b of document.querySelectorAll('[data-vista], [data-area]')) {
    if (b.dataset.vista === vista || b.dataset.area === area) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

function ir(destino) {
  vista = destino;
  render();
  scrollTo(0, 0);
}

for (const b of document.querySelectorAll('[data-icono]')) b.prepend(icono(b.dataset.icono));
for (const b of document.querySelectorAll('[data-vista]')) b.addEventListener('click', () => ir(b.dataset.vista));
for (const b of document.querySelectorAll('[data-area]')) b.addEventListener('click', () => (b.dataset.area === 'gym' ? gym.entrar() : mostrar(b.dataset.area)));
$('#mas').addEventListener('click', () => hojaMovimiento());
$('#ojo').addEventListener('click', alternarOjo);

// El enlace del panel trae una clave: se quita de la barra de direcciones antes que nada.
const enlaceBot = location.hash.startsWith('#bot=') ? location.hash.slice(5) : null;
if (enlaceBot !== null) history.replaceState(history.state, '', location.pathname + location.search);
if (history.state?.hoja) history.replaceState(null, '');
cargar();
gym.cargar();
bot.cargar();
render();
// Al recargar a mitad de un entreno se vuelve a él.
if (history.state?.entreno && !danado) gym.abrirEntreno();
// Acceso directo "Entrenar" del icono.
if (new URLSearchParams(location.search).has('entrenar')) {
  history.replaceState(null, '', location.pathname);
  if (!danado) gym.entrar();
}
// Acceso directo "Bot" del icono.
if (new URLSearchParams(location.search).has('bot')) {
  history.replaceState(null, '', location.pathname);
  if (!danado) mostrar('bot');
}
// Acceso directo "Anotar gasto" del icono.
if (new URLSearchParams(location.search).has('anotar')) {
  history.replaceState(null, '', location.pathname);
  if (!danado && estado.bienvenida) hojaMovimiento();
}
if (enlaceBot !== null) bot.conectar(enlaceBot);
navigator.storage?.persist?.();
addEventListener('storage', () => { cargar(); gym.cargar(); bot.cargar(); juego.cargar(); render(); });

if ('serviceWorker' in navigator) {
  // Cuando llega una versión nueva se recarga, sin cortar lo que se esté escribiendo.
  let recargar = false;
  const hayAnterior = Boolean(navigator.serviceWorker.controller);
  const escribiendo = () => hoja.open || document.activeElement?.matches('input, select');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hayAnterior) return;
    recargar = true;
    if (!escribiendo()) location.reload();
  });
  alCerrarHoja = () => { if (recargar) location.reload(); };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(registro => {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (recargar && !escribiendo()) return location.reload();
      registro.update().catch(() => {});
    });
  }).catch(() => {});
}
// Si la app quedó abierta, al volver puede ser otro día.
document.addEventListener('visibilitychange', () => { if (!document.hidden && !hoja.open && !document.activeElement?.matches('input, select')) render(); });
