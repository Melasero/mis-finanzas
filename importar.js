// Importa el reporte de Yape o de un banco (.xlsx o .csv). Puro: todo pasa en el celular.
import { fechaValida, parsearMonto } from './finanzas.js';

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILAS = 5000;
const MAX_INFLADO = 50 * 1024 * 1024;
const NO_ES = 'Ese archivo no es Excel (.xlsx) ni CSV.';
const PROTEGIDO = 'Ese archivo está protegido con contraseña o es de un Excel antiguo.';
const MUCHAS = `El archivo tiene más de ${MAX_FILAS} filas. Descarga un periodo más corto.`;

class Aviso extends Error {} // mensaje que sí se le puede mostrar a la persona
const fallar = mensaje => { throw new Aviso(mensaje); };

// ---------- lectura ----------
export async function leerArchivo(archivo) {
  if (archivo.size > MAX_BYTES) throw new Error('El archivo pesa más de 5 MB. Descarga un periodo más corto.');
  try {
    const b = new Uint8Array(await archivo.arrayBuffer());
    const empieza = (...firma) => firma.every((v, i) => b[i] === v);
    if (empieza(0xd0, 0xcf, 0x11, 0xe0)) fallar(PROTEGIDO);
    if (empieza(0x50, 0x4b, 0x03, 0x04)) return await leerXlsx(b);
    if (empieza(0x25, 0x50, 0x44, 0x46) || b.includes(0)) fallar(NO_ES);
    return leerCsv(b);
  } catch (e) {
    throw e instanceof Aviso ? e : new Error(NO_ES);
  }
}

function leerCsv(bytes) {
  let t;
  try {
    t = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    t = new TextDecoder('windows-1252').decode(bytes);
  }
  if (t.trimStart().startsWith('<')) fallar(NO_ES); // páginas web disfrazadas de Excel
  // El separador es el que más aparece fuera de comillas al principio del archivo.
  const muestra = t.split('\n', 30).join('\n').replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].map(s => [s, muestra.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const filas = [];
  let fila = [], campo = '', comillas = false;
  const cerrar = () => {
    fila.push(campo);
    campo = '';
    filas.push(fila);
    fila = [];
    if (filas.length > MAX_FILAS) fallar(MUCHAS);
  };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c !== '"') campo += c;
      else if (t[i + 1] === '"') campo += t[++i];
      else comillas = false;
    } else if (c === '"' && !campo) comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n') cerrar();
    else if (c !== '\r') campo += c;
  }
  if (campo || fila.length) cerrar();
  return filas;
}

// Un xlsx es un zip: se lee el directorio central y se descomprime solo lo necesario.
function abrirZip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fin = b.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) fallar(NO_ES);
  const entradas = new Map();
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0; n--) {
    if (v.getUint32(p, true) !== 0x02014b50) fallar(NO_ES);
    const largo = v.getUint16(p + 28, true);
    const nombre = new TextDecoder().decode(b.subarray(p + 46, p + 46 + largo));
    entradas.set(nombre, { clave: v.getUint16(p + 8, true) & 1, metodo: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), local: v.getUint32(p + 42, true) });
    p += 46 + largo + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  let inflado = 0;
  return async nombre => {
    const e = entradas.get(nombre);
    if (!e) return '';
    if (e.clave) fallar(PROTEGIDO);
    const desde = e.local + 30 + v.getUint16(e.local + 26, true) + v.getUint16(e.local + 28, true);
    const datos = b.subarray(desde, desde + e.tam);
    if (e.metodo !== 0 && e.metodo !== 8) fallar(NO_ES);
    const lector = (e.metodo ? new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw')) : new Blob([datos]).stream()).getReader();
    const partes = [];
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      inflado += value.length;
      if (inflado > MAX_INFLADO) {
        await lector.cancel();
        fallar('Ese Excel es demasiado grande. Descarga un periodo más corto.');
      }
      partes.push(value);
    }
    // Algunos programas ponen prefijo a las etiquetas (<x:row>).
    return (await new Blob(partes).text()).replace(/<(\/?)[A-Za-z]\w*:/g, '<$1');
  };
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodificar = t => t.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (todo, e) => {
  if (e[0] !== '#') return ENTIDADES[e] ?? todo;
  const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : todo;
});
const atributo = (atributos, nombre) => new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`).exec(atributos)?.[1];
// Junta los <t> de un texto con formato (sin la lectura fonética <rPh>).
const textoRico = xml => decodificar([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(m => m[1]).join(''));

function numero(v) {
  const n = Number(v);
  if (!v || !Number.isFinite(n)) return decodificar(v);
  const s = String(Math.round(n * 1e8) / 1e8);
  return /\.\d{3}$/.test(s) ? s + '0' : s; // que 1.235 no se lea como mil doscientos
}

async function leerXlsx(bytes) {
  const leer = abrirZip(bytes);
  const id = /<sheet\s[^>]*?r:id="([^"]*)"/.exec(await leer('xl/workbook.xml'))?.[1];
  const rel = [...(await leer('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s([^>]*)>/g)].find(m => atributo(m[1], 'Id') === id);
  const destino = rel && atributo(rel[1], 'Target');
  const ruta = !destino ? 'xl/worksheets/sheet1.xml' : destino.startsWith('/') ? destino.slice(1) : 'xl/' + destino;
  const hoja = await leer(ruta);
  if (!hoja) fallar(NO_ES);
  const compartidos = (await leer('xl/sharedStrings.xml')).split('</si>').slice(0, -1).map(textoRico);

  const filas = [];
  let f = -1, col = -1;
  const etiquetas = /<row\b([^>]*)>|<c\b([^>]*)>/g;
  for (let m; (m = etiquetas.exec(hoja));) {
    if (m[1] !== undefined) {
      f = Number(atributo(m[1], 'r') ?? f + 2) - 1;
      col = -1;
      continue;
    }
    const letras = /^[A-Z]+/.exec(atributo(m[2], 'r') ?? '')?.[0];
    col = letras ? [...letras].reduce((t, l) => t * 26 + l.charCodeAt(0) - 64, 0) - 1 : col + 1;
    if (m[2].endsWith('/')) continue;
    const fin = hoja.indexOf('</c>', etiquetas.lastIndex);
    if (fin < 0) fallar(NO_ES);
    const dentro = hoja.slice(etiquetas.lastIndex, fin);
    etiquetas.lastIndex = fin + 4;
    const tipo = atributo(m[2], 't');
    const v = /<v(?:\s[^>]*)?>([^<]*)<\/v>/.exec(dentro)?.[1] ?? '';
    const valor = tipo === 's' ? compartidos[Number(v)] ?? ''
      : tipo === 'inlineStr' ? textoRico(dentro)
        : tipo === 'e' ? ''
          : tipo === 'str' || tipo === 'd' ? decodificar(v) : numero(v);
    if (valor === '' || f < 0 || col > 100) continue;
    if (f >= MAX_FILAS) fallar(MUCHAS);
    (filas[f] ??= [])[col] = valor;
  }
  return Array.from(filas, fila => Array.from(fila ?? [], c => c ?? ''));
}

// ---------- interpretación ----------
const limpiar = t => String(t ?? '').replace(/\s+/g, ' ').trim();
const normal = t => limpiar(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function columnas(fila) {
  const t = Array.from(fila, c => normal(c).replace(/\(.*?\)/g, '').trim());
  const buscar = (...patrones) => {
    for (const p of patrones) {
      const i = t.findIndex(x => p.test(x));
      if (i >= 0) return i;
    }
    return -1;
  };
  const doble = buscar(/(cargo|debito).*(abono|credito)/);
  return {
    fecha: buscar(/^fecha.*operacion/, /^fecha( y hora)?$/, /^fecha/),
    monto: doble >= 0 ? doble : buscar(/^(monto|importe)/),
    cargo: doble >= 0 ? -1 : buscar(/^(cargos?|debitos?|egresos?)\b/),
    abono: doble >= 0 ? -1 : buscar(/^(abonos?|creditos?|ingresos?)\b/),
    tipo: buscar(/^tipo( de)?( transaccion| operacion| movimiento)?$/),
    origen: buscar(/^origen/),
    destino: buscar(/^destino/),
    mensaje: buscar(/^mensaje/, /^(descripcion|detalle|concepto|glosa)/),
    moneda: buscar(/^moneda$/),
  };
}

const EXTRANJERA = /\$|usd|eur|€|dolar/i;
// Devuelve { c: céntimos sin signo (o null), signo: -1, 0 (sin signo) o 1 }.
function leerMonto(texto) {
  let t = String(texto ?? '').replace(/s\/\.?|pen|soles/gi, '').replace(/\s/g, '').replace('−', '-');
  const signo = /^-|-$|^\(.*\)$/.test(t) ? -1 : t.startsWith('+') ? 1 : 0;
  t = t.replace(/^[-+(]+|[-)]+$/g, '').replace(/^\./, '0.');
  const c = /^\d+\.\d{4,}$/.test(t) ? Math.round(Number(t) * 100) : parsearMonto(t, { cero: true });
  return { c, signo };
}

const dos = n => String(n).padStart(2, '0');
function leerFecha(texto) {
  const t = limpiar(texto);
  let fecha, hora = '';
  if (/^\d{5}(\.\d+)?$/.test(t)) { // número de serie de Excel
    const segundos = Math.round(Number(t) * 86400);
    const d = new Date(Date.UTC(1899, 11, 30) + segundos * 1000).toISOString();
    fecha = d.slice(0, 10);
    if (segundos % 86400) hora = d.slice(11, 19);
  } else {
    const m = /^(?:(\d{4})[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2}))(?![\d])(.*)$/.exec(t);
    if (!m) return null;
    const [, a1, m1, d1, d2, m2, a2, resto] = m;
    fecha = a1 ? `${a1}-${dos(m1)}-${dos(d1)}` : `${a2.length === 2 ? '20' + a2 : a2}-${dos(m2)}-${dos(d2)}`;
    const h = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(?:([ap])\.?\s*m)?/i.exec(resto);
    if (h) {
      const horas = h[4] ? Number(h[1]) % 12 + (h[4].toLowerCase() === 'p' ? 12 : 0) : Number(h[1]);
      if (horas < 24) hora = `${dos(horas)}:${h[2]}:${h[3] ?? '00'}`;
    }
  }
  return fechaValida(fecha) && fecha >= '2000-01-01' ? { fecha, hora } : null;
}

function tipoPorTexto(t) {
  // «Te pagó» contiene «pago»: los ingresos se miran primero.
  if (/\bte (pago|pagaron|yapeo|yapearon|envio|enviaron|deposito|depositaron|transfirio)\b|recib|\babono|\bdeposito|\bingreso|^(nota de )?credito$/.test(t)) return 'ingreso';
  if (/pagaste|yapeaste|enviaste|transferiste|retir|compra|cargo|consumo|\bpago\b|egreso|debito/.test(t)) return 'gasto';
  return null;
}

// Categorías que app.js marca como hormiga (una prueba revisa que coincidan).
export const HORMIGA = ['cafe', 'delivery', 'taxi', 'antojos', 'suscripciones', 'vicios'];
const REGLAS = [
  ['delivery', /\b(rappi|pedidos ?ya|delivery)\b/],
  ['taxi', /\b(taxi|uber|didi|indrive|in drive|cabify)\b/],
  ['transporte', /\b(metropolitano|metro de lima|linea 1|pasajes?|bus|corredor)\b/],
  ['mercado', /\b(tottus|metro|plaza vea|wong|tambo|mercado|bodega|minimarket)\b/],
  ['salud', /\b(farmacia|inkafarma|mifarma|botica)\b/],
  ['suscripciones', /\b(netflix|spotify|youtube|disney|hbo)\b/],
  ['cafe', /\b(cafe|cafeteria|starbucks)\b/],
  ['vicios', /\b(licoreria|cervezas?|cigarros?)\b/],
  ['gym', /\b(gimnasio|gym|smart ?fit)\b/],
  ['ropa', /\b(ropa|zara|h&m|saga|ripley)(?![\w&])/],
  // «Luz» también es nombre de persona: solo cuenta como recibo.
  ['casa', /\b(luz del sur|pluz|enel|sedapal|agua|internet|alquiler)\b|(· |\bde |\bla |^)luz$|\brecibo (de )?luz\b/],
];
const persona = nota => normal(String(nota).split(' · ')[0]);

// Primero lo que la persona ya eligió para quien sale en la nota; si no, por palabras.
export function sugerirCategoria(texto, anteriores = []) {
  const quien = persona(texto);
  const previo = quien.length > 2 && anteriores.filter(m => m.tipo === 'gasto' && persona(m.nota) === quien)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)[0];
  if (previo) return { categoria: previo.categoria, hormiga: previo.hormiga };
  const t = normal(texto);
  const categoria = REGLAS.find(([, regla]) => regla.test(t))?.[0] ?? 'otros';
  return { categoria, hormiga: HORMIGA.includes(categoria) };
}

function huella(t) {
  let a = 0x811c9dc5, b = 0x1000193;
  for (let i = 0; i < t.length; i++) {
    a = Math.imul(a ^ t.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ t.charCodeAt(i), 0x85ebca6b);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function interpretar(filas, anteriores = []) {
  let inicio = 0, col;
  for (; inicio < Math.min(30, filas.length); inicio++) {
    col = columnas(filas[inicio] ?? []);
    if (col.fecha >= 0 && (col.monto >= 0 || col.cargo >= 0 || col.abono >= 0)) break;
  }
  if (inicio >= Math.min(30, filas.length)) throw new Error('No encontré las columnas de fecha y monto en ese archivo.');

  const datos = filas.slice(inicio + 1);
  const celda = (fila, i) => limpiar(i < 0 ? '' : fila[i]);
  const porColumnas = col.cargo >= 0 || col.abono >= 0;
  // Si el archivo usa signo negativo, lo que no lo lleva es ingreso.
  const haySigno = !porColumnas && datos.some(f => leerMonto(celda(f, col.monto)).signo < 0);
  const movimientos = [], omitidas = [], vistos = new Map();

  datos.forEach((fila, i) => {
    if (!fila.some(c => limpiar(c))) return;
    const omitir = motivo => omitidas.push({ fila: inicio + i + 2, motivo });
    const cuando = leerFecha(celda(fila, col.fecha));
    if (!cuando) return omitir('No entiendo la fecha');

    let crudo, tipo = null;
    if (porColumnas) {
      const cargo = celda(fila, col.cargo), abono = celda(fila, col.abono);
      const hay = t => t !== '' && leerMonto(t).c !== 0 && !/^-+$/.test(t);
      if (hay(cargo) && hay(abono)) return omitir('No sé si fue gasto o ingreso');
      if (hay(cargo)) [crudo, tipo] = [cargo, 'gasto'];
      else if (hay(abono)) [crudo, tipo] = [abono, 'ingreso'];
      else return omitir('Sin monto');
    } else crudo = celda(fila, col.monto);
    if (EXTRANJERA.test(crudo) || EXTRANJERA.test(celda(fila, col.moneda))) return omitir('No está en soles');
    const { c, signo } = leerMonto(crudo);
    if (!c || c < 1) return omitir('Sin monto');
    if (!tipo) {
      const t = normal(celda(fila, col.tipo));
      const porSigno = signo < 0 ? 'gasto' : signo > 0 || haySigno ? 'ingreso' : null;
      // En devoluciones y extornos el texto engaña («anulación de compra»): manda el signo.
      tipo = /extorno|anulac|devolu|reversa/.test(t) ? porSigno : tipoPorTexto(t) ?? porSigno;
      if (!tipo) return omitir('No sé si fue gasto o ingreso');
    }

    const quien = celda(fila, tipo === 'gasto' ? col.destino : col.origen);
    const mensaje = celda(fila, col.mensaje);
    const nota = [quien, mensaje].filter(Boolean).join(' · ').slice(0, 200);
    const clave = huella([cuando.fecha, cuando.hora, c, tipo, normal(quien), normal(mensaje)].join('|'));
    const n = (vistos.get(clave) ?? 0) + 1;
    vistos.set(clave, n);
    movimientos.push({
      id: `imp-${clave}-${n}`, tipo, monto: c,
      ...(tipo === 'gasto' ? sugerirCategoria(nota, anteriores) : { categoria: 'extra', hormiga: false }),
      // El momento real (no el de importar) para que «Ajustar con mi dinero real» no lo cuente dos veces.
      nota, fecha: cuando.fecha, creado: new Date(`${cuando.fecha}T${cuando.hora || '00:00:00'}`).getTime() || 0,
    });
  });
  return { movimientos, omitidas };
}
