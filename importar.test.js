import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { leerArchivo, interpretar, sugerirCategoria, HORMIGA } from './importar.js';
import { vacio, validar } from './finanzas.js';

// Zip mínimo; los CRC van en cero porque el lector no los mira.
function zip(archivos, { metodo = 8, clave = 0 } = {}) {
  const partes = [], central = [];
  let pos = 0;
  for (const [nombre, texto] of Object.entries(archivos)) {
    const n = Buffer.from(nombre), crudo = Buffer.from(texto), datos = metodo ? zlib.deflateRawSync(crudo) : crudo;
    const local = Buffer.alloc(30), c = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(clave, 8);
    c.writeUInt16LE(metodo, 10);
    c.writeUInt32LE(datos.length, 20);
    c.writeUInt32LE(crudo.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(pos, 42);
    partes.push(local, n, datos);
    central.push(c, n);
    pos += 30 + n.length + datos.length;
  }
  const dir = Buffer.concat(central), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(central.length / 2, 10);
  fin.writeUInt32LE(dir.length, 12);
  fin.writeUInt32LE(pos, 16);
  return new Blob([...partes, dir, fin]);
}
const libro = (hoja, compartidos = [], opciones) => zip({
  'xl/workbook.xml': '<workbook><sheets><sheet name="Movimientos" sheetId="1" r:id="rId7"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId7" Type="x" Target="worksheets/sheet4.xml"/></Relationships>',
  'xl/sharedStrings.xml': `<sst>${compartidos.map(t => `<si><t>${t}</t></si>`).join('')}</sst>`,
  'xl/worksheets/sheet4.xml': `<worksheet><cols><col min="1"/></cols><sheetData>${hoja}</sheetData></worksheet>`,
}, opciones);

const csv = t => leerArchivo(new Blob([t]));
const leerCsv = async (t, previos) => interpretar(await csv(t), previos);
const YAPE = 'Tipo de Transacción,Origen,Destino,Monto,Mensaje,Fecha de operación\n';
const resumen = r => r.movimientos.map(m => [m.fecha, m.tipo, m.monto]);

test('xlsx con formato tipo Yape: textos compartidos, inline, celdas saltadas y fecha de serie', async () => {
  const compartidos = ['Tipo de Transacción', 'Origen', 'Destino', 'Monto', 'Mensaje', 'Fecha de operación', 'PAGASTE', 'Bodega &amp; Cía'];
  const titulos = 'ABCDEF'.split('').map((l, i) => `<c r="${l}3" t="s"><v>${i}</v></c>`).join('');
  const hoja = `<row r="1"><c r="A1" t="inlineStr"><is><r><t>Reporte </t></r><r><t>inventado</t></r></is></c></row>
    <row r="3">${titulos}</row>
    <row r="4"><c r="A4" t="s"><v>6</v></c><c r="B4" s="2"/><c r="C4" t="s"><v>7</v></c><c r="D4"><v>25.100000000000001</v></c><c r="F4" s="1"><v>46357.5</v></c></row>
    <row r="5"><c r="A5" t="str"><v>TE PAGÓ</v></c><c r="B5" t="inlineStr"><is><t>Ana Prueba</t></is></c><c r="D5"><v>10</v></c><c r="F5"><v>46358</v></c></row>`;
  for (const metodo of [8, 0]) {
    const r = interpretar(await leerArchivo(libro(hoja, compartidos, { metodo })));
    assert.deepEqual(resumen(r), [['2026-12-01', 'gasto', 2510], ['2026-12-02', 'ingreso', 1000]]);
    assert.equal(r.movimientos[0].nota, 'Bodega & Cía');
    assert.equal(r.movimientos[0].categoria, 'mercado');
    assert.equal(r.movimientos[0].creado, new Date('2026-12-01T12:00:00').getTime());
    assert.deepEqual([r.movimientos[1].nota, r.movimientos[1].categoria, r.movimientos[1].hormiga], ['Ana Prueba', 'extra', false]);
    assert.deepEqual(r.omitidas, []);
  }
});

test('banco con cargo y abono, separado por punto y coma, en windows-1252', async () => {
  const texto = 'Banco inventado;;;\nFecha;Descripción;Cargo;Abono\n01/12/2026;Café Demo;"1.234,50";\n02/12/2026;Depósito;;300\n03/12/2026;Raro;5;5\n04/12/2026;Nada;;\nTotal;;9;\n';
  const r = interpretar(await leerArchivo(new Blob([Buffer.from(texto, 'latin1')])));
  assert.deepEqual(resumen(r), [['2026-12-01', 'gasto', 123450], ['2026-12-02', 'ingreso', 30000]]);
  assert.equal(r.movimientos[0].nota, 'Café Demo');
  assert.deepEqual(r.omitidas.map(o => o.fila), [5, 6, 7]);
});

test('montos y fechas en todos los formatos', async () => {
  const filas = [['S/ 1,234.50', '5/1/2026'], ['1.234,50', '2026-01-06 23:59'], ['-25.00', '07-01-2026 11:05:09 p. m.'],
    ['25', '08/01/26'], ['S/. -0.50', '2026-01-09T00:00:00'], ['(3,20)', '46032']];
  const r = await leerCsv('\ufeffFecha;Importe;Tipo\n' + filas.map(([m, f]) => `${f};${m};Pagaste`).join('\n'));
  assert.deepEqual(resumen(r), [['2026-01-05', 'gasto', 123450], ['2026-01-06', 'gasto', 123450], ['2026-01-07', 'gasto', 2500],
    ['2026-01-08', 'gasto', 2500], ['2026-01-09', 'gasto', 50], ['2026-01-10', 'gasto', 320]]);
  assert.equal(r.movimientos[2].creado, new Date('2026-01-07T23:05:09').getTime());
  const mal = await leerCsv('Fecha,Monto\n31/02/2026,-5\n01/13/2026,-5\n01/01/2026,abc\n01/01/2026,0\n');
  assert.equal(mal.movimientos.length, 0);
  assert.equal(mal.omitidas.length, 4);
});

test('signo, texto y dudosas: nunca adivina', async () => {
  const sinSigno = await leerCsv('Fecha,Monto,Descripción\n01/12/2026,20,Algo\n');
  assert.deepEqual(sinSigno.omitidas, [{ fila: 2, motivo: 'No sé si fue gasto o ingreso' }]);
  const conSigno = await leerCsv('Fecha,Monto,Descripción\n01/12/2026,-20,Algo\n02/12/2026,30,Otro\n');
  assert.deepEqual(conSigno.movimientos.map(m => m.tipo), ['gasto', 'ingreso']);
  const porTexto = await leerCsv('Fecha,Monto,Tipo\n' + ['PAGASTE', 'TE PAGÓ', 'Yapeaste', 'Te yapearon', 'Recibiste', 'Compra', 'Pago recibido', 'Anulación de compra', 'Otro']
    .map(t => `01/12/2026,1,${t}`).join('\n'));
  assert.deepEqual(porTexto.movimientos.map(m => m.tipo), ['gasto', 'ingreso', 'gasto', 'ingreso', 'ingreso', 'gasto', 'ingreso']);
  assert.equal(porTexto.omitidas.length, 2);
});

test('dólares no se importan', async () => {
  const r = await leerCsv('Fecha,Monto,Moneda,Tipo\n01/12/2026,US$ 5,,Pagaste\n01/12/2026,5,USD,Pagaste\n01/12/2026,$5,,Pagaste\n01/12/2026,5,Soles,Pagaste\n');
  assert.equal(r.movimientos.length, 1);
  assert.deepEqual(r.omitidas.map(o => o.motivo), Array(3).fill('No está en soles'));
});

test('ids: repetidos idénticos se quedan y un reporte solapado no duplica', async () => {
  const a = 'PAGASTE,,Persona Uno,2.50,pan,01/12/2026 08:00\n';
  const primero = await leerCsv(YAPE + a + a);
  assert.equal(new Set(primero.movimientos.map(m => m.id)).size, 2);
  const otro = await leerCsv(YAPE + 'PAGASTE,,Persona Dos,9,,02/12/2026\n' + a);
  assert.equal(otro.movimientos[1].id, primero.movimientos[0].id);
  const estado = vacio();
  estado.movimientos = [...primero.movimientos, otro.movimientos[0]];
  assert.doesNotThrow(() => validar(estado));
  assert.ok(estado.movimientos.every(m => m.id.startsWith('imp-')));
});

test('nota larga se recorta y validar() la acepta', async () => {
  const r = await leerCsv(YAPE + `PAGASTE,,${'x'.repeat(150)},1,"${'y, '.repeat(60)}",01/12/2026\n`);
  assert.equal(r.movimientos[0].nota.length, 200);
  assert.doesNotThrow(() => validar({ ...vacio(), movimientos: r.movimientos }));
});

test('categorías: reglas, límites de palabra y lo aprendido', () => {
  const casos = { 'Uber BV': 'taxi', 'PedidosYa': 'delivery', 'Metro Surco': 'mercado', 'Metropolitano': 'transporte', 'Metro de Lima': 'transporte',
    'InkaFarma': 'salud', 'Netflix': 'suscripciones', 'Smart Fit': 'gym', 'H&M': 'ropa', 'Recibo de luz': 'casa', 'Persona · luz': 'casa',
    'Luz Prueba': 'otros', 'Busta Demo': 'otros' };
  for (const [nota, categoria] of Object.entries(casos)) assert.equal(sugerirCategoria(nota).categoria, categoria, nota);
  const previos = [{ tipo: 'gasto', nota: 'Persona Uno · pan', categoria: 'antojos', hormiga: false, fecha: '2026-12-01', creado: 1 }];
  assert.deepEqual(sugerirCategoria('persona uno · otra cosa', previos), { categoria: 'antojos', hormiga: false });
  assert.equal(sugerirCategoria('Persona Dos', previos).categoria, 'otros');
});

test('las categorías hormiga coinciden con app.js', () => {
  const app = fs.readFileSync(new URL('./app.js', import.meta.url), 'utf8');
  const tabla = app.slice(app.indexOf('const CATEGORIAS'), app.indexOf('const INGRESO'));
  assert.deepEqual([...tabla.matchAll(/(\w+): \['\w+', '[^']+', true,/g)].map(m => m[1]), HORMIGA);
});

test('archivos no válidos, protegidos o enormes', async () => {
  const noEs = /no es Excel \(\.xlsx\) ni CSV/;
  await assert.rejects(csv('%PDF-1.7 hola'), noEs);
  await assert.rejects(csv('<html><table></table></html>'), noEs);
  await assert.rejects(leerArchivo(new Blob([new Uint8Array([1, 0, 2])])), noEs);
  await assert.rejects(leerArchivo(new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 9, 9])])), noEs);
  await assert.rejects(leerArchivo(new Blob([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1])])), /contraseña/);
  await assert.rejects(leerArchivo(libro('', [], { clave: 1 })), /contraseña/);
  await assert.rejects(leerArchivo(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)])), /5 MB/);
  await assert.rejects(csv('a,b\n'.repeat(5001)), /5000 filas/);
  await assert.rejects(leerArchivo(libro('<row r="5001"><c r="A5001"><v>1</v></c></row>')), /5000 filas/);
  await assert.rejects(leerArchivo(libro(' '.repeat(51 * 1024 * 1024))), /demasiado grande/);
  assert.throws(() => interpretar([['hola', 'mundo']]), /No encontré las columnas/);
});
