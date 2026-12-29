/* Two photos that move together. Coordinates are fractions of each photo's
 * long edge; `m` takes the later photo's to the earlier one's. */
import { loadImage } from './photo.js';

export async function pairViewer(el, { urlA, urlB, labelA, labelB, m, rows = [], onPick }) {
  el.innerHTML = `
    <div class="pv-bar" role="toolbar" aria-label="How to compare">
      <div class="seg" role="group" aria-label="View"><button type="button" data-mode="side" aria-pressed="true">Side by side</button><button type="button" data-mode="flick" aria-pressed="false">Flick between</button><button type="button" data-mode="wipe" aria-pressed="false">Wipe</button></div>
      <div class="pv-right"><label class="pv-marks"><input type="checkbox" checked> Marks</label><button type="button" class="ib" data-z="in" aria-label="Zoom in">+</button><button type="button" class="ib" data-z="out" aria-label="Zoom out">&minus;</button><button type="button" class="ib wide" data-z="fit">Fit</button></div>
    </div>
    <div class="pv" data-mode="side"><div class="pv-c"><canvas aria-label="Earlier photo, ${labelA}"></canvas><b>${labelA}</b></div><div class="pv-c"><canvas aria-label="Later photo, ${labelB}"></canvas><b>${labelB}</b></div>
      <input class="pv-wipe" type="range" min="0" max="100" value="50" aria-label="How much of the later photo to show"></div>
    <p class="pv-hint"></p>`;
  const [A, B] = await Promise.all([loadImage(urlA), loadImage(urlB)]);
  const box = el.querySelector('.pv'), [ca, cb] = box.querySelectorAll('canvas'), tags = box.querySelectorAll('b'), wipe = el.querySelector('.pv-wipe'), hint = el.querySelector('.pv-hint');
  const LA = Math.max(A.naturalWidth, A.naturalHeight), LB = Math.max(B.naturalWidth, B.naturalHeight), W = A.naturalWidth / LA, H = A.naturalHeight / LA;
  const M = m || [1, 0, 0, 0, 1, 0];
  let mode = 'side', cx = W / 2, cy = H / 2, view = 1, off = [0, 0], show = 1, picked = -1, marks = true, raf = 0, timer = 0;
  const toA = (p) => [M[0] * p.x + M[1] * p.y + M[2] + off[0], M[3] * p.x + M[4] * p.y + M[5] + off[1]];
  const fit = () => { const r = ca.getBoundingClientRect(); cx = W / 2; cy = H / 2; off = [0, 0]; view = Math.max(W, (H * r.width) / Math.max(r.height, 1)) * 1.02; };

  function paint(c, which, clip) {
    const g = c.getContext('2d'), w = c.width, h = c.height, S = w / view, tx = w / 2 - cx * S, ty = h / 2 - cy * S, k = devicePixelRatio || 1, u = Math.min(1, Math.max(0.6, w / k / 520)) * k;
    g.save(); if (clip != null) { g.beginPath(); g.rect(w * clip, 0, w, h); g.clip(); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1d2421'; if (clip == null) g.fillRect(0, 0, w, h);
    g.imageSmoothingQuality = 'high';
    if (which === 'A') g.setTransform(S / LA, 0, 0, S / LA, tx, ty);
    else g.setTransform((S * M[0]) / LB, (S * M[3]) / LB, (S * M[1]) / LB, (S * M[4]) / LB, S * (M[2] + off[0]) + tx, S * (M[5] + off[1]) + ty);
    g.drawImage(which === 'A' ? A : B, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
    if (marks) rows.forEach((r, i) => {
      const s = which === 'A' ? r.a : r.b; if (!s || (!r.n && i !== picked)) return;
      const [x, y] = which === 'A' ? [s.x, s.y] : toA(s), X = x * S + tx, Y = y * S + ty, sc = which === 'A' ? 1 : Math.hypot(M[0], M[3]);
      const R = Math.max((s.d * sc * S) / 2 + 6 * u, 11 * u);
      g.lineWidth = (i === picked ? 3 : 2) * k; g.strokeStyle = '#fff'; g.beginPath(); g.arc(X, Y, R + 1.5 * k, 0, 7); g.stroke();
      g.strokeStyle = i === picked ? '#c4622d' : '#1f5fa8'; g.beginPath(); g.arc(X, Y, R, 0, 7); g.stroke();
      if (r.n) { g.font = `600 ${12 * u}px "DM Sans",sans-serif`; const t = String(r.n), q = g.measureText(t).width + 6 * u; g.fillStyle = g.strokeStyle; g.fillRect(X + R * 0.7, Y - R - 7 * u, q, 14 * u); g.fillStyle = '#fff'; g.fillText(t, X + R * 0.7 + 3 * u, Y - R + 4.3 * u); }
    });
    g.restore();
  }
  function draw() {
    raf = 0; const k = devicePixelRatio || 1;
    for (const c of [ca, cb]) { const r = c.getBoundingClientRect(), w = Math.round(r.width * k), h = Math.round(r.height * k); if (w && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; } }
    if (mode === 'side') { paint(ca, 'A'); paint(cb, 'B'); tags[0].textContent = labelA; }
    else if (mode === 'flick') { paint(ca, show ? 'B' : 'A'); tags[0].textContent = show ? labelB : labelA; }
    else { paint(ca, 'A'); paint(ca, 'B', wipe.value / 100); tags[0].textContent = labelA + '  |  ' + labelB; }
  }
  const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function setMode(n) {
    mode = n; box.dataset.mode = n; clearInterval(timer);
    el.querySelectorAll('[data-mode]').forEach((b) => b.tagName === 'BUTTON' && b.setAttribute('aria-pressed', b.dataset.mode === n));
    hint.textContent = n === 'flick' ? 'Tap the photo to flick between dates. Changes seem to jump.' : n === 'wipe' ? 'Move the slider to uncover the later photo.' : 'Drag to move, pinch or scroll to zoom. Both photos move together.';
    if (n === 'flick') { show = 1; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(() => { if (!el.isConnected) return clearInterval(timer); show ^= 1; redraw(); }, 900); }
    redraw();
  }
  el.querySelector('.pv-bar').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) setMode(b.dataset.mode);
    else { if (b.dataset.z === 'fit') { picked = -1; fit(); } else view = Math.min(3, Math.max(0.02, view * (b.dataset.z === 'in' ? 0.7 : 1.4))); redraw(); }
  });
  el.querySelector('.pv-marks input').addEventListener('change', (e) => { marks = e.target.checked; redraw(); });
  wipe.addEventListener('input', redraw);

  const ptr = new Map(); let moved = 0, pinch = 0;
  for (const c of [ca, cb]) {
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; });
    c.addEventListener('pointermove', (e) => {
      const p = ptr.get(e.pointerId); if (!p) return; const w = c.getBoundingClientRect().width, dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
      ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptr.size === 1) { cx -= (dx / w) * view; cy -= (dy / w) * view; }
      else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) view = Math.min(3, Math.max(0.02, (view * pinch) / d)); pinch = d; cx -= (dx / w / 2) * view; cy -= (dy / w / 2) * view; }
      redraw();
    });
    const up = (e) => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (moved < 6 && e.type === 'pointerup') tap(e, c); };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { e.preventDefault(); const r = c.getBoundingClientRect(), u = (e.clientX - r.left) / r.width - 0.5, v = (e.clientY - r.top - r.height / 2) / r.width, k = Math.min(3 / view, Math.max(0.02 / view, Math.exp(e.deltaY * 0.0015))); cx += u * view * (1 - k); cy += v * view * (1 - k); view *= k; redraw(); }, { passive: false });
  }
  function tap(e, c) {
    const r = c.getBoundingClientRect(), x = cx + ((e.clientX - r.left) / r.width - 0.5) * view, y = cy + ((e.clientY - r.top - r.height / 2) / r.width) * view;
    let best = -1, bd = 0.03 * view + 0.004;
    rows.forEach((q, i) => { if (!q.n && i !== picked) return; const p = c === cb || (mode === 'flick' && show) ? q.b && toA(q.b) : q.a && [q.a.x, q.a.y]; if (!p) return; const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = i; } });
    if (best >= 0 && best !== picked) { onPick && onPick(best); return; }
    if (mode === 'flick') { clearInterval(timer); show ^= 1; redraw(); }
  }
  const ro = new ResizeObserver(() => { if (!el.isConnected) return ro.disconnect(); redraw(); }); ro.observe(box);
  fit(); setMode('side');
  return {
    focus(i) {                                             // centre both photos on one finding
      picked = i; const r = rows[i], at = r.a || r.b; if (!r) return;
      if (r.a) { cx = r.a.x; cy = r.a.y; off = [0, 0]; if (r.b) { const p = toA(r.b); off = [r.a.x - p[0], r.a.y - p[1]]; } }
      else { [cx, cy] = toA(r.b); }
      view = Math.max(0.07, at.d * 9); redraw();
    },
  };
}

/* A square cut-out round a point: x, y and half-width r as fractions of the long edge. */
export function crop(img, x, y, r, px, ring) {
  const L = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height), c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'); g.fillStyle = '#e6e1d6'; g.fillRect(0, 0, px, px); g.imageSmoothingQuality = 'high';
  const S = px / (2 * r * L); g.setTransform(S, 0, 0, S, px / 2 - x * L * S, px / 2 - y * L * S); g.drawImage(img, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0);
  if (ring) { const R = Math.min(px * 0.44, (ring * L * S) / 2 + px * 0.05); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = px / 60; g.beginPath(); g.arc(px / 2, px / 2, R + px / 90, 0, 7); g.stroke(); g.strokeStyle = '#1f5fa8'; g.lineWidth = px / 90; g.beginPath(); g.arc(px / 2, px / 2, R, 0, 7); g.stroke(); }
  return c;
}
