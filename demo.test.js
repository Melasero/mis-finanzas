import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EJERCICIOS } from './ejercicios.js';
import { tieneDemo, posiciones, dibujo, fase, techo, HUESOS, ANCHO, ALTO, SUELO } from './demo.js';

const PASOS = Array.from({ length: 41 }, (_, i) => i / 40);

test('todos los ejercicios tienen demostración', () => {
  assert.deepEqual(EJERCICIOS.filter(e => !tieneDemo(e.id)).map(e => e.id), []);
  assert.equal(tieneDemo('no-existe'), false);
  assert.equal(tieneDemo('constructor'), false);
});

test('articulaciones válidas, huesos constantes, sobre el suelo y dentro del cuadro', () => {
  const fallos = [];
  const largo = (j, [a, b]) => Math.hypot(j[a][0] - j[b][0], j[a][1] - j[b][1]);
  for (const { id } of EJERCICIOS) {
    const base = posiciones(id, 0);
    const piezas = dibujo(id, 0).length;
    for (const t of PASOS) {
      const j = posiciones(id, t);
      for (const [k, [x, y]] of Object.entries(j)) {
        const r = k === 'cabeza' ? 9 : 0;
        if (!(x - r >= 0 && x + r <= ANCHO && y - r >= 0 && y + r <= SUELO + 0.01)) fallos.push(`${id} ${k} fuera t=${t}: ${x.toFixed(1)},${y.toFixed(1)}`);
      }
      for (const h of HUESOS) if (!(Math.abs(largo(j, h) - largo(base, h)) <= largo(base, h) * 0.01)) fallos.push(`${id} hueso ${h} t=${t}`);
      const d = dibujo(id, t);
      if (d.length !== piezas) fallos.push(`${id} cambia el número de piezas`);
      for (const [tag, a] of d) {
        const xs = tag === 'line' ? [a.x1, a.x2] : tag === 'circle' ? [a.cx - a.r, a.cx + a.r] : tag === 'rect' ? [a.x, a.x + a.width] : [];
        const ys = tag === 'line' ? [a.y1, a.y2] : tag === 'circle' ? [a.cy - a.r, a.cy + a.r] : tag === 'rect' ? [a.y, a.y + a.height] : [];
        if (tag === 'path') { assert.ok(!a.d.includes('NaN')); continue; }
        if (!(xs.every(v => v >= 0 && v <= ANCHO) && ys.every(v => v >= 0 && v <= ALTO))) fallos.push(`${id} ${tag}.${a.class} fuera t=${t}: ${xs.map(Math.round)} / ${ys.map(Math.round)}`);
      }
    }
  }
  assert.deepEqual([...new Map(fallos.map(f => [f.split(' t=')[0], f])).values()], []);
});

test('la fase va de 0 a 1 y vuelve', () => {
  assert.equal(fase(0, 'sentadilla'), 0);
  assert.equal(fase(1600, 'sentadilla'), 1);
  assert.equal(fase(3299, 'sentadilla'), 0);
  assert.equal(fase(1000, 'curl-barra'), 1);
});

test('el recorte de arriba no corta el cuerpo', () => {
  for (const { id } of EJERCICIOS) for (const t of PASOS) assert.ok(posiciones(id, t).cabeza[1] - 9 >= techo(id), id);
  assert.ok(techo('plancha') > techo('sentadilla'));
  assert.equal(techo('no-existe'), 0);
});
