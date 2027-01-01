import test from 'node:test';
import assert from 'node:assert/strict';
import { vacio, ciclo, disponible, simular, hormiga, proximosPagos, parsearMonto, validar, efectoExtra,
  repartoCuota, soloMinimos, dineroExtra, frecuentes, gastoPorDia, gastoPorCategoria, ritmo, excedenteBot } from './finanzas.js';

const base = (extra = {}) => {
  const e = vacio();
  e.ajustes.sueldo = 300000;
  return Object.assign(e, extra);
};
const deuda = (id, saldo, cuota, tea = 0, diaPago = null) =>
  ({ id, nombre: id, tipo: 'tarjeta', saldo, inicial: saldo, tea, cuota, diaPago });
const gasto = (monto, fecha, hormiga = false) =>
  ({ id: monto + fecha, tipo: 'gasto', monto, categoria: 'cafe', hormiga, nota: '', fecha, creado: 0 });

test('ciclo: día 31 en febrero y cambio de año', () => {
  assert.deepEqual(ciclo('2027-02-15', 31), { inicio: '2027-01-31', fin: '2027-02-28' });
  assert.deepEqual(ciclo('2027-02-28', 31), { inicio: '2027-02-28', fin: '2027-03-31' });
  assert.deepEqual(ciclo('2028-02-29', 31), { inicio: '2028-02-29', fin: '2028-03-31' });
  assert.deepEqual(ciclo('2026-12-29', 15), { inicio: '2026-12-15', fin: '2027-01-15' });
  assert.deepEqual(ciclo('2027-01-03', 15), { inicio: '2026-12-15', fin: '2027-01-15' });
});

test('hoy puedes gastar: normal y pasado', () => {
  const e = base(); // ciclo 1..31 de diciembre; el 22 quedan 10 días
  assert.equal(disponible(e, '2026-12-22').dias, 10);
  assert.equal(disponible(e, '2026-12-22').hoy, 30000);
  e.movimientos = [gasto(10000, '2026-12-22')];
  assert.equal(disponible(e, '2026-12-22').hoy, 20000);
  e.movimientos = [gasto(40000, '2026-12-22')];
  const d = disponible(e, '2026-12-22');
  assert.equal(d.hoy, -10000);
  assert.equal(d.disponible, 260000);
});

test('el mes no alcanza', () => {
  const e = base({ gastosFijos: [{ id: 'a', nombre: 'alquiler', monto: 350000 }] });
  assert.equal(disponible(e, '2026-12-22').disponible, -50000);
  assert.ok(disponible(e, '2026-12-22').hoy < 0);
});

test('pagar la cuota no descuenta dos veces; pagar de más sí cuenta', () => {
  const e = base({ deudas: [deuda('a', 100000, 20000)] });
  assert.equal(disponible(e, '2026-12-22').disponible, 280000);
  e.deudas[0].saldo = 80000;
  e.pagos = [{ id: 'p', deudaId: 'a', monto: 20000, fecha: '2026-12-10', creado: 0 }];
  assert.equal(disponible(e, '2026-12-22').disponible, 280000);
  e.deudas[0].saldo = 0;
  e.pagos[0].monto = 100000;
  assert.equal(disponible(e, '2026-12-22').disponible, 200000);
  e.deudas = []; // deuda borrada: lo pagado sigue gastado
  assert.equal(disponible(e, '2026-12-22').disponible, 200000);
});

test('ahorro: aportes netos con mínimo 0', () => {
  const e = base({ aportes: [{ id: '1', metaId: 'm', monto: -5000, fecha: '2026-12-02', creado: 0 }] });
  assert.equal(disponible(e, '2026-12-22').reservaAhorro, 0);
  e.ajustes.ahorroMensual = 10000;
  e.aportes[0].monto = 25000;
  assert.equal(disponible(e, '2026-12-22').reservaAhorro, 25000);
});

test('simulación: TEA 0 exacta y cuotas liberadas', () => {
  const uno = simular([deuda('a', 100000, 25000)], 0, 'avalancha');
  assert.deepEqual([uno.estado, uno.meses, uno.interes], ['ok', 4, 0]);
  const dos = simular([deuda('a', 10000, 10000), deuda('b', 100000, 10000)], 0, 'bolaNieve');
  assert.deepEqual(dos.orden.map(o => o.mes), [1, 6]);
});

test('simulación: avalancha paga menos o igual interés que bola de nieve', () => {
  const ds = [deuda('cara', 500000, 30000, 80), deuda('chica', 100000, 5000, 5)];
  const a = simular(ds, 30000, 'avalancha');
  const b = simular(ds, 30000, 'bolaNieve');
  assert.equal(a.orden[0].id, 'cara');
  assert.equal(b.orden[0].id, 'chica');
  assert.ok(a.interes < b.interes);
});

test('simulación: cuota que no cubre el interés y cuota 0', () => {
  const nunca = simular([deuda('a', 1000000, 1000, 90)], 0, 'avalancha');
  assert.equal(nunca.estado, 'nunca');
  assert.deepEqual(nunca.sinCubrir, ['a']);
  assert.equal(simular([deuda('a', 1000, 0)], 0, 'avalancha').estado, 'nunca');
  assert.equal(simular([deuda('a', 1000, 0)], 500, 'avalancha').meses, 2);
  assert.equal(simular([], 0, 'avalancha').estado, 'sinDeudas');
});

test('hormiga: con pocos datos no proyecta', () => {
  const e = base({ movimientos: [gasto(1000, '2026-12-24', true)] });
  assert.deepEqual([hormiga(e, '2026-12-29').total, hormiga(e, '2026-12-29').anual], [1000, null]);
  assert.equal(hormiga(e, '2026-12-30').anual, Math.round(1000 * 365 / 7));
  assert.equal(hormiga(base(), '2026-12-29').anual, null);
});

test('hormiga como pago a deudas', () => {
  const e = base({ deudas: [deuda('a', 500000, 20000, 60)] });
  const r = efectoExtra(e, 20000);
  assert.ok(r.meses > 0 && r.interes > 0);
});

test('próximos pagos: pendiente, vencido y ya pagado', () => {
  const e = base({ deudas: [deuda('a', 100000, 20000, 0, 30), deuda('b', 100000, 20000, 0, 5), deuda('c', 80000, 20000, 0, 10)] });
  e.pagos = [{ id: 'p', deudaId: 'c', monto: 20000, fecha: '2026-12-09', creado: 0 }];
  const r = proximosPagos(e, '2026-12-29');
  assert.deepEqual(r.map(x => [x.id, x.dias, x.vencido]), [['b', -24, true], ['a', 1, false]]);
  e.ajustes.diaPago = 15; // el día 5 cae en enero
  assert.equal(proximosPagos(e, '2026-12-29').find(x => x.id === 'b').fecha, '2027-01-05');
});

test('parseo de montos', () => {
  for (const [t, c] of [['12', 1200], ['12.50', 1250], ['12,50', 1250], ['1,200.50', 120050], ['1.200,50', 120050], ['1,200', 120000], [' S/ 5 ', 500]]) {
    assert.equal(parsearMonto(t), c, t);
  }
  for (const t of ['', '-5', '0', 'abc', '12a', '1,20,0', '1.2.3']) assert.equal(parsearMonto(t), null, t);
  assert.equal(parsearMonto('0', { cero: true }), 0);
});

test('validar copia', () => {
  const e = base({ deudas: [deuda('a', 100, 10)] });
  assert.deepEqual(validar(JSON.parse(JSON.stringify(e))), e);
  for (const malo of [null, {}, { ...e, version: 2 }, { ...e, deudas: [{ ...e.deudas[0], saldo: 1.5 }] },
    { ...e, movimientos: [gasto(1, '2026-02-30')] }, { ...e, metas: 'x' }]) {
    assert.throws(() => validar(malo));
  }
});

const cuadrado = (extra = {}) => base({
  gastosFijos: [{ id: 'luz', nombre: 'luz', monto: 10000 }, { id: 'alq', nombre: 'alquiler', monto: 90000 }],
  deudas: [deuda('a', 100000, 20000, 0, 5), deuda('b', 100000, 30000, 0, 28)],
  cuadre: { momento: 1000, fecha: '2026-12-22', dinero: 100000, fijosPagados: ['alq'], deudasPagadas: ['a'] },
  ...extra,
});
const g = (id, monto, fecha, creado) => ({ ...gasto(monto, fecha), id, creado });

test('cuadre a mitad de ciclo, con deuda ya pagada', () => {
  const d = disponible(cuadrado(), '2026-12-22');
  assert.equal(d.disponible, 100000 - 10000 - 30000);
  assert.equal(d.hoy, 6000);
  assert.deepEqual(proximosPagos(cuadrado(), '2026-12-22').map(p => p.id), ['b']);
});

test('cuadre: solo cuentan los gastos posteriores', () => {
  const e = cuadrado({ movimientos: [
    g('antes', 5000, '2026-12-22', 999), // mismo día, anotado antes
    g('despues', 2000, '2026-12-22', 1001),
    g('atrasado', 7000, '2026-12-20', 2000), // anotado después pero de una fecha anterior
  ] });
  const d = disponible(e, '2026-12-22');
  assert.equal(d.disponible, 58000);
  assert.equal(d.gastadoHoy, 2000);
});

test('cuadre: ahorro pendiente', () => {
  const e = cuadrado();
  e.ajustes.ahorroMensual = 20000;
  e.aportes = [{ id: '1', metaId: 'm', monto: 15000, fecha: '2026-12-02', creado: 1 }];
  assert.equal(disponible(e, '2026-12-22').reservaAhorro, 5000);
  e.aportes.push({ id: '2', metaId: 'm', monto: 8000, fecha: '2026-12-22', creado: 2000 });
  assert.equal(disponible(e, '2026-12-22').reservaAhorro, 8000);
});

test('cuadre: al cambiar de ciclo vuelve el sueldo', () => {
  const d = disponible(cuadrado(), '2027-01-02');
  assert.equal(d.cuadre, null);
  assert.equal(d.disponible, 300000 - 100000 - 50000);
});

test('reparto de la cuota y deuda que crece', () => {
  assert.deepEqual(repartoCuota(deuda('a', 100000, 17000, 0)), { interes: 0, capital: 17000 });
  const r = repartoCuota(deuda('a', 100000, 17000, 80));
  assert.equal(r.interes + r.capital, 17000);
  assert.ok(repartoCuota(deuda('a', 1000000, 1000, 90)).capital < 0);
});

test('solo mínimos frente al plan', () => {
  const ds = [deuda('a', 100000, 10000, 60), deuda('b', 20000, 10000, 0)];
  const min = soloMinimos(ds);
  const plan = simular(ds, 0, 'avalancha');
  assert.ok(min.meses > plan.meses && min.interes > plan.interes);
  assert.equal(soloMinimos([deuda('a', 1000000, 1000, 90), deuda('b', 100, 100)]).estado, 'nunca');
});

test('dinero extra: elige la que ahorra más y no pierde la cuota liberada', () => {
  const e = base({ deudas: [deuda('barata', 100000, 10000, 5), deuda('cara', 100000, 10000, 90)] });
  const r = dineroExtra(e, 50000);
  assert.deepEqual(r.reparto.map(x => [x.id, x.monto]), [['cara', 50000]]);
  assert.ok(r.interes > 0 && r.meses > 0);
  const todo = dineroExtra(e, 250000);
  assert.deepEqual([todo.despues.estado, todo.sobra], ['sinDeudas', 50000]);
  const una = base({ deudas: [deuda('a', 10000, 10000), deuda('b', 100000, 10000)] });
  assert.equal(dineroExtra(una, 10000).despues.meses, 5); // 100000 a 20000 por mes
  assert.equal(e.deudas[0].saldo, 100000);
});

test('gastos frecuentes', () => {
  const m = (id, monto, fecha) => ({ ...gasto(monto, fecha, true), id });
  const e = base({ movimientos: [m('1', 850, '2026-12-01'), m('2', 850, '2026-12-05'), m('3', 850, '2026-12-09'),
    m('4', 500, '2026-12-02'), m('5', 500, '2026-12-03'), m('6', 999, '2026-12-03'),
    m('7', 700, '2026-09-01'), m('8', 700, '2026-09-02')] });
  assert.deepEqual(frecuentes(e, '2026-12-29').map(f => [f.monto, f.veces]), [[850, 3], [500, 2]]);
});

test('validar copia con cuadre', () => {
  const e = cuadrado({ movimientos: [g('x', 1, '2026-12-22', 5)] });
  assert.deepEqual(validar(JSON.parse(JSON.stringify(e))), e);
  assert.throws(() => validar({ ...e, cuadre: { ...e.cuadre, dinero: -1 } }));
  assert.throws(() => validar({ ...e, cuadre: { ...e.cuadre, fijosPagados: 'no' } }));
  assert.throws(() => validar({ ...e, movimientos: [{ ...e.movimientos[0], creado: undefined }] }));
});

test('el pago extra a deudas se aparta una sola vez', () => {
  const e = base({ deudas: [deuda('a', 100000, 20000)] });
  e.ajustes.extraDeuda = 10000;
  const queda = () => disponible(e, '2026-12-22').disponible;
  const pagar = (monto, creado = 0) => {
    e.deudas[0].saldo -= monto;
    e.pagos.push({ id: 'p' + e.pagos.length, deudaId: 'a', monto, fecha: '2026-12-22', creado });
  };
  assert.equal(queda(), 270000);
  pagar(20000);
  assert.equal(queda(), 270000); // solo la cuota: falta el extra
  pagar(10000);
  assert.equal(queda(), 270000); // extra cumplido
  pagar(5000);
  assert.equal(queda(), 265000); // más que el plan
  // Con cuadre: lo pagado antes ya cumplió cuota y extra
  e.cuadre = { momento: 10, fecha: '2026-12-22', dinero: 50000, fijosPagados: [], deudasPagadas: ['a'] };
  assert.equal(queda(), 50000);
  e.pagos = []; // marcada como pagada sin anotar pagos: falta solo el extra
  assert.equal(queda(), 40000);
  pagar(10000, 20);
  assert.equal(queda(), 40000);
  // Nunca aparta más de lo que se debe
  Object.assign(e, { cuadre: null, pagos: [], deudas: [deuda('a', 25000, 20000)] });
  assert.equal(queda(), 275000);
});

test('gasto por día y por categoría', () => {
  const e = base({ movimientos: [gasto(500, '2026-03-10'), gasto(700, '2026-03-10'), gasto(300, '2026-03-04'), gasto(900, '2026-03-03'),
    { ...gasto(200, '2026-03-09'), categoria: 'taxi' }, { ...gasto(5000, '2026-03-09'), tipo: 'ingreso' }] });
  const dias = gastoPorDia(e, '2026-03-10');
  assert.equal(dias.length, 7);
  assert.deepEqual(dias[0], { fecha: '2026-03-04', total: 300 });
  assert.deepEqual(dias[5], { fecha: '2026-03-09', total: 200 });
  assert.equal(dias[6].total, 1200);
  assert.deepEqual(gastoPorCategoria(e, '2026-03-10'), [['cafe', 2400], ['taxi', 200]]);
});

test('ritmo del mes', () => {
  const d = { inicio: '2026-03-01', fin: '2026-04-01', dias: 31, disponible: 750, gastos: 250, cuadre: null };
  assert.deepEqual(ritmo(d), { parte: 0.75, marca: 1 });
  assert.equal(ritmo({ ...d, disponible: -10 }).parte, 0);
  assert.equal(ritmo({ ...d, dias: 10, cuadre: { fecha: '2026-03-12' } }).marca, 0.5);
});

test('historia de la deuda baja hasta cero', () => {
  const plan = simular([deuda('a', 100000, 25000)], 0, 'avalancha');
  assert.deepEqual(plan.historia, [100000, 75000, 50000, 25000, 0]);
  assert.equal(plan.historia.length, plan.meses + 1);
});

test('excedente para el bot: primero el fondo de emergencia; sin meta o sin ingreso no se calcula', () => {
  const e = base({
    metas: [{ id: 'm', nombre: 'Emergencia', objetivo: 100000 }],
    aportes: [{ id: 'a', metaId: 'm', monto: 60000, fecha: '2026-11-01', creado: 0 }],
  });
  assert.equal(excedenteBot(e, '2026-12-22').libre, null); // sin meta elegida
  e.ajustes.metaEmergencia = 'borrada';
  assert.equal(excedenteBot(e, '2026-12-22').meta, null);
  e.ajustes.metaEmergencia = 'm';
  const x = excedenteBot(e, '2026-12-22');
  assert.equal(x.falta, 40000);
  assert.equal(x.libre, disponible(e, '2026-12-22').disponible - 40000);
  e.metas[0].objetivo = 9e9;
  assert.equal(excedenteBot(e, '2026-12-22').libre, 0);
  e.ajustes.sueldo = 0;
  assert.equal(excedenteBot(e, '2026-12-22').sinIngreso, true);
  e.cuadre = { momento: 0, fecha: '2026-12-20', dinero: 500, fijosPagados: [], deudasPagadas: [] };
  assert.equal(excedenteBot(e, '2026-12-22').sinIngreso, false);
});

test('meta de emergencia: los datos y copias de antes siguen valiendo y la copia la conserva', () => {
  const viejo = base();
  delete viejo.ajustes.metaEmergencia;
  assert.equal(validar(viejo).ajustes.metaEmergencia, null);
  const e = base();
  e.ajustes.metaEmergencia = 'm';
  assert.equal(validar(JSON.parse(JSON.stringify({ ...e, gym: {} }))).ajustes.metaEmergencia, 'm');
  for (const malo of [7, '', {}]) {
    e.ajustes.metaEmergencia = malo;
    assert.throws(() => validar(e));
  }
});
