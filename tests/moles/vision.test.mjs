/* Checks the Mole Check image engine on made-up skin, so no photos are needed.
 *   node --test tests/moles/vision.test.mjs
 * These catch breakage. How well it does on real skin is on the page's Guide. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../../public/admin/moles/vision.js';

const rng = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const layout = (seed, n = 70) => { const r = rng(seed); return Array.from({ length: n }, () => ({ x: 120 + r() * 960, y: 100 + r() * 700, d: 7 + r() * 8, c: 0.14 + r() * 0.25 })); };
/* Skin-coloured noise with soft-edged moles, seen through scale k, turn t, shift, and brighter or dimmer light. */
function skin(moles, { k = 1, t = 0, dx = 0, dy = 0, light = 1, seed = 9, w = 1200, h = 900 } = {}) {
  const r = rng(seed), od = new Float32Array(w * h), c = Math.cos(t) * k, s = Math.sin(t) * k;
  for (const m of moles) {
    const X = c * (m.x - 600) - s * (m.y - 450) + 600 + dx, Y = s * (m.x - 600) + c * (m.y - 450) + 450 + dy, R = (m.d * k) / 2;
    for (let y = Math.max(0, Y - R - 4 | 0); y < Math.min(h, Y + R + 4); y++) for (let x = Math.max(0, X - R - 4 | 0); x < Math.min(w, X + R + 4); x++) od[y * w + x] += m.c / (1 + Math.exp((Math.hypot(x - X, y - Y) - R) * 2.2));
  }
  const data = new Uint8ClampedArray(w * h * 4), lin = [0.6, 0.36, 0.25];
  for (let i = 0; i < w * h; i++) {
    const g = light * (0.94 + 0.12 * ((i % w) / w)) * (1 + (r() - 0.5) * 0.03);
    for (let j = 0; j < 3; j++) { const l = lin[j] * g * 10 ** (-od[i] * [1, 1.35, 1.6][j]); data[i * 4 + j] = 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055); }
    data[i * 4 + 3] = 255;
  }
  return { w, h, data };
}
const at = (rows, m) => rows.filter((r) => { const p = r.a || r.b; return p && Math.hypot(p.x - m.x, p.y - m.y) < 9; });

test('the same skin, moved, turned and relit, lines up with nothing flagged', () => {
  const m = layout(1), r = V.comparePhotos(skin(m), skin(m, { k: 1.12, t: 0.06, dx: 20, dy: -14, light: 0.8, seed: 5 }));
  assert.equal(r.align.ok, true); assert.deepEqual(r.rows.filter((x) => x.top).map((x) => x.kind), []);
  assert.ok(r.rows.filter((x) => x.kind === 'same').length >= 55);
});
test('a new mole and one that doubles in width are both flagged', () => {
  const m = layout(2), grown = m.map((x, i) => (i === 12 ? { ...x, d: x.d * 2 } : x)), extra = { x: 610, y: 433, d: 11, c: 0.32 };
  const clear = m.filter((x) => Math.hypot(x.x - extra.x, x.y - extra.y) > 25), r = V.comparePhotos(skin(clear), skin([...grown.filter((_, i) => clear.includes(m[i])), extra], { k: 0.95, dx: 12, seed: 6 }));
  assert.equal(r.align.ok, true);
  const top = r.rows.filter((x) => x.top); assert.ok(top.some((x) => x.kind === 'new'), 'new'); assert.ok(at(top, m[12]).some((x) => x.kind === 'bigger'), 'bigger');
});
test('two different people are refused, not forced to match', () => {
  for (const s of [3, 4, 5]) assert.equal(V.comparePhotos(skin(layout(s)), skin(layout(s + 40), { seed: 3 })).align.ok, false);
});
test('a close-up is measured to within 8%, and growth is measured against the scale', () => {
  const one = (d, k) => V.measureLesion(skin([{ x: 600, y: 450, d, c: 0.4 }], { k }), {});
  const a = one(240, 1), b = one(300, 1.2); assert.ok(a.ok && b.ok); assert.ok(Math.abs(a.d / 240 - 1) < 0.08, String(a.d)); assert.ok(a.asymmetry < 0.08);
  const c = V.compareLesions(a, b, 10, 12); assert.ok(Math.abs(c.size - 1.25) < 0.06, String(c.size));
});
test('blur is noticed', () => {
  const img = skin(layout(6)), soft = { w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) };
  for (let j = 0; j < 3; j++) { const f = V.blur(Float32Array.from({ length: img.w * img.h }, (_, i) => img.data[i * 4 + j]), img.w, img.h, 4); f.forEach((v, i) => { soft.data[i * 4 + j] = v; }); }
  assert.ok(V.photoCheck(soft).focus < V.photoCheck(img).focus * 0.6);
});
