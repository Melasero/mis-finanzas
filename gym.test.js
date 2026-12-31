import test from 'node:test';
import assert from 'node:assert/strict';
import { vacio } from './finanzas.js';
import { GRUPOS, EQUIPOS, EJERCICIOS, PROGRAMAS } from './ejercicios.js';
import { RANGOS, vacioGym, validarGym, ejercicio, carga, unRM, top, rango, marcas, rangos, siguienteSerie, volumen,
  crearSesion, sugerir, terminar, minutos, calendario, racha, constancia, volumenSemanal, generar,
  costoPorEntreno, semanaActual, resumenSemana, momento, marcaAnterior } from './gym.js';

const base = () => {
  const e = vacioGym();
  Object.assign(e.perfil, { sexo: 'h', peso: 77 });
  return e;
};
// ej('press-banca', [kg, n], [kg, n])
const ej = (id, ...series) => ({ ej: id, descanso: 90, series: series.map(([kg, n, hecha = true]) => ({ kg, n, hecha })) });
const sesion = (fecha, ejercicios, extra = {}) => ({
  id: fecha + Math.random(), nombre: 'x', fecha, inicio: Date.parse(fecha), fin: Date.parse(fecha) + 36e5,
  peso: 77, origen: null, ejercicios, ...extra,
});
const conActiva = (e, ...ejercicios) => ({ ...e, activa: { ...sesion('2026-12-30', ejercicios), fin: null, descanso: null } });
const nivel = r => RANGOS.findIndex(x => x.id === r.id) * 3 + (r.escalon ?? 1);

test('1RM de los ejemplos, truncado', () => {
  assert.equal(unRM(carga(ejercicio('zancada'), 0, 77), 8), 63.3);
  assert.equal(unRM(carga(ejercicio('puente-gluteos'), 0, 77), 12), 48.4);
  assert.equal(unRM(100, 0), 100);
});

test('rangos: límites y escalones', () => {
  for (const [t, id] of [[1, 'titan'], [1.01, 'campeon'], [5, 'campeon'], [11, 'diamante'], [20, 'esmeralda'],
    [31, 'rubi'], [45, 'oro'], [61, 'plata'], [79, 'bronce'], [79.01, 'hierro'], [100, 'hierro']]) {
    assert.equal(rango(t).id, id, String(t));
  }
  assert.deepEqual([rango(61).escalon, rango(61).sp], [1, 0]); // el peor de plata
  assert.equal(rango(45.01).escalon, 3);
  assert.equal(rango(0.5).escalon, null);
  assert.equal(rango(null), null);
  for (let t = 0.1; t <= 100; t += 0.1) assert.ok(rango(t).sp >= 0 && rango(t).sp <= 100);
});

test('percentil: la referencia es la mediana', () => {
  const p = { sexo: 'h', peso: 75 };
  const banca = ejercicio('press-banca');
  assert.ok(Math.abs(top(banca, 75, p) - 50) < 0.01);
  assert.ok(top(banca, 100, p) < top(banca, 75, p));
  assert.equal(top(banca, 1000, p), 0.1);
  assert.equal(top(banca, 75, { sexo: null, peso: 75 }), null);
  assert.equal(top(ejercicio('plancha'), 75, p), null);
});

test('marcas: peso del día, sin peso corporal, tiempo e id desconocido', () => {
  const e = base();
  e.sesiones = [sesion('2026-12-01', [ej('zancada', [0, 8]), ej('plancha', [0, 30], [5, 30]), ej('inventado', [10, 5])])];
  const m = marcas(e);
  assert.equal(m.get('zancada').rm, 63.3);
  assert.deepEqual([m.get('plancha').rm, m.get('plancha').top, m.get('plancha').n, m.get('plancha').kg], [null, null, 30, 5]);
  assert.equal(m.get('inventado').top, null);
  e.perfil.peso = 100; // cambiar de peso no mueve el récord viejo
  assert.equal(marcas(e).get('zancada').rm, 63.3);
  e.sesiones[0].peso = null;
  e.perfil.peso = null;
  assert.equal(marcas(e).get('zancada').rm, null);
  assert.equal(volumen(e.sesiones[0]), 50);
});

test('volumen: cuenta el peso corporal una vez', () => {
  const s = sesion('2026-12-01', [ej('flexion', [0, 10], [0, 10, false]), ej('plancha', [0, 30])]);
  assert.equal(volumen(s), 492.8); // 77 × 0.64 × 10
  const zancadas = sesion('2026-12-02', [ej('zancada-mancuernas', [10, 8])]);
  assert.equal(volumen(zancadas), 560.4); // (77 × 0.65 + 10 × 2) × 8
  zancadas.peso = null;
  assert.equal(volumen(zancadas), 160); // 10 × 2 × 8
  assert.equal(volumen({ ...s, peso: null }), 0);

  const e = base();
  e.sesiones = [s, zancadas];
  assert.equal(marcas(e).get('flexion').mejorVolumen, 492.8);
  assert.equal(marcas(e).get('zancada-mancuernas').mejorVolumen, 560.4); // sin peso en la sesión usa el del perfil
});

test('agregación y rango predicho', () => {
  const e = base();
  assert.equal(rangos(e).global, null);
  const pechos = [['press-banca', 100], ['press-mancuernas', 30], ['contractora', 60], ['press-pecho-maquina', 20]];
  e.sesiones = [sesion('2026-12-01', pechos.map(([id, kg]) => ej(id, [kg, 5])))];
  const r = rangos(e);
  const mejores = [...marcas(e).values()].map(m => m.top).sort((a, b) => a - b).slice(0, 3);
  assert.equal(r.musculos.pecho.top, (mejores[0] + mejores[1] + mejores[2]) / 3);
  assert.equal(r.grupos.pecho.top, r.musculos.pecho.top);
  assert.ok(Math.abs(r.global.top - r.grupos.pecho.top) < 1e-9);
  assert.deepEqual([r.predicho, r.clasificados, r.grupos.core, r.musculos.biceps], [true, 4, null, null]);

  e.sesiones.push(sesion('2026-12-02', [ej('curl-barra', [20, 10])]));
  const dos = rangos(e);
  assert.ok(Math.abs(dos.global.top - (dos.grupos.pecho.top * 14 + dos.grupos.brazos.top * 13) / 27) < 1e-9);
  e.sesiones.push(sesion('2026-12-03', EJERCICIOS.filter(x => x.ref).slice(0, 10).map(x => ej(x.id, [20, 10]))));
  assert.equal(rangos(e).predicho, false);
  e.perfil.sexo = null;
  assert.equal(rangos(e).global, null);
});

test('siguiente serie: sube de rango y es la mínima', () => {
  const casos = [['press-banca', 40, 8], ['flexion', 0, 5], ['elevaciones-laterales', 6, 20], ['dominada', 0, 3]];
  for (const [id, kg, n] of casos) {
    const e = base();
    e.sesiones = [sesion('2026-12-01', [ej(id, [kg, n])])];
    const x = ejercicio(id);
    const marca = marcas(e).get(id);
    const s = siguienteSerie(x, marca, e.perfil);
    const sube = (k, reps) => nivel(rango(top(x, unRM(carga(x, k, 77), reps), e.perfil))) > nivel(rango(marca.top));
    assert.ok(s.n <= 20 && sube(s.kg, s.n), id);
    assert.equal(nivel(s.rango), nivel(rango(top(x, unRM(carga(x, s.kg, 77), s.n), e.perfil))));
    assert.ok(s.n === 1 || !sube(s.kg, s.n - 1), id);
    const paso = x.equipo === 'mancuernas' ? 1 : 2.5;
    assert.ok(s.kg === marca.kg || !sube(s.kg - paso, 20), id);
  }
  assert.equal(siguienteSerie(ejercicio('press-banca'), { top: 0.5, kg: 300 }, base().perfil), null);
  assert.equal(siguienteSerie(ejercicio('plancha'), { top: null, kg: 0 }, base().perfil), null);
});

test('sugerir', () => {
  const e = base();
  assert.deepEqual(sugerir(e, 'press-banca', 8), { kg: 0, n: 8 });
  const ultima = (id, ...s) => { e.sesiones = [sesion('2026-12-01', [ej(id, ...s)])]; };
  ultima('press-banca', [60, 8], [60, 8]);
  assert.deepEqual(sugerir(e, 'press-banca', 8), { kg: 62.5, n: 8 });
  ultima('press-banca', [60, 8], [60, 6]);
  assert.deepEqual(sugerir(e, 'press-banca', 8), { kg: 60, n: 8 });
  ultima('curl-mancuernas', [10, 12]);
  assert.deepEqual(sugerir(e, 'curl-mancuernas', 12), { kg: 11, n: 12 });
  ultima('flexion', [0, 12], [0, 11]);
  assert.deepEqual(sugerir(e, 'flexion', 10), { kg: 0, n: 12 });
  ultima('plancha', [0, 30]);
  assert.deepEqual(sugerir(e, 'plancha', 30), { kg: 0, n: 35 });
});

test('crear y terminar sesión', () => {
  const e = base();
  const rutina = { nombre: 'A', origen: null, ejercicios: [{ ej: 'press-banca', series: 2, objetivo: 8, descanso: 120 }] };
  const s = crearSesion(e, rutina, 1000, '2026-12-30');
  assert.deepEqual([s.fin, s.peso, s.fecha, s.descanso, s.ejercicios[0].series.length], [null, 77, '2026-12-30', null, 2]);
  assert.throws(() => terminar({ ...e, activa: s }, 2000), /Marca al menos una serie/);

  const a = conActiva(e, ej('press-banca', [60, 8], [60, 8, false]), ej('flexion', [0, 10, false]), ej('plancha', [0, 30]));
  const copia = structuredClone(a);
  const { estado, resumen } = terminar(a, a.activa.inicio + 1800000);
  assert.deepEqual(a, copia);
  assert.equal(estado.activa, null);
  assert.equal(estado.sesiones.length, 1);
  assert.deepEqual(resumen.sesion.ejercicios.map(x => [x.ej, x.series.length]), [['press-banca', 1], ['plancha', 1]]);
  assert.deepEqual([resumen.volumen, resumen.series, resumen.minutos], [480, 2, 30]);
  assert.deepEqual(resumen.records.map(r => [r.ej, r.tipo, r.antes]), [['press-banca', 'rm', null], ['plancha', 'tiempo', null]]);
  assert.deepEqual(resumen.subidas.map(x => [x.ej, x.antes]), [['press-banca', null]]);
  assert.deepEqual(validarGym(estado), estado);

  const igual = terminar(conActiva(estado, ej('press-banca', [60, 8])), 2e12).resumen;
  assert.deepEqual([igual.records, igual.subidas], [[], []]);
  const mas = terminar(conActiva(estado, ej('press-banca', [100, 8]), ej('plancha', [0, 45])), 2e12).resumen;
  assert.deepEqual(mas.records.map(r => [r.ej, r.tipo]), [['press-banca', 'rm'], ['press-banca', 'peso'], ['plancha', 'tiempo']]);
  assert.ok(nivel(mas.subidas[0].ahora) > nivel(mas.subidas[0].antes));
});

test('minutos', () => {
  assert.equal(minutos([{ ej: 'press-banca', series: 3, objetivo: 8, descanso: 80 }]), 6);
  assert.equal(minutos([ej('plancha', [0, 30], [0, 30])]), 4);
});

// Lunes 2026-12-07; 'casa-fuerte' entrena lunes, miércoles y viernes.
const conPlan = (...hechos) => {
  const e = base();
  e.plan = { programa: 'casa-fuerte', inicio: '2026-12-07' };
  e.sesiones = hechos.map(([fecha, rutina]) => sesion(fecha, [ej('flexion', [0, 10])], { origen: { programa: 'casa-fuerte', rutina } }));
  return e;
};
const fila = (c, w = 0) => c.semanas[w].map(h => [h.rutina, h.estado]);

test('calendario: compensar un día perdido', () => {
  const perdido = calendario(conPlan(), '2026-12-09');
  assert.deepEqual(fila(perdido), [[0, 'perdido'], [1, 'hoy'], [2, 'pendiente']]);
  assert.deepEqual([perdido.semana, perdido.siguiente.rutina, perdido.siguiente.estado], [1, 0, 'perdido']);
  const c = calendario(conPlan(['2026-12-08', 0], ['2026-12-10', 1]), '2026-12-10');
  assert.deepEqual(fila(c), [[0, 'hecho'], [1, 'hecho'], [2, 'pendiente']]);
  assert.deepEqual(c.siguiente, { fecha: '2026-12-11', rutina: 2, estado: 'pendiente' });
});

test('calendario: otro orden y rutina repetida', () => {
  const c = calendario(conPlan(['2026-12-07', 1]), '2026-12-08');
  assert.deepEqual(fila(c), [[1, 'hecho'], [0, 'pendiente'], [2, 'pendiente']]);
  assert.equal(c.siguiente.rutina, 0);
  assert.deepEqual(fila(calendario(conPlan(['2026-12-07', 1], ['2026-12-08', 1]), '2026-12-08')), [[1, 'hecho'], [1, 'hecho'], [0, 'pendiente']]);
});

test('calendario: semana completa, plan terminado y sin plan', () => {
  const tres = [['2026-12-07', 0], ['2026-12-09', 1], ['2026-12-11', 2]];
  const c = calendario(conPlan(...tres), '2026-12-12');
  assert.deepEqual([c.hechos, c.total, c.terminado], [3, 12, false]);
  assert.deepEqual(c.siguiente, { fecha: '2026-12-14', rutina: 0, estado: 'pendiente' });
  const fin = calendario(conPlan(...tres), '2027-01-04');
  assert.deepEqual([fin.semana, fin.terminado, fin.siguiente], [4, true, null]);
  const todo = [0, 1, 2, 3].flatMap(w => tres.map(([, r], i) => [`2026-12-${String(7 + 7 * w + i).padStart(2, '0')}`, r]));
  assert.deepEqual([calendario(conPlan(...todo), '2026-12-30').terminado], [true]);
  assert.equal(calendario(base(), '2026-12-30'), null);
  assert.equal(calendario({ ...base(), plan: { programa: 'no-existe', inicio: '2026-12-07' } }, '2026-12-30'), null);
});

test('racha, constancia y volumen semanal', () => {
  const e = base(); // hoy: miércoles 30
  e.sesiones = ['2026-12-13', '2026-12-14', '2026-12-27'].map(f => sesion(f, [ej('press-banca', [50, 10])]));
  assert.equal(racha(e, '2026-12-30'), 3); // 7-13, 14-20 y 21-27; la semana en curso no rompe
  assert.equal(racha(e, '2027-01-04'), 0);
  const c = constancia(e, '2026-12-30', 2);
  assert.deepEqual([c.length, c[0].fecha, c.at(-1).fecha, c[6].series], [10, '2026-12-21', '2026-12-30', 1]);
  assert.deepEqual(volumenSemanal(e, '2026-12-30', 3), [
    { lunes: '2026-12-14', volumen: 500 }, { lunes: '2026-12-21', volumen: 500 }, { lunes: '2026-12-28', volumen: 0 }]);
});

test('generar: todas las combinaciones', () => {
  const permitido = { casa: ['ninguno'], mancuernas: ['ninguno', 'mancuernas'], calistenia: ['ninguno', 'barraFija'], gimnasio: Object.keys(EQUIPOS) };
  for (const objetivo of ['fuerza', 'musculo', 'resistencia']) {
    for (const pedidos of [15, 30, 45, 60, 90]) {
      for (const zona of ['completo', 'traccion', 'empuje', 'superior', 'inferior']) {
        for (const equipo of Object.keys(permitido)) {
          for (const semilla of [1, 2, 99]) {
            const pide = { objetivo, minutos: pedidos, zona, equipo };
            const g = generar(pide, semilla);
            const donde = JSON.stringify(pide) + semilla;
            assert.ok(Math.abs(minutos(g.ejercicios) - pedidos) <= pedidos * 0.2, donde + ' ' + minutos(g.ejercicios));
            assert.equal(new Set(g.ejercicios.map(x => x.ej)).size, g.ejercicios.length, donde);
            assert.ok(g.ejercicios.every(x => x.series >= 1 && x.series <= 10 && permitido[equipo].includes(ejercicio(x.ej).equipo)), donde);
            assert.deepEqual(generar(pide, semilla), g);
          }
        }
      }
    }
  }
  const variados = new Set([1, 2, 3, 4, 5].map(s => JSON.stringify(generar({ objetivo: 'musculo', minutos: 45, zona: 'completo', equipo: 'gimnasio' }, s))));
  assert.ok(variados.size > 1);
});

test('costo por entreno', () => {
  const f = vacio();
  const gym = base();
  const gasto = (monto, fecha, categoria = 'gym') => ({ id: monto + fecha, tipo: 'gasto', monto, categoria, fecha });
  f.movimientos = [gasto(1000, '2026-12-01'), gasto(500, '2026-11-30'), gasto(700, '2026-12-10', 'cafe')];
  f.gastosFijos = [{ id: 'mensual', nombre: 'gym', monto: 8000 }];
  assert.equal(costoPorEntreno(f, gym, '2026-12-30'), null);
  gym.sesiones = [sesion('2026-12-02', []), sesion('2026-12-20', []), sesion('2026-11-01', [])];
  assert.deepEqual(costoPorEntreno(f, gym, '2026-12-30'), { gasto: 1000, entrenos: 2, costo: 500 });
  gym.perfil.fijoId = 'mensual';
  assert.deepEqual(costoPorEntreno(f, gym, '2026-12-30'), { gasto: 9000, entrenos: 2, costo: 4500 });
  assert.equal(costoPorEntreno(vacio(), gym, '2026-12-30'), null);
});

test('validarGym: ida y vuelta y rechazo de basura', () => {
  const e = base();
  assert.deepEqual(validarGym(vacioGym()), vacioGym());
  e.pesos = [{ id: '1', fecha: '2026-12-01', kg: 77.5 }];
  e.plan = { programa: 'no-existe', inicio: '2026-12-07' };
  e.rutinas = [{ id: 'r', nombre: 'mía', ejercicios: [{ ej: 'inventado', series: 3, objetivo: 10, descanso: 60 }] }];
  e.sesiones = [sesion('2026-12-01', [ej('press-banca', [62.5, 8])], { origen: { rutina: 'r' } }),
    sesion('2026-12-02', [ej('flexion', [0, 8])], { origen: { programa: 'casa-fuerte', rutina: 1 } })];
  e.activa = { ...sesion('2026-12-30', [ej('flexion', [0, 8, false])]), fin: null, descanso: { hasta: 5, total: 90 } };
  assert.deepEqual(validarGym(JSON.parse(JSON.stringify({ ...e, basura: 1 }))), e);
  const con = (f) => { const x = structuredClone(e); f(x); return x; };
  for (const malo of [null, {}, [], con(x => { x.version = 2; }), con(x => { x.perfil.peso = 10; }),
    con(x => { x.perfil.sexo = 'x'; }), con(x => { x.pesos.push({ id: '2', fecha: '2026-12-01', kg: 80 }); }),
    con(x => { x.plan.inicio = '2026-02-30'; }), con(x => { x.rutinas = 'x'; }), con(x => { x.rutinas[0].ejercicios = null; }),
    con(x => { x.sesiones[0].ejercicios[0].series[0].kg = -1; }), con(x => { x.sesiones[0].ejercicios[0].series[0].n = 1.5; }),
    con(x => { x.sesiones[1].id = x.sesiones[0].id; }), con(x => { x.sesiones[0].fin = null; }),
    con(x => { x.sesiones[0].origen = 'x'; }), con(x => { x.activa.fin = 5; }), con(x => { x.activa.descanso = 7; })]) {
    assert.throws(() => validarGym(malo), /Dato no válido/);
  }
});

test('catálogo íntegro', () => {
  const musculos = Object.values(GRUPOS).flatMap(g => Object.keys(g.musculos));
  assert.equal(new Set(EJERCICIOS.map(e => e.id)).size, EJERCICIOS.length);
  for (const e of EJERCICIOS) {
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(musculos.includes(e.musculo) && e.otros.every(m => musculos.includes(m)), e.id);
    assert.ok(e.equipo in EQUIPOS && e.coef >= 0 && e.coef <= 1 && [1, 2].includes(e.manos) && e.guia.length === 3, e.id);
    assert.ok(e.tipo === 'tiempo' ? e.ref === null : e.ref.h > 0 && e.ref.m > 0, e.id);
  }
  for (const m of musculos) assert.ok(EJERCICIOS.filter(e => e.musculo === m && e.tipo === 'reps').length >= 2, m);
  for (const q of Object.keys(EQUIPOS)) assert.ok(EJERCICIOS.some(e => e.equipo === q), q);
  const sin = EJERCICIOS.filter(e => e.equipo === 'ninguno');
  assert.ok(sin.length >= 22);
  for (const m of musculos) assert.ok(sin.some(e => e.musculo === m), 'sin equipo: ' + m);

  assert.equal(PROGRAMAS.length, 6);
  assert.equal(new Set(PROGRAMAS.map(p => p.id)).size, 6);
  const vale = { casa: ['ninguno'], mancuernas: ['ninguno', 'mancuernas'], gimnasio: Object.keys(EQUIPOS) };
  for (const p of PROGRAMAS) {
    assert.ok(p.semanas === 4 && p.dias.length === p.rutinas.length, p.id);
    for (const r of p.rutinas) {
      assert.ok(r.ejercicios.length >= 4 && r.ejercicios.length <= 7, p.id);
      for (const x of r.ejercicios) {
        assert.ok(vale[p.equipo].includes(ejercicio(x.ej)?.equipo), p.id + ' ' + x.ej);
        assert.ok(x.series > 0 && x.objetivo > 0 && x.descanso > 0, p.id + ' ' + x.ej);
      }
    }
  }
});

// casa-fuerte: lunes, miércoles y viernes, desde el lunes 2026-12-28 (la semana cruza de año)
const planAnual = (...fechas) => Object.assign(base(), {
  plan: { programa: 'casa-fuerte', inicio: '2026-12-28' },
  sesiones: fechas.map(([f, rutina]) => sesion(f, [ej('flexion', [0, 10], [0, 10, false])], { origen: { programa: 'casa-fuerte', rutina } })),
});

test('semana actual y resumen cruzando 2026 → 2027', () => {
  const e = planAnual(['2026-12-28', 0], ['2027-01-01', 1]);
  const dias = semanaActual(e, '2027-01-01');
  assert.deepEqual(dias.map(d => d.fecha.slice(5)), ['12-28', '12-29', '12-30', '12-31', '01-01', '01-02', '01-03']);
  assert.deepEqual(dias.map(d => d.estado), ['hecho', 'descanso', 'descanso', 'descanso', 'hecho', 'descanso', 'descanso']);
  assert.deepEqual(dias.map(d => d.hoy), [false, false, false, false, true, false, false]);
  const r = resumenSemana(e, '2027-01-01');
  assert.deepEqual([r.entrenos, r.series], [2, 2]);
  assert.ok(Math.abs(r.volumen - 2 * 492.8) < 1e-6);
  assert.equal(racha(e, '2027-01-04'), 1); // el lunes siguiente la racha sigue viva
  assert.equal(resumenSemana(e, '2027-01-04').entrenos, 0);
});

test('semana actual: previsto solo de hoy en adelante, y sin plan', () => {
  assert.deepEqual(semanaActual(planAnual(), '2026-12-30').map(d => d.estado),
    ['descanso', 'descanso', 'previsto', 'descanso', 'previsto', 'descanso', 'descanso']);
  assert.ok(semanaActual(base(), '2026-12-30').every(d => d.estado === 'descanso'));
  assert.deepEqual(resumenSemana(base(), '2026-12-30'), { entrenos: 0, series: 0, volumen: 0 });
});

test('momento: qué decir en la portada', () => {
  assert.equal(momento(base(), '2026-12-30'), 'nuevo');
  assert.equal(momento(planAnual(), '2026-12-30'), 'toca');
  assert.equal(momento(planAnual(), '2026-12-31'), 'descanso');
  assert.equal(momento(planAnual(['2026-12-30', 0]), '2026-12-30'), 'hecho');
  assert.equal(momento(planAnual(['2026-12-28', 0], ['2026-12-29', 1], ['2026-12-30', 2]), '2026-12-31'), 'completa');
  assert.equal(momento(planAnual(), '2027-02-01'), 'terminado');
  const libre = base();
  libre.sesiones = [sesion('2026-12-22', [ej('flexion', [0, 10])])];
  assert.equal(momento(libre, '2026-12-30'), 'racha');
  assert.equal(momento(libre, '2027-01-11'), 'vuelta'); // racha cortada
  assert.equal(racha(libre, '2027-01-11'), 0);
});

test('pesos decimales, ejercicios por tiempo y peso corporal', () => {
  const e = base();
  e.sesiones = [sesion('2026-12-30', [ej('press-banca', [52.5, 4]), ej('plancha', [2.5, 40]), ej('flexion', [0, 10])])];
  const limpio = validarGym(JSON.parse(JSON.stringify({ ...e, pesos: [{ id: 'p', fecha: '2027-01-01', kg: 74.6 }], sesiones: e.sesiones.map(s => ({ ...s, id: 's' })) })));
  assert.equal(limpio.pesos[0].kg, 74.6);
  assert.equal(limpio.sesiones[0].ejercicios[0].series[0].kg, 52.5);
  const r = resumenSemana(limpio, '2026-12-30');
  assert.equal(r.series, 3);
  assert.ok(Math.abs(r.volumen - (52.5 * 4 + 492.8)) < 1e-6); // la plancha no suma kilos
});

test('estado corrupto: se rechaza entero', () => {
  const bueno = JSON.parse(JSON.stringify(vacioGym()));
  for (const malo of [null, [], 'x', { ...bueno, version: 2 }, { ...bueno, sesiones: {} }, { ...bueno, perfil: null },
    { ...bueno, pesos: [{ id: 'p', fecha: '2027-02-30', kg: 70 }] }, { ...bueno, plan: { programa: 'casa-fuerte', inicio: 'ayer' } }]) {
    assert.throws(() => validarGym(malo), /Dato no válido/);
  }
  // un programa que ya no existe no rompe las pantallas
  const otro = validarGym({ ...bueno, plan: { programa: 'borrado', inicio: '2026-12-28' } });
  assert.equal(calendario(otro, '2026-12-30'), null);
  assert.equal(momento(otro, '2026-12-30'), 'nuevo');
});

test('marcaAnterior: la mejor serie de la última vez, con decimales, y null sin historial', () => {
  const e = vacioGym();
  assert.equal(marcaAnterior(e, 'press-banca'), null);
  const s = (fecha, kg) => ({ fecha, inicio: Date.parse(fecha), ejercicios: [{ ej: 'press-banca', series: [{ kg, n: 8, hecha: true }, { kg: kg + 2.5, n: 6, hecha: true }, { kg: 200, n: 1, hecha: false }] }] });
  e.sesiones = [s('2026-12-28', 60), s('2027-01-04', 62.5)];
  assert.deepEqual(marcaAnterior(e, 'press-banca'), { kg: 65, n: 6, hecha: true });
});
