import {
  vacio, validar, ciclo, disponible, simular, ordenar, hormiga, efectoExtra, proximosPagos,
  parsearMonto, saldoMeta, diasEntre, sumarDias, cuadreVigente, repartoCuota, soloMinimos,
  dineroExtra, frecuentes,
} from './finanzas.js';
import { crearGimnasio } from './gym-vista.js';
import { validarGym } from './gym.js';

const CLAVE = 'misfinanzas';
const CATEGORIAS = {
  cafe: ['☕', 'Café y snacks', true], delivery: ['🛵', 'Delivery', true], taxi: ['🚕', 'Taxi', true],
  antojos: ['🍩', 'Antojos', true], suscripciones: ['📺', 'Suscripciones', true], vicios: ['🍺', 'Cigarros y alcohol', true],
  mercado: ['🛒', 'Mercado', false], transporte: ['🚌', 'Transporte', false], salud: ['💊', 'Salud', false],
  casa: ['🏠', 'Casa', false], ropa: ['👕', 'Ropa', false], gym: ['🏋️', 'Gimnasio', false], otros: ['📦', 'Otros', false],
};
const TIPOS = { tarjeta: 'Tarjeta de crédito', prestamo: 'Préstamo bancario', personal: 'Familiar o amigo', tienda: 'Tienda o app' };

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
function formulario(hijos, boton, alGuardar) {
  const error = h('p', { class: 'error', role: 'alert' });
  return h('form', {
    novalidate: true,
    onsubmit: ev => {
      ev.preventDefault();
      error.textContent = alGuardar(Object.fromEntries(new FormData(ev.target)), ev.target) || '';
      if (error.textContent) error.scrollIntoView({ block: 'nearest' });
    },
  }, hijos, error, h('div', { class: 'botones' }, h('button', { class: 'principal' }, boton)));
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
function hojaMovimiento(mov, sugerida) {
  let tipo = mov?.tipo ?? 'gasto';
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
          `${CATEGORIAS[f.categoria][0]} ${CATEGORIAS[f.categoria][1]} · ${soles(f.monto)}`))),
      esGasto && h('div', { class: 'categorias', role: 'group', 'aria-label': 'Toca una categoría para guardar' },
        Object.entries(CATEGORIAS).sort(([a], [b]) => (b === sugerida) - (a === sugerida)).map(([k, [icono, nombre]]) => h('button', {
          type: 'button', 'aria-current': (mov?.categoria ?? sugerida) === k ? 'true' : null, onclick: () => guardar(k),
        }, h('span', { 'aria-hidden': 'true' }, icono), nombre))),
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
    h('div', { class: 'pestanas' }, pestana('gasto', 'Gasto'), pestana('ingreso', 'Ingreso extra')),
    h('label', { for: 'c-monto' }, 'Monto en soles'), monto, error,
    h('div', { class: 'fechas', role: 'group', 'aria-label': '¿Cuándo?' }, botonesFecha), fecha, cuerpo,
    mov && botonBorrar('¿Borrar este movimiento?', () => quitar('movimientos', mov.id)));
  monto.focus(); // dentro del mismo toque, así Android abre el teclado
}

const filaMovimiento = m => {
  const [icono, nombre] = m.tipo === 'ingreso' ? ['💵', 'Ingreso extra'] : CATEGORIAS[m.categoria] ?? CATEGORIAS.otros;
  return h('li', {}, h('button', { type: 'button', class: 'fila', onclick: () => hojaMovimiento(m) },
    h('span', {}, `${icono} ${nombre}`, h('div', { class: 'suave' }, [verFecha(m.fecha), m.nota, m.hormiga && '🐜'].filter(Boolean).join(' · '))),
    h('span', { class: 'cifra' }, (m.tipo === 'ingreso' ? '+ ' : '') + soles(m.monto))));
};
const recientes = () => [...estado.movimientos].reverse().sort((a, b) => b.fecha.localeCompare(a.fecha));

// ---------- inicio ----------
function vistaInicio() {
  const hoy = fechaHoy();
  const d = disponible(estado, hoy);
  const sinSueldo = !d.cuadre && !estado.ajustes.sueldo && !d.ingresos;
  const hayDatos = estado.ajustes.sueldo || estado.movimientos.length || estado.deudas.length || estado.metas.length || estado.gastosFijos.length;
  const desdeCopia = estado.ultimaCopia ?? estado.creado;
  const movs = recientes();

  let principal;
  if (sinSueldo) {
    principal = h('section', { class: 'tarjeta' },
      h('h2', {}, 'Falta tu sueldo'),
      h('p', {}, 'Ponlo en Ajustes y te digo cuánto puedes gastar cada día.'),
      h('button', { type: 'button', class: 'principal', onclick: () => ir('ajustes') }, 'Poner mi sueldo'));
  } else {
    const noAlcanza = d.disponible < 0;
    const pasado = !noAlcanza && d.hoy < 0;
    principal = h('section', { class: 'saldo' },
      h('p', {}, noAlcanza ? 'Este mes te faltan' : pasado ? 'Hoy te pasaste por' : 'Hoy puedes gastar'),
      h('strong', { class: 'grande' + (d.hoy < 0 || noAlcanza ? ' rojo' : '') }, soles(noAlcanza ? -d.disponible : Math.abs(d.hoy))),
      noAlcanza
        ? h('p', {}, 'Con lo anotado, el sueldo no cubre todo lo de este mes. Tranquilo: revisa tus cuotas, tu ahorro reservado y lo que se puede recortar.')
        : pasado && h('p', {}, 'No pasa nada: el resto del mes todavía alcanza. Mañana se reparte de nuevo.'),
      h('p', {}, noAlcanza ? '' : `Te quedan ${soles(d.disponible)} hasta tu próximo sueldo. `,
        `Faltan ${plural(d.dias, 'día', 'días')} (${verFecha(d.fin)}).`),
      h('details', {},
        h('summary', {}, '¿Cómo se calcula?'),
        h('dl', {}, [
          [d.cuadre ? `Tu dinero el ${verFecha(d.cuadre.fecha)}` : 'Sueldo', d.base], ['+ Ingresos extra', d.ingresos], ['− Gastos fijos', d.fijos],
          ['− Cuotas y pago extra de deudas', d.reservaDeudas], ['− Ahorro apartado', d.reservaAhorro],
          ['− Gastos anotados', d.gastos], ['= Te queda', d.disponible],
        ].map(([t, v]) => [h('dt', {}, t), h('dd', {}, soles(v))])),
        h('p', { class: 'suave' }, `Lo que te queda se reparte entre los ${plural(d.dias, 'día', 'días')} que faltan (contando hoy) y se resta lo que ya gastaste hoy.` + (d.cuadre ? ' Solo cuentan lo anotado y lo pendiente después de tu ajuste.' : ''))));
  }

  const pagos = proximosPagos(estado, hoy);
  const { ocultar } = estado.ajustes;
  return [
    h('div', { class: 'fila' }, h('h1', {}, 'Mis Finanzas'), h('div', {},
      h('button', { type: 'button', onclick: gym.entrar }, 'Gimnasio'), ' ',
      h('button', {
        type: 'button', 'aria-pressed': String(ocultar), 'aria-label': ocultar ? 'Mostrar montos' : 'Ocultar montos',
        onclick: () => cambiar(e => { e.ajustes.ocultar = !ocultar; }),
      }, ocultar ? '🙈' : '👁️'))),
    (hayDatos || gym.tieneDatos()) && desdeCopia && diasEntre(desdeCopia, hoy) >= 14 && h('section', { class: 'tarjeta' },
      h('p', {}, 'Hace rato que no guardas una copia. Si pierdes el celular, pierdes tus datos.'),
      h('button', { type: 'button', onclick: guardarCopia }, 'Guardar copia')),
    principal,
    h('button', { type: 'button', class: 'enlace', onclick: () => abrirHoja('Ajustar con mi dinero real', formCuadre('Guardar', () => { cerrarHoja(); toast('Ajustado con tu dinero real'); })) },
      '¿No cuadra? Ajustar con mi dinero real'),
    gym.tarjetaInicio(),
    pagos.length > 0 && h('section', { class: 'tarjeta' + (pagos.some(p => p.vencido) ? ' ojo' : '') },
      h('h2', {}, 'Próximos pagos'),
      h('ul', { class: 'lista' }, pagos.map(p => h('li', {}, h('button', { type: 'button', class: 'fila', onclick: () => hojaPago(p.id) },
        h('span', {}, p.nombre, h('div', { class: p.vencido ? 'error' : 'suave' },
          p.vencido ? `Vencido (era el ${verFecha(p.fecha)})` : p.dias === 0 ? 'Vence hoy' : `En ${plural(p.dias, 'día', 'días')} · ${verFecha(p.fecha)}`)),
        h('span', { class: 'cifra' }, soles(p.falta))))))),
    tarjetaHormiga(hoy),
    h('section', { class: 'tarjeta' },
      h('h2', {}, 'Últimos movimientos'),
      movs.length
        ? [h('ul', { class: 'lista' }, movs.slice(0, 5).map(filaMovimiento)),
          h('button', { type: 'button', class: 'enlace', onclick: () => abrirHoja('Todos los movimientos', h('ul', { class: 'lista' }, recientes().map(filaMovimiento))) }, `Ver todos (${movs.length})`)]
        : h('p', { class: 'suave' }, 'Todavía no anotas nada. Toca el botón + cada vez que gastes.')),
  ];
}

function tarjetaHormiga(hoy) {
  const x = hormiga(estado, hoy);
  const limite = estado.ajustes.limiteHormiga;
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
  return h('section', { class: 'tarjeta hormiga' },
    h('h2', {}, '🐜 Gastos hormiga'),
    h('p', {}, h('span', { class: 'cifra' }, soles(x.total)), ` este mes, en ${plural(x.veces, 'gasto', 'gastos')}`),
    limite > 0 && [barra(x.total, limite, 'Gasto hormiga frente a tu límite', x.total > limite),
      h('p', {}, x.total > limite ? `Pasaste tu límite de ${soles(limite)} por ${soles(x.total - limite)}.` : `Te quedan ${soles(limite - x.total)} de tu límite de ${soles(limite)}.`)],
    x.top.length > 0 && h('p', {}, 'Lo que más suma: ' + x.top.map(([k, v]) => `${(CATEGORIAS[k] ?? CATEGORIAS.otros)[1]} ${soles(v)}`).join(', ') + '.'),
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
  const pagos = estado.pagos.filter(p => p.deudaId === d.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  return h('section', { class: 'tarjeta' },
    h('div', { class: 'fila' },
      h('div', {}, h('h3', {}, d.nombre), h('div', { class: 'suave' }, TIPOS[d.tipo])),
      h('span', { class: 'cifra' }, soles(d.saldo))),
    barra(d.inicial - d.saldo, d.inicial, `Avance de ${d.nombre}`),
    h('p', { class: 'suave' }, d.saldo ? `Cuota ${soles(d.cuota)} · TEA ${d.tea}%${d.diaPago ? ` · paga el día ${d.diaPago}` : ''}` : '¡Pagada! 🎉'),
    d.saldo > 0 && notaCuota(d),
    h('div', { class: 'botones' },
      d.saldo > 0 && h('button', { type: 'button', class: 'principal', onclick: () => hojaPago(d.id) }, 'Pagar'),
      h('button', { type: 'button', onclick: () => hojaDeuda(d) }, 'Actualizar / Editar')),
    pagos.length > 0 && h('details', {},
      h('summary', {}, `Pagos (${pagos.length})`),
      h('ul', { class: 'lista' }, pagos.map(p => h('li', { class: 'fila' },
        h('span', {}, `${verFecha(p.fecha)} · ${soles(p.monto)}`),
        h('button', {
          type: 'button', class: 'peligro', 'aria-label': `Borrar pago de ${soles(p.monto)}`,
          onclick: () => { if (confirm('¿Borrar este pago? La deuda vuelve a subir.')) borrarPago(p.id); },
        }, 'Borrar'))))));
}

function planDeudas(caja) {
  const { extraDeuda, metodo } = estado.ajustes;
  const vivas = estado.deudas.filter(d => d.saldo > 0);
  if (!vivas.length) {
    caja.replaceChildren(h('section', { class: 'tarjeta' }, h('h2', {}, '¡No debes nada! 🎉')));
    return;
  }
  const plan = simular(vivas, extraDeuda, metodo);
  const avalancha = simular(vivas, extraDeuda, 'avalancha');
  const bola = simular(vivas, extraDeuda, 'bolaNieve');
  const primera = ordenar(vivas, metodo)[0];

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

  const malas = vivas.filter(d => plan.sinCubrir.includes(d.id)).map(d => d.nombre);
  const optimista = vivas.filter(d => d.tea === 0 && d.tipo !== 'personal').map(d => d.nombre);
  caja.replaceChildren(...[
    plan.estado === 'ok'
      ? h('section', { class: 'saldo' },
        h('p', {}, 'Libre de deudas en'),
        h('strong', { class: 'grande' }, mesDentroDe(plan.meses)),
        h('p', {}, `En ${plural(plan.meses, 'mes', 'meses')}, pagando ${soles(plan.interes)} de interés.`),
        h('p', {}, comparacion))
      : h('section', { class: 'tarjeta ojo' },
        h('h2', {}, 'Así como va, no se termina de pagar'),
        h('p', {}, malas.length ? `La cuota no cubre ni el interés en: ${malas.join(', ')}.` : 'Tardaría más de 50 años.'),
        h('p', {}, 'Prueba poner un pago extra abajo, o pregunta a tu banco por una cuota mayor o una reprogramación.')),
    h('section', { class: 'tarjeta' },
      h('h2', {}, `Ataca primero: ${primera.nombre}`),
      h('p', {}, metodo === 'avalancha'
        ? `Porque es la que más interés cobra (TEA ${primera.tea}%).`
        : `Porque es la más pequeña (${soles(primera.saldo)}): la terminas pronto y liberas su cuota.`),
      h('p', { class: 'suave' }, 'Paga la cuota de todas y manda a esta lo que te sobre.'),
      plan.estado === 'ok' && h('ol', { class: 'lista' }, [...plan.orden].sort((a, b) => a.mes - b.mes)
        .map(o => h('li', { class: 'fila' }, h('span', {}, o.nombre), h('span', { class: 'suave' }, `termina en ${mesDentroDe(o.mes)}`)))),
      diferencia && h('p', {}, diferencia)),
    optimista.length > 0 && h('p', { class: 'suave' }, `Falta la TEA de: ${optimista.join(', ')}. Por eso el cálculo sale optimista.`),
  ].filter(Boolean));
}

function vistaDeudas() {
  const total = estado.deudas.reduce((t, d) => t + d.saldo, 0);
  const nueva = h('button', { type: 'button', class: 'principal', onclick: () => hojaDeuda() }, '+ Agregar deuda');
  if (!estado.deudas.length) {
    return [h('h1', {}, 'Deudas'), h('p', {}, 'Anota lo que debes (tarjetas, préstamos, familia, tiendas) y te armo un plan para salir.'), nueva];
  }
  const resultado = h('div');
  planDeudas(resultado);
  const opcion = (valor, rotulo) => h('label', { class: 'opcion' }, h('input', {
    type: 'radio', name: 'metodo', checked: estado.ajustes.metodo === valor,
    onchange: () => cambiar(e => { e.ajustes.metodo = valor; }),
  }), rotulo);
  const extra = h('input', {
    id: 'c-extra', class: 'dinero', inputmode: 'decimal', autocomplete: 'off', placeholder: '0.00', value: texto(estado.ajustes.extraDeuda),
    oninput: () => {
      const c = extra.value.trim() ? parsearMonto(extra.value, { cero: true }) : 0;
      if (c === null) return;
      // Sin redibujar toda la pantalla, para no perder el teclado.
      recalcular = () => planDeudas(resultado);
      cambiar(e => { e.ajustes.extraDeuda = c; });
      recalcular = null;
    },
  });
  return [
    h('h1', {}, 'Deudas'),
    h('p', {}, 'Debes en total ', h('span', { class: 'cifra' }, soles(total))),
    resultado,
    estado.deudas.some(d => d.saldo > 0) && h('div', { class: 'botones' }, h('button', { type: 'button', onclick: hojaDineroExtra }, '💵 Me llegó un dinero extra')),
    h('section', { class: 'tarjeta' },
      h('fieldset', {}, h('legend', {}, '¿Cómo quieres salir?'),
        opcion('avalancha', 'Ahorra más intereses'), opcion('bolaNieve', 'Termina primero las pequeñas')),
      h('label', { for: 'c-extra' }, 'Pago extra al mes (opcional)', h('small', {}, 'Lo que puedas poner además de las cuotas. Se aparta de lo que puedes gastar.')), extra),
    estado.deudas.map(tarjetaDeuda),
    nueva,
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

function vistaAhorro() {
  const total = estado.aportes.reduce((t, a) => t + a.monto, 0);
  return [
    h('h1', {}, 'Ahorro'),
    h('p', {}, 'Tienes guardado ', h('span', { class: 'cifra' }, soles(total))),
    !estado.metas.length && h('section', { class: 'tarjeta' },
      h('h2', {}, 'Tu primer paso: un fondo de emergencia'),
      h('p', {}, 'Con S/ 1,000 guardados, un imprevisto no se convierte en otra deuda.'),
      h('button', { type: 'button', class: 'principal', onclick: () => guardarItem('metas', { id: nuevoId(), nombre: 'Fondo de emergencia', objetivo: 100000 }) }, 'Crear esta meta')),
    estado.metas.map(m => {
      const tiene = saldoMeta(estado, m.id);
      return h('section', { class: 'tarjeta' },
        h('div', { class: 'fila' }, h('h3', {}, m.nombre), h('span', { class: 'cifra' }, soles(tiene))),
        barra(tiene, m.objetivo, `Avance de ${m.nombre}`),
        h('p', { class: 'suave' }, tiene >= m.objetivo ? '¡Meta cumplida! 🎉' : `de ${soles(m.objetivo)} · faltan ${soles(m.objetivo - tiene)}`),
        h('div', { class: 'botones' },
          h('button', { type: 'button', class: 'principal', onclick: () => hojaAporte(m, 1) }, 'Aportar'),
          h('button', { type: 'button', disabled: tiene <= 0, onclick: () => hojaAporte(m, -1) }, 'Retirar'),
          h('button', { type: 'button', onclick: () => hojaMeta(m) }, 'Editar')));
    }),
    h('div', { class: 'botones' }, h('button', { type: 'button', onclick: () => hojaMeta() }, '+ Otra meta')),
    h('section', { class: 'tarjeta' }, formulario(
      campoMonto('ahorroMensual', 'Ahorro reservado cada mes', texto(estado.ajustes.ahorroMensual),
        'Se aparta antes de decirte cuánto puedes gastar. Cuando lo guardes de verdad, anótalo con «Aportar».'),
      'Guardar', intentar(v => {
        const c = montoDe(v.ahorroMensual, 'el monto', true);
        if (cambiar(e => { e.ajustes.ahorroMensual = c; })) toast('Guardado');
      }))),
  ];
}

// ---------- ajustes y copias ----------
function formSueldo(boton, alTerminar, conLimite) {
  const a = estado.ajustes;
  return formulario([
    campoMonto('sueldo', 'Tu sueldo mensual (lo que recibes)', texto(a.sueldo)),
    campo('diaPago', '¿Qué día te pagan?', { inputmode: 'numeric', value: a.sueldo ? a.diaPago : '', placeholder: '1 a 31' },
      'Si te pagan a fin de mes, pon 31.'),
    conLimite && campoMonto('limite', 'Límite de gastos hormiga al mes (opcional)', texto(a.limiteHormiga)),
  ], boton, intentar(v => {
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

const seccionFijos = () => h('section', { class: 'tarjeta' },
  h('h2', {}, 'Gastos fijos'),
  h('p', { class: 'suave' }, 'Alquiler, luz, internet… Se apartan solos cada mes: no los anotes también como gasto. Las cuotas de deudas van en Deudas, no aquí.'),
  h('ul', { class: 'lista' }, estado.gastosFijos.map(f => h('li', {}, h('button', { type: 'button', class: 'fila', onclick: () => hojaFijo(f) },
    h('span', {}, f.nombre), h('span', { class: 'cifra' }, soles(f.monto)))))),
  h('button', { type: 'button', onclick: () => hojaFijo() }, '+ Agregar gasto fijo'));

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
  if (!confirm(todo ? '¿Borrar TODOS tus datos de este celular, finanzas y gimnasio? No se puede deshacer.'
    : '¿Borrar tus finanzas y empezar de cero? El gimnasio se queda. No se puede deshacer.')) return;
  localStorage.removeItem(CLAVE);
  if (todo) gym.borrar();
  estado = vacio();
  danado = null;
  vista = 'inicio';
  paso = 1;
  render();
}

function vistaAjustes() {
  return [
    h('h1', {}, 'Ajustes'),
    h('section', { class: 'tarjeta' }, formSueldo('Guardar', () => toast('Guardado'), true)),
    seccionFijos(),
    h('section', { class: 'tarjeta' },
      h('h2', {}, 'Tus datos'),
      h('p', { class: 'suave' }, 'Todo se queda en este celular. ' + (estado.ultimaCopia ? `Última copia: ${verFecha(estado.ultimaCopia)}.` : 'Aún no guardas ninguna copia.')),
      h('button', { type: 'button', class: 'principal', onclick: guardarCopia }, 'Guardar copia'),
      campoRestaurar()),
    h('div', { class: 'botones' }, h('button', { type: 'button', class: 'peligro', onclick: borrarTodo }, 'Borrar todo')),
  ];
}

function formCuadre(boton, alTerminar) {
  const hoy = fechaHoy();
  const previo = cuadreVigente(estado, hoy);
  const c = ciclo(hoy, estado.ajustes.diaPago);
  const yaPagada = d => previo?.deudasPagadas.includes(d.id) || (d.cuota > 0
    && estado.pagos.filter(p => p.deudaId === d.id && p.fecha >= c.inicio && p.fecha < c.fin).reduce((t, p) => t + p.monto, 0) >= d.cuota);
  const casilla = (name, rotulo, checked) => h('label', { class: 'opcion' }, h('input', { type: 'checkbox', name, checked }), rotulo);
  const casillas = [
    ...estado.gastosFijos.map(f => casilla('fijo:' + f.id, `${f.nombre} (${soles(f.monto)})`, previo?.fijosPagados.includes(f.id) ?? false)),
    ...estado.deudas.filter(d => d.saldo > 0).map(d => casilla('deuda:' + d.id, `Cuota de ${d.nombre} (${soles(d.cuota)})`, yaPagada(d))),
  ];
  return formulario([
    campoMonto('dinero', '¿Cuánto dinero tienes hoy?', '', 'Suma efectivo y cuentas. No cuentes lo que ya tienes guardado como ahorro.', { class: 'monto' }),
    casillas.length > 0 && h('fieldset', {}, h('legend', {}, '¿Qué ya pagaste este mes?'), casillas),
  ], boton, intentar(v => {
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
  const saltar = h('button', { type: 'button', class: 'enlace', onclick: avanzar }, 'Saltar por ahora');
  const cabeza = titulo => [h('p', { class: 'suave' }, `Paso ${paso} de 4`), h('h1', {}, titulo)];
  if (paso === 1) {
    return [cabeza('Hola. Vamos a ordenar tu plata, sin complicarnos.'), formSueldo('Siguiente', avanzar, false), saltar];
  }
  if (paso === 2) {
    return [cabeza('¿Qué pagas fijo cada mes?'), seccionFijos(),
      h('div', { class: 'botones' }, h('button', { type: 'button', class: 'principal', onclick: avanzar }, 'Siguiente')), saltar];
  }
  if (paso === 4) return [cabeza('Último paso: tu dinero de hoy'), formCuadre('Empezar', avanzar), saltar];
  return [cabeza('¿A quién le debes?'),
    estado.deudas.length > 0 && h('section', { class: 'tarjeta' }, h('ul', { class: 'lista' }, estado.deudas.map(d => h('li', {},
      h('button', { type: 'button', class: 'fila', onclick: () => hojaDeuda(d) }, h('span', {}, d.nombre), h('span', { class: 'cifra' }, soles(d.saldo))))))),
    h('button', { type: 'button', onclick: () => hojaDeuda() }, '+ Agregar deuda'),
    h('div', { class: 'botones' }, h('button', { type: 'button', class: 'principal', onclick: avanzar }, 'Siguiente')), saltar];
}

function vistaDanado() {
  return [
    h('h1', {}, 'No pude leer tus datos'),
    h('p', {}, 'No los he tocado. Primero descarga lo que hay y después restaura una copia que hayas guardado antes.'),
    h('button', { type: 'button', class: 'principal', onclick: () => descargar('mis-finanzas-danado.json', danado) }, 'Descargar datos dañados'),
    campoRestaurar(),
    h('div', { class: 'botones' }, h('button', { type: 'button', class: 'peligro', onclick: borrarTodo }, 'Empezar de cero')),
  ];
}

// ---------- gimnasio ----------
let seccion = 'finanzas';
const gym = crearGimnasio({
  h, $, abrirHoja, cerrarHoja, toast, avisar, formulario, campo, selector, soles, fechaHoy, verFecha,
  plural, nuevoId, descargar, repintar: render,
  finanzas: () => estado,
  anotarGasto: () => hojaMovimiento(null, 'gym'),
  mostrar: destino => { seccion = destino; render(); scrollTo(0, 0); },
});

// ---------- pantalla ----------
const VISTAS = { inicio: vistaInicio, deudas: vistaDeudas, ahorro: vistaAhorro, ajustes: vistaAjustes };
let recalcular = null;

function render() {
  document.body.classList.toggle('oculto', estado.ajustes.ocultar);
  if (recalcular) return recalcular();
  const bienvenida = !danado && !estado.bienvenida;
  const enGym = seccion === 'gym' && !danado && !bienvenida;
  const fn = danado ? vistaDanado : bienvenida ? vistaBienvenida : enGym ? gym.vista : VISTAS[vista];
  $('#vista').replaceChildren(...[fn()].flat(3).filter(Boolean));
  gym.marco(enGym);
  $('#barra').hidden = Boolean(danado) || bienvenida || enGym;
  for (const b of document.querySelectorAll('[data-vista]')) {
    if (b.dataset.vista === vista) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}

function ir(destino) {
  vista = destino;
  render();
  scrollTo(0, 0);
}

for (const b of document.querySelectorAll('[data-vista]')) b.addEventListener('click', () => ir(b.dataset.vista));
$('#mas').addEventListener('click', () => hojaMovimiento());

if (history.state?.hoja) history.replaceState(null, '');
cargar();
gym.cargar();
render();
// Al recargar a mitad de un entreno se vuelve a él.
if (history.state?.entreno && !danado && estado.bienvenida) gym.abrirEntreno();
// Acceso directo "Entrenar" del icono.
if (new URLSearchParams(location.search).has('entrenar')) {
  history.replaceState(null, '', location.pathname);
  if (!danado && estado.bienvenida) gym.entrar();
}
// Acceso directo "Anotar gasto" del icono.
if (new URLSearchParams(location.search).has('anotar')) {
  history.replaceState(null, '', location.pathname);
  if (!danado && estado.bienvenida) hojaMovimiento();
}
navigator.storage?.persist?.();
addEventListener('storage', () => { cargar(); gym.cargar(); render(); });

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
