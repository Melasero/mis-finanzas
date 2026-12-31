// Gráficos en SVG y DOM sin style="" (la CSP lo prohíbe): medidas y colores entran por el.style.
const NS = 'http://www.w3.org/2000/svg';
let serie = 0; // cada degradado necesita un id propio en el documento

function nodo(tipo, atributos = {}, ...hijos) {
  const n = document.createElementNS(NS, tipo);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  n.append(...hijos);
  return n;
}
function div(clase, ...hijos) {
  const d = document.createElement('div');
  d.className = clase;
  d.append(...hijos);
  return d;
}
const sinDatos = () => div('grafica-vacia', 'Todavía no hay datos.');

// Leer un valor con el dedo, el ratón o las flechas: un deslizador para los lectores de pantalla.
function lector(zona, puntos, titulo, indiceEn, marcar) {
  const lectura = div('grafica-lectura');
  lectura.setAttribute('aria-hidden', 'true');
  let actual = puntos.length - 1;
  const ir = (i, tocado = true) => {
    actual = Math.max(0, Math.min(puntos.length - 1, i));
    const p = puntos[actual];
    const dicho = `${p.etiqueta} · ${p.texto}`;
    lectura.textContent = dicho;
    zona.setAttribute('aria-valuenow', actual);
    zona.setAttribute('aria-valuetext', dicho);
    marcar(actual, tocado);
  };
  for (const [k, v] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': titulo, 'aria-valuemin': 0, 'aria-valuemax': puntos.length - 1 })) zona.setAttribute(k, v);
  const tocar = ev => {
    const r = zona.getBoundingClientRect();
    if (r.width) ir(indiceEn((ev.clientX - r.left) / r.width));
  };
  zona.addEventListener('pointerdown', tocar);
  zona.addEventListener('pointermove', tocar);
  zona.addEventListener('focus', () => ir(actual));
  zona.addEventListener('keydown', ev => {
    const paso = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -Infinity, End: Infinity }[ev.key];
    if (paso === undefined) return;
    ev.preventDefault();
    ir(actual + paso);
  });
  ir(actual, false);
  return lectura;
}

export function curva({ puntos, titulo, color = 'var(--azul)', alto = 150, desdeCero = false }) {
  const lista = (puntos ?? []).filter(p => Number.isFinite(p.valor));
  if (lista.length < 2) return sinDatos();
  const valores = lista.map(p => p.valor).concat(desdeCero ? [0] : []);
  const min = Math.min(...valores), rango = Math.max(...valores) - min;
  const x = i => (i / (lista.length - 1)) * 100;
  // margen arriba y abajo para que ni la línea ni el punto toquen el borde
  const y = v => (rango ? 92 - ((v - min) / rango) * 84 : 50);
  const linea = lista.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(p.valor).toFixed(2)}`).join('');
  const id = `degradado-${++serie}-${Math.random().toString(36).slice(2, 7)}`;
  // un trazo de largo cero con punta redonda es un círculo que no se deforma al estirar el SVG
  const punto = clase => nodo('path', { class: clase, d: '' });
  const fin = punto('curva-punto'), marca = punto('curva-punto');
  fin.setAttribute('d', `M100 ${y(lista.at(-1).valor)}h0`);
  const guia = nodo('line', { class: 'curva-guia', y1: 0, y2: 100, x1: 0, x2: 0 });
  const zona = div('curva-zona', nodo('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    nodo('defs', {}, nodo('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 },
      nodo('stop', { offset: 0, 'stop-opacity': '.32' }), nodo('stop', { offset: 1, 'stop-opacity': '0' }))),
    nodo('path', { d: `${linea}L100 100L0 100Z`, fill: `url(#${id})` }),
    nodo('path', { class: 'curva-linea', d: linea }),
    guia, fin, marca));
  zona.style.height = `${alto}px`;
  const lectura = lector(zona, lista, titulo, parte => Math.round(parte * (lista.length - 1)), (i, tocado) => {
    if (!tocado) return;
    guia.setAttribute('x1', x(i));
    guia.setAttribute('x2', x(i));
    marca.setAttribute('d', `M${x(i)} ${y(lista[i].valor)}h0`);
    zona.classList.add('tocada');
  });
  const ejes = div('grafica-ejes', div('', lista[0].etiqueta), div('', lista.at(-1).etiqueta));
  ejes.setAttribute('aria-hidden', 'true');
  const caja = div('curva', lectura, zona, ejes);
  caja.style.setProperty('--color', color);
  return caja;
}

export function anillo({ parte, color = 'var(--azul)', tam = 120, grosor = 10, titulo, arco = false, marca = null }, ...centro) {
  const acotar = v => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  const c = tam / 2, r = c - grosor / 2 - 2; // los 2 px dejan sitio a la rayita de referencia
  const desde = arco ? 150 : -90, giro = arco ? 240 : 360;
  const vuelta = (clase, fraccion) => nodo('circle', {
    class: clase, cx: c, cy: c, r, fill: 'none', 'stroke-width': grosor, pathLength: 360,
    'stroke-dasharray': `${fraccion * giro} 360`, transform: `rotate(${desde} ${c} ${c})`,
  });
  const svg = nodo('svg', { viewBox: `0 0 ${tam} ${tam}`, 'aria-hidden': 'true', focusable: 'false' }, vuelta('anillo-fondo', 1));
  if (acotar(parte) > 0) svg.append(vuelta('anillo-parte', acotar(parte)));
  if (marca !== null) {
    svg.append(nodo('line', {
      class: 'anillo-marca', x1: c + r - grosor / 2 - 2, x2: c + r + grosor / 2 + 2, y1: c, y2: c,
      transform: `rotate(${desde + acotar(marca) * giro} ${c} ${c})`,
    }));
  }
  const caja = div('anillo', svg, div('anillo-centro', ...centro.flat().filter(x => x !== null && x !== undefined && x !== false)));
  caja.setAttribute('role', 'img');
  caja.setAttribute('aria-label', titulo);
  caja.style.setProperty('--color', color);
  caja.style.setProperty('--tam', `${tam}px`);
  return caja;
}

export function barras({ puntos, titulo, limite = null, textoLimite = '', alto = 130 }) {
  const lista = (puntos ?? []).filter(p => Number.isFinite(p.valor));
  if (!lista.length) return sinDatos();
  const hayLimite = Number.isFinite(limite);
  const valores = lista.map(p => p.valor).concat(0, hayLimite ? limite : []);
  const base = Math.min(...valores), rango = Math.max(...valores) - base || 1;
  const pct = v => `${((v - base) / rango) * 100}%`;
  const columnas = lista.map(p => {
    const relleno = div('barra-relleno' + (p.valor < 0 ? ' negativa' : ''));
    relleno.style.bottom = pct(Math.min(p.valor, 0));
    relleno.style.height = `${(Math.abs(p.valor) / rango) * 100}%`;
    return div('barra' + (p.actual ? ' actual' : ''), relleno);
  });
  const zona = div('barras-zona', ...columnas);
  zona.style.height = `${alto}px`;
  if (hayLimite) {
    const linea = div('barras-limite');
    linea.style.bottom = pct(limite);
    linea.setAttribute('aria-hidden', 'true');
    zona.append(linea);
  }
  const lectura = lector(zona, lista, titulo, parte => Math.floor(parte * lista.length), (i, tocado) => {
    columnas.forEach((c, j) => c.classList.toggle('elegida', tocado && j === i));
  });
  // con muchas barras solo algunas llevan etiqueta, contando desde la última
  const salto = lista.length > 10 ? Math.ceil(lista.length / 5) : 1;
  const ejes = div('barras-ejes' + (salto > 1 ? ' salteadas' : ''),
    ...lista.map((p, i) => div('', (lista.length - 1 - i) % salto ? '' : div('', p.etiqueta))));
  ejes.setAttribute('aria-hidden', 'true');
  const cabeza = div('barras-cabeza', lectura, ...(hayLimite && textoLimite ? [div('barras-nota', textoLimite)] : []));
  return div('barras', cabeza, zona, ejes);
}
