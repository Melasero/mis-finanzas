import test from 'node:test';
import assert from 'node:assert/strict';
import { validarEnlace, validarRespuesta, conservar, resumen, ordenarBots, hace, tapar, camino, gestoBot, validarNoticias } from './bot-vista.js';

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
