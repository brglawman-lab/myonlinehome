/* Mole Check — the image engine. Pure functions, no DOM, no network: the same
 * file runs in the page's worker and in Node (see tests/moles/).
 *
 * An image is {w, h, data} with data in RGBA order, as from getImageData().
 *
 * 1. findSpots()     finds darker-than-surroundings spots on skin in one photo.
 * 2. alignPhotos()   works out how one photo lies over another, using the
 *                    spots themselves as landmarks (moles are the best fixed
 *                    points skin has).
 * 3. comparePhotos() decides, spot by spot: seen before, new, changed, gone.
 * 4. measureLesion() outlines one mole in a close-up and measures it.
 *    compareLesions() compares two of those.
 *
 * Working in optical density: light coming off skin is roughly illumination x
 * the fraction the pigment lets through, so -log10(pixel) turns lighting into
 * something that is added on. Subtracting the density of the surrounding skin
 * then removes lighting and overall skin tone, and leaves the pigment. Red
 * light is absorbed mostly by melanin; green by melanin and blood, so the pair
 * also separates brown from pink.
 *
 * Nothing in here judges whether a mole is harmful. It measures and compares.
 */

export const ENGINE = '1.0';

/* ---------- small numeric helpers ---------- */
const LIN = new Float32Array(256);     // sRGB byte -> optical density
for (let i = 0; i < 256; i++) {
  const s = i / 255, l = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  LIN[i] = -Math.log10(Math.max(l, 0.002));
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function median(a) {
  if (!a.length) return 0;
  const s = Float64Array.from(a).sort(), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const mad = (a, m = median(a)) => 1.4826 * median(a.map((x) => Math.abs(x - m)));

/* Three box blurs, close to a Gaussian and the same cost at any size. */
function boxPass(src, dst, w, h, r) {      // horizontal, writes transposed
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let s = src[o] * (r + 1);
    for (let i = 1; i <= r; i++) s += src[o + Math.min(i, w - 1)];
    for (let x = 0; x < w; x++) {
      dst[x * h + y] = s * k;
      s += src[o + Math.min(x + r + 1, w - 1)] - src[o + Math.max(x - r, 0)];
    }
  }
}
export function blur(src, w, h, sigma) {
  const a = new Float32Array(src.length), b = new Float32Array(src.length);
  // Box widths whose combined variance is sigma^2.
  const n = 3, ideal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let lo = Math.floor(ideal); if (lo % 2 === 0) lo--;
  const m = Math.round((12 * sigma * sigma - n * lo * lo - 4 * n * lo - 3 * n) / (-4 * lo - 4));
  let cur = src;
  for (let i = 0; i < n; i++) {
    const r = ((i < m ? lo : lo + 2) - 1) / 2;
    boxPass(cur, a, w, h, r);
    boxPass(a, b, h, w, r);
    cur = b;
  }
  return b;
}

/* Halve a plane by averaging 2x2 blocks. */
function half(p, w, h) {
  const W = w >> 1, H = h >> 1, o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = 2 * y * w + 2 * x;
    o[y * W + x] = (p[i] + p[i + 1] + p[i + w] + p[i + w + 1]) / 4;
  }
  return { p: o, w: W, h: H };
}

/* ---------- finding skin ----------
 * Judged on a small copy. Skin of every tone sits in the same narrow band of
 * hue (blood and melanin), so this uses the ratios between channels and
 * ignores brightness. Isolated patches are dropped and small holes (moles,
 * reflections) are filled. */
export function skinMask(img) {
  const f = Math.max(1, Math.round(Math.max(img.w, img.h) / 300));
  const w = Math.floor(img.w / f), h = Math.floor(img.h / f), m = new Uint8Array(w * h), lum = new Float32Array(w * h), hue = new Float32Array(w * h), neutral = new Uint8Array(w * h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = 0; j < f; j += 2) for (let i = 0; i < f; i += 2) {
      const k = ((y * f + j) * img.w + x * f + i) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++;
    }
    r /= n; g /= n; b /= n;
    lum[y * w + x] = r + g + b;
    const sum = r + g + b, cr = r / (g + 1), cb = b / (g + 1);
    // Strong light bleaches skin towards white, so the hue test eases when bright.
    if (sum > 600 && cr > 1.05 && r > b * 1.07) m[y * w + x] = 1;
    hue[y * w + x] = cr - 1;
    if ((cr < 1.05 && cb > 0.93) || r < 250) neutral[y * w + x] = 1;   // not just skin bleached by glare
    if (sum > 45 && cr > 1.13 && cr < 3.4 && cb < 1.15 && r > b * 1.14) m[y * w + x] = 1;
  }
  const morph = (src, r, want) => {        // want=1 dilate, 0 erode
    const o = new Uint8Array(src);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (src[y * w + x] === want) continue;
      let hit = false;
      for (let j = -r; j <= r && !hit; j++) for (let i = -r; i <= r; i++) {
        const X = x + i, Y = y + j;
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        if (src[Y * w + X] === want) { hit = true; break; }
      }
      if (hit) o[y * w + x] = want;
    }
    return o;
  };
  let k = morph(morph(m, 3, 1), 3, 0);
  // Paper labels, rulers and dressings: pale and colourless, inside the skin.
  // Filling holes must not swallow them, so they are cut back out.
  const typical = median(Array.from(lum).filter((_, i) => m[i])), tint = median(Array.from(hue).filter((_, i) => m[i]));
  let label = m.map((v, i) => (neutral[i] && lum[i] > typical * 1.05 && hue[i] < tint * 0.4 ? 1 : 0));
  label = morph(morph(label, 2, 1), 1, 0);
  for (let i = 0; i < k.length; i++) if (label[i]) k[i] = 0;
  // Keep patches at least a tenth the size of the largest.
  const lab = new Int32Array(w * h), sizes = [0], st = [];
  for (let s = 0; s < k.length; s++) {
    if (!k[s] || lab[s]) continue;
    const id = sizes.length; let n = 0; lab[s] = id; st.push(s);
    while (st.length) {
      const q = st.pop(), x = q % w; n++;
      for (const t of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w])
        if (t >= 0 && t < k.length && k[t] && !lab[t]) { lab[t] = id; st.push(t); }
    }
    sizes.push(n);
  }
  const big = Math.max(...sizes);
  for (let i = 0; i < k.length; i++) k[i] = lab[i] && sizes[lab[i]] >= big * 0.1 ? 1 : 0;
  k = morph(k, 1, 0);
  let n = 0; for (const v of k) n += v;
  return { m: k, w, h, f, share: n / k.length };
}
const inMask = (mask, x, y) => {
  const X = Math.floor(x / mask.f), Y = Math.floor(y / mask.f);
  return X >= 0 && Y >= 0 && X < mask.w && Y < mask.h && mask.m[Y * mask.w + X] === 1;
};

/* ---------- the pigment map ----------
 * c: optical density above the surrounding skin (mean of red and green)
 * noise: how much c normally wobbles hereabouts — hair, pores and grain */
export function pigmentMap(img) {
  const { w, h, data } = img, N = w * h, mask = skinMask(img);
  const d = new Float32Array(N), on = new Float32Array(N);
  for (let y = 0; y < h; y++) {
    const my = Math.min(mask.h - 1, Math.floor(y / mask.f)) * mask.w;
    for (let x = 0; x < w; x++) {
      const i = y * w + x, k = i * 4;
      d[i] = (LIN[data[k]] + LIN[data[k + 1]]) / 2;
      on[i] = mask.m[my + Math.min(mask.w - 1, Math.floor(x / mask.f))];
    }
  }
  // Surrounding skin: a blur over skin pixels only, done twice so that the
  // second pass can leave out the moles found by the first. Runs at 1/4 size.
  const a = half(d, w, h), b = half(a.p, a.w, a.h), oa = half(on, w, h), ob = half(oa.p, oa.w, oa.h);
  const W = b.w, H = b.h, sg = Math.max(4, Math.max(w, h) / 75 / 4);
  const wt = new Float32Array(W * H); let bg = null;
  for (let pass = 0; pass < 3; pass++) {
    const num = new Float32Array(W * H);
    for (let i = 0; i < num.length; i++) {
      let v = ob.p[i] > 0.99 ? 1 : 0;
      if (v && bg) { const e = b.p[i] - bg[i]; v = e > 0.035 || e < -0.05 ? 0.02 : 1; }
      wt[i] = v; num[i] = v * b.p[i];
    }
    const nb = blur(num, W, H, sg), wb = blur(wt, W, H, sg);
    bg = new Float32Array(W * H);
    for (let i = 0; i < bg.length; i++) bg[i] = wb[i] > 1e-3 ? nb[i] / wb[i] : b.p[i];
  }
  const up = (p, x, y) => {                  // bilinear from the 1/4-size plane
    const X = clamp((x - 1.5) / 4, 0, W - 1.001), Y = clamp((y - 1.5) / 4, 0, H - 1.001);
    const i = Y | 0, j = X | 0, fy = Y - i, fx = X - j, o = i * W + j;
    return (p[o] * (1 - fx) + p[o + 1] * fx) * (1 - fy) + (p[o + W] * (1 - fx) + p[o + W + 1] * fx) * fy;
  };
  const c = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; c[i] = on[i] ? d[i] - up(bg, x, y) : 0;
  }
  const c2 = new Float32Array(W * H);
  const ch = half(half(c, w, h).p, w >> 1, h >> 1).p;
  for (let i = 0; i < c2.length; i++) c2[i] = Math.min(Math.abs(ch[i]), 0.08);
  const nb = blur(c2, W, H, sg * 1.5), ow = blur(ob.p, W, H, sg * 1.5);
  for (let i = 0; i < nb.length; i++) nb[i] = nb[i] / Math.max(ow[i], 0.2);
  return { w, h, c, mask, noiseAt: (x, y) => up(nb, x, y) };
}

/* ---------- finding spots ---------- */
const SIGMAS = [1.4, 2, 2.8, 4, 5.6, 8, 11.3, 16, 22.6];

export function findSpots(img, opt = {}) {
  const map = pigmentMap(img), { w, h, c, mask } = map;
  const minContrast = opt.minContrast ?? 0.045, snr = opt.snr ?? 2.2;
  // Difference-of-Gaussians stack; big scales run on halved copies.
  const cands = [];
  let lev = { p: c, w, h }, f = 1, prev = null;
  const stack = [];
  for (const s of SIGMAS) {
    while (s / f >= 4) { lev = half(lev.p, lev.w, lev.h); f *= 2; prev = null; }
    const sf = s / f;
    const g1 = blur(lev.p, lev.w, lev.h, sf), g2 = blur(lev.p, lev.w, lev.h, sf * 1.6);
    const r = new Float32Array(g1.length);
    for (let i = 0; i < r.length; i++) r[i] = g1[i] - g2[i];
    stack.push({ s, f, w: lev.w, h: lev.h, r });
  }
  const at = (L, x, y) => {
    const X = Math.round(x / L.f - (L.f > 1 ? 0.25 : 0)), Y = Math.round(y / L.f - (L.f > 1 ? 0.25 : 0));
    let m = -1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= L.w || b >= L.h) continue;
      m = Math.max(m, L.r[b * L.w + a]);
    }
    return m;
  };
  stack.forEach((L, li) => {
    const { r } = L, W = L.w;
    for (let y = 1; y < L.h - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, v = r[i];
      if (v < minContrast * 0.22) continue;
      if (v < r[i - 1] || v <= r[i + 1] || v < r[i - W] || v <= r[i + W] || v < r[i - W - 1] || v <= r[i + W + 1] || v < r[i - W + 1] || v <= r[i + W - 1]) continue;
      const X = (x + 0.5) * L.f - 0.5, Y = (y + 0.5) * L.f - 0.5;
      if (!inMask(mask, X, Y)) continue;
      if (li > 0 && at(stack[li - 1], X, Y) > v) continue;
      if (li < stack.length - 1 && at(stack[li + 1], X, Y) > v) continue;
      cands.push({ x: X, y: Y, s: L.s, v });
    }
  });
  cands.sort((a, b) => b.v - a.v);

  const smooth = blur(c, w, h, 0.9), taken = new Uint8Array(w * h), spots = [];
  for (const q of cands.slice(0, 4000)) {
    const cx = Math.round(q.x), cy = Math.round(q.y);
    if (cx < 2 || cy < 2 || cx > w - 3 || cy > h - 3 || taken[cy * w + cx]) continue;
    const s = growSpot(img, smooth, map, q);
    if (!s) continue;
    const noise = map.noiseAt(q.x, q.y);
    if (s.contrast < minContrast || s.contrast < snr * noise) continue;
    if (s.fill < 0.68 || s.area < 7) continue;
    if (s.elong > (s.minor >= 4.5 && s.fill > 0.8 ? 4.6 : 2.6)) continue;   // long and thin: hair or a scratch
    if (s.ring > 0.45) continue;           // surroundings nearly as dark: a fold, shadow or patch of hair
    // How much of the area around is skin? Edges of the body throw shadows.
    let on = 0, n = 0; const R = s.major / 2 + Math.max(s.d * 0.8, 9);
    for (let a = 0; a < 16; a++) {
      const X = s.x + R * Math.cos(a * Math.PI / 8), Y = s.y + R * Math.sin(a * Math.PI / 8);
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      n++; if (inMask(mask, X, Y)) on++;
    }
    if (n < 8 || on / n < 0.8 || onLabel(c, w, h, s)) continue;
    for (const p of s.px) taken[p] = 1;
    delete s.px;
    s.score = Math.min(1, (s.contrast / Math.max(noise, 0.008)) / 12) * Math.min(1, s.contrast / 0.12);
    spots.push(s);
  }
  // One mole, one entry: drop a spot whose centre lies inside a bigger one.
  spots.sort((a, b) => b.area - a.area);
  const own = new Uint8Array(spots.length);
  for (let i = 0; i < spots.length; i++) for (let j = 0; j < i; j++) {
    if (!own[j] && Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y) < spots[j].major * 0.55 + spots[i].d * 0.25) { own[i] = 1; break; }
  }
  spots.splice(0, spots.length, ...spots.filter((_, i) => !own[i]));
  spots.sort((a, b) => b.contrast * b.d - a.contrast * a.d);
  return { spots: spots.slice(0, opt.max ?? 400), map, skin: mask.share, focus: focusScore(img, mask) };
}

/* Flood outwards from a candidate to the level half-way between it and the
 * skin around it, and measure what that encloses. */
function growSpot(img, p, map, q) {
  // A start point can be a dark fleck inside a bigger mole. If the outline
  // reaches the search limit, look again at a larger size.
  for (let s = q.s, t = 0; s < 45 && t < 4; s *= 1.8, t++) {
    const r = growOnce(img, p, map, { x: q.x, y: q.y, s });
    if (r !== 'edge') return r;
  }
  return null;
}

function growOnce(img, p, map, q) {
  const { w, h, mask } = map;
  let cx = Math.round(q.x), cy = Math.round(q.y), peak = -1;
  const sr = Math.max(1, Math.round(q.s * 0.8));
  const x0 = cx, y0 = cy;
  for (let j = -sr; j <= sr; j++) for (let i = -sr; i <= sr; i++) {
    const X = x0 + i, Y = y0 + j; if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue;
    const v = p[Y * w + X]; if (v > peak) { peak = v; cx = X; cy = Y; }
  }
  if (peak <= 0.02) return null;
  // The level inside the spot: mean of the core, steadier than the peak alone.
  let core = 0, cn = 0; const cr = Math.max(1, Math.round(q.s * 0.7));
  for (let j = -cr; j <= cr; j++) for (let i = -cr; i <= cr; i++) {
    const X = cx + i, Y = cy + j; if (i * i + j * j > cr * cr + 0.5 || X < 0 || Y < 0 || X >= w || Y >= h) continue;
    core += p[Y * w + X]; cn++;
  }
  core /= cn;
  const base = ringLevel(p, w, h, cx, cy, q.s * 3.2 + 2, q.s * 4.6 + 4);
  const amp = core - base; if (amp <= 0.02) return null;
  const thr = base + amp * 0.5, lim = Math.ceil(q.s * 3.6 + 3), L = 2 * lim + 1;
  const seen = new Uint8Array(L * L), st = [cx, cy], px = []; seen[lim * L + lim] = 1;
  let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, edge = 0;
  while (st.length) {
    const y = st.pop(), x = st.pop(); px.push(y * w + x);
    sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
    for (let t = 0; t < 4; t++) {
      const X = x + (t === 0) - (t === 1), Y = y + (t === 2) - (t === 3), a = X - cx + lim, b = Y - cy + lim;
      if (a < 0 || b < 0 || a >= L || b >= L) { if (++edge > 2) return 'edge'; continue; }   // ran away: not closed
      if (X < 0 || Y < 0 || X >= w || Y >= h || seen[b * L + a]) continue;
      seen[b * L + a] = 1;
      if (p[Y * w + X] >= thr) st.push(X, Y);
    }
  }
  const n = px.length;
  if (n < 4) return null;
  const mx = sx / n, my = sy / n, vx = sxx / n - mx * mx + 1 / 12, vy = syy / n - my * my + 1 / 12, vxy = sxy / n - mx * my;
  const tr = vx + vy, det = Math.max(vx * vy - vxy * vxy, 1e-6), q2 = Math.sqrt(Math.max(tr * tr / 4 - det, 0));
  const l1 = tr / 2 + q2, l2 = Math.max(tr / 2 - q2, 1e-3);
  // Colour against the skin just outside.
  const dr = [0, 0, 0], k = img.data;
  for (const i of px) for (let ch = 0; ch < 3; ch++) dr[ch] += LIN[k[i * 4 + ch]];
  const R = Math.sqrt(l1) * 2, ring = [[], [], []]; let rn = 0, rp = 0;
  for (let a = 0; a < 48; a++) for (const m of [1.7, 2.1]) {
    const X = Math.round(mx + (R * m + 2) * Math.cos(a * Math.PI / 24)), Y = Math.round(my + (R * m + 2) * Math.sin(a * Math.PI / 24));
    if (X < 0 || Y < 0 || X >= w || Y >= h || !inMask(mask, X, Y)) continue;
    const i = (Y * w + X) * 4; for (let ch = 0; ch < 3; ch++) ring[ch].push(LIN[k[i + ch]]);
    if (p[Y * w + X] > base + amp * 0.4) rp++;
    rn++;
  }
  if (rn < 24) return null;
  const col = dr.map((v, ch) => v / n - median(ring[ch]));
  return {
    x: mx, y: my, area: n, d: 2 * Math.sqrt(n / Math.PI), major: 4 * Math.sqrt(l1), minor: 4 * Math.sqrt(l2),
    elong: Math.sqrt(l1 / l2), fill: n / (4 * Math.PI * Math.sqrt(det)), contrast: (col[0] + col[1]) / 2, col,
    // Share of the extra density that is in red light: about 0.4 upwards is
    // brown (melanin); well below that is pink or red (blood).
    brown: col[1] > 0.01 ? clamp(col[0] / col[1], 0, 2) : 1, ring: rp / rn, px,
  };
}

/* Height of a spot above the skin, and its width at 35%, 50% and 65% of that
 * height: the joined-up area around its darkest point, within `reach`. */
function profile(p, w, h, x, y, d, reach) {
  const R = Math.ceil(reach * 0.95 + 2), L = 2 * R + 1, base = ringLevel(p, w, h, x, y, reach * 0.95 + 3, reach * 1.4 + 5);
  const X0 = Math.round(x) - R, Y0 = Math.round(y) - R, v = [], rr = (d * 0.5 + 1) ** 2;
  let px = -1, top = -1;
  for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) {
    const X = X0 + i, Y = Y0 + j, e = (X - x) ** 2 + (Y - y) ** 2;
    if (e > rr || X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const q = p[Y * w + X] - base; v.push(q); if (q > top) { top = q; px = j * L + i; }
  }
  if (px < 0) return null;
  v.sort((a, b) => b - a);
  const peak = v[Math.min(v.length - 1, Math.round(v.length * 0.15))]; if (peak < 0.02) return null;
  const width = (t) => {
    const seen = new Uint8Array(L * L), st = [px]; seen[px] = 1; let n = 0;
    while (st.length) {
      const q = st.pop(), i = q % L, j = (q / L) | 0; n++;
      for (let k = 0; k < 4; k++) {
        const a = i + (k === 0) - (k === 1), b = j + (k === 2) - (k === 3), o = b * L + a;
        if (a < 0 || b < 0 || a >= L || b >= L || seen[o] || (a - R) ** 2 + (b - R) ** 2 > R * R) continue;
        const X = X0 + a, Y = Y0 + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        seen[o] = 1; if (p[Y * w + X] - base >= peak * t) st.push(o);
      }
    }
    return 2 * Math.sqrt(n / Math.PI);
  };
  return { peak, widths: [0.35, 0.5, 0.65].map(width) };
}

/* Lettering on a paper label or dressing: something much paler than skin
 * close by, on more than one side. */
function onLabel(c, w, h, s) {
  let n = 0;
  for (let a = 0; a < 16; a++) for (const m of [0.8, 1.3]) {
    const R = s.d * m + 2, X = Math.round(s.x + R * Math.cos(a * Math.PI / 8)), Y = Math.round(s.y + R * Math.sin(a * Math.PI / 8));
    if (X >= 0 && Y >= 0 && X < w && Y < h && c[Y * w + X] < -0.16) n++;
  }
  return n >= 5;
}

function ringLevel(p, w, h, cx, cy, r1, r2) {
  const v = [];
  for (let a = 0; a < 32; a++) for (const r of [r1, (r1 + r2) / 2, r2]) {
    const X = Math.round(cx + r * Math.cos(a * Math.PI / 16)), Y = Math.round(cy + r * Math.sin(a * Math.PI / 16));
    if (X >= 0 && Y >= 0 && X < w && Y < h) v.push(p[Y * w + X]);
  }
  return median(v);
}

/* Sharpness: the finest detail as a share of slightly coarser detail, over
 * skin. Falls when a photo is blurred, whatever its brightness. */
function focusScore(img, mask) {
  const { w, h, data } = img; let fine = 0, coarse = 0, n = 0;
  const g = (x, y) => { const k = (y * w + x) * 4; return data[k + 1]; };
  const step = Math.max(2, Math.round(Math.sqrt(w * h / 120000)));
  for (let y = 5; y < h - 5; y += step) for (let x = 5; x < w - 5; x += step) {
    if (!inMask(mask, x, y)) continue;
    const c = 2 * g(x, y), e = (r) => (c - g(x - r, y) - g(x + r, y)) ** 2 + (c - g(x, y - r) - g(x, y + r)) ** 2;
    fine += e(1) - 1; coarse += e(4) - 1; n++;             // 1: what rounding to whole numbers adds
  }
  return n ? Math.sqrt(Math.max(fine, 0) / Math.max(coarse, n)) : 0;
}

/* ---------- lining two photos up ----------
 * A 2x3 matrix [a b c; d e f] takes a point in photo B to photo A. */
export const apply = (m, x, y) => [m[0] * x + m[1] * y + m[2], m[3] * x + m[4] * y + m[5]];
export function invert(m) {
  const k = 1 / (m[0] * m[4] - m[1] * m[3]);
  const a = m[4] * k, b = -m[1] * k, d = -m[3] * k, e = m[0] * k;
  return [a, b, -(a * m[2] + b * m[5]), d, e, -(d * m[2] + e * m[5])];
}
const scaleOf = (m) => Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3]));

/* Weighted least-squares affine from pairs {p:[x,y] in B, q:[x,y] in A},
 * pulled towards `prior` with strength lam where the points say little. */
function fitAffine(pairs, wts, prior, lam, cx, cy, unit) {
  const S = [0, 0, 0, 0, 0, 0], T = [0, 0, 0, 0, 0, 0];   // normal equations, residual to prior
  pairs.forEach(({ p, q }, i) => {
    const k = wts ? wts[i] : 1; if (k < 1e-6) return;
    const x = (p[0] - cx) / unit, y = (p[1] - cy) / unit, a = apply(prior, p[0], p[1]);
    const u = q[0] - a[0], v = q[1] - a[1];
    S[0] += k * x * x; S[1] += k * x * y; S[2] += k * x; S[3] += k * y * y; S[4] += k * y; S[5] += k;
    T[0] += k * x * u; T[1] += k * y * u; T[2] += k * u; T[3] += k * x * v; T[4] += k * y * v; T[5] += k * v;
  });
  const solve = (t0, t1, t2) => {
    const a = S[0] + lam, b = S[1], c = S[2], d = S[3] + lam, e = S[4], f = S[5] + lam * 0.05 + 1e-9;
    const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, D = a * A + b * B + c * C;
    return [(A * t0 + B * t1 + C * t2) / D, (B * t0 + (a * f - c * c) * t1 + (b * c - a * e) * t2) / D, (C * t0 + (b * c - a * e) * t1 + (a * d - b * b) * t2) / D];
  };
  const X = solve(T[0], T[1], T[2]), Y = solve(T[3], T[4], T[5]);
  return [prior[0] + X[0] / unit, prior[1] + X[1] / unit, prior[2] + X[2] - (X[0] * cx + X[1] * cy) / unit,
          prior[3] + Y[0] / unit, prior[4] + Y[1] / unit, prior[5] + Y[2] - (Y[0] * cx + Y[1] * cy) / unit];
}

class Grid {                              // nearest-neighbour lookups
  constructor(pts, w, h, cell) {
    this.c = cell; this.W = Math.ceil(w / cell) + 1; this.H = Math.ceil(h / cell) + 1; this.pts = pts;
    this.b = Array.from({ length: this.W * this.H }, () => []);
    pts.forEach((p, i) => this.b[clamp(p.y / cell | 0, 0, this.H - 1) * this.W + clamp(p.x / cell | 0, 0, this.W - 1)].push(i));
  }
  near(x, y, r) {
    const out = [], c = this.c;
    for (let j = Math.max(0, (y - r) / c | 0); j <= Math.min(this.H - 1, (y + r) / c | 0); j++)
      for (let i = Math.max(0, (x - r) / c | 0); i <= Math.min(this.W - 1, (x + r) / c | 0); i++)
        for (const k of this.b[j * this.W + i]) {
          const d = Math.hypot(this.pts[k].x - x, this.pts[k].y - y); if (d <= r) out.push([k, d]);
        }
    return out.sort((a, b) => a[1] - b[1]);
  }
}

/* Local correction on top of the overall fit: skin stretches and people never
 * stand quite the same way twice, so near each point the map leans on the
 * pairs closest to it. */
export function warpFrom(m, pairs, unit) {
  const H = unit / 6;
  const local = (x, y, skip = -1) => {
    if (pairs.length < 3) return m;
    const w = pairs.map(({ p }, i) => (i === skip ? 0 : Math.exp(-((p[0] - x) ** 2 + (p[1] - y) ** 2) / (2 * H * H))));
    return fitAffine(pairs, w, m, 0.35, x, y, H);
  };
  return { m, pairs, unit, local, at: (x, y, skip) => apply(local(x, y, skip), x, y) };
}

const log10binTail = (n, k, p) => {       // log10 P(X >= k), X ~ Binomial(n, p)
  if (k <= 0) return 0; if (k > n) return -Infinity;
  p = clamp(p, 1e-9, 0.999);
  let lf = 0; for (let i = 0; i < k; i++) lf += Math.log10((n - i) / (i + 1));
  let sum = 0, t = 1;                     // terms relative to the k-th
  for (let i = k; i <= n; i++) { sum += t; t *= ((n - i) / (i + 1)) * (p / (1 - p)); if (t < 1e-12) break; }
  return lf + k * Math.log10(p) + (n - k) * Math.log10(1 - p) + Math.log10(sum);
};

/* Try laying each pair of prominent spots in B over each pair in A, and keep
 * the placement that makes the most other spots coincide. How unlikely that
 * many coincidences would be by chance decides whether to trust it. */
export function alignPhotos(A, B, a, b, hint) {
  const unit = Math.max(A.w, A.h), tol = unit * 0.013;
  const sizeOk = (p, q, s) => { const r = (q.d * s) / p.d; return r > 0.4 && r < 2.5; };
  let best = null;
  if (hint && hint.length >= 2) best = fromHint(hint, unit);
  else {
    // Landmarks: compact, distinct spots first. Size counts only up to a point,
    // so that shadows and folds don't crowd out the moles.
    const mark = (p) => Math.min(p.d, unit / 170) * Math.min(p.contrast, 0.3) * p.score * (p.elong < 1.8 ? 1 : 0.4) * Math.min(1, p.fill) ** 2;
    const rank = (l) => l.map((p) => [mark(p), p]).sort((x, y) => y[0] - x[0]).map((x) => x[1]);
    const ra = rank(a), rb = rank(b);
    const PA = ra.slice(0, 34), PB = rb.slice(0, 34), TA = ra.slice(0, 90), TB = rb.slice(0, 90), setA = new Set(TA), setB = new Set(TB);
    if (PA.length < 4 || PB.length < 4) return { ok: false, why: 'few', found: [a.length, b.length] };
    // Distance-transform-like lookup of A's spots.
    const cell = tol / 2, GW = Math.ceil(A.w / cell) + 2, GH = Math.ceil(A.h / cell) + 2, look = new Int16Array(GW * GH).fill(-1);
    TA.forEach((p, i) => {
      const X = p.x / cell | 0, Y = p.y / cell | 0;
      for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) if (j * j + k * k <= 5) {
        const x = X + k, y = Y + j; if (x >= 0 && y >= 0 && x < GW && y < GH && look[y * GW + x] < 0) look[y * GW + x] = i;
      }
    });
    const base = unit / Math.max(B.w, B.h), minD = unit * 0.07; let tried = 0;
    const used = new Int32Array(TA.length); let tick = 0;
    const top = [];
    for (let i = 0; i < PB.length; i++) for (let j = 0; j < PB.length; j++) {
      if (i === j) continue;
      const bx = PB[j].x - PB[i].x, by = PB[j].y - PB[i].y, bl = Math.hypot(bx, by) * base; if (bl < minD) continue;
      for (let k = 0; k < PA.length; k++) for (let l = 0; l < PA.length; l++) {
        if (k === l) continue;
        const ax = PA[l].x - PA[k].x, ay = PA[l].y - PA[k].y, al = Math.hypot(ax, ay), s = al / bl;
        if (s < 0.5 || s > 2) continue;
        const den = bx * bx + by * by, c = (ax * bx + ay * by) / den, d = (ay * bx - ax * by) / den;
        if (Math.abs(Math.atan2(d, c)) > 0.7) continue;
        const S = Math.hypot(c, d);
        if (!sizeOk(PA[k], PB[i], S) || !sizeOk(PA[l], PB[j], S)) continue;
        tried++;
        const tx = PA[k].x - (c * PB[i].x - d * PB[i].y), ty = PA[k].y - (d * PB[i].x + c * PB[i].y);
        let hit = 0, n = 0; tick++;
        for (let t = 0; t < TB.length; t++) {
          const p = TB[t], x = c * p.x - d * p.y + tx, y = d * p.x + c * p.y + ty;
          if (x < 0 || y < 0 || x >= A.w || y >= A.h) continue;
          n++;
          const g = look[(y / cell | 0) * GW + (x / cell | 0)];
          if (g >= 0 && used[g] !== tick && sizeOk(TA[g], p, S)) { used[g] = tick; hit++; }
          if (t === 24 && hit < 4) break;
        }
        if (hit < 4) continue;
        if (!top.length || hit > top[top.length - 1].hit || top.length < 40) {
          top.push({ hit, n, m: [c, -d, tx, d, c, ty] }); top.sort((p, q) => q.hit - p.hit); if (top.length > 40) top.pop();
        }
      }
    }
    if (!top.length) return { ok: false, why: 'nomatch' };
    // Polish the front runners and rank by how surprising each would be.
    const pTol = tol;
    const density = Math.min(0.9, TA.length * Math.PI * pTol * pTol / Math.max(1, A.skinArea || A.w * A.h));
    for (const t of top) {
      const r = refine(A, B, a, b, t.m, unit, 3);
      const inB = TB.filter((p) => { const q = apply(r.m, p.x, p.y); return q[0] >= 0 && q[1] >= 0 && q[0] < A.w && q[1] < A.h && (!A.isSkin || A.isSkin(q[0], q[1])); }).length;
      const k = r.pairs.filter((z) => setB.has(b[z.j]) && setA.has(a[z.i]) && z.resid < pTol).length;
      const nfa = Math.log10(Math.max(tried, 1)) + log10binTail(Math.max(inB, k), k, density);
      if (!best || nfa < best.nfa) best = { ...r, nfa, inB, k };
    }
    if (best.nfa > -1.5 || best.k < 4) return { ok: false, why: 'nomatch', nfa: best.nfa, matched: best.k, guess: best.m };
  }
  const r = refine(A, B, a, b, best.m, unit, 6, hint);
  if (!hint && r.pairs.length < 4) return { ok: false, why: 'nomatch' };
  const warp = warpFrom(r.m, r.pairs.map((z) => ({ p: [b[z.j].x, b[z.j].y], q: [a[z.i].x, a[z.i].y] })), unit);
  // How far out is the map, at spots it wasn't told about?
  const loo = r.pairs.map((z, i) => { const q = warp.at(b[z.j].x, b[z.j].y, i); return Math.hypot(q[0] - a[z.i].x, q[1] - a[z.i].y); });
  const err = loo.length ? median(loo) : unit * 0.01;
  return { ok: true, m: r.m, warp, pairs: r.pairs, err, scale: scaleOf(r.m), nfa: best.nfa ?? null,
    quality: hint ? 'manual' : best.nfa < -6 && r.pairs.length >= 8 ? 'good' : 'fair' };
}

function fromHint(hint, unit) {           // [{a:[x,y], b:[x,y]}] tapped by the user
  const n = hint.length, mb = [0, 0], ma = [0, 0];
  for (const h of hint) { mb[0] += h.b[0] / n; mb[1] += h.b[1] / n; ma[0] += h.a[0] / n; ma[1] += h.a[1] / n; }
  let c = 0, d = 0, den = 0;
  for (const h of hint) {
    const x = h.b[0] - mb[0], y = h.b[1] - mb[1], u = h.a[0] - ma[0], v = h.a[1] - ma[1];
    c += x * u + y * v; d += x * v - y * u; den += x * x + y * y;
  }
  c /= den || 1; d /= den || 1;
  let m = [c, -d, ma[0] - c * mb[0] + d * mb[1], d, c, ma[1] - d * mb[0] - c * mb[1]];
  if (n >= 4) m = fitAffine(hint.map((h) => ({ p: h.b, q: h.a })), null, m, 0.02, mb[0], mb[1], unit / 3);
  return { m };
}

function refine(A, B, a, b, m, unit, iters) {
  const gr = new Grid(a, A.w, A.h, unit / 60); let pairs = [], cur = m, warp = null;
  for (let it = 0; it < iters; it++) {
    const tol = unit * (it === 0 ? 0.016 : it < 3 ? 0.012 : 0.008);
    pairs = matchSpots(a, b, gr, (p) => (warp ? warp.at(p.x, p.y) : apply(cur, p.x, p.y)), tol, scaleOf(cur));
    if (pairs.length < 3) break;
    const P = pairs.map((z) => ({ p: [b[z.j].x, b[z.j].y], q: [a[z.i].x, a[z.i].y] }));
    const cx = P.reduce((s, z) => s + z.p[0], 0) / P.length, cy = P.reduce((s, z) => s + z.p[1], 0) / P.length;
    for (let k = 0; k < 2; k++) {
      const w = P.map(({ p, q }) => { const r = apply(cur, p[0], p[1]), e = Math.hypot(r[0] - q[0], r[1] - q[1]) / (unit * 0.008); return 1 / (1 + e * e); });
      cur = fitAffine(P, w, cur, pairs.length < 6 ? 1.5 : 0.05, cx, cy, unit / 3);
    }
    if (it >= 2 && pairs.length >= 5) {
      warp = warpFrom(cur, P, unit);
      // Drop pairs that disagree with their neighbours.
      const keep = P.map((z, i) => { const q = warp.at(z.p[0], z.p[1], i); return Math.hypot(q[0] - z.q[0], q[1] - z.q[1]) < unit * 0.012; });
      pairs = pairs.filter((_, i) => keep[i]);
      warp = warpFrom(cur, P.filter((_, i) => keep[i]), unit);
    }
  }
  return { m: cur, pairs };
}

/* One-to-one matching, closest first. Darkness and size break ties. */
function matchSpots(a, b, grid, map, tol, s) {
  const c = [];
  b.forEach((p, j) => {
    const [x, y] = map(p);
    for (const [i, d] of grid.near(x, y, tol)) {
      const r = Math.abs(Math.log((p.d * s) / a[i].d)); if (r > 1.1) continue;
      c.push({ i, j, resid: d, cost: d / tol + 0.5 * r + 0.3 * Math.abs(Math.log((p.contrast + 0.02) / (a[i].contrast + 0.02))) });
    }
  });
  c.sort((x, y) => x.cost - y.cost);
  const ua = new Set(), ub = new Set(), out = [];
  for (const z of c) if (!ua.has(z.i) && !ub.has(z.j)) { ua.add(z.i); ub.add(z.j); out.push(z); }
  return out;
}

/* ---------- comparing two photos ----------
 * A is the earlier photo, B the later. Returns one row per finding.
 *
 * Most moles don't change between two photos, so the ones that match also
 * calibrate the pair: their typical size ratio is the difference in camera
 * distance, their typical darkness ratio is the difference in light, and how
 * much they scatter is the measuring error. A mole is only called changed when
 * it stands clear of that scatter. */
export const LIMITS = { grow: 0.25, sigmas: 3, minPx: 5, dark: 0.45 };

export function comparePhotos(imgA, imgB, opt = {}) {
  const fa = opt.fa || findSpots(imgA, opt.find), fb = opt.fb || findSpots(imgB, opt.find);
  const area = (f) => f.skin * f.map.w * f.map.h;
  const A = { w: imgA.w, h: imgA.h, skinArea: area(fa), isSkin: (x, y) => inMask(fa.map.mask, x, y) }, B = { w: imgB.w, h: imgB.h };
  const al = alignPhotos(A, B, fa.spots, fb.spots, opt.hint);
  const res = { engine: ENGINE, spotsA: fa.spots.length, spotsB: fb.spots.length, focus: [fa.focus, fb.focus], align: al, rows: [], fa, fb };
  if (!al.ok) return res;
  const a = fa.spots, b = fb.spots, unit = Math.max(A.w, A.h), { warp } = al;
  const inv = invert(al.m);
  const back = (x, y) => {                 // A -> B by a few fixed-point steps
    let p = apply(inv, x, y);
    for (let i = 0; i < 6; i++) { const q = warp.at(p[0], p[1]), d = [q[0] - x, q[1] - y]; p = [p[0] - (inv[0] * d[0] + inv[1] * d[1]), p[1] - (inv[3] * d[0] + inv[4] * d[1])]; }
    return p;
  };
  // Pair calibration
  const pr = al.pairs.map((z) => {
    const p = b[z.j], s = scaleOf(warp.local(p.x, p.y)), q = a[z.i];
    return { ...z, p, q, s, lr: Math.log((p.d * s) / q.d), lc: Math.log(p.contrast / q.contrast) };
  });
  const big = pr.filter((z) => Math.min(z.q.d, z.p.d) >= LIMITS.minPx), cal = big.length >= 6 ? big : pr;
  const m0 = cal.length >= 4 ? median(cal.map((z) => z.lr)) : 0, sd = cal.length >= 5 ? Math.max(mad(cal.map((z) => z.lr), m0), 0.04) : 0.18;
  const c0 = pr.length >= 4 ? median(pr.map((z) => z.lc)) : 0, cs = pr.length >= 5 ? Math.max(mad(pr.map((z) => z.lc), c0), 0.08) : 0.3;
  res.cal = { size: Math.exp(m0), sizeError: sd, dark: Math.exp(c0), darkError: cs, pairs: pr.length };

  const gain = Math.exp(c0), tol = Math.max(al.err * 2.5, unit * 0.004);
  const smA = blur(fa.map.c, A.w, A.h, 0.9), smB = blur(fb.map.c, B.w, B.h, 0.9);
  const usedA = new Set(al.pairs.map((z) => z.i)), usedB = new Set(al.pairs.map((z) => z.j));

  // The map is only as good as the matched moles nearby. Away from them (an arm
  // held differently, a turned shoulder) say so instead of guessing.
  const near = new Grid(pr.map((z) => z.p), B.w, B.h, unit / 20);
  const support = (x, y) => near.near(x, y, Math.max(B.w, B.h) * 0.14).length;

  for (const z of pr) {
    // Small spots are only a few pixels wide: half a pixel each side is a
    // large share of them, so they need a bigger change to count.
    const px = Math.min(z.q.d, z.p.d), e = Math.hypot(sd, 0.9 / px);
    const lim = clamp(LIMITS.sigmas * e, Math.log(1 + LIMITS.grow), 0.6), lr = z.lr - m0;
    const eC = Math.hypot(cs, 0.5 / px), limC = Math.max(LIMITS.dark, LIMITS.sigmas * eC), lc = z.lc - c0;
    let kind = 'same', lr2 = lr, lc2 = lc;
    if (px >= LIMITS.minPx * 0.8 && (Math.abs(lr) > lim || Math.abs(lc) > limC)) {
      // Measure again in both photos, over the same reach of skin and at three
      // outline levels. A real change shows at all of them; a mole with a dark
      // middle whose outline merely jumped between middle and rim does not.
      const D = Math.max(z.q.d, z.p.d * z.s);
      const u = profile(smA, A.w, A.h, z.q.x, z.q.y, z.q.d, D), v = profile(smB, B.w, B.h, z.p.x, z.p.y, z.p.d, D / z.s);
      const least = (x, l) => Math.sign(x) * Math.max(0, Math.min(Math.abs(x), ...l.map((e) => e * Math.sign(x))));
      lr2 = u && v ? least(lr, u.widths.map((e, i) => Math.log((v.widths[i] * z.s) / e) - m0)) : 0;
      lc2 = u && v ? least(lc, [Math.log(v.peak / u.peak) - c0]) : 0;
    }
    if (px >= LIMITS.minPx * 0.8) {
      if (lr2 > lim) kind = 'bigger'; else if (lr2 < -lim) kind = 'smaller';
      else if (px >= 7 && lc2 > limC) kind = 'darker'; else if (px >= 7 && lc2 < -limC) kind = 'lighter';
    }
    res.rows.push({ kind, a: pick(z.q), b: pick(z.p), size: Math.exp(lr2), dark: Math.exp(lc2), sizeZ: lr2 / e, limit: Math.exp(lim) });
  }
  const loose = new Set();
  b.forEach((p, j) => {
    if (usedB.has(j)) return;
    const [x, y] = warp.at(p.x, p.y), s = scaleOf(warp.local(p.x, p.y)), d = p.d * s;
    const look = probe(fa.map, smA, x, y, d, tol + d * 0.5);
    if (!look) { res.rows.push({ kind: 'outside', b: pick(p), a: { x, y, d } }); return; }
    const was = look.v * gain / p.contrast;
    // Would a spot this size have shown up in the earlier photo at all?
    const visible = d >= 3 && p.contrast / gain > 2 * fa.map.noiseAt(x, y);
    let kind = was > 0.55 ? 'same' : was > 0.25 || !visible ? 'maybe-new' : 'new';
    if (kind !== 'same') {
      // A similar mole left over a little way off is more likely this one,
      // shifted by posture, than one mole gone and another arrived.
      const twin = a.some((q, i) => !usedA.has(i) && Math.hypot(q.x - x, q.y - y) < unit * 0.03
        && Math.abs(Math.log(d / q.d)) < 0.55 && Math.abs(Math.log(p.contrast / gain / q.contrast)) < 0.7 && (loose.add(i), true));
      if (twin || support(p.x, p.y) < 2) kind = 'unsure';
    }
    res.rows.push({ kind, probed: true, b: pick(p), a: { x: look.x, y: look.y, d }, was, conf: p.score });
  });
  a.forEach((q, i) => {
    if (usedA.has(i)) return;
    const [x, y] = back(q.x, q.y), s = scaleOf(warp.local(x, y)), d = q.d / s;
    const look = probe(fb.map, smB, x, y, d, (tol + q.d * 0.5) / s);
    if (!look) return;
    const now = look.v / gain / q.contrast;
    if (now < 0.3 && q.score > 0.35 && !loose.has(i) && support(x, y) >= 2) res.rows.push({ kind: 'gone', a: pick(q), b: { x: look.x, y: look.y, d }, now });
  });
  // Worth a look first: big and dark enough to be judged from this photo.
  // Everything else is still listed, further down.
  for (const r of res.rows) {
    const s = r.b && r.b.contrast ? r.b : r.a, wide = s.d * (r.b && r.b.contrast ? al.scale : 1);
    r.weight = wide * Math.min(s.contrast || 0, 0.4);
    const changed = ['bigger', 'smaller', 'darker', 'lighter'].includes(r.kind);
    const ink = (wide / unit) * 2400 * s.contrast;       // size x darkness
    r.top = (r.kind === 'new' && wide >= unit * 0.0022 && s.contrast >= 0.06 && ink >= 0.75 && s.score >= 0.3)
      || (r.kind === 'maybe-new' && wide >= unit * 0.0035 && s.contrast >= 0.12 && s.score >= 0.5)
      || (changed && wide >= unit * 0.0022 && s.contrast >= 0.07)
      || (r.kind === 'gone' && wide >= unit * 0.0032 && s.contrast >= 0.12);
  }
  const order = { bigger: 0, new: 0, darker: 1, 'maybe-new': 2, smaller: 3, lighter: 3, gone: 3 };
  res.rows.sort((x, y) => (y.top - x.top) || (order[x.kind] ?? 9) - (order[y.kind] ?? 9) || y.weight - x.weight);
  res.back = back;
  return res;
}
const pick = (s) => ({ x: s.x, y: s.y, d: s.d, major: s.major, contrast: s.contrast, brown: s.brown, col: s.col, score: s.score });

/* The strongest spot-shaped contrast of width d within r of a place. null if
 * the place is out of frame or not skin there. */
function probe(map, sm, x, y, d, r) {
  const { w, h, mask } = map; let any = false, best = { v: -1, x, y };
  const R = Math.max(1, d * 0.35), step = Math.max(1, Math.min(R, r / 4));
  if (!inMask(mask, x, y)) return null;
  for (let j = -r; j <= r; j += step) for (let i = -r; i <= r; i += step) {
    if (i * i + j * j > r * r) continue;
    const X = x + i, Y = y + j; if (X < d || Y < d || X >= w - d || Y >= h - d) continue; any = true;
    let v = sm[Math.round(Y) * w + Math.round(X)], n = 1;
    for (let a = 0; a < 6; a++) { v += sm[Math.round(Y + R * Math.sin(a)) * w + Math.round(X + R * Math.cos(a))]; n++; }
    v /= n; if (v > best.v) best = { v, x: X, y: Y };
  }
  if (!any) return null;
  best.v = Math.max(0, best.v - ringLevel(sm, w, h, best.x, best.y, d * 1.2 + 2, d * 1.7 + 3));
  return best;
}

/* ---------- one mole, close up ----------
 * opt.seed [x,y]: a point in the mole (default: found from the middle).
 * opt.level 0..1: how far down the slope from mole to skin the outline sits
 * (default 0.25) — the "tighter / looser" control.
 * Returns the outline mask at a working size of 400px on the long edge, and
 * the ABCD measurements a dermatologist would describe in words. */
const LW = 400;

function shrink(img, L) {                  // area-average to L on the long edge
  const f = Math.min(1, L / Math.max(img.w, img.h)), w = Math.round(img.w * f), h = Math.round(img.h * f);
  if (f === 1) return { w, h, data: img.data, f };
  const o = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x / f), x1 = Math.max(x0 + 1, Math.min(img.w, Math.floor((x + 1) / f)));
    const y0 = Math.floor(y / f), y1 = Math.max(y0 + 1, Math.min(img.h, Math.floor((y + 1) / f)));
    let r = 0, g = 0, b = 0, n = 0;
    for (let Y = y0; Y < y1; Y++) for (let X = x0; X < x1; X++) { const k = (Y * img.w + X) * 4; r += img.data[k]; g += img.data[k + 1]; b += img.data[k + 2]; n++; }
    const k = (y * w + x) * 4; o[k] = r / n; o[k + 1] = g / n; o[k + 2] = b / n; o[k + 3] = 255;
  }
  return { w, h, data: o, f };
}

/* Take hairs out: thin dark lines are lifted to the level of the skin either
 * side (a grey closing along four directions, keeping the least change). */
function dehair(p, w, h) {
  const r = 5, out = new Float32Array(p);
  const at = (q, x, y) => q[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  const close = [];
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const lo = new Float32Array(p.length), hi = new Float32Array(p.length);   // density: dark is high, so open
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 9; for (let k = -r; k <= r; k++) m = Math.min(m, at(p, x + k * dx, y + k * dy)); lo[y * w + x] = m; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = -9; for (let k = -r; k <= r; k++) m = Math.max(m, at(lo, x + k * dx, y + k * dy)); hi[y * w + x] = m; }
    close.push(hi);
  }
  for (let i = 0; i < p.length; i++) {
    const lo = Math.min(close[0][i], close[1][i], close[2][i], close[3][i]), hi = Math.max(close[0][i], close[1][i], close[2][i], close[3][i]);
    if (hi - lo > 0.07 && p[i] - lo > 0.06) out[i] = lo;
  }
  return out;
}

export function measureLesion(full, opt = {}) {
  const img = shrink(full, LW), { w, h, data, f } = img, N = w * h;
  const ch = [0, 1, 2].map((c) => { const p = new Float32Array(N); for (let i = 0; i < N; i++) p[i] = LIN[data[i * 4 + c]]; return p; });
  // Black corners (a dermatoscope's round window) are not skin or mole.
  const valid = new Uint8Array(N);
  { const st = [], dark = (i) => data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2] < 90; const v = new Uint8Array(N);
    for (const s of [0, w - 1, N - w, N - 1]) if (dark(s) && !v[s]) { v[s] = 1; st.push(s); }
    while (st.length) { const i = st.pop(), x = i % w; for (const t of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (t >= 0 && t < N && !v[t] && dark(t)) { v[t] = 1; st.push(t); } }
    const grown = blur(Float32Array.from(v), w, h, 4); for (let i = 0; i < N; i++) valid[i] = grown[i] < 0.02 ? 1 : 0;
    // Stickers, clothes and rulers: colours skin never has.
    const odd = new Float32Array(N); for (let i = 0; i < N; i++) { const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2]; odd[i] = r + g + b > 150 && (b > r * 1.04 || g > r * 1.04 || (r > 150 && r > b * 4)) ? 1 : 0; }
    const og = blur(odd, w, h, 4); for (let i = 0; i < N; i++) if (og[i] > 0.4) valid[i] = 0;
    const vg = blur(Float32Array.from(valid), w, h, 4); for (let i = 0; i < N; i++) if (vg[i] < 0.97) valid[i] = 0; }
  let d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = 0.35 * ch[0][i] + 0.4 * ch[1][i] + 0.25 * ch[2][i];
  d = blur(dehair(d, w, h), w, h, 2);
  // Skin level: a tilted plane through the edges of the frame, refitted
  // without whatever is dark there, so uneven light isn't read as pigment.
  const S = opt.seed ? [opt.seed[0] * f, opt.seed[1] * f] : null, pts = [];
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    const i = y * w + x; if (!valid[i]) continue;
    if (S ? Math.hypot(x - S[0], y - S[1]) > Math.min(w, h) * 0.3 : Math.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2)) > 0.86) pts.push([x / w - 0.5, y / h - 0.5, d[i]]);
  }
  let pl = [0, 0, median(pts.map((p) => p[2]))];
  for (let it = 0; it < 6 && pts.length > 30; it++) {
    const e = pts.map((p) => p[2] - (pl[0] * p[0] + pl[1] * p[1] + pl[2])), sd = Math.max(mad(e, 0), 0.01);
    const use = pts.filter((_, i) => e[i] < 1.2 * sd && e[i] > -2.5 * sd); if (use.length < 20) break;
    const m = fitPlane(use); if (!m) break; pl = m;
  }
  const c = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[y * w + x] = valid[y * w + x] ? d[y * w + x] - (pl[0] * (x / w - 0.5) + pl[1] * (y / h - 0.5)) - pl[2] : 0;
  // Two levels, mole and skin, weighing the middle of the frame more.
  const mid = S || [w / 2, h / 2], sig = Math.min(w, h) * 0.33;
  const wt = (x, y) => Math.exp(-((x - mid[0]) ** 2 + (y - mid[1]) ** 2) / (2 * sig * sig));
  const hist = new Float64Array(128), lo = -0.1, hi = 1.0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (valid[y * w + x]) hist[clamp(Math.floor((c[y * w + x] - lo) / (hi - lo) * 128), 0, 127)] += 0.15 + wt(x, y);
  let tot = 0, sum = 0; hist.forEach((v, i) => { tot += v; sum += v * i; });
  let w0 = 0, s0 = 0, bv = -1, bt = 30, m0 = 0, m1 = 0;
  for (let i = 0; i < 127; i++) { w0 += hist[i]; s0 += hist[i] * i; if (!w0 || w0 === tot) continue; const a = s0 / w0, b = (sum - s0) / (tot - w0), v = w0 * (tot - w0) * (a - b) ** 2; if (v > bv) { bv = v; bt = i; m0 = a; m1 = b; } }
  const lev = opt.level ?? 0.25, v = (i) => lo + ((i + 0.5) / 128) * (hi - lo), sk = Math.max(v(m0), -0.02), le = v(m1);
  if (le - sk < 0.03) return { ok: false, why: 'contrast' };
  const thr = sk + (le - sk) * (0.18 + 0.52 * lev);
  let mask = new Uint8Array(N); for (let i = 0; i < N; i++) mask[i] = valid[i] && c[i] > thr ? 1 : 0;
  // The patch with the most weight towards the middle.
  const lab = new Int32Array(N); let best = 0, bw = 0, id = 0;
  for (let s = 0; s < N; s++) {
    if (!mask[s] || lab[s]) continue; id++; lab[s] = id; const st = [s]; let q = 0, rim = 0, cnt = 0;
    while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; q += wt(x, y) ** 2 * c[i]; cnt++; if (!x || !y || x === w - 1 || y === h - 1 || !valid[i - 1] || !valid[i + 1]) rim++; for (const t of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (t >= 0 && t < N && mask[t] && !lab[t]) { lab[t] = id; st.push(t); } }
    q *= Math.max(0.05, 1 - (1.5 * rim) / Math.sqrt(cnt));       // things running in from the edge are seldom the mole
    if (S && lab[Math.round(S[1]) * w + Math.round(S[0])] === id) q *= 50;
    if (q > bw) { bw = q; best = id; }
  }
  if (!best) return { ok: false, why: 'contrast' };
  for (let i = 0; i < N; i++) mask[i] = lab[i] === best ? 1 : 0;
  // Fill holes, then round off single-pixel whiskers.
  { const out = new Uint8Array(N), st = []; for (let x = 0; x < w; x++) for (const i of [x, N - w + x]) if (!mask[i] && !out[i]) { out[i] = 1; st.push(i); }
    for (let y = 0; y < h; y++) for (const i of [y * w, y * w + w - 1]) if (!mask[i] && !out[i]) { out[i] = 1; st.push(i); }
    while (st.length) { const i = st.pop(), x = i % w; for (const t of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (t >= 0 && t < N && !mask[t] && !out[t]) { out[t] = 1; st.push(t); } }
    const sm = blur(Float32Array.from(out, (o) => 1 - o), w, h, 2.2); for (let i = 0; i < N; i++) mask[i] = sm[i] > 0.5 ? 1 : 0; }
  return describe({ w, h, f, mask, ch, c });
}

function fitPlane(p) {
  let a = 0, b = 0, c = 0, d = 0, e = 0, n = p.length, u = 0, v = 0, z = 0;
  for (const [x, y, q] of p) { a += x * x; b += x * y; c += x; d += y * y; e += y; u += x * q; v += y * q; z += q; }
  const A = d * n - e * e, B = c * e - b * n, C = b * e - c * d, D = a * A + b * B + c * C; if (Math.abs(D) < 1e-9) return null;
  return [(A * u + B * v + C * z) / D, (B * u + (a * n - c * c) * v + (b * c - a * e) * z) / D, (C * u + (b * c - a * e) * v + (a * d - b * b) * z) / D];
}

function describe({ w, h, f, mask, ch, c }) {
  let n = 0, sx = 0, sy = 0, touch = 0; const on = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) { n++; sx += x; sy += y; on.push([x, y]); if (!x || !y || x === w - 1 || y === h - 1) touch++; }
  if (n < 60) return { ok: false, why: 'small' };
  const mx = sx / n, my = sy / n; let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of on) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
  const th = 0.5 * Math.atan2(2 * xy, xx - yy);
  const m = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && mask[Y * w + X]; };
  // Asymmetry: fold along the long axis, then across it; the share that misses.
  let f1 = 0, f2 = 0; const cs = Math.cos(th), sn = Math.sin(th);
  for (const [x, y] of on) { const u = (x - mx) * cs + (y - my) * sn, v = -(x - mx) * sn + (y - my) * cs; if (!m(mx + u * cs + v * sn, my + u * sn - v * cs)) f1++; if (!m(mx - u * cs - v * sn, my - u * sn + v * cs)) f2++; }
  // Outline, widest and narrowest width, and how much of the hull it fills.
  const edge = on.filter(([x, y]) => !(m(x - 1, y) && m(x + 1, y) && m(x, y - 1) && m(x, y + 1)));
  const wid = []; for (let a = 0; a < 36; a++) { const p = Math.cos(a * Math.PI / 36), q = Math.sin(a * Math.PI / 36); let l = 1e9, g = -1e9; for (const [x, y] of edge) { const t = x * p + y * q; if (t < l) l = t; if (t > g) g = t; } wid.push(g - l + 1); }
  const hull = hullOf(edge.map((p) => p.slice())); let ha = 0; hull.forEach((p, i) => { const q = hull[(i + 1) % hull.length]; ha += p[0] * q[1] - q[0] * p[1]; }); ha = Math.abs(ha) / 2 + hullPerim(hull) / 2 + 1;
  // Colour: against the skin in a band around it.
  const near = [], R = Math.sqrt(n / Math.PI), gap = blur(Float32Array.from(mask), w, h, Math.max(3, R * 0.12));
  const col = [0, 1, 2].map((k) => { const q = []; for (const [x, y] of on) q.push(ch[k][y * w + x]); return q; });
  const far = blur(Float32Array.from(mask), w, h, Math.max(6, R * 0.45));
  for (let i = 0; i < mask.length; i++) if (!mask[i] && gap[i] < 0.03 && far[i] > 0.03 && ch[0][i] < 2) near.push(i);
  const skin = [0, 1, 2].map((k) => (near.length > 30 ? median(near.map((i) => ch[k][i])) : median(ch[k])));
  const inside = on.map(([x, y]) => c[y * w + x]).sort((a, b) => a - b), q = (t) => inside[Math.floor(t * (inside.length - 1))];
  const mean = col.map((p, k) => p.reduce((a, b) => a + b, 0) / p.length - skin[k]);
  return {
    ok: true, w, h, f, mask, cx: mx, cy: my, angle: th, touches: touch > (w + h) * 0.02,
    area: n / (f * f), d: (2 * R) / f, longest: Math.max(...wid) / f, narrowest: Math.min(...wid) / f,
    asymmetry: (f1 + f2) / (2 * n), irregular: clamp(1 - n / ha, 0, 1), contrast: (mean[0] + mean[1]) / 2,
    brown: mean[1] > 0.01 ? clamp(mean[0] / mean[1], 0, 2) : 1, variety: q(0.95) - q(0.05), c,
  };
}
function hullOf(p) {
  p.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half2 = (l) => { const r = []; for (const q of l) { while (r.length > 1 && x(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop(); r.push(q); } r.pop(); return r; };
  return half2(p).concat(half2(p.slice().reverse()));
}
const hullPerim = (h) => h.reduce((s, p, i) => s + Math.hypot(p[0] - h[(i + 1) % h.length][0], p[1] - h[(i + 1) % h.length][1]), 0);

/* Two close-ups of the same mole, earlier first. Finds the turn that best lays
 * the later over the earlier. pxPerMm (in full-size pixels) for each, if known,
 * lets sizes be compared; without both, only shape and shade can be. */
export function compareLesions(a, b, mmA, mmB) {
  const G = 64, sample = (z, r) => {
    const o = new Float32Array(G * G), s = Math.sqrt(z.area) * z.f * 2.2 / G, cs = Math.cos(r) * s, sn = Math.sin(r) * s;
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const u = x - G / 2, v = y - G / 2, X = Math.round(z.cx + u * cs - v * sn), Y = Math.round(z.cy + u * sn + v * cs); if (X >= 0 && Y >= 0 && X < z.w && Y < z.h) o[y * G + x] = z.mask[Y * z.w + X] * (0.3 + Math.max(0, z.c[Y * z.w + X]) / Math.max(z.contrast, 0.05)); }
    return o;
  };
  const ncc = (p, q) => { let a1 = 0, b1 = 0; for (let i = 0; i < p.length; i++) { a1 += p[i]; b1 += q[i]; } a1 /= p.length; b1 /= p.length; let s = 0, u = 0, v = 0; for (let i = 0; i < p.length; i++) { const x = p[i] - a1, y = q[i] - b1; s += x * y; u += x * x; v += y * y; } return s / Math.sqrt(u * v + 1e-9); };
  const A = sample(a, 0); let best = { s: -1, r: 0 };
  for (let k = -30; k < 30; k++) { const r = k * Math.PI / 30, s = ncc(A, sample(b, r)) - 0.015 * Math.abs(r); if (s > best.s) best = { s, r }; }
  for (let k = -4; k <= 4; k++) { const r = best.r + k * Math.PI / 150, s = ncc(A, sample(b, r)); if (s > best.s) best = { s, r }; }
  const mm = mmA && mmB;
  return {
    turn: best.r, alike: best.s,
    size: mm ? (b.d / mmB) / (a.d / mmA) : null,
    dA: mmA ? a.d / mmA : null, dB: mmB ? b.d / mmB : null, longA: mmA ? a.longest / mmA : null, longB: mmB ? b.longest / mmB : null,
    shade: b.contrast / Math.max(a.contrast, 0.01), asymmetry: b.asymmetry - a.asymmetry, irregular: b.irregular - a.irregular, variety: b.variety - a.variety,
  };
}

/* ---------- results in a form the page can keep ----------
 * Positions and sizes become fractions of each photo's long edge, so they hold
 * at whatever size the photo is shown. */
const r5 = (v) => Math.round(v * 1e5) / 1e5, r3 = (v) => Math.round(v * 1e3) / 1e3;
export function pack(res, A, B) {
  const LA = Math.max(A.w, A.h), LB = Math.max(B.w, B.h), al = res.align;
  const out = { engine: ENGINE, spots: [res.spotsA, res.spotsB], focus: res.focus.map(r3), ok: al.ok };
  if (!al.ok) return { ...out, why: al.why };
  const k = LB / LA, m = al.m;
  const p = (s, L) => s && { x: r5(s.x / L), y: r5(s.y / L), d: r5(s.d / L), ...(s.contrast != null ? { c: r3(s.contrast), brown: r3(s.brown) } : {}) };
  return {
    ...out, quality: al.quality, matched: al.pairs.length, err: r5(al.err / LA), scale: r5(al.scale * k),
    m: [m[0] * k, m[1] * k, m[2] / LA, m[3] * k, m[4] * k, m[5] / LA].map((v) => Math.round(v * 1e6) / 1e6),
    cal: { size: r3(res.cal.size), sizeError: r3(res.cal.sizeError), darkError: r3(res.cal.darkError) },
    rows: res.rows.map((r) => ({ kind: r.kind, top: r.top || undefined, a: p(r.a, LA), b: p(r.b, LB), size: r.size && r3(r.size), dark: r.dark && r3(r.dark), was: r.was != null ? r3(r.was) : undefined })),
  };
}

/* A quick look at a photo before it is saved: is it sharp, lit, and of skin? */
export function photoCheck(img) {
  const mask = skinMask(img), { data } = img; let n = 0, s = 0, hot = 0;
  for (let y = 0; y < img.h; y += 6) for (let x = 0; x < img.w; x += 6) if (inMask(mask, x, y)) { const k = (y * img.w + x) * 4, g = data[k + 1]; n++; s += g; if (data[k] > 252 && g > 246) hot++; }
  return { skin: mask.share, bright: n ? s / n : 0, glare: n ? hot / n : 0, focus: focusScore(img, mask) };
}
