// Mapa muscular dibujado a mano. Solo se define la mitad derecha del dibujo; la izquierda es su espejo.
// Los colores van por atributo (la CSP no permite style). Lienzo: eje del cuerpo en x = 0, 420 de alto.
const SVG = 'http://www.w3.org/2000/svg';
const RELLENO = '#150f1e', LINEA = '#f6f2fb';

// Silueta: cabeza, cuerpo, mano y pie.
const SILUETA = [
  'M-.6 4C11 4 18 13 18 27L17.5 33C21 31 21.5 39 17 43C15 52 8 59-.6 59Z',
  'M-.6 48H11C11 58 12 64 16 68C23 74 34 76 43 80C54 83 60.5 93 60.5 107C61 118 61 124 62 134' +
  'C64 148 63 158 66 170C71 179 75 188 75 201C75 212 74 219 74 228L65 229C62 215 55 201 53 189' +
  'C50 179 48 172 48 165C46 151 42 139 40 123L38.5 117C36 131 30 148 28 166C28 180 35 192 37 208' +
  'C40 224 40 242 37 262C35 280 29 292 28 305C28 312 31 317 32 325C34 342 30 354 24 374' +
  'C21 384 20 390 20 399H10C10 390 9 382 8 373C6 357 4 342 6 330C8 320 9 312 8 304' +
  'C7 290 3 260 1.5 232L-.6 224Z',
];
const MANO = 'M65 228.5L74 227.5C78 235 82 241 82.5 249C82 252 80 252 79 250L75.5 242C77 252 77 261 74 266' +
  'C71 269 67 265 66 254C64 245 63 237 65 228.5Z';
const PIE = {
  frente: 'M10 397H20C21 404 28 409 30 415C30 420 23 420 16 420C9 420 8 417 9 412Z',
  espalda: 'M10 397H20C20 404 24 410 24 415C24 420 19 420 15 420C9 420 8 415 9 408Z',
};

const ANTEBRAZO = 'M50 170C54 173 60 170 65.5 172C71 180 74 190 74 202C74 212 73 219 73 226L66 227' +
  'C63 214 57 202 54 190C51 182 50 176 50 170Z';

const MUSCULOS = {
  frente: {
    trapecio: 'M12 58C13 66 19 71 31 75L41 80C31 79 21 79 14 76C12 71 11.5 64 12 58Z',
    pecho: 'M1.2 84C10 80 25 80 37 83.500C40.500 90 41.500 101 39.500 111C34.500 122 23 126 13 124C5 123 1.2 119 1.2 113Z',
    hombroFrontal: 'M40 82C47 84 51 90 51 99C51 109 48.500 117 45.500 123C42.500 119 41 113 41 109C42.500 99 42.500 90 40 82Z',
    hombroLateral: 'M44.500 81C55 83 60.500 93 60 107C59.500 118 54 126 49 131C47.500 128 46.500 126 46.500 123' +
      'C49.500 116 52 108 51.500 98C51 91 48.500 85 44.500 81Z',
    biceps: 'M41.5 120C44 122 46 126 47.500 131C53 129 58 134 59.5 142C62 151 62 159 61 165' +
      'C58 168 53 169 50.500 166C49 152 43 140 41.500 128Z',
    antebrazo: ANTEBRAZO,
    abdominales: 'M1.2 127C5 125.500 11 126 14 128C15 133 15 137 14 140C10 141 5 141 1.2 140Z' +
      'M1.2 143C5 142 11 142.500 14.200 143.500C15 148 15 152 14.200 155.500C10 157 5 157 1.2 156Z' +
      'M1.2 159C5 158 11 158.500 14.200 159.500C15 164 14.500 168 13.800 171.500C10 173 5 173 1.2 172Z' +
      'M1.2 175C5 174.500 10 174.500 13.500 175.500C13 189 9 202 3.500 213L1.2 213Z',
    oblicuos: 'M17 128C24 128 31 124 36.500 118C35 133 29 149 27 166C27 179 31 189 34 199' +
      'C26 200 17 206 9 214C13 201 16 189 16.500 176C17.500 160 18 143 17 128Z',
    aductores: 'M3 219C10 217 16 213 22 209C17.500 220 14.500 238 13.500 254C11.500 258 9.500 263 8.500 270' +
      'C5.500 253 3.500 236 3 219Z',
    cuadriceps: 'M32.500 209C39 222 40.500 247 36.500 269C34.500 282 31 292 27.500 298C25.500 291 25.500 283 27 274' +
      'C30.500 254 32.500 232 32.500 209Z' +
      'M25 208C30 209 31.500 222 31 238C30 256 27.500 270 24.500 281C23 287 21.500 292 19.500 296C16 287 13.500 272 14 256' +
      'C15 236 19.500 218 25 208Z' +
      'M11.500 254C13 268 15.500 281 19 297C17 302 10.500 303 8.500 296C7 283 8 267 11.500 254Z',
    gemelos: 'M8 322C13 325 15.500 336 14.500 349C14 358 12 366 9.500 373C8 364 6.500 354 6 344C5.500 335 6.500 327 8 322Z' +
      'M29 320C32.500 327 33.500 338 31 348C29.500 355 27 361 24.500 366C25.500 355 26 345 26 338C26.500 330 27.500 324 29 320Z',
  },
  espalda: {
    trapecio: 'M.8 54C6 57 9 57 11.500 56C12 68 22 74 41 80C35 85 27 90 21 94C13 108 6 126 .8 143Z',
    hombroPosterior: 'M39 83C46 82 50.500 87 51.500 95C51.500 105 47 114 41 119C39.500 108 35 99 26 92.500' +
      'C30 89 34 85.500 39 83Z',
    hombroLateral: 'M45 81C55 84 60.500 93 60 108C59.500 118 55 126 49.500 131C48 126 47 122 45.500 119.500' +
      'C50 113 53.500 105 53 96C52.500 89 49.500 84 45 81Z',
    triceps: 'M42 122C45.500 122 47 128 49 133C54.500 128 59 131 60.500 138C63 148 64 159 63.500 168' +
      'L57.500 165.500C55.500 170 52 170 50 166C49 151 43 138 42 122Z',
    antebrazo: ANTEBRAZO,
    dorsales: 'M39 121C37 136 31 149 27.500 164C20 169 12 176 6.500 184C4.500 172 3 158 2.500 147' +
      'C6 133 10 121 15 112C22 122 30 125 39 121Z',
    lumbar: 'M1 149C2.500 164 4 177 6.500 188C12 180 19 172 27 167.500C28 177 30 186 33 193' +
      'C22 192 10 197 1 206Z',
    gluteos: 'M1 209C8 199 22 194 34 196C39 208 40.500 222 36 234C28 244 13 245 5 238C2 234 1 228 1 221Z',
    aductores: 'M3 240L9.500 244C8 256 8.500 270 9.500 283C6 270 3.500 255 3 240Z',
    isquios: 'M36.500 238C38.500 254 36 276 29 300L25 301C22.500 288 19.500 268 19.500 246C25 245.500 32 243 36.500 238Z' +
      'M17.500 246C17.500 262 20 283 23.500 301L13 302C9.500 288 8.500 266 10 243C12.500 245 15 246 17.500 246Z',
    gemelos: 'M10 318C15 313 18.500 318 19 328C19.500 340 19 352 17 362C15.500 364 13 363 11 358C7.500 348 6 334 7.500 326' +
      'C8 322 9 320 10 318Z' +
      'M26 317C30.500 321 33 329 32 338C31 347 27 354 22.500 358C21 359 20.500 357 20.500 354C21 345 20.500 336 21 328' +
      'C21.500 320 23 316 26 317Z',
  },
};

// Partes sin músculo que se ven encima de la silueta, y trazos que solo dan forma.
const NEUTRO = {
  frente: 'M9 303C13 297.500 23 297.500 27 303C27.500 312 24 320 18 322C12 320 8.500 312 9 303Z' +
    'M17 325C22 333 24 348 21.500 366L18 392H15.500C16 368 14.500 344 17 325Z',
  espalda: 'M25 96C33 99 38 106 39 118C32 122 23 118 17 108C19 102 21.500 98 25 96Z',
};
const TRAZOS = {
  frente: 'M11 50C10 62 6 73 1.500 81M3 82C14 78 28 78 40 81.500M33 122L27 128M33 131L26 137M31 140L25 146' +
    'M28 214C24 235 22 260 20.500 284M51 172C58 188 65 205 69 222',
  espalda: 'M0 60V205M11 306C16 310 22 310 27 306M18 364C16 374 15 384 14.500 394M54 138C56 146 57 154 57 162' +
    'M51 172C58 188 65 205 69 222',
};

export const LADO = {
  pecho: 'frente', hombroFrontal: 'frente', hombroLateral: 'frente', biceps: 'frente', antebrazo: 'frente',
  abdominales: 'frente', oblicuos: 'frente', cuadriceps: 'frente', aductores: 'frente',
  trapecio: 'espalda', dorsales: 'espalda', lumbar: 'espalda', hombroPosterior: 'espalda', triceps: 'espalda',
  gluteos: 'espalda', isquios: 'espalda', gemelos: 'espalda',
};

function nodo(tipo, atributos, padre) {
  const n = document.createElementNS(SVG, tipo);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  padre?.append(n);
  return n;
}

export function mapa(colores, lado, { etiqueta, alTocar } = {}) {
  const svg = nodo('svg', {
    viewBox: '-84 2 168 420',
    'stroke-linejoin': 'round', 'stroke-linecap': 'round',
    ...(etiqueta ? { role: 'img', 'aria-label': etiqueta } : { 'aria-hidden': 'true' }),
  });
  const mitades = [{}, { transform: 'scale(-1 1)' }];
  const silueta = [...SILUETA, MANO, PIE[lado]];
  // Primero el borde y luego el relleno encima: así no queda una raya en el eje del cuerpo.
  // Las clases permiten que gym.css atenúe las líneas en las figuras pequeñas.
  for (const estilo of [{ class: 'borde', fill: 'none', stroke: LINEA, 'stroke-width': 4 }, { fill: RELLENO }]) {
    for (const mitad of mitades) {
      const g = nodo('g', { ...mitad, ...estilo }, svg);
      for (const d of silueta) nodo('path', { d }, g);
    }
  }
  for (const mitad of mitades) {
    const g = nodo('g', { ...mitad, class: 'musculos', stroke: LINEA, 'stroke-width': 1.1 }, svg);
    nodo('path', { d: NEUTRO[lado], fill: RELLENO }, g);
    for (const [musculo, d] of Object.entries(MUSCULOS[lado])) {
      const p = nodo('path', { d, fill: colores[musculo] ?? RELLENO, 'data-musculo': musculo }, g);
      if (alTocar) {
        p.setAttribute('cursor', 'pointer');
        p.addEventListener('click', () => alTocar(musculo));
      }
    }
    nodo('path', { d: TRAZOS[lado], class: 'trazos', fill: 'none', 'stroke-opacity': .7, 'pointer-events': 'none' }, g);
  }
  return svg;
}
