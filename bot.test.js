import test from 'node:test';
import assert from 'node:assert/strict';
import { validarEnlace, validarRespuesta, conservar, resumen, ordenarBots, hace, tapar, camino, gestoBot, validarNoticias, validarNube, validarLlave, elegirFuentes, listoParaOperar, movimientosCartera, HISTORIA } from './bot-vista.js';

const TOKEN = 'token_inventado-de_prueba_123456';

test('solo acepta el enlace del panel en la red de la casa', () => {
  for (const host of ['192.168.0.10', '10.0.0.5', '172.16.0.1', '172.31.255.254', '127.0.0.1']) {
    assert.equal(validarEnlace(` http://${host}:8765/${TOKEN}/ `), `http://${host}:8765/${TOKEN}/`);
  }
  const malos = [
    `https://192.168.0.10:8765/${TOKEN}/`, `http://8.8.8.8:8765/${TOKEN}/`, `http://172.32.0.1:8765/${TOKEN}/`,
    `http://127.0.0.2:8765/${TOKEN}/`, `http://192.168.0.010:8765/${TOKEN}/`, `http://192.168.0.256:8765/${TOKEN}/`,
    `http://192.168.0.10/${TOKEN}/`, `http://192.168.0.10:70000/${TOKEN}/`, `http://192.168.0.10:8765/${TOKEN}`,
    `http://192.168.0.10:8765/corto/`, `http://192.168.0.10:8765/a/${TOKEN}/`, `http://yo@192.168.0.10:8765/${TOKEN}/`,
    `http://192.168.0.10:8765/${TOKEN}/?x=1`, `http://192.168.0.10:8765/${TOKEN}/#x`, `http://192.168.0.10.example.com:80/${TOKEN}/`,
    'javascript:alert(1)', '', null, 7,
  ];
  for (const enlace of malos) assert.equal(validarEnlace(enlace), null, String(enlace));
});

const bot = (cambios = {}) => ({
  id: 'actual', nombre: 'Bot estable', error: null, modo: 'simulado', parado: false, estado: 'trabajando',
  mercado_abierto: null, ultimo_mes: null, proxima_revision: null, ultima_revision: null, perdida_maxima_usd: 100,
  cuenta: { conectada: true, desactualizado: false, error: null,
    datos: { capital: 1100, efectivo: 100, ganancia: 100, aviso_sin_compras: null, posiciones: [{ nombre: 'Oro', valor: 1000, ganancia: null }] } },
  evolucion: [['01/12 11:00', 1000]], decision: { titulo: 'Decisión', lineas: [] }, simbolos: [], actividad: [], avisos: [],
  actualizado: 1, desactualizado: false, extra: '<img>', ...cambios,
});

test('valida la respuesta y descarta lo que no conoce', () => {
  const { bots } = validarRespuesta({ bots: [bot(), { id: 'crecimiento', nombre: 'Bot de crecimiento', error: 'sin config' }] });
  assert.equal(bots[0].extra, undefined);
  assert.equal(bots[1].error, 'sin config');
  assert.equal(validarRespuesta({ bots: [bot({ cuenta: { conectada: false } })] }).bots[0].cuenta.datos, null);
  const raros = [
    null, [], {}, { bots: [] }, { bots: [bot(), bot()] }, { bots: [bot({ id: 'otro' })] },
    { bots: [bot({ nombre: 'x'.repeat(601) })] }, { bots: [bot({ estado: '__proto__' })] },
    { bots: [bot({ perdida_maxima_usd: Infinity })] }, { bots: [bot({ evolucion: [['a', '1']] })] },
    { bots: [bot({ evolucion: Array(401).fill(['a', 1]) })] }, { bots: [bot({ avisos: 'hola' })] },
    { bots: [bot({ parado: 'no' })] },
  ];
  for (const r of raros) assert.throws(() => validarRespuesta(r));
});

test('suma los bots sin contar el que falla', () => {
  const { bots } = validarRespuesta({ bots: [bot(), { id: 'crecimiento', nombre: 'Bot de crecimiento', error: 'x' }] });
  const r = resumen(bots);
  assert.equal(r.capital, 1100);
  assert.equal(r.pct, 10);
  assert.deepEqual(r.sin, ['Bot de crecimiento']);
  assert.equal(resumen([bots[1]]), null);
});

test('el dinero real nunca se suma con el ficticio', () => {
  const de = (id, modo, capital) => ({ id, nombre: id, modo, cuenta: { datos: { capital, ganancia: 0 } } });
  assert.equal(resumen([de('a', 'simulado', 500), de('b', 'live', 120)]).capital, 120);
  assert.equal(resumen([de('a', 'simulado', 500), { ...de('b', 'live', 0), cuenta: null }]), null);
});

test('el de crecimiento va primero cuando opera en Alpaca', () => {
  const de = modo => ordenarBots([{ id: 'actual' }, { id: 'crecimiento', modo }])[0].id;
  assert.equal(de('paper'), 'crecimiento');
  assert.equal(de('live'), 'crecimiento');
  assert.equal(de('simulado'), 'actual');
});

test('dice hace cuánto', () => {
  assert.equal(hace(0, 30_000), 'hace un momento');
  assert.equal(hace(0, 5 * 60_000), 'hace 5 min');
  assert.equal(hace(0, 3 * 3_600_000), 'hace 3 h');
  assert.equal(hace(0, 86_400_000), 'hace 1 día');
  assert.equal(hace(10_000, 0), 'hace un momento');
});

test('tapa los montos en dólares de las frases, no los porcentajes ni las fechas', () => {
  assert.equal(tapar('Depósito de 100.00 USD ficticios. Capital: 1,200.50 USD.'), 'Depósito de •••• USD ficticios. Capital: •••• USD.');
  assert.equal(tapar('Perdió $1,000.00, un 5.0 % el 3 de enero'), 'Perdió $ ••••, un 5.0 % el 3 de enero');
});

test('mientras un bot carga se queda lo que ya había de él', () => {
  const crec = bot({ id: 'crecimiento', modo: 'paper' });
  const viejos = validarRespuesta({ bots: [bot(), crec] });
  const nuevos = validarRespuesta({ bots: [bot(), { id: 'crecimiento', nombre: 'Bot de crecimiento', error: 'Cargando…' }] });
  assert.equal(conservar(nuevos, viejos).bots[1], viejos.bots[1]);
  assert.equal(conservar(nuevos, null).bots[1].error, 'Cargando…');
  assert.equal(ordenarBots(nuevos.bots)[0].id, 'crecimiento');
  assert.deepEqual(resumen(nuevos.bots).sin, []);
});

test('los pasos a dinero real se validan y se cuentan', () => {
  const de = real => validarRespuesta({ bots: [bot(real === undefined ? {} : { real })] }).bots[0].real;
  const paso = (hecho, texto = 'Paso') => ({ texto, hecho });
  assert.deepEqual(de([{ ...paso(true), extra: 1 }, paso(false)]), [paso(true), paso(false)]);
  assert.equal(de(undefined), null);
  assert.equal(de(null), null);
  for (const real of ['x', {}, [null], [{ texto: 'a' }], [paso('si')], [paso(true, 7)], Array(9).fill(paso(true))]) {
    assert.throws(() => de(real), JSON.stringify(real));
  }
  assert.deepEqual(camino([paso(true), paso(false), paso(false)]), { hechos: 1, listo: false });
  assert.deepEqual(camino([paso(true), paso(true), paso(false)]), { hechos: 2, listo: true });
  assert.equal(camino([paso(false)]).listo, false);
});

test('la chica duerme sin datos o parado y se preocupa con un problema', () => {
  const b = { error: null, estado: 'trabajando' };
  assert.equal(gestoBot('bien', b), 'feliz');
  assert.equal(gestoBot('gris', b), 'dormida');
  assert.equal(gestoBot('rojo', { error: null, estado: 'parado' }), 'dormida');
  assert.equal(gestoBot('rojo', { error: 'x' }), 'preocupada');
  assert.equal(gestoBot('ambar', { error: null, estado: 'freno' }), 'preocupada');
});

test('las noticias se validan: solo enlaces de Google Noticias y con límites', () => {
  const n = (c = {}) => ({ titulo: 'Sube', fuente: 'Diario', enlace: 'https://news.google.com/rss/articles/abc', fecha: 100, simbolo: 'NVDA', nombre: 'Nvidia', tema: 'otro', ...c });
  const r = validarNoticias({
    version: 1, momento: 1, error: null, noticias: [
      n(), n({ fecha: 200, tema: 'chisme', titulo: '<img src=x>' }), null,
      n({ enlace: 'http://news.google.com/a' }), n({ enlace: 'https://news.google.com.malo.com/a' }),
      n({ enlace: 'https://yo@news.google.com/a' }), n({ enlace: 'javascript:alert(1)' }), n({ enlace: `https://news.google.com/${'a'.repeat(2000)}` }),
      n({ titulo: 'x'.repeat(601) }), n({ fecha: 'ayer' }),
    ],
    movimientos: [{ nombre: 'Apple', cambio: 0.01, fuerte: false }, { nombre: 'Tesla', cambio: -0.06, fuerte: true }, { nombre: 'Meta', cambio: '1' }],
  });
  assert.deepEqual(r.noticias.map(x => [x.fecha, x.tema, x.titulo]), [[200, 'otro', '<img src=x>'], [100, 'otro', 'Sube']]);
  assert.deepEqual(r.movimientos.map(m => m.nombre), ['Tesla', 'Apple']);
  const vacio = { version: 1, momento: 1, noticias: [], movimientos: [], error: 'Cargando las noticias…' };
  assert.equal(validarNoticias(vacio).error, 'Cargando las noticias…');
  for (const raro of [null, {}, { ...vacio, version: 2 }, { ...vacio, noticias: Array(51).fill(n()) }, { ...vacio, movimientos: {} }]) {
    assert.throws(() => validarNoticias(raro));
  }
});

test('la cripto es opcional, va aparte y si viene mal no tumba a los otros bots', () => {
  const c = {
    capital: 500, valor: 510, ganancia_pct: 2, parado: false, revision: '01/01 10:00', aviso: null,
    monedas: [{ nombre: 'Bitcoin', dentro: false, valor: 0, precio: 90000, ganancia_pct: null, motivo: 'espera fuera' }],
    operaciones: [{ fecha: '01/01 08:00', moneda: 'BTC', lado: 'venta', usd: 250, resultado_pct: -1.5 }],
    evolucion: [['01/01 08:00', 500]],
  };
  const de = cripto => validarRespuesta({ bots: [bot()], cripto });
  assert.deepEqual(de(c).cripto, c);
  assert.equal(de(undefined).cripto, null);
  assert.equal(de(null).cripto, null);
  for (const raro of ['x', { ...c, valor: '510' }, { ...c, monedas: [null] }, { ...c, evolucion: Array(201).fill(['a', 1]) }]) {
    assert.equal(de(raro).cripto, null);
    assert.equal(de(raro).bots.length, 1);
  }
  assert.deepEqual(resumen(de(c).bots), resumen(de(null).bots));
  assert.deepEqual(conservar(de(c), null).cripto, c);
});

const estrategia = (cambios = {}) => ({
  id: 'spy', nombre: 'Comprar SPY', tipo: 'fondos', referencia: true, estado: 'detenida', detenida_el: '01/02/2027',
  valor: 510, ganancia_pct: 2, caida_pct: -3, freno_pct: null, costes: 0.5, operaciones: 1, tiene: ['SPY'], regla: 'comprar y no tocar',
  evolucion: [['04/01', 500], ['05/01', 510]], ...cambios,
});
const laboratorio = (cambios = {}) => ({
  inicio: '04/01/2027', primer_balance: '04/04/2027', fin: '04/07/2027', dia: 12, dias_total: 181, terminado: false,
  capital: 500, revision: null, aviso: null, estrategias: [estrategia()],
  resumenes: [{ semana: '04/01 al 10/01', aprendido: ['algo'], incidencias: [],
    ranking: [{ id: 'spy', nombre: 'Comprar SPY', tipo: 'fondos', valor: 510, semana_pct: 1, ganancia_pct: 2, caida_pct: -3 }] }],
  incidencias: { errores: 0, alpaca: 1, horas_apagada: 2.5 }, ...cambios,
});

test('laboratorio, disciplina, cambio y depósito: opcionales; lo inválido queda en null sin tumbar el resto', () => {
  const nuevos = { laboratorio: laboratorio(), disciplina: { dias: 3, desde: '01/01/2027', motivo: 'reanudaste' }, cambio: { usdpen: 3.75 }, deposito: { usd: 100, dia: 1 } };
  const r = validarRespuesta({ bots: [bot()], ...nuevos });
  for (const k of Object.keys(nuevos)) assert.deepEqual(r[k], nuevos[k]);
  assert.deepEqual(validarRespuesta(r).laboratorio, nuevos.laboratorio); // lo guardado se vuelve a validar igual
  for (const viejo of [validarRespuesta({ bots: [bot()] }), validarRespuesta({ bots: [bot()], laboratorio: null, disciplina: null, cambio: null, deposito: null })]) {
    for (const k of Object.keys(nuevos)) assert.equal(viejo[k], null);
  }
  const malos = {
    laboratorio: ['x', [], laboratorio({ dia: 1.5 }), laboratorio({ capital: 0 }), laboratorio({ estrategias: [estrategia({ id: 7 })] }), laboratorio({ estrategias: Array(31).fill(estrategia()) }),
      laboratorio({ estrategias: [estrategia({ valor: Infinity })] }), laboratorio({ estrategias: [estrategia({ regla: 'x'.repeat(601) })] }),
      laboratorio({ estrategias: [estrategia({ evolucion: Array(201).fill(['a', 1]) })] }), laboratorio({ resumenes: Array(31).fill(laboratorio().resumenes[0]) }),
      laboratorio({ incidencias: null })],
    disciplina: [{ dias: -1, desde: 'a', motivo: 'b' }, { dias: '3', desde: 'a', motivo: 'b' }, 7],
    cambio: [{ usdpen: 0 }, { usdpen: '3.7' }, { usdpen: NaN }],
    deposito: [{ usd: -1, dia: 1 }, { usd: 100, dia: 32 }, {}],
  };
  for (const [campo, valores] of Object.entries(malos)) {
    for (const malo of valores) {
      const x = validarRespuesta({ bots: [bot()], ...nuevos, [campo]: malo });
      assert.equal(x[campo], null, `${campo}: ${JSON.stringify(malo)?.slice(0, 80)}`);
      assert.equal(x.bots.length, 1);
      for (const k of Object.keys(nuevos)) if (k !== campo) assert.notEqual(x[k], null);
    }
  }
});

test('laboratorio: 7 carteras viejas, 8 con la mezcla y un id desconocido que se ignora', () => {
  const de = ids => validarNube({ generado: 1, laboratorio: laboratorio({ estrategias: ids.map(id => estrategia({ id })) }) }).laboratorio;
  const siete = ['estable', 'crecimiento', 'impulso', 'spy', 'cripto_cruce', 'cripto_ruptura', 'btc'];
  assert.deepEqual(de(siete).estrategias.map(e => e.id), siete);
  assert.deepEqual(de([...siete, 'mezcla']).estrategias.map(e => e.id), [...siete, 'mezcla']);
  assert.deepEqual(de([...siete, 'mezcla', 'futura']).estrategias.map(e => e.id), [...siete, 'mezcla']);
  const nueva = laboratorio({ estrategias: [estrategia({ id: 'mezcla', desde: '11/01/2027' })] });
  assert.equal(validarNube({ generado: 1, laboratorio: nueva }).laboratorio.estrategias[0].desde, '11/01/2027');
});

const criptoNube = {
  capital: 500, valor: 505, ganancia_pct: 1, parado: false, revision: null, aviso: null, monedas: [], operaciones: [], evolucion: [],
};

test('datos.json de la nube: generado obligatorio y cada parte se valida aparte', () => {
  const nuevo = { bots: [], deposito: null, telegram: null, orden: null };
  const nube = { generado: 1798760000, cripto: criptoNube, laboratorio: laboratorio(), cambio: { usdpen: 3.4 }, disciplina: { dias: 3, desde: '01/01/2027', motivo: 'reanudaste' }, ...nuevo };
  assert.deepEqual(validarNube({ ...nube, extra: 1 }), nube);
  assert.deepEqual(validarNube(validarNube(nube)), nube);
  const parcial = { generado: 1, cripto: null, laboratorio: null, cambio: null, disciplina: null, ...nuevo };
  assert.deepEqual(validarNube(parcial), parcial);
  assert.deepEqual(validarNube({ generado: 1 }), parcial);
  const danado = validarNube({ ...nube, laboratorio: 'x', cambio: { usdpen: 0 } });
  assert.equal(danado.laboratorio, null);
  assert.equal(danado.cambio, null);
  assert.deepEqual(danado.cripto, criptoNube);
  for (const generado of [undefined, null, 0, -1, 1.5, '1', NaN]) assert.throws(() => validarNube({ ...nube, generado }), String(generado));
  for (const raro of [null, [], 'x', 7]) assert.throws(() => validarNube(raro));
});

test('la llave solo se acepta con el formato de GitHub', () => {
  const llave = 'github_pat_' + 'INVENTADA_0'.repeat(3);
  assert.equal(validarLlave(`  ${llave}\n`), llave);
  for (const mala of ['', 'github_pat_corta', 'ghp_' + 'a'.repeat(36), llave + ' x', llave + '-', 'github_pat_' + 'a'.repeat(301), null, 7]) {
    assert.equal(validarLlave(mala), null, String(mala));
  }
});

test('cripto, laboratorio y cambio salen de la nube y si no del panel; la disciplina, la de menos días', () => {
  const panel = { cripto: 'cP', laboratorio: 'lP', cambio: 'xP', deposito: 'dP', disciplina: { dias: 2 } };
  const nube = { cripto: 'cN', laboratorio: null, cambio: null, disciplina: { dias: 9 } };
  const r = elegirFuentes(panel, nube);
  assert.deepEqual(r.cripto, { fuente: 'nube', dato: 'cN' });
  assert.deepEqual(r.laboratorio, { fuente: 'panel', dato: 'lP' });
  assert.equal(r.cambio, 'xP');
  assert.equal(r.deposito, 'dP');
  assert.equal(r.disciplina.dias, 2);
  assert.equal(elegirFuentes(panel, { disciplina: { dias: 0 } }).disciplina.dias, 0);
  assert.deepEqual(elegirFuentes(null, nube), { cripto: r.cripto, bots: [], laboratorio: null, cambio: null, deposito: null, disciplina: { dias: 9 } });
  assert.deepEqual(elegirFuentes(undefined, undefined), { cripto: null, bots: [], laboratorio: null, cambio: null, deposito: null, disciplina: null });
});

test('¿Listo para operar?: panel viejo sin tarjeta, y solo dice «Listo» con todo bien y conectado', () => {
  const comprobaciones = ['cuenta', 'precios', 'revision', 'freno'].map(id => ({ id, ok: true, texto: id }));
  const de = (cambios, extra) => validarRespuesta({ bots: [bot({ comprobaciones, ...cambios })], ...extra });
  const viejo = validarRespuesta({ bots: [bot()] });
  assert.equal(viejo.bots[0].comprobaciones, null);
  assert.equal(viejo.telegram, null);
  assert.equal(listoParaOperar(viejo.bots[0], { enLinea: true, momento: 0, telegram: null }), null);
  assert.equal(de({ comprobaciones: 'x' }).bots[0].comprobaciones, null);
  const red = { enLinea: true, momento: 1000, cargandoAlguno: false, telegram: true };
  const ver = (cambios = {}, deRed = {}) => listoParaOperar(de(cambios).bots[0], { ...red, ...deRed }, 2000);
  assert.equal(ver().titulo, 'Listo para operar');
  assert.equal(ver({}, { enLinea: null }).titulo, 'Comprobando…');
  assert.equal(ver({}, { momento: -200_000 }).titulo, 'Comprobando…');
  assert.deepEqual(ver({}, { enLinea: false }).fallos.map(f => f.id), ['panel']);
  assert.deepEqual(ver({}, { telegram: false }).fallos.map(f => f.texto), ['Sin avisos por Telegram']);
  assert.deepEqual(ver({ desactualizado: true }).fallos.map(f => f.id), ['panel']);
  const con = ok => ({ comprobaciones: [{ id: 'revision', ok, texto: 'r' }] });
  assert.equal(ver(con(null)).titulo, 'Comprobando…');
  assert.equal(ver(con(false)).titulo, 'Revisa esto antes de operar');
  assert.equal(de({}, { telegram: false }).telegram, false);
});

const deNube = cambios => validarNube({ generado: 1, cripto: criptoNube, ...cambios });
const crec = (cambios = {}) => bot({ id: 'crecimiento', nombre: 'Bot de crecimiento', ...cambios });
const ordenNube = { bot: 'actual', accion: 'depositar', ok: true, mensaje: 'Depositado', hora: 1798760100 };
const quien = (panel, nube) => elegirFuentes(panel, nube).bots.map(v => [v.dato.id, v.fuente, v.dato.nombre]);

test('bots en la nube: nube vieja, nube sola, uno en cada lado y el mismo en los dos', () => {
  const panel = validarRespuesta({ bots: [bot(), crec()], deposito: { usd: 100, dia: 1 } });
  const vieja = deNube({});
  assert.deepEqual(vieja.bots, []);
  assert.deepEqual(quien(panel, vieja), [['actual', 'panel', 'Bot estable'], ['crecimiento', 'panel', 'Bot de crecimiento']]);
  assert.deepEqual(elegirFuentes(panel, vieja).deposito, { usd: 100, dia: 1 });
  const sola = deNube({ bots: [bot({ nombre: 'Bot Buffett' }), crec()], deposito: { usd: 50, dia: 2 }, telegram: true });
  assert.deepEqual(quien(null, sola).map(x => x[1]), ['nube', 'nube']);
  assert.deepEqual(elegirFuentes(null, sola).deposito, { usd: 50, dia: 2 });
  assert.deepEqual(validarNube(sola), sola); // lo guardado se vuelve a validar igual
  const uno = deNube({ bots: [bot({ nombre: 'Bot Buffett' })] });
  assert.deepEqual(quien(panel, uno), [['actual', 'nube', 'Bot Buffett'], ['crecimiento', 'panel', 'Bot de crecimiento']]);
  assert.deepEqual(quien(panel, sola).map(x => x[1]), ['nube', 'nube']);
  const juntos = elegirFuentes(panel, sola).bots.map(v => v.dato);
  assert.equal(juntos.length, 2);
  assert.equal(resumen(juntos).capital, 2200); // sin sumar dos veces
});

test('la respuesta de una orden (confirmada, fallida o de otro bot) se lee tal cual', () => {
  for (const o of [ordenNube, { ...ordenNube, ok: false, mensaje: 'No hay efectivo' }, { ...ordenNube, bot: 'cripto', accion: 'parar' }]) {
    assert.deepEqual(deNube({ orden: o }).orden, o);
  }
  assert.equal(deNube({ orden: null }).orden, null);
});

test('lo nuevo de la nube mal formado queda vacío sin tumbar lo demás', () => {
  const malos = {
    bots: ['x', {}, [null], [bot(), bot()], [bot({ id: 'otro' })], [bot(), crec(), bot()], [bot({ parado: 1 })]],
    deposito: [{ usd: 0, dia: 1 }, 7],
    telegram: ['si'],
    orden: ['x', {}, { ...ordenNube, bot: 'otro' }, { ...ordenNube, accion: 'vender' }, { ...ordenNube, ok: 'si' }, { ...ordenNube, hora: '1' }, { ...ordenNube, mensaje: null }],
  };
  for (const [campo, valores] of Object.entries(malos)) {
    for (const malo of valores) {
      const n = deNube({ [campo]: malo });
      assert.deepEqual(n[campo], campo === 'bots' ? [] : null, `${campo}: ${JSON.stringify(malo)?.slice(0, 80)}`);
      assert.deepEqual(n.cripto, criptoNube);
    }
  }
});

test('un bot de la nube no espera a la PC en «¿Listo para operar?»', () => {
  const b = (ok = true) => validarNube({ generado: 1, bots: [bot({ comprobaciones: [{ id: 'revision', ok, texto: 'r' }] })] }).bots[0];
  const HORA = 3_600_000;
  const ver = (horas, ok) => listoParaOperar(b(ok), { nube: true, momento: 0, telegram: null }, horas * HORA);
  assert.equal(ver(5).titulo, 'Listo para operar');
  assert.equal(ver(5).items.at(-1).texto, 'La nube revisó hace 5 h');
  assert.deepEqual(ver(25).fallos.map(f => f.texto), ['La nube no revisa desde hace 1 día']);
  assert.equal(ver(5, null).titulo, 'Hay algo sin comprobar');
});

test('qué movió la cartera: cruza por nombre y no cuenta precios malos', () => {
  const s = (nombre, cambio_pct, desactualizado = false) => ({ nombre, cambio_pct, desactualizado });
  const b = (posiciones, simbolos) => ({ cuenta: { datos: { posiciones } }, simbolos });
  const p = (nombre, valor) => ({ nombre, valor, ganancia: null });
  const m = movimientosCartera(b([p('A', 101), p('B', 90), p('C', 50), p('D', 10)], [s('A', 1), s('B', -10), s('C', 5, true), s('D', -100)]));
  assert.deepEqual(m.filas.map(f => f.nombre), ['B', 'A']);
  assert.ok(Math.abs(m.total + 9) < 1e-9);
  assert.equal(m.faltan, 2);
  assert.equal(movimientosCartera(b([p('A', 1)], [s('A', null)])), null);
  for (const x of Object.values(HISTORIA)) assert.equal(x.anios.length, 21);
});
