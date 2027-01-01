// Cálculos puros. Dinero en céntimos enteros, fechas 'YYYY-MM-DD'; "hoy" siempre entra como parámetro.

const MAX_CENTIMOS = 1e11;
export const TIPOS_DEUDA = ['tarjeta', 'prestamo', 'personal', 'tienda'];

export const vacio = () => ({
  version: 1,
  ajustes: { sueldo: 0, diaPago: 1, ahorroMensual: 0, limiteHormiga: 0, extraDeuda: 0, metodo: 'avalancha', ocultar: false, metaEmergencia: null },
  gastosFijos: [], movimientos: [], deudas: [], pagos: [], metas: [], aportes: [],
  cuadre: null, creado: null, ultimaCopia: null, bienvenida: false,
});

const ms = f => Date.parse(f + 'T00:00:00Z');
const iso = t => new Date(t).toISOString().slice(0, 10); // solo sobre fechas UTC construidas aquí
export const diasEntre = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);
export const sumarDias = (f, n) => iso(ms(f) + n * 864e5);
export const fechaValida = f => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(ms(f)) && iso(ms(f)) === f;

// Día `dia` del mes (mes 0-11, puede salirse del año); si no existe, el último día.
function diaDelMes(anio, mes, dia) {
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return iso(Date.UTC(anio, mes, Math.min(dia, ultimo)));
}
const partes = f => [Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1];

// fin = próximo día de pago (no entra en el ciclo)
export function ciclo(hoy, diaPago) {
  const [a, m] = partes(hoy);
  const este = diaDelMes(a, m, diaPago);
  return hoy >= este
    ? { inicio: este, fin: diaDelMes(a, m + 1, diaPago) }
    : { inicio: diaDelMes(a, m - 1, diaPago), fin: este };
}

const enCiclo = (lista, c) => lista.filter(x => x.fecha >= c.inicio && x.fecha < c.fin);
const suma = (lista, f = x => x.monto) => lista.reduce((t, x) => t + f(x), 0);

export const saldoMeta = (estado, id) => suma(estado.aportes.filter(a => a.metaId === id));

// "Ajustar con mi dinero real": solo vale en el ciclo en que se hizo.
export function cuadreVigente(estado, hoy) {
  const q = estado.cuadre;
  const c = ciclo(hoy, estado.ajustes.diaPago);
  return q && q.fecha >= c.inicio && q.fecha < c.fin ? q : null;
}

export function disponible(estado, hoy) {
  const { ajustes } = estado;
  const c = ciclo(hoy, ajustes.diaPago);
  const q = cuadreVigente(estado, hoy);
  // Con cuadre, lo anotado antes ya está reflejado en el dinero que se contó.
  const despues = x => !q || (x.creado > q.momento && x.fecha >= q.fecha);
  const movs = enCiclo(estado.movimientos, c).filter(despues);
  const pagos = enCiclo(estado.pagos, c).filter(despues);
  const aportes = enCiclo(estado.aportes, c);
  const ingresos = suma(movs.filter(m => m.tipo === 'ingreso'));
  const gastos = suma(movs.filter(m => m.tipo === 'gasto'));
  const fijos = suma(estado.gastosFijos.filter(f => !q?.fijosPagados.includes(f.id)));
  // El pago extra del plan también se aparta; lo pagado por encima de las cuotas ya lo va cubriendo.
  let pagadoDeMas = 0;
  let saldoLibre = 0;
  const cuotas = suma(estado.deudas, d => {
    const pagado = suma(pagos.filter(p => p.deudaId === d.id));
    const antes = suma(enCiclo(estado.pagos, c).filter(p => p.deudaId === d.id && !despues(p)));
    const yaPagada = q?.deudasPagadas.includes(d.id);
    const reserva = yaPagada ? pagado : Math.max(pagado, Math.min(d.cuota, d.saldo + pagado));
    pagadoDeMas += Math.max(0, (yaPagada ? Math.max(antes, d.cuota) : antes) + pagado - d.cuota);
    saldoLibre += d.saldo - (reserva - pagado);
    return reserva;
  });
  const reservaExtra = Math.min(Math.max(0, ajustes.extraDeuda - pagadoDeMas), saldoLibre);
  const reservaDeudas = cuotas + reservaExtra + suma(pagos.filter(p => !estado.deudas.some(d => d.id === p.deudaId))); // pagos de deudas ya borradas
  const aportadoAntes = Math.max(0, suma(aportes.filter(a => !despues(a))));
  const reservaAhorro = Math.max(suma(aportes.filter(despues)), ajustes.ahorroMensual - aportadoAntes, 0);
  const base = q ? q.dinero : ajustes.sueldo;
  const resto = base + ingresos - fijos - reservaDeudas - reservaAhorro - gastos;
  const gastadoHoy = suma(movs.filter(m => m.tipo === 'gasto' && m.fecha === hoy));
  const dias = diasEntre(hoy, c.fin);
  return {
    ...c, dias, ingresos, gastos, fijos, reservaDeudas, reservaAhorro, gastadoHoy,
    base, cuadre: q,
    disponible: resto,
    hoy: Math.floor((resto + gastadoHoy) / dias) - gastadoHoy,
  };
}

// Lo gastado cada uno de los últimos n días, del más antiguo a hoy.
export const gastoPorDia = (estado, hoy, n = 7) => Array.from({ length: n }, (_, i) => {
  const fecha = sumarDias(hoy, i - n + 1);
  return { fecha, total: suma(estado.movimientos.filter(m => m.tipo === 'gasto' && m.fecha === fecha)) };
});

// Gastos del ciclo sumados por categoría, de mayor a menor.
export function gastoPorCategoria(estado, hoy) {
  const total = {};
  for (const m of enCiclo(estado.movimientos, ciclo(hoy, estado.ajustes.diaPago))) {
    if (m.tipo === 'gasto') total[m.categoria] = (total[m.categoria] ?? 0) + m.monto;
  }
  return Object.entries(total).sort((a, b) => b[1] - a[1]);
}

// Sobre lo que devuelve disponible(): parte del dinero libre que queda y parte de los días que quedan (0 a 1).
export function ritmo(d) {
  const acotar = v => Math.max(0, Math.min(1, v));
  return {
    parte: d.disponible > 0 ? acotar(d.disponible / (d.disponible + d.gastos)) : 0,
    marca: acotar(d.dias / diasEntre(d.cuadre ? d.cuadre.fecha : d.inicio, d.fin)),
  };
}

export const tasaMensual = tea => Math.pow(1 + tea / 100, 1 / 12) - 1;

export function ordenar(deudas, metodo) {
  return [...deudas].sort((a, b) => (metodo === 'avalancha' ? b.tea - a.tea : 0) || a.saldo - b.saldo);
}

export function simular(deudas, extra, metodo) {
  const activas = ordenar(deudas.filter(d => d.saldo > 0), metodo).map(d => ({ ...d, r: tasaMensual(d.tea) }));
  const orden = activas.map(d => ({ id: d.id, nombre: d.nombre, mes: null }));
  if (!activas.length) return { estado: 'sinDeudas', meses: 0, interes: 0, orden, sinCubrir: [], historia: [0] };
  const sinCubrir = activas.filter(d => d.cuota <= Math.round(d.saldo * d.r)).map(d => d.id);
  // El presupuesto no baja al terminar una deuda: así su cuota pasa a la siguiente.
  const presupuesto = extra + suma(activas, d => d.cuota);
  let interes = 0;
  const historia = [suma(activas, d => d.saldo)]; // lo que se debe hoy y al cerrar cada mes
  for (let mes = 1; mes <= 600; mes++) {
    let queda = presupuesto;
    const pagar = (d, tope) => {
      const p = Math.min(tope, d.saldo, queda);
      d.saldo -= p;
      queda -= p;
    };
    for (const d of activas) {
      const i = Math.round(d.saldo * d.r);
      d.saldo += i;
      interes += i;
    }
    for (const d of activas) pagar(d, d.cuota);
    for (const d of activas) pagar(d, queda);
    activas.forEach((d, i) => { if (d.saldo === 0 && !orden[i].mes) orden[i].mes = mes; });
    historia.push(suma(activas, d => d.saldo));
    if (orden.every(o => o.mes)) return { estado: 'ok', meses: mes, interes, orden, sinCubrir, historia };
    if (suma(activas, d => d.saldo) > 1e14) break;
  }
  return { estado: 'nunca', meses: null, interes: null, orden, sinCubrir, historia };
}

// Primer mes: cuánto de la cuota es interés y cuánto baja la deuda (negativo = la deuda crece).
export function repartoCuota({ saldo, cuota, tea }) {
  const interes = Math.round(saldo * tasaMensual(tea));
  return { interes, capital: Math.min(cuota, saldo + interes) - interes };
}

// Cada deuda por su cuenta: cuota fija, sin extra y sin pasar a otra la cuota liberada.
export function soloMinimos(deudas) {
  const planes = deudas.filter(d => d.saldo > 0).map(d => simular([d], 0, 'avalancha'));
  if (planes.some(p => p.estado === 'nunca')) return { estado: 'nunca', meses: null, interes: null };
  return { estado: 'ok', meses: Math.max(0, ...planes.map(p => p.meses)), interes: suma(planes, p => p.interes) };
}

// ¿A qué deuda conviene poner un dinero que llega una sola vez? Prueba con cada una y se queda con la mejor.
export function dineroExtra(estado, monto) {
  const { extraDeuda, metodo } = estado.ajustes;
  const vivas = ordenar(estado.deudas.filter(d => d.saldo > 0), metodo);
  const antes = simular(vivas, extraDeuda, metodo);
  const opciones = vivas.map(primera => {
    let queda = monto;
    const reparto = [];
    const saldos = new Map();
    for (const d of [primera, ...vivas.filter(x => x !== primera)]) {
      const pone = Math.min(queda, d.saldo);
      queda -= pone;
      saldos.set(d.id, d.saldo - pone);
      if (pone) reparto.push({ id: d.id, nombre: d.nombre, monto: pone });
    }
    // Las cuotas de las que quedan pagadas siguen sirviendo para las demás.
    const liberado = suma(vivas.filter(d => saldos.get(d.id) === 0), d => d.cuota);
    const despues = simular(vivas.map(d => ({ ...d, saldo: saldos.get(d.id) })), extraDeuda + liberado, metodo);
    return { reparto, sobra: queda, despues };
  });
  const nota = o => (o.despues.estado === 'nunca' ? [Infinity, Infinity] : [o.despues.interes, o.despues.meses]);
  const mejor = opciones.sort((a, b) => nota(a)[0] - nota(b)[0] || nota(a)[1] - nota(b)[1])[0];
  if (!mejor) return null;
  if (antes.estado === 'ok' && mejor.despues.estado !== 'nunca') {
    mejor.meses = antes.meses - mejor.despues.meses;
    mejor.interes = antes.interes - mejor.despues.interes;
  }
  return { ...mejor, antes };
}

// Los gastos que más se repiten en 60 días (mínimo 2 veces), para anotarlos de un toque.
export function frecuentes(estado, hoy) {
  const desde = sumarDias(hoy, -59);
  const grupos = new Map();
  for (const m of estado.movimientos) {
    if (m.tipo !== 'gasto' || m.fecha < desde || m.fecha > hoy) continue;
    const clave = m.categoria + '|' + m.monto;
    const g = grupos.get(clave) ?? { categoria: m.categoria, monto: m.monto, veces: 0, ultima: '' };
    g.veces++;
    if (m.fecha >= g.ultima) Object.assign(g, { ultima: m.fecha, hormiga: m.hormiga });
    grupos.set(clave, g);
  }
  return [...grupos.values()].filter(g => g.veces >= 2)
    .sort((a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima)).slice(0, 4);
}

export function hormiga(estado, hoy) {
  const c = ciclo(hoy, estado.ajustes.diaPago);
  const todas = estado.movimientos.filter(m => m.tipo === 'gasto' && m.hormiga);
  const delCiclo = enCiclo(todas, c);
  const porCategoria = {};
  for (const m of delCiclo) porCategoria[m.categoria] = (porCategoria[m.categoria] || 0) + m.monto;
  const primero = estado.movimientos.reduce((min, m) => (m.fecha < min ? m.fecha : min), hoy);
  let anual = null;
  if (diasEntre(primero, hoy) + 1 >= 7) {
    const limite = sumarDias(hoy, -29);
    const desde = primero > limite ? primero : limite;
    const total = suma(todas.filter(m => m.fecha >= desde && m.fecha <= hoy));
    anual = Math.round(total * 365 / (diasEntre(desde, hoy) + 1));
  }
  return {
    total: suma(delCiclo),
    veces: delCiclo.length,
    anual,
    top: Object.entries(porCategoria).sort((a, b) => b[1] - a[1]).slice(0, 3),
  };
}

// Cuánto ayudaría a las deudas un extra mensual adicional.
export function efectoExtra(estado, monto) {
  const { extraDeuda, metodo } = estado.ajustes;
  const antes = simular(estado.deudas, extraDeuda, metodo);
  const despues = simular(estado.deudas, extraDeuda + monto, metodo);
  if (antes.estado !== 'ok' || despues.estado !== 'ok') return { antes, despues };
  return { antes, despues, meses: antes.meses - despues.meses, interes: antes.interes - despues.interes };
}

export function proximosPagos(estado, hoy) {
  const c = ciclo(hoy, estado.ajustes.diaPago);
  const [a, m] = partes(c.inicio);
  const pagos = enCiclo(estado.pagos, c);
  const q = cuadreVigente(estado, hoy);
  return estado.deudas.filter(d => d.diaPago && d.saldo > 0 && !q?.deudasPagadas.includes(d.id)).flatMap(d => {
    const pagado = suma(pagos.filter(p => p.deudaId === d.id));
    const cuota = Math.min(d.cuota, d.saldo + pagado);
    if (pagado > 0 && pagado >= cuota) return [];
    let fecha = diaDelMes(a, m, d.diaPago);
    if (fecha < c.inicio) fecha = diaDelMes(a, m + 1, d.diaPago);
    const dias = diasEntre(hoy, fecha);
    return [{ id: d.id, nombre: d.nombre, fecha, dias, falta: Math.max(0, cuota - pagado), vencido: dias < 0 }];
  }).sort((x, y) => x.dias - y.dias);
}

// Lo que sobra este mes para el depósito ficticio del bot: primero se completa el fondo de emergencia.
// libre = null si falta elegir la meta de emergencia o el ingreso.
export function excedenteBot(estado, hoy) {
  const meta = estado.metas.find(m => m.id === estado.ajustes.metaEmergencia) ?? null;
  const sinIngreso = !estado.ajustes.sueldo && !cuadreVigente(estado, hoy);
  if (!meta || sinIngreso) return { meta, sinIngreso, falta: null, libre: null };
  const falta = Math.max(0, meta.objetivo - saldoMeta(estado, meta.id));
  return { meta, sinIngreso, falta, libre: Math.max(0, disponible(estado, hoy).disponible - falta) };
}

// "1,200" y "1.200" son mil doscientos; "12,50" y "12.50" son doce con cincuenta.
export function parsearMonto(texto, { cero = false } = {}) {
  const t = String(texto).trim().replace(/^S\/\s*/i, '');
  let limpio;
  if (/^\d+([.,]\d{1,2})?$/.test(t)) limpio = t.replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(t)) limpio = t.replaceAll(',', '');
  else if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) limpio = t.replaceAll('.', '').replace(',', '.');
  else return null;
  const c = Math.round(Number(limpio) * 100);
  return c <= MAX_CENTIMOS && (c > 0 || cero) ? c : null;
}

// Valida una copia o lo guardado. Devuelve una copia limpia (solo campos conocidos) o lanza Error.
export function validar(x) {
  const exigir = (ok, que) => { if (!ok) throw new Error('Dato no válido: ' + que); };
  const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
  const entero = (min, max = MAX_CENTIMOS) => v => Number.isInteger(v) && v >= min && v <= max;
  const texto = v => typeof v === 'string' && v.length <= 200;
  const id = v => texto(v) && v.length > 0;
  const uno = (...ops) => v => ops.includes(v);
  const o = f => v => v === null || f(v);
  const bool = v => typeof v === 'boolean';
  const ids = v => Array.isArray(v) && v.every(id);
  const momento = entero(0, 8.64e15);
  const forma = (valor, reglas, donde) => {
    exigir(obj(valor), donde);
    return Object.fromEntries(Object.entries(reglas).map(([k, regla]) => {
      exigir(regla(valor[k]), donde + '.' + k);
      return [k, valor[k]];
    }));
  };
  const lista = (nombre, reglas) => {
    exigir(Array.isArray(x[nombre]), nombre);
    const items = x[nombre].map(i => forma(i, reglas, nombre));
    exigir(new Set(items.map(i => i.id)).size === items.length, nombre + ' repetidos');
    return items;
  };
  exigir(obj(x) && x.version === 1, 'versión');
  const limpio = {
    version: 1,
    ajustes: forma(x.ajustes, {
      sueldo: entero(0), diaPago: entero(1, 31), ahorroMensual: entero(0), limiteHormiga: entero(0),
      extraDeuda: entero(0), metodo: uno('avalancha', 'bolaNieve'), ocultar: bool,
    }, 'ajustes'),
    gastosFijos: lista('gastosFijos', { id, nombre: texto, monto: entero(1) }),
    movimientos: lista('movimientos', {
      id, tipo: uno('gasto', 'ingreso'), monto: entero(1), categoria: texto,
      hormiga: bool, nota: texto, fecha: fechaValida, creado: momento,
    }),
    deudas: lista('deudas', {
      id, nombre: texto, tipo: uno(...TIPOS_DEUDA), saldo: entero(0), inicial: entero(0),
      tea: v => Number.isFinite(v) && v >= 0 && v <= 1000, cuota: entero(0), diaPago: o(entero(1, 31)),
    }),
    pagos: lista('pagos', { id, deudaId: id, monto: entero(1), fecha: fechaValida, creado: momento }),
    metas: lista('metas', { id, nombre: texto, objetivo: entero(1) }),
    aportes: lista('aportes', { id, metaId: id, monto: entero(-MAX_CENTIMOS), fecha: fechaValida, creado: momento }),
    cuadre: x.cuadre === null ? null : forma(x.cuadre, {
      momento, fecha: fechaValida, dinero: entero(0), fijosPagados: ids, deudasPagadas: ids,
    }, 'cuadre'),
    ...forma(x, { creado: o(fechaValida), ultimaCopia: o(fechaValida), bienvenida: bool }, 'datos'),
  };
  const fondo = x.ajustes.metaEmergencia ?? null; // los datos y copias de antes no lo traen
  exigir(o(id)(fondo), 'ajustes.metaEmergencia');
  limpio.ajustes.metaEmergencia = fondo;
  for (const m of limpio.metas) exigir(saldoMeta(limpio, m.id) >= 0, 'meta en negativo');
  return limpio;
}
