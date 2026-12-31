// Cálculos puros del gimnasio. Pesos en kg, fechas 'YYYY-MM-DD'; "hoy" y "ahora" siempre entran como parámetro.
import { diasEntre, sumarDias, fechaValida } from './finanzas.js';
import { GRUPOS, EJERCICIOS, PROGRAMAS } from './ejercicios.js';

// De menor a mayor; `top` es el límite superior del porcentaje.
export const RANGOS = [
  { id: 'hierro', nombre: 'Hierro', top: 100, color: '#9aa3ad', color2: '#5d646d' },
  { id: 'bronce', nombre: 'Bronce', top: 79, color: '#e0a06a', color2: '#a35f2c' },
  { id: 'plata', nombre: 'Plata', top: 61, color: '#cdd5e2', color2: '#8f9bad' },
  { id: 'oro', nombre: 'Oro', top: 45, color: '#ffd666', color2: '#d99a1c' },
  { id: 'rubi', nombre: 'Rubí', top: 31, color: '#ea4c5f', color2: '#d81532' },
  { id: 'esmeralda', nombre: 'Esmeralda', top: 20, color: '#4fe0a0', color2: '#159a63' },
  { id: 'diamante', nombre: 'Diamante', top: 11, color: '#8fdcff', color2: '#3f9fe8' },
  { id: 'campeon', nombre: 'Campeón', top: 5, color: '#c9a4ff', color2: '#8a4dff' },
  { id: 'titan', nombre: 'Titán', top: 1, color: '#ffb066', color2: '#ff5a1f' },
];

export const vacioGym = () => ({
  version: 1,
  perfil: { sexo: null, peso: null, descanso: 90, fijoId: null },
  pesos: [], plan: null, rutinas: [], sesiones: [], activa: null,
});

const porId = new Map(EJERCICIOS.map(e => [e.id, e]));
export const ejercicio = id => porId.get(id);

export const carga = (ej, kg, pesoCorporal) => (pesoCorporal ?? 0) * (ej?.coef ?? 0) + kg;
// El 1e-9 evita que un 63.3 exacto en coma flotante baje a 63.2 al truncar.
export const unRM = (c, reps) => Math.floor(c * (1 + 0.0333 * reps) * 10 + 1e-9) / 10;

// Función de error (Abramowitz-Stegun 7.1.26), para la distribución normal.
function erf(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const p = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return Math.sign(x) * (1 - p * Math.exp(-x * x));
}

export function top(ej, rm, perfil) {
  if (!ej?.ref || rm == null || !perfil.sexo || !perfil.peso) return null;
  const base = perfil.sexo === 'h' ? 75 : 60;
  const referencia = ej.ref[perfil.sexo] * base * (perfil.peso / base) ** (2 / 3);
  const z = Math.log(rm / referencia) / (ej.sigma?.[perfil.sexo] ?? 0.35);
  return Math.min(100, Math.max(0.1, 50 * (1 - erf(z / Math.SQRT2))));
}

export function rango(t) {
  if (t == null) return null;
  const i = RANGOS.findLastIndex(r => t <= r.top);
  const r = RANGOS[i];
  const avance = (r.top - t) / (r.top - (RANGOS[i + 1]?.top ?? 0));
  const tramos = r.id === 'titan' ? 1 : 3;
  const tramo = Math.min(tramos - 1, Math.floor(avance * tramos + 1e-9));
  const sp = Math.min(100, Math.max(0, Math.floor((avance * tramos - tramo) * 100 + 1e-9)));
  return { id: r.id, nombre: r.nombre, color: r.color, escalon: tramos === 1 ? null : tramo + 1, sp, top: t };
}

// Posición en la escalera contando escalones, para comparar dos rangos.
const nivel = r => RANGOS.findIndex(x => x.id === r.id) * 3 + (r.escalon ?? 1);

const hechas = x => x.series.filter(s => s.hecha);
// El peso corporal va una sola vez; `manos` multiplica solo los kg anotados.
const kilos = (ej, series, pesoCorporal) =>
  series.reduce((t, { kg, n }) => t + carga(ej, kg * (ej?.manos ?? 1), pesoCorporal) * n, 0);
const dosDecimales = x => Math.round(x * 100) / 100;
const enOrden = sesiones => [...sesiones].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.inicio - b.inicio);
const promedio = lista => lista.reduce((t, x) => t + x, 0) / lista.length;

export function marcas(estado) {
  const mapa = new Map();
  for (const s of enOrden(estado.sesiones)) {
    const peso = s.peso ?? estado.perfil.peso;
    const delDia = new Map(); // un ejercicio puede aparecer dos veces en la sesión
    for (const x of s.ejercicios) delDia.set(x.ej, [...(delDia.get(x.ej) ?? []), ...hechas(x).filter(q => q.n > 0)]);
    for (const [id, series] of delDia) {
      if (!series.length) continue;
      const ej = ejercicio(id);
      const tiempo = ej?.tipo === 'tiempo';
      const m = mapa.get(id) ?? { rm: null, kg: 0, n: 0, fecha: null, top: null, maxKg: 0, mejorVolumen: 0, veces: 0 };
      m.veces++;
      for (const { kg, n } of series) {
        m.maxKg = Math.max(m.maxKg, kg);
        let rm = null;
        if (!tiempo && !(ej?.coef > 0 && peso == null)) {
          const c = carga(ej, kg, peso);
          if (c > 0) rm = unRM(c, n);
        }
        // Manda el 1RM; sin él (tiempo, o falta el peso corporal), más repeticiones o segundos.
        const mejor = rm != null ? m.rm == null || rm > m.rm : m.rm == null && (n > m.n || (n === m.n && kg > m.kg));
        if (mejor) Object.assign(m, { rm, kg, n, fecha: s.fecha });
      }
      if (!tiempo) m.mejorVolumen = Math.max(m.mejorVolumen, dosDecimales(kilos(ej, series, peso)));
      mapa.set(id, m);
    }
  }
  for (const [id, m] of mapa) m.top = top(ejercicio(id), m.rm, estado.perfil);
  return mapa;
}

export function rangos(estado) {
  const porMusculo = {};
  let clasificados = 0;
  for (const [id, m] of marcas(estado)) {
    if (m.top == null) continue;
    clasificados++;
    (porMusculo[ejercicio(id).musculo] ??= []).push(m.top);
  }
  const musculos = {};
  const grupos = {};
  let suma = 0;
  let pesos = 0;
  for (const [g, { peso, musculos: suyos }] of Object.entries(GRUPOS)) {
    const conDatos = [];
    for (const k of Object.keys(suyos)) {
      const mejores = porMusculo[k]?.sort((a, b) => a - b).slice(0, 3);
      musculos[k] = mejores ? rango(promedio(mejores)) : null;
      if (mejores) conDatos.push(musculos[k].top);
    }
    grupos[g] = conDatos.length ? rango(promedio(conDatos)) : null;
    if (grupos[g]) {
      suma += grupos[g].top * peso;
      pesos += peso;
    }
  }
  return { global: pesos ? rango(suma / pesos) : null, predicho: clasificados < 10, clasificados, grupos, musculos };
}

const paso = ej => (ej.equipo === 'mancuernas' ? 1 : 2.5);

export function siguienteSerie(ej, marca, perfil) {
  if (marca?.top == null) return null;
  const actual = nivel(rango(marca.top));
  for (let i = 0; marca.kg + i * paso(ej) <= 1000; i++) {
    const kg = marca.kg + i * paso(ej);
    for (let n = 1; n <= 20; n++) {
      const r = rango(top(ej, unRM(carga(ej, kg, perfil.peso), n), perfil));
      if (nivel(r) > actual) return { kg, n, rango: r };
    }
  }
  return null; // ya está en lo más alto
}

export function volumen(sesion) {
  let total = 0;
  for (const x of sesion.ejercicios) {
    const ej = ejercicio(x.ej);
    if (ej?.tipo === 'tiempo') continue;
    total += kilos(ej, hechas(x), sesion.peso);
  }
  return dosDecimales(total);
}

const ultimaVez = (estado, ejId) => enOrden(estado.sesiones).reverse()
  .map(s => s.ejercicios.filter(x => x.ej === ejId).flatMap(hechas)).find(s => s.length);
const mejorSerie = series => series.reduce((a, b) => (b.kg > a.kg || (b.kg === a.kg && b.n > a.n) ? b : a));

// La mejor serie de la última vez que se hizo el ejercicio, o null.
export function marcaAnterior(estado, ejId) {
  const ultima = ultimaVez(estado, ejId);
  return ultima ? mejorSerie(ultima) : null;
}

const salto = ej => (['peso-muerto', 'hip-thrust', 'prensa'].includes(ej?.id) ? 5 : ej ? paso(ej) : 2.5);

export function sugerir(estado, ejId, objetivo) {
  const veces = enOrden(estado.sesiones).reverse().flatMap(s => {
    const suyos = s.ejercicios.filter(x => x.ej === ejId && hechas(x).length);
    const mismos = suyos.filter(x => x.objetivo == null || x.objetivo === objetivo);
    const usados = mismos.length ? mismos : suyos;
    return usados.length ? [{ series: usados.flatMap(hechas), mismo: mismos.length > 0 }] : [];
  });
  if (!veces.length) return { kg: 0, n: objetivo, motivo: 'primera' };
  // Sin veces con este objetivo, vale la última aunque fuera de otro (y no cuenta como fallo).
  const propias = veces.filter(v => v.mismo);
  const ultima = (propias[0] ?? veces[0]).series;
  const { kg, n } = mejorSerie(ultima);
  const cumplio = series => series.every(q => q.n >= objetivo);
  const ej = ejercicio(ejId);
  if (!cumplio(ultima)) {
    const tres = propias.slice(0, 3);
    if (tres.length < 3 || !tres.every(v => !cumplio(v.series) && mejorSerie(v.series).kg === kg)) return { kg, n, motivo: 'repite' };
    if (!kg) return { kg, n: Math.max(1, Math.floor(objetivo * 0.9)), motivo: 'baja' };
    // El 1e-9 evita que un múltiplo exacto en coma flotante baje un salto de más.
    return { kg: Math.floor(kg * 0.9 / salto(ej) + 1e-9) * salto(ej), n: objetivo, motivo: 'baja' };
  }
  const doble = ultima.at(-1).n >= objetivo + 5;
  const pasos = doble ? 2 : 1;
  const motivo = doble ? 'doble' : 'sube';
  const minimo = Math.min(...ultima.map(q => q.n));
  if (ej?.tipo === 'tiempo') return { kg, n: minimo + 5 * pasos, motivo };
  const sinPeso = ej ? ej.equipo === 'ninguno' || ej.equipo === 'barraFija' : kg === 0;
  if (sinPeso) return { kg, n: minimo + pasos, motivo };
  return { kg: kg + salto(ej) * pasos, n: objetivo, motivo };
}

export function crearSesion(estado, { nombre, origen, ejercicios }, ahora, hoy) {
  return {
    id: 's' + ahora, nombre, fecha: hoy, inicio: ahora, fin: null, peso: estado.perfil.peso, origen: origen ?? null,
    ejercicios: ejercicios.map(x => {
      const { kg, n } = sugerir(estado, x.ej, x.objetivo);
      return {
        ej: x.ej, objetivo: x.objetivo, descanso: x.descanso ?? estado.perfil.descanso,
        series: Array.from({ length: x.series }, () => ({ kg, n, hecha: false })),
      };
    }),
    descanso: null,
  };
}

export function terminar(estado, ahora) {
  const { descanso, ...activa } = estado.activa;
  const ejercicios = activa.ejercicios
    .map(x => ({ ...x, series: hechas(x).map(s => ({ ...s })) }))
    .filter(x => x.series.length);
  if (!ejercicios.length) throw new Error('Marca al menos una serie');
  const sesion = { ...activa, fin: ahora, ejercicios };
  const nuevo = { ...estado, sesiones: [...estado.sesiones, sesion], activa: null };

  const previas = marcas(estado);
  const actuales = marcas(nuevo);
  const records = [];
  const subidas = [];
  for (const ej of new Set(ejercicios.map(x => x.ej))) {
    const m = actuales.get(ej);
    if (!m) continue;
    const a = previas.get(ej);
    const tipo = ejercicio(ej)?.tipo === 'tiempo' ? 'tiempo' : 'rm';
    const campo = tipo === 'tiempo' ? 'n' : 'rm';
    if (m[campo] != null && (a?.[campo] == null || m[campo] > a[campo])) records.push({ ej, tipo, valor: m[campo], antes: a?.[campo] ?? null });
    // La primera vez basta un récord; el de peso solo se avisa aparte si ya había marca.
    if (m.maxKg > (a?.maxKg ?? 0) && (a || m[campo] == null)) records.push({ ej, tipo: 'peso', valor: m.maxKg, antes: a?.maxKg ?? null });
    const antes = rango(a?.top);
    const despues = rango(m.top);
    if (despues && (!antes || nivel(despues) > nivel(antes))) subidas.push({ ej, antes, ahora: despues });
  }
  const resumen = {
    sesion, volumen: volumen(sesion), series: ejercicios.reduce((t, x) => t + x.series.length, 0),
    minutos: Math.round((ahora - sesion.inicio) / 60000), records, subidas,
  };
  return { estado: nuevo, resumen };
}

const trabajo = (ej, n) => (ejercicio(ej)?.tipo === 'tiempo' ? n : 40);

// Sirve para una rutina (series = número) y para una sesión (series = lista).
export function minutos(ejercicios) {
  let s = 0;
  for (const x of ejercicios) {
    const series = Array.isArray(x.series) ? x.series.map(q => q.n) : Array(x.series).fill(x.objetivo);
    for (const n of series) s += trabajo(x.ej, n) + x.descanso;
  }
  return Math.round(s / 60);
}

export function calendario(estado, hoy) {
  const { plan } = estado;
  const programa = plan && PROGRAMAS.find(p => p.id === plan.programa);
  if (!programa) return null;
  const n = programa.rutinas.length;
  const semana = Math.min(programa.semanas, Math.max(1, Math.floor(diasEntre(plan.inicio, hoy) / 7) + 1));
  let total = 0;
  let cumplidos = 0;
  const semanas = Array.from({ length: programa.semanas }, (_, w) => {
    const lunes = sumarDias(plan.inicio, 7 * w);
    const domingo = sumarDias(lunes, 6);
    const hechos = enOrden(estado.sesiones)
      .filter(s => s.origen?.programa === programa.id && s.fecha >= lunes && s.fecha <= domingo)
      .slice(0, n).map(s => s.origen.rutina);
    // Primero lo ya hecho (en su orden), luego las rutinas que faltan: ninguna pendiente se pierde.
    const faltan = [...programa.rutinas.keys()].filter(i => !hechos.includes(i));
    const reparto = [...hechos, ...faltan.slice(0, n - hechos.length)];
    total += n;
    cumplidos += hechos.length;
    return programa.dias.map((dia, i) => {
      const fecha = sumarDias(lunes, dia);
      const estadoHueco = i < hechos.length ? 'hecho' : fecha < hoy ? 'perdido' : fecha === hoy ? 'hoy' : 'pendiente';
      return { fecha, rutina: reparto[i], estado: estadoHueco };
    });
  });
  const terminado = cumplidos === total || diasEntre(plan.inicio, hoy) >= 7 * programa.semanas;
  const libre = h => h.estado !== 'hecho';
  const siguiente = terminado ? null : semanas[semana - 1].find(libre) ?? semanas[semana]?.find(libre) ?? null;
  return { programa, semana, hechos: cumplidos, total, terminado, semanas, siguiente };
}

// 1970-01-05 fue lunes.
const lunesDe = f => sumarDias(f, -(((diasEntre('1970-01-05', f) % 7) + 7) % 7));

export function racha(estado, hoy) {
  const conEntreno = new Set(estado.sesiones.filter(s => s.fecha <= hoy).map(s => lunesDe(s.fecha)));
  let lunes = lunesDe(hoy);
  if (!conEntreno.has(lunes)) lunes = sumarDias(lunes, -7); // la semana en curso aún no rompe la racha
  let total = 0;
  for (; conEntreno.has(lunes); lunes = sumarDias(lunes, -7)) total++;
  return total;
}

export function constancia(estado, hoy, semanas) {
  const porDia = new Map();
  for (const s of estado.sesiones) {
    porDia.set(s.fecha, (porDia.get(s.fecha) ?? 0) + s.ejercicios.reduce((t, x) => t + hechas(x).length, 0));
  }
  const desde = sumarDias(lunesDe(hoy), -7 * (semanas - 1));
  return Array.from({ length: diasEntre(desde, hoy) + 1 }, (_, i) => {
    const fecha = sumarDias(desde, i);
    return { fecha, series: porDia.get(fecha) ?? 0 };
  });
}

export function volumenSemanal(estado, hoy, semanas) {
  return Array.from({ length: semanas }, (_, i) => {
    const lunes = sumarDias(lunesDe(hoy), -7 * (semanas - 1 - i));
    const domingo = sumarDias(lunes, 6);
    const suyas = estado.sesiones.filter(s => s.fecha >= lunes && s.fecha <= domingo);
    return { lunes, volumen: suyas.reduce((t, s) => t + volumen(s), 0) };
  });
}

// Los 7 días de la semana en curso. «previsto»: el plan lo pide y aún no llega o es hoy.
export function semanaActual(estado, hoy) {
  const plan = calendario(estado, hoy)?.semanas.flat() ?? [];
  const lunes = lunesDe(hoy);
  return Array.from({ length: 7 }, (_, i) => {
    const fecha = sumarDias(lunes, i);
    const hecho = estado.sesiones.some(s => s.fecha === fecha);
    const previsto = fecha >= hoy && plan.some(d => d.fecha === fecha && d.estado !== 'hecho');
    return { fecha, hoy: fecha === hoy, estado: hecho ? 'hecho' : previsto ? 'previsto' : 'descanso' };
  });
}

export function resumenSemana(estado, hoy) {
  const lunes = lunesDe(hoy);
  const suyas = estado.sesiones.filter(s => s.fecha >= lunes && s.fecha <= hoy);
  return {
    entrenos: suyas.length,
    series: suyas.reduce((t, s) => t + s.ejercicios.reduce((n, x) => n + hechas(x).length, 0), 0),
    volumen: suyas.reduce((t, s) => t + volumen(s), 0),
  };
}

// Principal = 1 serie, secundario = 0.5. `series` es un número (rutina) o la lista (sesión: cuentan las hechas).
export function seriesPorMusculo(ejercicios) {
  const total = {};
  for (const x of ejercicios) {
    const ej = ejercicio(x.ej);
    const n = Array.isArray(x.series) ? hechas(x).length : x.series;
    if (!ej || !n) continue;
    total[ej.musculo] = (total[ej.musculo] ?? 0) + n;
    for (const m of ej.otros) total[m] = (total[m] ?? 0) + n / 2;
  }
  return total;
}

export function seriesSemana(estado, hoy) {
  const lunes = lunesDe(hoy);
  return seriesPorMusculo(estado.sesiones.filter(s => lunesDe(s.fecha) === lunes).flatMap(s => s.ejercicios));
}

const GRANDES = ['cuadriceps', 'isquios', 'gluteos', 'pecho', 'dorsales'];

// Todo sale del historial; no se guarda nada.
export function logros(estado, hoy) {
  const sesiones = enOrden(estado.sesiones.filter(s => s.fecha <= hoy));
  const lista = [];
  const meta = (id, nombre, detalle, objetivo, clave) => lista.push({ id, nombre, detalle, objetivo, clave });
  meta('primer-entreno', 'Primer paso', 'Termina tu primer entreno', 1, 'entrenos');
  for (const n of [10, 50, 100]) meta('entrenos-' + n, `${n} entrenos`, `Completa ${n} entrenos`, n, 'entrenos');
  for (const n of [4, 12]) meta('racha-' + n, `Racha de ${n}`, `Entrena ${n} semanas seguidas`, n, 'racha');
  meta('kg-10000', '10 toneladas', 'Mueve 10 000 kg en total', 10000, 'kg');
  meta('kg-100000', '100 toneladas', 'Mueve 100 000 kg en total', 100000, 'kg');
  meta('banca-peso', 'Tu peso en banca', 'Levanta tu peso corporal en press de banca', 1, 'banca');
  meta('sentadilla-peso', 'Sentadilla 1.5×', 'Levanta 1.5 veces tu peso en sentadilla con barra', 1.5, 'sentadilla');
  meta('muerto-doble', 'Peso muerto 2×', 'Levanta el doble de tu peso en peso muerto', 2, 'muerto');
  meta('primera-dominada', 'Primera dominada', 'Haz una dominada', 1, 'dominadas');
  meta('records-5', 'Cinco récords', 'Supera 5 veces una marca anterior', 5, 'records');
  meta('semana-completa', 'Semana completa', '10 series de cada músculo grande en una semana', 50, 'semana');

  const v = { entrenos: 0, racha: 0, kg: 0, banca: 0, sentadilla: 0, muerto: 0, dominadas: 0, records: 0, semana: 0 };
  const mejores = new Map();
  const fechas = {};
  let lunes = null;
  let seguidas = 0;
  let semana = [];
  for (const s of sesiones) {
    const suyo = lunesDe(s.fecha);
    if (suyo !== lunes) {
      seguidas = lunes && suyo === sumarDias(lunes, 7) ? seguidas + 1 : 1;
      lunes = suyo;
      semana = [];
    }
    semana.push(...s.ejercicios);
    const series = seriesPorMusculo(semana);
    const peso = s.peso ?? estado.perfil.peso;
    v.entrenos++;
    v.racha = Math.max(v.racha, seguidas);
    v.kg += volumen(s);
    v.semana = Math.max(v.semana, GRANDES.reduce((t, m) => t + Math.min(10, series[m] ?? 0), 0));
    for (const [id, m] of marcas({ ...estado, sesiones: [s] })) {
      const campo = { 'press-banca': 'banca', 'sentadilla-barra': 'sentadilla', 'peso-muerto': 'muerto' }[id];
      if (campo && peso) v[campo] = Math.max(v[campo], m.maxKg / peso);
      if (id === 'dominada' || id === 'dominada-supina') v.dominadas = 1;
      const marca = ejercicio(id)?.tipo === 'tiempo' ? m.n : m.rm;
      if (marca == null) continue;
      if (marca > mejores.get(id)) v.records++;
      if (!(mejores.get(id) >= marca)) mejores.set(id, marca);
    }
    for (const l of lista) if (v[l.clave] >= l.objetivo) fechas[l.id] ??= s.fecha;
  }
  return lista.map(({ objetivo, clave, ...l }) => ({
    ...l, hecho: l.id in fechas, avance: Math.min(1, v[clave] / objetivo), ...(fechas[l.id] && { fecha: fechas[l.id] }),
  }));
}

const DISCOS = [25, 20, 15, 10, 5, 2.5, 1.25];

// Qué discos poner en cada lado; `sobra` son los kg que no se pueden formar.
export function discos(kg, barra = 20) {
  if (kg < barra) return { lado: [], sobra: 0, bajoBarra: true };
  let resto = Math.round((kg - barra) * 100);
  const lado = [];
  for (const d of DISCOS) {
    for (; resto >= d * 200; resto -= d * 200) lado.push(d);
  }
  return { lado, sobra: resto / 100 };
}

export function calentamiento(kg, ej) {
  if (ej?.equipo !== 'barra' || !(kg >= 40)) return [];
  const series = [];
  for (const [parte, n] of [[0, 10], [0.5, 5], [0.7, 3], [0.85, 1]]) {
    const peso = parte ? Math.round(kg * parte / 2.5) * 2.5 : 20;
    if (peso > (series.at(-1)?.kg ?? 0) && peso <= kg) series.push({ kg: peso, n });
  }
  return series;
}

// Qué le toca decir a la portada de Entrenar, de lo más concreto a lo más general.
export function momento(estado, hoy) {
  const cal = calendario(estado, hoy);
  if (estado.sesiones.some(s => s.fecha === hoy)) return 'hecho';
  if (!cal) return racha(estado, hoy) > 0 ? 'racha' : estado.sesiones.length ? 'vuelta' : 'nuevo';
  if (cal.terminado) return 'terminado';
  if (cal.semanas[cal.semana - 1].every(d => d.estado === 'hecho')) return 'completa';
  return cal.semanas.flat().some(d => d.estado === 'hoy') ? 'toca' : 'descanso';
}

const OBJETIVOS = {
  fuerza: { nombre: 'Fuerza', series: 4, reps: 5, segundos: 30, descanso: 150 },
  musculo: { nombre: 'Músculo', series: 3, reps: 10, segundos: 40, descanso: 90 },
  resistencia: { nombre: 'Resistencia', series: 3, reps: 18, segundos: 45, descanso: 45 },
};
// El orden de los músculos es la prioridad cuando hay poco tiempo.
const ZONAS = {
  completo: ['Cuerpo completo', 'cuadriceps pecho dorsales isquios hombroFrontal abdominales gluteos biceps triceps hombroLateral trapecio lumbar gemelos oblicuos hombroPosterior aductores antebrazo'],
  traccion: ['Tracción', 'dorsales biceps trapecio hombroPosterior lumbar antebrazo'],
  empuje: ['Empuje', 'pecho hombroFrontal triceps hombroLateral'],
  superior: ['Tren superior', 'pecho dorsales hombroFrontal biceps triceps hombroLateral trapecio hombroPosterior antebrazo'],
  inferior: ['Tren inferior', 'cuadriceps isquios gluteos gemelos aductores'],
};
const EQUIPO_DE = {
  casa: ['ninguno'],
  mancuernas: ['mancuernas', 'ninguno'],
  calistenia: ['ninguno', 'barraFija'],
  gimnasio: ['ninguno', 'mancuernas', 'barra', 'maquina', 'polea', 'barraFija'],
};

// Generador con semilla (mulberry32): la misma semilla da el mismo entreno.
function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generar({ objetivo, minutos: pedidos, zona, equipo }, semilla) {
  const o = OBJETIVOS[objetivo];
  const [nombreZona, musculos] = ZONAS[zona];
  const rnd = azar(semilla);
  // Con mancuernas o gimnasio, lo que lleva peso va antes que lo de peso corporal.
  const liviano = e => (equipo === 'mancuernas' || equipo === 'gimnasio') && e.equipo === 'ninguno';
  const colas = musculos.split(' ').map(m => EJERCICIOS
    .filter(e => e.musculo === m && EQUIPO_DE[equipo].includes(e.equipo) && (objetivo !== 'fuerza' || e.tipo === 'reps'))
    .map(e => [rnd(), e])
    .sort((a, b) => liviano(a[1]) - liviano(b[1]) || a[0] - b[0])
    .map(x => x[1]));

  const meta = pedidos * 60;
  const cuantos = Math.min(12, Math.max(2, Math.round(meta / (o.series * (40 + o.descanso)))));
  const elegidos = [];
  while (elegidos.length < cuantos && colas.some(c => c.length)) {
    for (const c of colas) if (c.length && elegidos.length < cuantos) elegidos.push(c.shift());
  }
  const ejercicios = elegidos.map(e => ({ ej: e.id, series: 0, objetivo: e.tipo === 'tiempo' ? o.segundos : o.reps, descanso: o.descanso }));
  // Reparte series de una en una mientras acerquen la duración a lo pedido.
  let segundos = 0;
  for (let i = 0; ; i++) {
    const x = ejercicios[i % ejercicios.length];
    const costo = trabajo(x.ej, x.objetivo) + x.descanso;
    if (Math.abs(segundos + costo - meta) >= Math.abs(segundos - meta)) break;
    segundos += costo;
    x.series++;
  }
  return { nombre: `${o.nombre}: ${nombreZona.toLowerCase()}`, ejercicios: ejercicios.filter(x => x.series) };
}

export function costoPorEntreno(finanzas, gym, hoy) {
  const desde = sumarDias(hoy, -29);
  const reciente = x => x.fecha >= desde && x.fecha <= hoy;
  const gasto = finanzas.movimientos.filter(m => m.tipo === 'gasto' && m.categoria === 'gym' && reciente(m))
    .reduce((t, m) => t + m.monto, finanzas.gastosFijos.find(f => f.id === gym.perfil.fijoId)?.monto ?? 0);
  const entrenos = gym.sesiones.filter(reciente).length;
  return gasto && entrenos ? { gasto, entrenos, costo: Math.round(gasto / entrenos) } : null;
}

// Valida una copia o lo guardado. Devuelve una copia limpia (solo campos conocidos) o lanza Error.
export function validarGym(x) {
  const exigir = (ok, que) => { if (!ok) throw new Error('Dato no válido: ' + que); };
  const obj = o => o !== null && typeof o === 'object' && !Array.isArray(o);
  const entero = (min, max) => v => Number.isInteger(v) && v >= min && v <= max;
  const numero = (min, max) => v => Number.isFinite(v) && v >= min && v <= max;
  const texto = v => typeof v === 'string' && v.length <= 200;
  const id = v => texto(v) && v.length > 0;
  const uno = (...ops) => v => ops.includes(v);
  const o = f => v => v === null || f(v);
  const bool = v => typeof v === 'boolean';
  const momento = entero(0, 8.64e15);
  const corporal = numero(20, 400);
  const descanso = entero(0, 3600);
  // Cada regla es una prueba (devuelve true) o un limpiador (devuelve el valor limpio o lanza).
  const forma = (valor, reglas, donde) => {
    exigir(obj(valor), donde);
    return Object.fromEntries(Object.entries(reglas).map(([k, regla]) => {
      exigir(regla(valor[k]), donde + '.' + k);
      return [k, valor[k]];
    }));
  };
  const lista = (v, f, donde) => {
    exigir(Array.isArray(v), donde);
    return v.map(i => f(i, donde));
  };
  const unicos = (items, k, donde) => {
    exigir(new Set(items.map(i => i[k])).size === items.length, donde + ' repetidos');
    return items;
  };
  const conEjercicios = (valor, reglas, hijo, donde) => ({
    ...forma(valor, reglas, donde),
    ejercicios: lista(valor.ejercicios, hijo, donde + '.ejercicios'),
  });
  const deRutina = (v, d) => forma(v, { ej: id, series: entero(1, 100), objetivo: entero(0, 100000), descanso }, d);
  const serie = (v, d) => forma(v, { kg: numero(0, 1000), n: entero(0, 100000), hecha: bool }, d);
  const deSesion = (v, d) => ({
    ...forma(v, { ej: id, descanso }, d),
    // `objetivo` no existe en datos antiguos ni en ejercicios añadidos sobre la marcha.
    ...(v.objetivo === undefined ? {} : forma(v, { objetivo: entero(0, 100000) }, d)),
    series: lista(v.series, serie, d + '.series'),
  });
  const origen = v => {
    if (v === null) return null;
    exigir(obj(v), 'origen');
    return 'programa' in v
      ? forma(v, { programa: id, rutina: entero(0, 100) }, 'origen')
      : forma(v, { rutina: id }, 'origen');
  };
  const sesion = (fin, d) => v => ({
    ...conEjercicios(v, { id, nombre: texto, fecha: fechaValida, inicio: momento, fin, peso: o(corporal) }, deSesion, d),
    origen: origen(v.origen),
  });

  exigir(obj(x) && x.version === 1, 'versión');
  const activa = x.activa === null ? null : {
    ...sesion(v => v === null, 'activa')(x.activa),
    descanso: x.activa.descanso === null ? null : forma(x.activa.descanso, { hasta: momento, total: entero(0, 86400) }, 'descanso'),
  };
  return {
    version: 1,
    perfil: forma(x.perfil, { sexo: uno(null, 'h', 'm'), peso: o(corporal), descanso, fijoId: o(id) }, 'perfil'),
    pesos: unicos(unicos(lista(x.pesos, (v, d) => forma(v, { id, fecha: fechaValida, kg: corporal }, d), 'pesos'), 'id', 'pesos'), 'fecha', 'pesos'),
    plan: x.plan === null ? null : forma(x.plan, { programa: id, inicio: fechaValida }, 'plan'),
    rutinas: unicos(lista(x.rutinas, (v, d) => conEjercicios(v, { id, nombre: texto }, deRutina, d), 'rutinas'), 'id', 'rutinas'),
    sesiones: unicos(lista(x.sesiones, sesion(momento, 'sesiones'), 'sesiones'), 'id', 'sesiones'),
    activa,
  };
}
