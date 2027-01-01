import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const hojas = readdirSync(new URL('.', import.meta.url)).filter(f => f.endsWith('.css'))
  .map(f => [f, readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]);
const ESCALA = [12, 14, 16, 20, 28, 40, 56];

// Excepción: .55em son los céntimos, relativos a una cifra que ya está en la escala.
test('la letra usa solo la escala 12/14/16/20/28/40/56', () => {
  const fuera = [];
  for (const [f, css] of hojas) for (const [decl] of css.matchAll(/(?<![-\w])font(-size)?:[^;}]*/g)) {
    if (decl.endsWith(': .55em')) continue;
    // dentro de font: lo que va tras "/" es alto de línea
    const valor = decl.slice(decl.indexOf(':') + 1).replace(/\/\s*[\d.]+(?=\s+[A-Za-z])/, '').replace(/calc\([^()]*(\([^()]*\))?[^()]*\)/g, '');
    for (const [, n, u] of valor.matchAll(/([\d.]+)(rem|em|px|pt|%)/g))
      if (!ESCALA.includes(u === 'rem' ? n * 16 : u === 'px' ? +n : 0)) fuera.push(`${f}: ${decl}`);
  }
  assert.deepEqual(fuera, []);
});

test('padding, margin y gap van de 4 en 4 px', () => {
  const fuera = [];
  for (const [f, css] of hojas) for (const [decl] of css.matchAll(/(?<![-\w])(padding|margin|gap|row-gap|column-gap)(-[a-z-]+)?:[^;}]*/g))
    for (const [, n, u] of decl.matchAll(/([\d.]+)(px|rem|em)\b/g))
      if (u !== 'px' || n % 4) fuera.push(`${f}: ${decl}`);
  assert.deepEqual(fuera, []);
});
