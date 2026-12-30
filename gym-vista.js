// Pantallas del gimnasio. Los cálculos viven en gym.js; aquí solo se pinta y se guarda.
import {
  RANGOS, vacioGym, validarGym, ejercicio, unRM, carga, rango, marcas, rangos, siguienteSerie, volumen,
  crearSesion, sugerir, terminar, minutos, calendario, racha, constancia, volumenSemanal, generar, costoPorEntreno,
} from './gym.js';
import { EJERCICIOS, GRUPOS, EQUIPOS, PROGRAMAS } from './ejercicios.js';
import { mapa, LADO } from './mapa.js';
import { sumarDias, diasEntre } from './finanzas.js';

const CLAVE = 'misfinanzas-gym';
const LUEGO = 'misfinanzas-gym-luego'; // "Ahora no" en los datos del perfil
const EJ_ACTUAL = 'misfinanzas-gym-ej';
const CRONO = 'misfinanzas-gym-crono';
const MUSCULOS = Object.assign({}, ...Object.values(GRUPOS).map(g => g.musculos));
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const ACENTO = '#4a86e8';
const SECUNDARIO = '#7ea6e0';
const SVG = 'http://www.w3.org/2000/svg';

const TRAZOS = {
  llama: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z',
  bajar: 'M6 9l6 6 6-6', mas: 'M12 5v14M5 12h14', check: 'M5 13l4 4 10-10',
  girar: 'M4 12c0-3 4-5 8-5s8 2 8 5-4 5-8 5M15 14l-3 3 3 3',
  cambiar: 'M4 8h13m-4-4 4 4-4 4M20 16H7m4-4-4 4 4 4',
  reloj: 'M12 8v5l3 2M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  guia: 'M7 5l12 7-12 7z', puntos: 'M12 5h.01M12 12h.01M12 19h.01', saltar: 'M6 6l6 6-6 6M13 6l6 6-6 6',
  cerrar: 'M6 6l12 12M18 6 6 18', arriba: 'M6 15l6-6 6 6', abajo: 'M6 9l6 6 6-6',
};

const num = v => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(v);
const reloj = seg => {
  const t = Math.max(0, Math.floor(seg));
  const m = Math.floor(t / 60) % 60;
  const s2 = String(t % 60).padStart(2, '0');
  return t >= 3600 ? `${Math.floor(t / 3600)}:${String(m).padStart(2, '0')}:${s2}` : `${m}:${s2}`;
};
const sinTildes = t => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const diaSemana = f => ((diasEntre('2024-01-01', f) % 7) + 7) % 7; // 0 = lunes
const posicion = r => RANGOS.findIndex(x => x.id === r.id);
const nombreRango = r => (r ? r.nombre + (r.escalon ? ' ' + 'I'.repeat(r.escalon) : '') : 'Sin rango');
const topTexto = t => `Top ${num(t < 10 ? Math.round(t * 10) / 10 : Math.round(t))} % estimado`;
const hechas = sesion => sesion.ejercicios.reduce((t, x) => t + x.series.filter(y => y.hecha).length, 0);
const totales = sesion => sesion.ejercicios.reduce((t, x) => t + x.series.length, 0);
const infoEj = id => ejercicio(id) ?? { id, nombre: id, tipo: 'reps', musculo: null, otros: [], equipo: 'ninguno', coef: 0, manos: 1, ref: null, guia: [] };
const objetivoDe = ej => (ej.tipo === 'tiempo' ? 30 : 10);
const serieTexto = (ej, y) => (ej.tipo === 'tiempo' ? `${y.kg ? num(y.kg) + ' kg · ' : ''}${y.n} s` : y.kg ? `${num(y.kg)} kg × ${y.n}` : `${y.n} reps`);
const objetivoTexto = x => `${x.series} × ${x.objetivo}${infoEj(x.ej).tipo === 'tiempo' ? ' s' : ' reps'}`;
const leerPeso = texto => {
  const n = Number(texto.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 20 && n <= 400 ? Math.round(n * 10) / 10 : null;
};

const coloresDe = lista => {
  const colores = {};
  for (const { ej } of lista) {
    const e = infoEj(ej);
    for (const m of e.otros) colores[m] ??= SECUNDARIO;
    if (e.musculo) colores[e.musculo] = ACENTO;
  }
  return colores;
};
const nombresMusculos = lista => [...new Set(lista.map(x => infoEj(x.ej).musculo).filter(Boolean))].map(m => MUSCULOS[m]).join(', ');
const ladoDe = m => LADO[m] ?? 'frente';
const miniMapa = id => mapa(coloresDe([{ ej: id }]), ladoDe(infoEj(id).musculo));

const memoria = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } };
const recordar = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* no importa */ } };
const olvidar = k => { try { sessionStorage.removeItem(k); } catch { /* no importa */ } };
const borrarMemoria = () => { olvidar(EJ_ACTUAL); olvidar(CRONO); };
const pendiente = x => x.series.some(y => !y.hecha);
const conColor = (el, color) => { el.style.color = color; return el; };

function s(tipo, atributos = {}, ...hijos) {
  const n = document.createElementNS(SVG, tipo);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}
const icono = nombre => s('svg', { viewBox: '0 0 24 24', class: 'icono', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
  s('path', { d: TRAZOS[nombre] }));

// Una figura por rango; el escalón se marca con 1 a 3 rayas.
const figura = (lados, giro = 0, interior = 15) => Array.from({ length: lados }, (_, i) => {
  const r = i % 2 ? interior : 15;
  const a = (i / lados) * 2 * Math.PI - Math.PI / 2 + giro;
  return `${(20 + r * Math.cos(a)).toFixed(1)},${(17 + r * Math.sin(a)).toFixed(1)}`;
}).join(' ');
const FIGURAS = [figura(4, Math.PI / 4), figura(3), figura(4), figura(5), figura(6), figura(8, Math.PI / 8),
  figura(10, 0, 7), figura(16, 0, 10), figura(24, 0, 12)];
function insignia(r, clase = '') {
  const color = r ? r.color : '#6e6e73';
  const rayas = r?.escalon ?? 0;
  return s('svg', { viewBox: '0 0 40 40', class: 'insignia ' + clase, role: 'img', 'aria-label': nombreRango(r) },
    s('polygon', { points: r ? FIGURAS[posicion(r)] : figura(6), fill: r ? color : 'none', 'fill-opacity': .25, stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
    s('circle', { cx: 20, cy: 17, r: 3.5, fill: color }),
    ...Array.from({ length: rayas }, (_, k) => s('rect', { x: 20 - (rayas * 7 - 2) / 2 + k * 7, y: 35, width: 5, height: 3, rx: 1, fill: color })));
}

export function crearGimnasio({
  h, $, abrirHoja, cerrarHoja, toast, avisar, formulario, campo, selector, soles, fechaHoy, verFecha,
  plural, nuevoId, finanzas, anotarGasto, descargar, mostrar, repintar,
}) {
  let gym = vacioGym();
  let danado = null; // texto guardado que no se pudo leer; mientras exista no se escribe nada
  let pantalla = 'entrenar';
  let enEntreno = false;
  let resultado = null;
  let pestanaBiblio = 'rutinas';
  let ladoRangos = 'frente';
  const filtro = { texto: '', musculo: '', equipo: '' };

  // ---------- guardado ----------
  function cargar() {
    danado = null;
    let crudo = null;
    try {
      crudo = localStorage.getItem(CLAVE);
      gym = crudo === null ? vacioGym() : validarGym(JSON.parse(crudo));
    } catch {
      gym = vacioGym();
      danado = crudo;
    }
    if (!gym.activa) enEntreno = false;
  }

  // Aplica el cambio sobre una copia y solo lo acepta si se pudo guardar.
  function cambiar(fn, { pintar = true } = {}) {
    if (danado !== null) return false;
    const nuevo = structuredClone(gym);
    fn(nuevo);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevo));
    } catch {
      const mensaje = 'No se pudo guardar. Libera espacio en tu celular e inténtalo otra vez.';
      avisar(mensaje);
      toast(mensaje);
      return false;
    }
    gym = nuevo;
    if (pintar) redibujar();
    return true;
  }

  // Repinta sin perder el foco del botón que se tocó.
  function redibujar() {
    const foco = document.activeElement?.dataset?.foco;
    repintar();
    if (foco) document.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  // ---------- piezas ----------
  const conPerfil = () => Boolean(gym.perfil.sexo && gym.perfil.peso);
  const marcaDe = id => rango(marcas(gym).get(id)?.top);
  const plantilla = id => ({ ej: id, series: 3, objetivo: objetivoDe(infoEj(id)), descanso: gym.perfil.descanso });
  // En casa y sin peso corporal el volumen puede ser 0: entonces se cuentan las series.
  const volumenTexto = (kg, series) => (kg > 0 ? `${num(Math.round(kg))} kg` : plural(series, 'serie', 'series'));
  const botonIcono = (nombre, etiqueta, alTocar, atributos = {}) =>
    h('button', { type: 'button', class: 'redondo', 'aria-label': etiqueta, onclick: alTocar, ...atributos }, icono(nombre));
  const boton = (texto, alTocar, atributos = {}) => h('button', { type: 'button', onclick: alTocar, ...atributos }, texto);
  const cabecera = (titulo, derecha) => h('header', { class: 'cabecera' }, h('h1', {}, titulo), derecha);
  const segmentos = (hechos, total, etiqueta) => h('div', { class: 'segmentos', role: 'img', 'aria-label': `${etiqueta}: ${hechos} de ${total}` },
    Array.from({ length: total }, (_, i) => h('span', { class: i < hechos ? 'lleno' : null })));
  const dosLados = (lista, clase) => h('div', { class: 'dos-lados ' + clase, role: 'img', 'aria-label': 'Músculos: ' + (nombresMusculos(lista) || 'ninguno') },
    mapa(coloresDe(lista), 'frente'), mapa(coloresDe(lista), 'espalda'));
  const filaEjercicio = (id, detalle) => [h('span', { class: 'mini' }, miniMapa(id)), h('span', {}, infoEj(id).nombre, h('small', {}, detalle))];
  const chipRacha = () => {
    const n = racha(gym, fechaHoy());
    return h('span', { class: 'racha' + (n ? ' viva' : ''), role: 'img', 'aria-label': `Racha: ${plural(n, 'semana', 'semanas')}` }, icono('llama'), `${n} sem`);
  };

  // Una sola serie. Cada marca se puede tocar o enfocar para leer su valor.
  function grafica(puntos, tipo, titulo) {
    if (!puntos.length) return h('p', { class: 'suave' }, 'Todavía no hay datos.');
    const ancho = 320, alto = 120;
    const max = Math.max(...puntos.map(p => p.valor));
    const min = tipo === 'barras' ? 0 : Math.min(...puntos.map(p => p.valor));
    const hueco = ancho / puntos.length;
    const x = i => hueco * i + hueco / 2;
    const y = v => alto - 8 - (max === min ? .5 : (v - min) / (max - min)) * (alto - 28);
    const ultimo = puntos.at(-1);
    const lectura = h('p', { class: 'lectura', 'aria-live': 'polite' }, `${ultimo.etiqueta}: ${ultimo.texto}`);
    const grosor = Math.min(24, hueco - 6);
    const dibujo = puntos.map((p, i) => (tipo === 'barras'
      ? s('rect', { x: x(i) - grosor / 2, y: p.valor ? y(p.valor) : alto - 9, width: grosor, height: p.valor ? Math.max(2, alto - 8 - y(p.valor)) : 1, rx: p.valor ? 4 : 0, fill: ACENTO })
      : s('circle', { cx: x(i), cy: y(p.valor), r: 4, fill: ACENTO, stroke: '#1c1c1e', 'stroke-width': 2 })));
    const zonas = puntos.map((p, i) => {
      const z = s('rect', { x: x(i) - hueco / 2, y: 0, width: hueco, height: alto, fill: 'transparent', tabindex: 0, class: 'zona', role: 'img', 'aria-label': `${p.etiqueta}: ${p.texto}` });
      for (const ev of ['click', 'focus', 'pointerenter']) z.addEventListener(ev, () => { lectura.textContent = `${p.etiqueta}: ${p.texto}`; });
      return z;
    });
    return h('figure', { class: 'grafica' },
      h('figcaption', {}, titulo),
      s('svg', { viewBox: `0 0 ${ancho} ${alto}`, role: 'group', 'aria-label': titulo },
        s('line', { x1: 0, x2: ancho, y1: alto - 8, y2: alto - 8, stroke: '#3a3a3c' }),
        ...(tipo === 'linea' ? [s('polyline', { points: puntos.map((p, i) => `${x(i)},${y(p.valor)}`).join(' '), fill: 'none', stroke: ACENTO, 'stroke-width': 2 })] : []),
        ...dibujo, ...zonas),
      h('div', { class: 'eje' }, h('span', {}, puntos[0].etiqueta), h('span', {}, puntos.length > 1 ? ultimo.etiqueta : '')),
      lectura);
  }

  // ---------- sonido, vibración y pantalla encendida ----------
  let audio = null;
  function despertarAudio() { // solo desde un toque
    try {
      audio ??= new AudioContext();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* sin sonido */ }
  }
  const vibrar = patron => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(patron); };
  function pitido() {
    if (audio?.state !== 'running') return;
    try {
      for (const t of [0, .25, .5]) {
        const osc = audio.createOscillator();
        const vol = audio.createGain();
        osc.frequency.value = t === .5 ? 1175 : 880;
        vol.gain.setValueAtTime(.25, audio.currentTime + t);
        vol.gain.exponentialRampToValueAtTime(.001, audio.currentTime + t + .2);
        osc.connect(vol).connect(audio.destination);
        osc.start(audio.currentTime + t);
        osc.stop(audio.currentTime + t + .2);
      }
    } catch { /* sin sonido */ }
  }
  let centinela = null;
  let pidiendo = false;
  async function velar() {
    if (!enEntreno) {
      centinela?.release().catch(() => {});
      centinela = null;
      return;
    }
    if (centinela || pidiendo || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    pidiendo = true;
    try {
      centinela = await navigator.wakeLock.request('screen');
      centinela.addEventListener('release', () => { centinela = null; });
    } catch { /* el celular no lo permitió */ }
    pidiendo = false;
    if (!enEntreno) velar();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) velar(); });

  // ---------- reloj: solo cambia textos, nunca repinta ----------
  function tic() {
    const a = gym.activa;
    if (!a) return;
    const ahora = Date.now();
    for (const el of document.querySelectorAll('[data-reloj="total"]')) el.textContent = reloj((ahora - a.inicio) / 1000);
    const c = memoria(CRONO);
    if (c) for (const el of document.querySelectorAll('[data-reloj="serie"]')) el.textContent = reloj((ahora - c.inicio) / 1000);
    if (!a.descanso) return;
    const falta = Math.ceil((a.descanso.hasta - ahora) / 1000);
    if (falta > 0) {
      for (const el of document.querySelectorAll('[data-reloj="descanso"]')) el.textContent = reloj(falta);
      for (const el of document.querySelectorAll('[data-reloj="barra"]')) el.value = Math.min(falta, a.descanso.total);
      return;
    }
    // Si terminó hace rato (app cerrada), se quita sin sonar.
    if (falta > -5) { vibrar([200, 100, 200]); pitido(); }
    cambiar(e => { e.activa.descanso = null; }, { pintar: false });
    document.querySelector('.descanso')?.remove();
    document.body.classList.remove('descansando');
  }
  setInterval(tic, 500);

  // ---------- navegación ----------
  function entrar() {
    pantalla = 'entrenar';
    resultado = null;
    mostrar('gym');
  }
  function abrirEntreno() {
    if (!gym.activa) return;
    enEntreno = true;
    resultado = null;
    // La entrada en el historial hace que "atrás" minimice en vez de salir.
    if (history.state?.hoja) history.replaceState({ entreno: true }, '');
    else if (!history.state?.entreno) history.pushState({ entreno: true }, '');
    mostrar('gym');
  }
  function minimizar() {
    enEntreno = false;
    if (history.state?.entreno) history.back();
    redibujar();
    scrollTo(0, 0);
  }
  addEventListener('popstate', () => {
    if ($('#hoja').open) return;
    if (history.state?.entreno) {
      if (!gym.activa) history.back(); // entrada que quedó de un entreno ya terminado
    } else if (enEntreno) {
      enEntreno = false;
      redibujar();
    }
  });
  function irA(destino) {
    pantalla = destino;
    resultado = null;
    mostrar('gym');
  }
  for (const b of document.querySelectorAll('[data-gym]')) {
    b.addEventListener('click', () => (b.dataset.gym === 'finanzas' ? mostrar('finanzas') : irA(b.dataset.gym)));
  }
  $('#banda-gym').addEventListener('click', abrirEntreno);

  const temas = [...document.querySelectorAll('meta[name="theme-color"]')].map(m => [m, m.content]);
  // Todo lo que no es el contenido: tema, barra, banda del entreno minimizado y pantalla encendida.
  function marco(activo) {
    if (!activo) enEntreno = false;
    const cuerpo = document.body.classList;
    cuerpo.toggle('gym', activo);
    cuerpo.toggle('en-entreno', enEntreno);
    cuerpo.toggle('descansando', enEntreno && Boolean(gym.activa?.descanso));
    for (const [m, original] of temas) m.content = activo ? '#121212' : original;
    $('#barra-gym').hidden = !activo || enEntreno || Boolean(resultado) || danado !== null;
    const banda = $('#banda-gym');
    banda.hidden = !activo || enEntreno || !gym.activa || Boolean(resultado);
    cuerpo.toggle('con-banda', !banda.hidden);
    if (!banda.hidden) {
      banda.replaceChildren(h('span', {}, gym.activa.nombre, h('small', {}, 'Entreno en curso · toca para volver')),
        h('strong', { 'data-reloj': 'total' }, reloj((Date.now() - gym.activa.inicio) / 1000)));
    }
    for (const b of document.querySelectorAll('[data-gym]')) {
      if (b.dataset.gym === pantalla) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    velar();
  }

  // ---------- empezar ----------
  function empezar({ nombre, origen = null, ejercicios }) {
    despertarAudio();
    if (gym.activa) {
      cerrarHoja();
      toast('Ya tienes un entreno en curso. Termínalo o descártalo primero.');
      abrirEntreno();
      return;
    }
    const sesion = crearSesion(gym, { nombre, origen, ejercicios }, Date.now(), fechaHoy());
    borrarMemoria();
    if (!cambiar(e => { e.activa = sesion; }, { pintar: false })) return;
    cerrarHoja();
    $('#toast').replaceChildren(); // que un aviso anterior no tape las series
    abrirEntreno();
    if (!ejercicios.length) elegirEjercicio('Añadir ejercicio', agregarAlEntreno);
  }

  // ---------- selector de ejercicios ----------
  function listaEjercicios(alElegir) {
    const lista = h('ul', { class: 'lista' });
    const pintar = () => {
      const q = sinTildes(filtro.texto.trim());
      const encontrados = EJERCICIOS.filter(e => (!q || sinTildes(e.nombre).includes(q))
        && (!filtro.musculo || e.musculo === filtro.musculo || e.otros.includes(filtro.musculo))
        && (!filtro.equipo || e.equipo === filtro.equipo));
      lista.replaceChildren(...(encontrados.length
        ? encontrados.map(e => h('li', {}, boton(filaEjercicio(e.id, `${MUSCULOS[e.musculo]} · ${EQUIPOS[e.equipo]}`), () => alElegir(e.id), { class: 'item' })))
        : [h('li', {}, h('p', { class: 'suave' }, 'No hay ejercicios con esos filtros.'))]));
    };
    const desplegable = (clave, etiqueta, opciones) => h('select', {
      'aria-label': etiqueta, value: filtro[clave], onchange: ev => { filtro[clave] = ev.target.value; pintar(); },
    }, h('option', { value: '' }, etiqueta), Object.entries(opciones).map(([v, t]) => h('option', { value: v }, t)));
    pintar();
    return [
      h('input', { type: 'search', 'aria-label': 'Buscar ejercicio', placeholder: 'Buscar ejercicio', autocomplete: 'off', value: filtro.texto, oninput: ev => { filtro.texto = ev.target.value; pintar(); } }),
      h('div', { class: 'dos' }, desplegable('musculo', 'Todos los músculos', MUSCULOS), desplegable('equipo', 'Todo el equipo', EQUIPOS)),
      lista,
    ];
  }
  function elegirEjercicio(titulo, alElegir, parecidoA) {
    Object.assign(filtro, { texto: '', musculo: parecidoA ? infoEj(parecidoA).musculo ?? '' : '', equipo: '' });
    abrirHoja(titulo, listaEjercicios(alElegir));
  }

  // ---------- entrenar ----------
  function ponerPeso(e, fecha, kg) {
    const previo = e.pesos.find(x => x.fecha === fecha);
    if (previo) previo.kg = kg;
    else e.pesos.push({ id: nuevoId(), fecha, kg });
    e.pesos.sort((a, b) => a.fecha.localeCompare(b.fecha));
    e.perfil.peso = e.pesos.at(-1).kg;
  }

  function formPerfil(textoBoton, completo) {
    const p = gym.perfil;
    return formulario([
      selector('sexo', 'Sexo', { '': 'Elegir…', h: 'Hombre', m: 'Mujer' }, p.sexo ?? ''),
      campo('peso', 'Peso corporal (kg)', { inputmode: 'decimal', value: p.peso ? String(p.peso) : '', placeholder: 'Ej.: 70' }),
      completo && campo('descanso', 'Descanso entre series (segundos)', { inputmode: 'numeric', value: String(p.descanso) }),
    ], textoBoton, v => {
      const peso = v.peso.trim() ? leerPeso(v.peso) : null;
      if (v.peso.trim() && peso === null) return 'Escribe tu peso en kg, entre 20 y 400.';
      const descanso = completo ? Number(v.descanso) : p.descanso;
      if (!Number.isInteger(descanso) || descanso < 0 || descanso > 900) return 'El descanso va de 0 a 900 segundos.';
      if (!completo && (!v.sexo || !peso)) return 'Elige el sexo y escribe tu peso, o toca «Ahora no».';
      const ok = cambiar(e => {
        Object.assign(e.perfil, { sexo: v.sexo || null, peso, descanso });
        if (peso && peso !== p.peso) ponerPeso(e, fechaHoy(), peso);
      });
      if (ok) toast('Guardado');
    });
  }
  const luego = () => { try { return localStorage.getItem(LUEGO); } catch { return null; } };

  function tarjetaEntreno(programa, indice, rotulo) {
    const r = programa.rutinas[indice];
    const datos = { nombre: r.nombre, origen: { programa: programa.id, rutina: indice }, ejercicios: r.ejercicios };
    return h('section', { class: 'tarjeta proxima' },
      h('p', { class: 'etiqueta' }, rotulo),
      h('h2', {}, r.nombre),
      h('p', { class: 'suave' }, `${minutos(r.ejercicios)} min · ${plural(r.ejercicios.length, 'ejercicio', 'ejercicios')}`),
      dosLados(r.ejercicios, 'grande-mapa'),
      boton('Empezar', () => empezar(datos), { class: 'principal' }),
      boton('Ver ejercicios', () => hojaDetalle(datos)));
  }

  function vistaEntrenar() {
    const hoy = fechaHoy();
    const cal = calendario(gym, hoy);
    let plan;
    if (!cal) {
      plan = h('section', { class: 'tarjeta' }, h('h2', {}, 'Elige un programa'),
        h('p', { class: 'suave' }, 'Cuatro semanas ya armadas, en casa, con mancuernas o en el gimnasio.'),
        boton('Ver programas', hojaPlanes, { class: 'principal' }));
    } else {
      const { programa, siguiente: sig } = cal;
      plan = [
        h('p', { class: 'etiqueta' }, 'Tu plan'),
        h('h2', {}, programa.nombre),
        h('p', { class: 'suave' }, `Semana ${cal.semana} de ${programa.semanas} · ${plural(programa.dias.length, 'entreno', 'entrenos')}/semana`),
        h('div', { class: 'fila' }, h('p', {}, h('strong', { class: 'cifra-grande' }, String(cal.hechos)), ` de ${cal.total} entrenos`),
          boton('Programación', hojaProgramacion, { class: 'enlace' })),
        segmentos(cal.hechos, cal.total, 'Entrenos del plan'),
        sig
          ? tarjetaEntreno(programa, sig.rutina, `${sig.fecha === hoy ? 'Hoy' : DIAS[diaSemana(sig.fecha)]} · ${verFecha(sig.fecha)}`)
          : h('section', { class: 'tarjeta' }, h('h2', {}, cal.terminado ? 'Plan terminado' : 'Semana completa'),
            h('p', { class: 'suave' }, cal.terminado ? 'Buen trabajo. Elige el siguiente.' : 'Buen trabajo. Descansa o haz un entreno libre.'),
            cal.terminado && boton('Ver programas', hojaPlanes, { class: 'principal' })),
      ];
    }
    return [
      cabecera('Gimnasio', chipRacha()),
      !conPerfil() && !luego() && h('section', { class: 'tarjeta' },
        h('h2', {}, 'Tus datos para los rangos'),
        h('p', { class: 'suave' }, 'Con tu sexo y peso corporal calculo tus rangos de fuerza; puedes entrenar sin ellos.'),
        formPerfil('Guardar', false),
        boton('Ahora no', () => { try { localStorage.setItem(LUEGO, '1'); } catch { /* volverá a salir */ } redibujar(); }, { class: 'enlace' })),
      plan,
      h('div', { class: 'apiladas' },
        boton('Entreno libre', () => empezar({ nombre: 'Entreno libre', ejercicios: [] })),
        boton('Crear con preguntas', () => generador()),
        boton('Más planes', hojaPlanes)),
    ];
  }

  function hojaDetalle(datos) {
    const lista = datos.ejercicios;
    abrirHoja(datos.nombre,
      h('p', { class: 'suave' }, `${minutos(lista)} min · ${plural(lista.length, 'ejercicio', 'ejercicios')}`),
      dosLados(lista, 'medio-mapa'),
      h('p', {}, nombresMusculos(lista)),
      h('ul', { class: 'lista' }, lista.map((x, i) => {
        const e = infoEj(x.ej);
        return h('li', { class: 'item' },
          boton(filaEjercicio(x.ej, `${objetivoTexto(x)} · ${MUSCULOS[e.musculo] ?? ''}`), () => hojaEjercicio(x.ej, 'guia', () => hojaDetalle(datos)), { class: 'item' }),
          botonIcono('cambiar', `Reemplazar ${e.nombre}`, () => elegirEjercicio('Reemplazar ejercicio', id => {
            const nuevo = infoEj(id);
            hojaDetalle({ ...datos, ejercicios: lista.map((y, j) => (j === i ? { ...y, ej: id, objetivo: nuevo.tipo === e.tipo ? y.objetivo : objetivoDe(nuevo) } : y)) });
          }, x.ej)));
      })),
      boton('Empezar', () => empezar(datos), { class: 'principal pegada' }));
  }

  function hojaProgramacion() {
    const cal = calendario(gym, fechaHoy());
    if (!cal) return;
    const ESTADOS = { hecho: '✓ hecho', perdido: '✕ perdido', hoy: '● hoy', pendiente: '○ pendiente' };
    abrirHoja('Programación',
      h('p', { class: 'suave' }, 'Si entrenas en un día libre, cuenta por uno de esa semana.'),
      cal.semanas.flatMap((semana, i) => [h('h3', {}, `Semana ${i + 1}`), h('ul', { class: 'lista' }, semana.map(d => h('li', { class: 'fila dia ' + d.estado },
        h('span', {}, `${DIAS[diaSemana(d.fecha)].slice(0, 3)} ${verFecha(d.fecha)}`),
        h('span', { class: 'crece' }, cal.programa.rutinas[d.rutina].nombre),
        h('span', { class: 'estado' }, ESTADOS[d.estado]))))]));
  }

  // ---------- entreno en curso ----------
  function actual() {
    const lista = gym.activa.ejercicios;
    const i = memoria(EJ_ACTUAL);
    if (Number.isInteger(i) && i >= 0 && i < lista.length) return i;
    return Math.max(0, lista.findIndex(pendiente));
  }
  function verEjercicio(i) {
    recordar(EJ_ACTUAL, i);
    olvidar(CRONO);
    redibujar();
  }
  const seriesNuevas = (id, cuantas) => {
    const { kg, n } = sugerir(gym, id, objetivoDe(infoEj(id)));
    return Array.from({ length: cuantas }, () => ({ kg, n, hecha: false }));
  };

  function agregarAlEntreno(id) {
    const series = seriesNuevas(id, 3);
    if (cambiar(e => { e.activa.ejercicios.push({ ej: id, descanso: e.perfil.descanso, series }); }, { pintar: false })) {
      recordar(EJ_ACTUAL, gym.activa.ejercicios.length - 1);
    }
    cerrarHoja();
    redibujar();
  }
  function reemplazarEnEntreno(i, id) {
    const x = gym.activa.ejercicios[i];
    const series = seriesNuevas(id, x.series.length);
    cambiar(e => { e.activa.ejercicios[i] = { ej: id, descanso: x.descanso, series }; }, { pintar: false });
    olvidar(CRONO);
    cerrarHoja();
    redibujar();
  }

  function marcar(i, j, fila) {
    despertarAudio();
    const x = gym.activa.ejercicios[i];
    if (x.series[j].hecha) {
      cambiar(e => { e.activa.ejercicios[i].series[j].hecha = false; e.activa.descanso = null; });
      return;
    }
    const e = infoEj(x.ej);
    const campoKg = fila.querySelector('[data-campo="kg"]');
    const campoN = fila.querySelector('[data-campo="n"]');
    const crono = memoria(CRONO);
    if (crono && crono.i === i && crono.j === j) {
      campoN.value = String(Math.max(1, Math.round((Date.now() - crono.inicio) / 1000)));
      olvidar(CRONO);
    }
    const kg = campoKg.value.trim() ? Number(campoKg.value.trim().replace(',', '.')) : 0;
    const n = Number(campoN.value.trim());
    const tope = e.tipo === 'tiempo' ? 3600 : 1000;
    const mal = !(Number.isFinite(kg) && kg >= 0 && kg <= 1000) ? [campoKg, 'El peso va de 0 a 1000 kg.']
      : !(Number.isInteger(n) && n >= 1 && n <= tope) ? [campoN, e.tipo === 'tiempo' ? 'Escribe los segundos (1 a 3600).' : 'Escribe las repeticiones (1 a 1000).']
        : null;
    if (mal) {
      mal[0].setAttribute('aria-invalid', 'true');
      mal[0].focus();
      toast(mal[1]);
      return;
    }
    recordar(EJ_ACTUAL, i);
    const total = x.descanso;
    const ok = cambiar(g => {
      Object.assign(g.activa.ejercicios[i].series[j], { kg, n, hecha: true });
      // El primer peso escrito pasa a las series siguientes que siguen en 0.
      for (const y of g.activa.ejercicios[i].series.slice(j + 1)) if (!y.hecha && !y.kg) y.kg = kg;
      g.activa.descanso = total ? { hasta: Date.now() + total * 1000, total } : null;
    }, { pintar: false });
    if (!ok) return;
    vibrar(40);
    const lista = gym.activa.ejercicios;
    if (!pendiente(lista[i])) {
      const despues = lista.findIndex((y, k) => k > i && pendiente(y));
      const sig = despues >= 0 ? despues : lista.findIndex(pendiente);
      if (sig >= 0) recordar(EJ_ACTUAL, sig);
    }
    redibujar();
  }

  function filaSerie(i, j) {
    const x = gym.activa.ejercicios[i];
    const serie = x.series[j];
    const e = infoEj(x.ej);
    const primera = x.series.findIndex(y => !y.hecha) === j;
    const entrada = (clave, etiqueta, modo) => h('input', {
      'data-campo': clave, 'data-foco': `${clave}-${j}`, inputmode: modo, autocomplete: 'off', maxlength: 7,
      'aria-label': `${etiqueta}, serie ${j + 1}`, value: serie[clave] ? String(serie[clave]) : clave === 'kg' ? '0' : '',
      onfocus: ev => ev.target.select(),
      oninput: ev => {
        ev.target.removeAttribute('aria-invalid');
        const t = ev.target.value.trim().replace(',', '.');
        const v = Number(t);
        const vale = clave === 'kg' ? /^\d*\.?\d*$/.test(t) && t !== '.' && v <= 1000 : /^\d*$/.test(t) && v <= (e.tipo === 'tiempo' ? 3600 : 1000);
        if (vale) cambiar(g => { g.activa.ejercicios[i].series[j][clave] = v; }, { pintar: false });
      },
    });
    const crono = memoria(CRONO);
    const corriendo = crono && crono.i === i && crono.j === j;
    const alternarCrono = () => {
      despertarAudio();
      if (!corriendo) {
        recordar(CRONO, { i, j, inicio: Date.now() });
        redibujar();
        return;
      }
      const seg = Math.min(3600, Math.max(1, Math.round((Date.now() - crono.inicio) / 1000)));
      olvidar(CRONO);
      cambiar(g => { g.activa.ejercicios[i].series[j].n = seg; });
    };
    const fila = h('div', { class: 'serie' + (serie.hecha ? ' hecha' : primera ? ' siguiente' : ''), role: 'group', 'aria-label': `Serie ${j + 1}` },
      h('span', { class: 'numero' }, String(j + 1)),
      entrada('kg', 'Kilos', 'decimal'),
      h('div', { class: 'reps' }, entrada('n', e.tipo === 'tiempo' ? 'Segundos' : 'Repeticiones', 'numeric'),
        e.tipo === 'tiempo' && !serie.hecha && h('button', {
          type: 'button', class: 'crono', 'data-foco': `crono-${j}`,
          'aria-label': `${corriendo ? 'Parar cronómetro' : 'Cronómetro'}, serie ${j + 1}`, onclick: alternarCrono,
        }, corriendo ? h('span', { 'data-reloj': 'serie' }, reloj((Date.now() - crono.inicio) / 1000)) : icono('reloj'))),
      h('button', {
        type: 'button', class: 'check', 'data-foco': `check-${j}`, 'aria-pressed': String(serie.hecha),
        'aria-label': `Serie ${j + 1} hecha`, onclick: () => marcar(i, j, fila),
      }, icono('check')));
    return fila;
  }

  function barraDescanso() {
    const d = gym.activa.descanso;
    if (!d || d.hasta <= Date.now()) return null;
    const falta = Math.ceil((d.hasta - Date.now()) / 1000);
    const ajustar = seg => cambiar(e => {
      const x = e.activa.descanso;
      if (!x) return;
      x.hasta = Math.max(Date.now(), x.hasta + seg * 1000);
      x.total = Math.max(x.total + seg, Math.ceil((x.hasta - Date.now()) / 1000), 1);
    });
    return h('section', { class: 'descanso', 'aria-label': 'Descanso' },
      h('progress', { 'data-reloj': 'barra', max: d.total, value: Math.min(falta, d.total), 'aria-hidden': 'true' }),
      h('div', {}, h('small', {}, 'Descanso'), h('strong', { 'data-reloj': 'descanso', role: 'timer' }, reloj(falta))),
      boton('−15s', () => ajustar(-15), { class: 'redondo', 'data-foco': 'menos', 'aria-label': 'Quitar 15 segundos' }),
      boton('+15s', () => ajustar(15), { class: 'redondo', 'data-foco': 'mas15', 'aria-label': 'Sumar 15 segundos' }),
      botonIcono('saltar', 'Saltar descanso', () => cambiar(e => { e.activa.descanso = null; }), { class: 'redondo claro' }));
  }

  function hojaDescanso(i) {
    const opciones = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];
    abrirHoja('Descanso de este ejercicio', h('div', { class: 'rejilla' }, opciones.map(seg => boton(seg ? reloj(seg) : 'Sin descanso',
      () => { cambiar(e => { e.activa.ejercicios[i].descanso = seg; }); cerrarHoja(); },
      { 'aria-pressed': String(gym.activa.ejercicios[i].descanso === seg) }))));
  }

  function menuEjercicio(i) {
    const lista = gym.activa.ejercicios;
    const mover = d => {
      cambiar(e => { const l = e.activa.ejercicios; [l[i], l[i + d]] = [l[i + d], l[i]]; }, { pintar: false });
      recordar(EJ_ACTUAL, i + d);
      olvidar(CRONO);
      cerrarHoja();
      redibujar();
    };
    abrirHoja(infoEj(lista[i].ej).nombre, h('div', { class: 'apiladas' },
      boton('Historial', () => hojaEjercicio(lista[i].ej, 'historial')),
      boton('Mover antes', () => mover(-1), { disabled: i === 0 }),
      boton('Mover después', () => mover(1), { disabled: i === lista.length - 1 }),
      boton('Quitar del entreno', () => {
        if (!confirm('¿Quitar este ejercicio del entreno?')) return;
        cambiar(e => { e.activa.ejercicios.splice(i, 1); }, { pintar: false });
        borrarMemoria();
        cerrarHoja();
        redibujar();
      }, { class: 'peligro' })));
  }

  function vistaEntreno() {
    const a = gym.activa;
    const lista = a.ejercicios;
    const i = actual();
    const x = lista[i];
    const agregar = () => elegirEjercicio('Añadir ejercicio', agregarAlEntreno);
    const arriba = h('header', { class: 'entreno-cabecera' },
      botonIcono('bajar', 'Minimizar entreno', minimizar),
      h('strong', { class: 'cronometro', 'data-reloj': 'total', role: 'timer' }, reloj((Date.now() - a.inicio) / 1000)),
      boton('Terminar', hojaTerminar));
    if (!x) {
      return [arriba, h('section', { class: 'tarjeta' }, h('h2', {}, 'Entreno vacío'), h('p', { class: 'suave' }, 'Añade tu primer ejercicio.'),
        boton('Añadir ejercicio', agregar, { class: 'principal' }))];
    }
    const e = infoEj(x.ej);
    const r = marcaDe(x.ej);
    const carrusel = h('nav', { class: 'carrusel', 'aria-label': 'Ejercicios del entreno' },
      lista.map((y, k) => {
        const completo = y.series.length > 0 && !pendiente(y);
        return h('button', {
          type: 'button', class: 'burbuja' + (completo ? ' completo' : ''), 'data-foco': `ej-${k}`, 'aria-current': k === i ? 'true' : null,
          'aria-label': `${infoEj(y.ej).nombre}${completo ? ', completado' : ''}`, onclick: () => verEjercicio(k),
        }, miniMapa(y.ej), completo && h('span', { class: 'sello' }, icono('check')));
      }),
      botonIcono('mas', 'Añadir ejercicio', agregar, { class: 'burbuja' }));
    requestAnimationFrame(() => {
      const el = carrusel.children[i];
      if (el) carrusel.scrollLeft = el.offsetLeft - carrusel.offsetLeft - (carrusel.clientWidth - el.offsetWidth) / 2;
    });
    return [
      arriba, carrusel,
      h('div', { class: 'figura' }, mapa(coloresDe([x]), ladoDe(e.musculo), { etiqueta: `Músculo principal: ${MUSCULOS[e.musculo] ?? 'sin dato'}` })),
      h('div', { class: 'fila' }, h('h1', {}, e.nombre),
        boton([insignia(r, 'chica'), h('span', {}, nombreRango(r))], () => hojaEjercicio(x.ej, 'rango'), { class: 'chip' })),
      h('div', { class: 'pildoras' },
        boton([icono('guia'), 'Guía'], () => hojaEjercicio(x.ej, 'guia')),
        boton([icono('cambiar'), 'Reemplazar'], () => elegirEjercicio('Reemplazar ejercicio', id => reemplazarEnEntreno(i, id), x.ej)),
        boton([icono('reloj'), `Descanso ${reloj(x.descanso)}`], () => hojaDescanso(i)),
        botonIcono('puntos', 'Más opciones del ejercicio', () => menuEjercicio(i))),
      h('div', { class: 'serie titulos', 'aria-hidden': 'true' },
        h('span', {}, 'Serie'), h('span', {}, e.manos === 2 ? 'KG c/u' : e.coef > 0 ? '+KG' : 'KG'), h('span', {}, e.tipo === 'tiempo' ? 'Segundos' : 'Repes'), h('span', {}, '✓')),
      x.series.map((_, j) => filaSerie(i, j)),
      h('div', { class: 'botones' },
        boton('Añadir serie', () => cambiar(g => {
          const l = g.activa.ejercicios[i].series;
          const { kg, n } = l.at(-1) ?? sugerir(gym, x.ej, objetivoDe(e));
          l.push({ kg, n, hecha: false });
        }), { 'data-foco': 'mas-serie', disabled: x.series.length >= 20 }),
        boton('Quitar serie', () => { olvidar(CRONO); cambiar(g => { g.activa.ejercicios[i].series.pop(); }); },
          { 'data-foco': 'menos-serie', disabled: x.series.length <= 1 })),
      barraDescanso(),
    ];
  }

  function descartar() {
    if (!confirm('¿Descartar este entreno? Se pierde lo que marcaste.')) return;
    if (!cambiar(e => { e.activa = null; }, { pintar: false })) return;
    borrarMemoria();
    cerrarHoja();
    enEntreno = false;
    redibujar();
  }

  function hojaTerminar() {
    const a = gym.activa;
    const series = hechas(a);
    const sinMarcar = totales(a) - series;
    const kg = volumen(a);
    abrirHoja('Terminar entreno', formulario([
      campo('nombre', 'Nombre', { value: a.nombre, maxlength: 80 }),
      h('p', {}, plural(series, 'serie', 'series') + (kg > 0 ? ` · ${num(Math.round(kg))} kg de volumen` : '')),
      sinMarcar > 0 && h('p', { class: 'aviso' }, `Quedan ${plural(sinMarcar, 'serie', 'series')} sin marcar: no se guardarán.`),
    ], 'Guardar', v => {
      const antes = structuredClone(gym);
      antes.activa.nombre = v.nombre.trim() || a.nombre;
      let hecho;
      try {
        hecho = terminar(antes, Date.now());
      } catch (error) {
        return `${error.message}, o descarta el entreno.`;
      }
      if (!cambiar(g => Object.assign(g, hecho.estado), { pintar: false })) return 'No se pudo guardar.';
      borrarMemoria();
      resultado = hecho.resumen;
      enEntreno = false;
      cerrarHoja();
      redibujar();
      scrollTo(0, 0);
    }), h('div', { class: 'botones' }, boton('Descartar entreno', descartar, { class: 'peligro' })));
  }

  function vistaResultado() {
    const r = resultado;
    const textoRecord = x => {
      const unidad = x.tipo === 'tiempo' ? 's' : 'kg';
      const que = { rm: '1RM', tiempo: 'Tiempo', peso: 'Peso' }[x.tipo];
      return `${que} ${num(x.valor)} ${unidad}` + (x.antes != null ? ` (antes ${num(x.antes)})` : '');
    };
    return [h('div', { class: 'resultado' },
      h('p', { class: 'etiqueta' }, 'Entreno guardado'),
      h('h1', {}, r.sesion.nombre),
      r.subidas.map(u => h('section', { class: 'tarjeta logro' },
        h('p', { class: 'etiqueta' }, u.antes ? 'Subiste de rango' : 'Rango conseguido'),
        insignia(u.ahora, 'enorme'),
        conColor(h('p', { class: 'rango-nombre' }, nombreRango(u.ahora)), u.ahora.color),
        h('p', {}, infoEj(u.ej).nombre))),
      r.records.length > 0 && h('section', { class: 'tarjeta' }, h('h2', {}, 'Récords nuevos'),
        h('ul', { class: 'lista' }, r.records.map(x => h('li', { class: 'fila' }, h('span', {}, infoEj(x.ej).nombre), h('strong', {}, textoRecord(x)))))),
      h('dl', { class: 'cifras' },
        [r.volumen > 0 && ['Volumen', `${num(Math.round(r.volumen))} kg`], ['Series', String(r.series)], ['Duración', `${r.minutos} min`], ['Racha', plural(racha(gym, fechaHoy()), 'semana', 'semanas')]]
          .filter(Boolean).map(([t, v]) => h('div', {}, h('dt', {}, t), h('dd', {}, v)))),
      boton('Continuar', () => {
        resultado = null;
        if (history.state?.entreno) history.back();
        redibujar();
        scrollTo(0, 0);
      }, { class: 'principal ancho' }))];
  }

  // ---------- rangos ----------
  const escalera = actualR => h('ul', { class: 'lista' }, [...RANGOS].reverse().map(x => h('li', { class: 'fila' + (x.id === actualR?.id ? ' actual' : '') },
    insignia(x, 'chica'), h('span', { class: 'crece' }, x.nombre + (x.id === actualR?.id ? ' (tu rango)' : '')), h('span', { class: 'suave' }, `top ${num(x.top)} %`))));

  const hojaComo = () => abrirHoja('Cómo se calcula',
    h('p', {}, 'De cada serie se estima tu máximo para una repetición (1RM) y se compara con una referencia según tu sexo y peso corporal.'),
    h('p', {}, h('strong', {}, 'La referencia es una estimación propia, no una comparación con usuarios reales. '), 'Por eso dice «Top … % estimado».'),
    h('p', {}, 'Un músculo promedia sus 3 mejores ejercicios, un grupo sus músculos y el rango global sus grupos. Con menos de 10 ejercicios clasificados, el global es «predicho».'),
    h('h3', {}, 'Escalera'),
    escalera(null));

  function vistaRangos() {
    const todos = rangos(gym);
    const g = todos.global;
    const colores = Object.fromEntries(Object.entries(todos.musculos).filter(([, r]) => r).map(([m, r]) => [m, r.color]));
    return [
      cabecera('Rangos', boton('Cómo se calcula', hojaComo, { class: 'enlace' })),
      !conPerfil() && h('section', { class: 'tarjeta' }, h('h2', {}, 'Faltan tus datos'),
        h('p', { class: 'suave' }, 'Los rangos necesitan tu sexo y peso corporal.'),
        boton('Completar en Perfil', () => irA('perfil'), { class: 'principal' })),
      h('section', { class: 'tarjeta global' },
        h('p', { class: 'etiqueta' }, todos.predicho ? 'Rango predicho' : 'Rango global'),
        h('div', { class: 'fila' }, conColor(h('p', { class: 'rango-nombre' }, nombreRango(g)), g?.color ?? ''), insignia(g, 'grande-insignia')),
        h('p', { class: 'suave' }, g ? topTexto(g.top) : 'Entrena y marca series para clasificar.'),
        todos.predicho && [segmentos(todos.clasificados, 10, 'Ejercicios clasificados'),
          h('p', { class: 'suave' }, `Faltan ${plural(10 - todos.clasificados, 'ejercicio', 'ejercicios')} por clasificar.`)]),
      h('div', { class: 'cuerpo-rangos' },
        mapa(colores, ladoRangos, {
          etiqueta: `Cuerpo de ${ladoRangos === 'frente' ? 'frente' : 'espalda'} coloreado por rango`,
          alTocar: m => hojaGrupo(Object.keys(GRUPOS).find(k => m in GRUPOS[k].musculos)),
        }),
        botonIcono('girar', ladoRangos === 'frente' ? 'Ver espalda' : 'Ver de frente', () => { ladoRangos = ladoRangos === 'frente' ? 'espalda' : 'frente'; redibujar(); }, { 'data-foco': 'girar' })),
      h('ul', { class: 'lista tarjetas' }, Object.entries(GRUPOS).map(([k, grupo]) => {
        const r = todos.grupos[k];
        return h('li', {}, boton([insignia(r), h('span', {}, grupo.nombre, conColor(h('small', {}, nombreRango(r)), r?.color ?? ''))], () => hojaGrupo(k), { class: 'item' }));
      })),
    ];
  }

  function hojaGrupo(k) {
    const grupo = GRUPOS[k];
    if (!grupo) return;
    const todos = rangos(gym);
    abrirHoja(grupo.nombre,
      h('p', {}, nombreRango(todos.grupos[k])),
      h('ul', { class: 'lista' }, Object.entries(grupo.musculos).map(([m, nombre]) => h('li', { class: 'fila' },
        insignia(todos.musculos[m], 'chica'), h('span', { class: 'crece' }, nombre), h('span', { class: 'suave' }, nombreRango(todos.musculos[m]))))),
      h('h3', {}, 'Ejercicios'),
      h('ul', { class: 'lista' }, EJERCICIOS.filter(e => e.musculo in grupo.musculos).map(e => {
        const r = marcaDe(e.id);
        return h('li', {}, boton([filaEjercicio(e.id, e.ref ? nombreRango(r) : 'Sin rango (por tiempo)'), r && insignia(r, 'chica')],
          () => hojaEjercicio(e.id, 'rango', () => hojaGrupo(k)), { class: 'item' }));
      })));
  }

  // ---------- ejercicio ----------
  function hojaEjercicio(id, pestana, volver) {
    const e = infoEj(id);
    const m = marcas(gym).get(id);
    const pasadas = gym.sesiones.flatMap(sesion => sesion.ejercicios.filter(x => x.ej === id).map(x => ({ sesion, series: x.series })))
      .sort((a, b) => a.sesion.inicio - b.sesion.inicio);
    const cuerpo = {
      rango: () => {
        if (!e.ref) return h('p', { class: 'suave' }, 'Los ejercicios por tiempo no tienen rango.');
        const r = rango(m?.top);
        const verEscalera = h('details', {}, h('summary', {}, 'Ver escalera'), escalera(r));
        if (!r) {
          return [h('p', {}, conPerfil() ? 'Marca una serie de este ejercicio para saber tu rango.' : 'Pon tu sexo y peso en Perfil para calcular tu rango.'), verEscalera];
        }
        const sig = siguienteSerie(e, m, gym.perfil);
        const avance = conColor(h('progress', { class: 'rango-avance', max: 100, value: r.sp, 'aria-label': 'Avance al siguiente escalón' }), r.color);
        return [
          h('div', { class: 'logro' }, insignia(r, 'enorme'), conColor(h('p', { class: 'rango-nombre' }, nombreRango(r)), r.color), h('p', {}, topTexto(r.top))),
          h('p', { class: 'derecha' }, `${r.sp} / 100 puntos`), avance,
          h('dl', {},
            h('dt', {}, 'Mejor serie'), h('dd', {}, serieTexto(e, m)),
            h('dt', {}, '1RM estimado'), h('dd', {}, `${num(m.rm)} kg`),
            sig && [h('dt', {}, 'Serie para subir'), h('dd', {}, serieTexto(e, sig)),
              h('dt', {}, 'Siguiente escalón'), h('dd', {}, nombreRango(sig.rango))]),
          verEscalera,
        ];
      },
      resumen: () => {
        if (!m) return h('p', { class: 'suave' }, 'Aún no haces este ejercicio.');
        const puntos = pasadas.map(p => {
          const v = Math.max(...p.series.map(y => (e.tipo === 'tiempo' ? y.n : unRM(carga(e, y.kg, p.sesion.peso ?? gym.perfil.peso), y.n))));
          return { etiqueta: verFecha(p.sesion.fecha), valor: v, texto: e.tipo === 'tiempo' ? `${v} s` : `${num(v)} kg` };
        });
        return [
          grafica(puntos, 'linea', e.tipo === 'tiempo' ? 'Mejor tiempo por entreno' : '1RM estimado por entreno'),
          h('h3', {}, 'Récords'),
          h('dl', {},
            m.rm ? [h('dt', {}, 'Mejor 1RM'), h('dd', {}, `${num(m.rm)} kg`)] : null,
            h('dt', {}, 'Mejor serie'), h('dd', {}, serieTexto(e, m)),
            m.maxKg ? [h('dt', {}, 'Más peso'), h('dd', {}, `${num(m.maxKg)} kg`)] : null,
            m.mejorVolumen ? [h('dt', {}, 'Mayor volumen en un entreno'), h('dd', {}, `${num(Math.round(m.mejorVolumen))} kg`)] : null,
            h('dt', {}, 'Veces hecho'), h('dd', {}, String(m.veces))),
        ];
      },
      guia: () => [
        h('div', { class: 'figura' }, mapa(coloresDe([{ ej: id }]), ladoDe(e.musculo))),
        h('p', { class: 'suave' }, [MUSCULOS[e.musculo], ...e.otros.map(x => MUSCULOS[x]), EQUIPOS[e.equipo]].filter(Boolean).join(' · ')),
        h('ol', { class: 'pasos' }, e.guia.map(p => h('li', {}, p))),
      ],
      historial: () => (pasadas.length
        ? [...pasadas].reverse().map(p => h('section', { class: 'tarjeta' }, h('h3', {}, `${verFecha(p.sesion.fecha)} · ${p.sesion.nombre}`),
          h('ol', { class: 'pasos' }, p.series.map(y => h('li', {}, serieTexto(e, y))))))
        : h('p', { class: 'suave' }, 'Aún no haces este ejercicio.')),
    };
    abrirHoja(e.nombre,
      volver && boton('‹ Volver', volver, { class: 'enlace' }),
      h('div', { class: 'pestanas' }, Object.entries({ rango: 'Rango', resumen: 'Resumen', guia: 'Guía', historial: 'Historial' }).map(([k, t]) =>
        boton(t, () => hojaEjercicio(id, k, volver), { 'aria-pressed': String(k === pestana) }))),
      h('div', {}, cuerpo[pestana]()));
  }

  // ---------- biblioteca ----------
  const itemRutina = (nombre, detalle, lista, alTocar) => h('li', {},
    boton([h('span', { class: 'mini' }, mapa(coloresDe(lista), 'frente')), h('span', {}, nombre, h('small', {}, detalle))], alTocar, { class: 'item' }));

  function vistaBiblioteca() {
    const tab = (k, t) => boton(t, () => { pestanaBiblio = k; redibujar(); }, { 'data-foco': 'tab-' + k, 'aria-pressed': String(pestanaBiblio === k) });
    return [
      cabecera('Biblioteca'),
      h('div', { class: 'pestanas' }, tab('rutinas', 'Rutinas'), tab('ejercicios', 'Ejercicios')),
      pestanaBiblio === 'ejercicios' ? listaEjercicios(id => hojaEjercicio(id, 'guia')) : [
        boton('Crear rutina', () => editarRutina(), { class: 'principal ancho' }),
        h('h2', {}, 'Mis rutinas'),
        gym.rutinas.length
          ? h('ul', { class: 'lista tarjetas' }, gym.rutinas.map(r => itemRutina(r.nombre, plural(r.ejercicios.length, 'ejercicio', 'ejercicios'), r.ejercicios, () => hojaRutina(r.id))))
          : h('p', { class: 'suave' }, 'Todavía no tienes rutinas propias.'),
        h('h2', {}, 'Programas'),
        listaProgramas(),
      ],
    ];
  }

  const EQUIPO_PROGRAMA = { casa: 'En casa', mancuernas: 'Mancuernas', gimnasio: 'Gimnasio' };
  const listaProgramas = () => h('ul', { class: 'lista tarjetas' }, PROGRAMAS.map(p => itemRutina(p.nombre,
    `${EQUIPO_PROGRAMA[p.equipo]} · ${p.dias.length} días/semana${gym.plan?.programa === p.id ? ' · ✓ tu plan' : ''}`,
    p.rutinas.flatMap(r => r.ejercicios), () => hojaPrograma(p.id))));
  const hojaPlanes = () => abrirHoja('Programas', listaProgramas());

  function activarPlan(id) {
    if (gym.plan && !confirm('Ya tienes un plan activo. ¿Cambiarlo por este?')) return;
    const hoy = fechaHoy();
    const inicio = sumarDias(hoy, -diaSemana(hoy)); // lunes de esta semana
    if (!cambiar(e => { e.plan = { programa: id, inicio }; }, { pintar: false })) return;
    cerrarHoja();
    irA('entrenar');
    toast('Plan activado');
  }

  function hojaPrograma(id) {
    const p = PROGRAMAS.find(x => x.id === id);
    abrirHoja(p.nombre,
      h('p', {}, p.descripcion),
      h('p', { class: 'suave' }, `${p.semanas} semanas · ${p.dias.map(d => DIAS[d]).join(', ')}`),
      p.rutinas.map((r, i) => h('section', { class: 'tarjeta' },
        h('p', { class: 'etiqueta' }, DIAS[p.dias[i]]), h('h3', {}, r.nombre),
        h('p', { class: 'suave' }, r.ejercicios.map(x => infoEj(x.ej).nombre).join(' · ')),
        boton('Ver día', () => hojaDetalle({ nombre: r.nombre, origen: { programa: p.id, rutina: i }, ejercicios: r.ejercicios })))),
      gym.plan?.programa === id
        ? boton('Dejar plan', () => {
          if (!confirm('¿Dejar este plan? Tus entrenos se quedan.')) return;
          cambiar(e => { e.plan = null; });
          cerrarHoja();
        }, { class: 'peligro ancho' })
        : boton('Activar plan', () => activarPlan(id), { class: 'principal pegada' }));
  }

  const listaPlantillas = ejercicios => h('ul', { class: 'lista' }, ejercicios.map(x => h('li', { class: 'item' }, filaEjercicio(x.ej, objetivoTexto(x)))));

  function hojaRutina(id) {
    const r = gym.rutinas.find(x => x.id === id);
    if (!r) return;
    abrirHoja(r.nombre,
      h('p', { class: 'suave' }, `${minutos(r.ejercicios)} min · ${plural(r.ejercicios.length, 'ejercicio', 'ejercicios')}`),
      listaPlantillas(r.ejercicios),
      boton('Empezar', () => empezar({ nombre: r.nombre, origen: { rutina: r.id }, ejercicios: r.ejercicios }), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Editar', () => editarRutina(r)),
        boton('Duplicar', () => {
          const copia = { ...structuredClone(r), id: nuevoId(), nombre: `${r.nombre} (copia)`.slice(0, 80) };
          if (cambiar(e => { e.rutinas.push(copia); })) { cerrarHoja(); toast('Rutina duplicada'); }
        }),
        boton('Borrar', () => {
          if (!confirm(`¿Borrar la rutina "${r.nombre}"?`)) return;
          cambiar(e => { e.rutinas = e.rutinas.filter(x => x.id !== r.id); });
          cerrarHoja();
        }, { class: 'peligro' })));
  }

  function editarRutina(rutina, borrador) {
    const b = borrador ?? structuredClone(rutina ?? { id: nuevoId(), nombre: '', ejercicios: [] });
    const repetir = () => editarRutina(rutina, b);
    const error = h('p', { class: 'error', role: 'alert' });
    const nombre = h('input', { id: 'c-rutina', maxlength: 80, autocomplete: 'off', value: b.nombre, placeholder: 'Ej.: Empuje', oninput: () => { b.nombre = nombre.value; } });
    const numero = (x, clave, rotulo) => h('label', {}, rotulo, h('input', {
      inputmode: 'numeric', maxlength: 4, value: String(x[clave]),
      oninput: ev => { x[clave] = /^\d+$/.test(ev.target.value.trim()) ? Number(ev.target.value) : NaN; },
    }));
    const mover = (i, d) => { [b.ejercicios[i], b.ejercicios[i + d]] = [b.ejercicios[i + d], b.ejercicios[i]]; repetir(); };
    const malo = x => !(x.series >= 1 && x.series <= 10) || !(x.objetivo >= 1 && x.objetivo <= (infoEj(x.ej).tipo === 'tiempo' ? 3600 : 100)) || !(x.descanso >= 0 && x.descanso <= 900);
    const guardar = () => {
      error.textContent = !b.nombre.trim() ? 'Ponle un nombre a la rutina.'
        : !b.ejercicios.length ? 'Añade al menos un ejercicio.'
          : b.ejercicios.some(malo) ? 'Revisa los números: series 1–10, repes 1–100, descanso 0–900.' : '';
      if (error.textContent) return error.scrollIntoView({ block: 'nearest' });
      const limpia = { id: b.id, nombre: b.nombre.trim(), ejercicios: b.ejercicios };
      if (cambiar(g => {
        const i = g.rutinas.findIndex(x => x.id === limpia.id);
        if (i < 0) g.rutinas.push(limpia);
        else g.rutinas[i] = limpia;
      })) { cerrarHoja(); toast('Rutina guardada'); }
    };
    abrirHoja(rutina ? 'Editar rutina' : 'Nueva rutina',
      h('label', { for: 'c-rutina' }, 'Nombre'), nombre,
      b.ejercicios.map((x, i) => {
        const e = infoEj(x.ej);
        return h('section', { class: 'tarjeta' },
          h('div', { class: 'fila' }, h('h3', {}, e.nombre),
            h('div', { class: 'grupo' },
              botonIcono('arriba', `Subir ${e.nombre}`, () => mover(i, -1), { disabled: i === 0 }),
              botonIcono('abajo', `Bajar ${e.nombre}`, () => mover(i, 1), { disabled: i === b.ejercicios.length - 1 }),
              botonIcono('cerrar', `Quitar ${e.nombre}`, () => { b.ejercicios.splice(i, 1); repetir(); }))),
          h('div', { class: 'tres' }, numero(x, 'series', 'Series'), numero(x, 'objetivo', e.tipo === 'tiempo' ? 'Segundos' : 'Repes'), numero(x, 'descanso', 'Descanso (s)')));
      }),
      boton('Añadir ejercicio', () => elegirEjercicio('Añadir ejercicio', id => { b.ejercicios.push(plantilla(id)); repetir(); }), { class: 'ancho' }),
      error,
      boton('Guardar rutina', guardar, { class: 'principal pegada' }));
  }

  // ---------- generador ----------
  const PREGUNTAS = [
    ['objetivo', '¿Qué buscas?', [['fuerza', 'Fuerza'], ['musculo', 'Ganar músculo'], ['resistencia', 'Resistencia']]],
    ['minutos', '¿Cuánto tiempo tienes?', [[20, '20 minutos'], [30, '30 minutos'], [45, '45 minutos'], [60, '60 minutos']]],
    ['zona', '¿Qué quieres trabajar?', [['completo', 'Cuerpo completo'], ['superior', 'Tren superior'], ['inferior', 'Tren inferior'], ['empuje', 'Empuje'], ['traccion', 'Tracción']]],
    ['equipo', '¿Con qué cuentas?', [['casa', 'Solo mi cuerpo'], ['calistenia', 'Barra para colgarme'], ['mancuernas', 'Mancuernas'], ['gimnasio', 'Gimnasio']]],
  ];
  function generador(respuestas = {}) {
    const paso = Object.keys(respuestas).length;
    if (paso >= PREGUNTAS.length) return propuesta(respuestas, Date.now() % 100000);
    const [clave, pregunta, opciones] = PREGUNTAS[paso];
    abrirHoja('Crear entreno',
      segmentos(paso + 1, PREGUNTAS.length, 'Paso'),
      h('h3', {}, pregunta),
      h('div', { class: 'apiladas' }, opciones.map(([v, t]) => boton(t, () => generador({ ...respuestas, [clave]: v })))));
  }
  function propuesta(respuestas, semilla) {
    const g = generar(respuestas, semilla);
    abrirHoja(g.nombre,
      h('p', { class: 'suave' }, `${minutos(g.ejercicios)} min · ${plural(g.ejercicios.length, 'ejercicio', 'ejercicios')}`),
      listaPlantillas(g.ejercicios),
      boton('Empezar', () => empezar({ nombre: g.nombre, ejercicios: g.ejercicios }), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Otra propuesta', () => propuesta(respuestas, semilla + 1)),
        boton('Guardar como rutina', () => {
          if (cambiar(e => { e.rutinas.push({ id: nuevoId(), nombre: g.nombre, ejercicios: structuredClone(g.ejercicios) }); })) { cerrarHoja(); toast('Guardada en Biblioteca'); }
        })),
      boton('Cambiar respuestas', () => generador(), { class: 'enlace' }));
  }

  // ---------- perfil ----------
  function hojaSesion(id) {
    const ses = gym.sesiones.find(x => x.id === id);
    if (!ses) return;
    abrirHoja(ses.nombre,
      h('p', { class: 'suave' }, `${verFecha(ses.fecha)} · ${Math.max(1, Math.round((ses.fin - ses.inicio) / 60000))} min · ${volumenTexto(volumen(ses), hechas(ses))}`),
      ses.ejercicios.map(x => h('section', { class: 'tarjeta' }, h('h3', {}, infoEj(x.ej).nombre),
        h('ol', { class: 'pasos' }, x.series.map(y => h('li', {}, serieTexto(infoEj(x.ej), y)))))),
      boton('Repetir', () => empezar({
        nombre: ses.nombre, origen: ses.origen,
        ejercicios: ses.ejercicios.map(x => ({ ej: x.ej, series: x.series.length, objetivo: x.series[0]?.n || objetivoDe(infoEj(x.ej)), descanso: x.descanso })),
      }), { class: 'principal ancho' }),
      h('div', { class: 'botones' }, boton('Borrar', () => {
        if (!confirm('¿Borrar este entreno del historial?')) return;
        cambiar(e => { e.sesiones = e.sesiones.filter(x => x.id !== id); });
        cerrarHoja();
      }, { class: 'peligro' })));
  }
  const filaSesion = ses => {
    const kg = volumen(ses);
    return h('li', {}, boton([
      h('span', { class: 'mini' }, mapa(coloresDe(ses.ejercicios), 'frente')),
      h('span', {}, ses.nombre, h('small', {}, `${verFecha(ses.fecha)} · ${plural(hechas(ses), 'serie', 'series')}${kg > 0 ? ` · ${num(Math.round(kg))} kg` : ''}`)),
    ], () => hojaSesion(ses.id), { class: 'item' }));
  };

  function graficaSemanal(hoy) {
    const semanas = volumenSemanal(gym, hoy, 8);
    if (semanas.some(x => x.volumen > 0)) {
      return grafica(semanas.map(x => ({ etiqueta: verFecha(x.lunes), valor: x.volumen, texto: `${num(Math.round(x.volumen))} kg` })), 'barras', 'Volumen: kilos por semana, 8 semanas');
    }
    const puntos = semanas.map(({ lunes }) => {
      const domingo = sumarDias(lunes, 6);
      const n = gym.sesiones.filter(x => x.fecha >= lunes && x.fecha <= domingo).reduce((t, x) => t + hechas(x), 0);
      return { etiqueta: verFecha(lunes), valor: n, texto: plural(n, 'serie', 'series') };
    });
    return grafica(puntos, 'barras', 'Series por semana, 8 semanas');
  }

  function mapaCalor(hoy) {
    const dias = constancia(gym, hoy, 12);
    const activos = dias.filter(d => d.series > 0);
    const color = n => (!n ? '#2c2c2e' : n < 8 ? '#24508f' : n < 16 ? ACENTO : '#9cc0ff');
    return [
      h('p', { class: 'suave' }, `${plural(activos.length, 'día', 'días')} con entreno en las últimas 12 semanas.`),
      s('svg', { viewBox: `0 0 ${Math.ceil(dias.length / 7) * 20} 140`, class: 'calor', role: 'img', 'aria-label': activos.length ? 'Días entrenados: ' + activos.map(d => `${verFecha(d.fecha)}, ${d.series} series`).join('; ') : 'Sin entrenos en 12 semanas' },
        ...dias.map((d, i) => s('rect', { x: Math.floor(i / 7) * 20 + 1, y: (i % 7) * 20 + 1, width: 18, height: 18, rx: 4, fill: color(d.series) },
          s('title', {}, `${verFecha(d.fecha)}: ${d.series} series`)))),
      h('div', { class: 'leyenda' }, [['Nada', 0], ['1–7 series', 1], ['8–15', 8], ['16 o más', 16]].map(([t, n]) => {
        const punto = h('i');
        punto.style.background = color(n);
        return h('span', {}, punto, t);
      })),
    ];
  }

  function seccionDinero(hoy) {
    const fin = finanzas();
    const c = costoPorEntreno(fin, gym, hoy);
    const elegida = fin.gastosFijos.some(f => f.id === gym.perfil.fijoId) ? gym.perfil.fijoId : '';
    const [etiqueta, lista] = selector('mensualidad', 'Mensualidad (de tus gastos fijos)',
      { '': 'Ninguna', ...Object.fromEntries(fin.gastosFijos.map(f => [f.id, `${f.nombre} · ${soles(f.monto)}`])) }, elegida);
    lista.dataset.foco = 'mensualidad';
    lista.addEventListener('change', () => cambiar(e => { e.perfil.fijoId = lista.value || null; }));
    return h('section', { class: 'tarjeta' },
      h('h2', {}, 'Tu gimnasio y tu dinero'),
      c ? [h('p', { class: 'cifra-grande' }, soles(c.costo)), h('p', { class: 'suave' }, `por entreno: ${soles(c.gasto)} en 30 días entre ${plural(c.entrenos, 'entreno', 'entrenos')}.`)]
        : h('p', { class: 'suave' }, 'Para ver cuánto te cuesta cada entreno: anota gastos en «Gimnasio» o elige tu mensualidad, y registra entrenos.'),
      etiqueta, lista,
      boton('Anotar gasto', anotarGasto, { class: 'ancho' }));
  }

  function vistaPerfil() {
    const hoy = fechaHoy();
    const sesiones = [...gym.sesiones].sort((a, b) => b.inicio - a.inicio);
    const fechaPeso = h('input', { id: 'c-fecha-peso', name: 'fecha', type: 'date', value: hoy, max: hoy });
    return [
      cabecera('Perfil', chipRacha()),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Tus datos'), formPerfil('Guardar datos', true)),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Historial'),
        sesiones.length
          ? [h('ul', { class: 'lista' }, sesiones.slice(0, 5).map(filaSesion)),
            sesiones.length > 5 && boton(`Ver todos (${sesiones.length})`, () => abrirHoja('Historial', h('ul', { class: 'lista' }, sesiones.map(filaSesion))), { class: 'enlace' })]
          : h('p', { class: 'suave' }, 'Tus entrenos terminados aparecerán aquí.')),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Por semana'), graficaSemanal(hoy)),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Constancia'), mapaCalor(hoy)),
      h('section', { class: 'tarjeta' }, h('h2', {}, 'Peso corporal'),
        grafica(gym.pesos.slice(-20).map(x => ({ etiqueta: verFecha(x.fecha), valor: x.kg, texto: `${num(x.kg)} kg` })), 'linea', 'Peso en kg'),
        formulario([
          campo('kg', 'Registrar peso (kg)', { inputmode: 'decimal' }),
          h('label', { for: 'c-fecha-peso' }, 'Fecha'), fechaPeso,
        ], 'Registrar', v => {
          const kg = leerPeso(v.kg);
          if (kg === null) return 'Escribe tu peso en kg, entre 20 y 400.';
          if (cambiar(e => ponerPeso(e, v.fecha || hoy, kg))) toast('Peso guardado');
        })),
      seccionDinero(hoy),
    ];
  }

  // ---------- datos dañados ----------
  function borrar() {
    localStorage.removeItem(CLAVE);
    try { localStorage.removeItem(LUEGO); } catch { /* no importa */ }
    borrarMemoria();
    gym = vacioGym();
    danado = null;
    enEntreno = false;
    resultado = null;
    pantalla = 'entrenar';
  }

  function vistaDanado() {
    return [
      h('h1', {}, 'No pude leer tus entrenos'),
      h('p', {}, 'No los he tocado. Tus finanzas siguen funcionando. Descarga lo que hay antes de empezar de cero.'),
      boton('Descargar datos dañados', () => descargar('mi-gimnasio-danado.json', danado), { class: 'principal ancho' }),
      h('div', { class: 'botones' },
        boton('Volver a finanzas', () => mostrar('finanzas')),
        boton('Empezar de cero', () => {
          if (!confirm('¿Borrar los datos del gimnasio y empezar de cero? No se puede deshacer.')) return;
          borrar();
          redibujar();
        }, { class: 'peligro' })),
    ];
  }

  function vista() {
    if (danado !== null) return vistaDanado();
    if (enEntreno && gym.activa) return vistaEntreno();
    if (resultado) return vistaResultado();
    return { entrenar: vistaEntrenar, rangos: vistaRangos, biblioteca: vistaBiblioteca, perfil: vistaPerfil }[pantalla]();
  }

  function tarjetaInicio() {
    let linea = 'Registra tus entrenos y mira tus rangos.';
    if (danado !== null) linea = 'No pude leer tus entrenos.';
    else if (gym.activa) linea = gym.activa.nombre;
    else {
      const hoy = fechaHoy();
      const cal = calendario(gym, hoy);
      const sig = cal?.siguiente;
      if (sig) linea = `${sig.fecha === hoy ? 'Hoy toca' : `Siguiente (${verFecha(sig.fecha)})`}: ${cal.programa.rutinas[sig.rutina].nombre}`;
      if (gym.sesiones.length) linea += ` · racha de ${plural(racha(gym, hoy), 'semana', 'semanas')}`;
    }
    return h('section', { class: 'tarjeta' }, h('h2', {}, 'Gimnasio'), h('p', {}, linea),
      gym.activa ? boton('Entreno en curso · Volver', abrirEntreno) : boton('Abrir', entrar));
  }

  return {
    vista,
    marco,
    tarjetaInicio,
    cargar,
    borrar,
    entrar,
    abrirEntreno,
    hayActivo: () => Boolean(gym.activa),
    tieneDatos: () => gym.sesiones.length > 0 || gym.rutinas.length > 0 || gym.pesos.length > 0 || Boolean(gym.activa),
    danado: () => danado !== null,
    paraCopia: () => (danado === null ? gym : null),
    restaurar(limpio) {
      try { localStorage.setItem(CLAVE, JSON.stringify(limpio)); } catch { return false; }
      gym = limpio;
      danado = null;
      enEntreno = false;
      resultado = null;
      borrarMemoria();
      return true;
    },
  };
}
