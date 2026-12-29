/* Mole Check — the page itself. Views are drawn from the address after the #.
 * The image engine is vision.js (in worker.js); storage is store.js. */
import * as store from './store.js';
import { db, isDemo, photoUrl, uid } from './store.js';
import { importPhoto, loadImage, canvasOf, pixels, qualityNotes } from './photo.js';
import { REGIONS, region, bodyMap, COVERS } from './body.js';
import { pairViewer, crop } from './viewer.js';
import { openCamera } from './camera.js';

const $ = (s, el = document) => el.querySelector(s), view = $('#view');
const esc = window.esc, toast = window.toast;
const DAY = 86400000, today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const fmt = (d, short) => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric' });
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / DAY);
const span = (n) => (n < 14 ? `${n} day${n === 1 ? '' : 's'}` : n < 60 ? `${Math.round(n / 7)} weeks` : n < 700 ? `${Math.round(n / 30.4)} months` : `${(n / 365.25).toFixed(1).replace('.0', '')} years`);
const settings = () => ({ id: 'main', every: 3, ...db.settings.get('main') });
const byDate = (a, b) => (a.taken < b.taken ? -1 : a.taken > b.taken ? 1 : a.id < b.id ? -1 : 1);
const wides = (r) => [...db.photo.values()].filter((p) => p.view === 'wide' && (!r || p.region === r)).sort(byDate);
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const mmText = (v) => (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + ' mm';
const go = (h) => { if (location.hash === h) route(); else location.hash = h; };

/* ---------- the engine, off the main thread ---------- */
const worker = new Worker('/admin/moles/worker.js', { type: 'module' });
const waiting = new Map(); let seq = 0;
worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); data.ok ? w.ok(data.out) : w.no(new Error(data.error)); };
worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('The analysis couldn’t start in this browser. Update it and try again.')); waiting.clear(); };
const engine = (op, args) => new Promise((ok, no) => { waiting.set(++seq, { ok, no }); worker.postMessage({ id: seq, op, args }); });
const pics = new Map();
const picture = (id) => { if (!pics.has(id)) { if (pics.size > 5) pics.delete(pics.keys().next().value); pics.set(id, loadImage(photoUrl(id)).catch((e) => { pics.delete(id); throw e; })); } return pics.get(id); };

/* ---------- comparing ---------- */
const checkId = (a, b) => ('c-' + a.slice(2) + '-' + b.slice(2)).slice(0, 60);

/* What to compare the chosen photos with. Two of the same place: each other.
 * Otherwise each one against the photo before it and, if that is much older,
 * the very first too: slow change hides between neighbouring photos. */
function plan(ids) {
  const sel = ids.map((i) => db.photo.get(i)).filter((p) => p && p.view === 'wide').sort(byDate);
  if (sel.length === 2 && sel[0].region === sel[1].region) return [[sel[0].id, sel[1].id]];
  const out = [];
  for (const p of sel) {
    const older = wides(p.region).filter((q) => byDate(q, p) < 0 && q.taken < p.taken);
    if (!older.length) continue;
    const prev = older[older.length - 1]; out.push([prev.id, p.id]);
    if (older[0] !== prev && days(older[0].taken, prev.taken) > 150) out.push([older[0].id, p.id]);
  }
  return out;
}
const close2 = (p, q, r = 0.007) => p && q && Math.hypot(p.x - q.x, p.y - q.y) < r;

async function runCheck(a, b, hint) {
  const [ia, ib] = await Promise.all([picture(a), picture(b)]);
  const A = pixels(canvasOf(ia, 2400)), B = pixels(canvasOf(ib, 2400));
  const out = await engine('compare', { A, B, hint });
  const id = checkId(a, b), rec = { id, a, b, at: today(), ...out };
  if (hint) rec.byHand = true;
  const recs = [];
  if (rec.ok) {
    // Answers already given about the same spot in the same photo still stand.
    const past = [...db.check.values()].filter((c) => c.ok && c.b === b).flatMap((c) => c.rows.filter((r) => r.v && r.b));
    const own = (db.check.get(id)?.rows || []).filter((r) => r.v);
    for (const r of rec.rows) { const o = own.find((q) => close2(q.b || q.a, r.b || r.a)) || past.find((q) => close2(q.b, r.b)); if (o) { r.v = o.v; if (o.mole) r.mole = o.mole; } }
    recs.push(...carry(rec));
    // One measured photo gives the scale to the next, through the moles they share.
    const pa = db.photo.get(a), pb = db.photo.get(b);
    if (pa.mm && !pb.mm) recs.push(['photo', { ...pb, mm: pa.mm * rec.scale, mmBy: 'match' }]);
    else if (pb.mm && !pa.mm) recs.push(['photo', { ...pa, mm: pb.mm / rec.scale, mmBy: 'match' }]);
  }
  await store.save(['check', rec], ...recs);
  return rec;
}
/* A tracked mole seen in one photo is the same mole at the matching place in the other. */
function carry(c) {
  const out = [];
  for (const m of db.mole.values()) {
    const sa = m.seen.find((s) => s.photo === c.a), sb = m.seen.find((s) => s.photo === c.b); if (!sa === !sb) continue;
    const r = c.rows.find((x) => x.a && x.b && !['new', 'gone', 'outside', 'unsure'].includes(x.kind) && (sa ? close2(x.a, sa) : close2(x.b, sb))); if (!r) continue;
    const s = sa ? r.b : r.a; out.push(['mole', { ...m, seen: [...m.seen, { photo: sa ? c.b : c.a, x: s.x, y: s.y, d: s.d }] }]);
  }
  return out;
}
/* A newly set scale reaches every photo matched with this one, however many steps away. */
function spreadScale(p) {
  const out = new Map([[p.id, p]]), q = [p];
  while (q.length) {
    const x = q.shift();
    for (const c of db.check.values()) {
      if (!c.ok || (c.a !== x.id && c.b !== x.id)) continue;
      const o = db.photo.get(c.a === x.id ? c.b : c.a); if (!o || out.has(o.id) || (o.mm && o.mmBy === 'set')) continue;
      const n = { ...o, mm: c.a === x.id ? x.mm * c.scale : x.mm / c.scale, mmBy: 'match' }; out.set(n.id, n); q.push(n);
    }
  }
  return [...out.values()].map((d) => ['photo', d]);
}
async function runPlan(pairs) {
  let bad = 0; const done = [];
  for (let i = 0; i < pairs.length; i++) {
    const [a, b] = pairs[i], p = db.photo.get(b);
    view.innerHTML = `<section class="panel busy"><div class="spin" aria-hidden="true"></div><h1>Comparing ${esc(region(p.region).name.toLowerCase())}</h1><p>${fmt(db.photo.get(a).taken)} against ${fmt(p.taken)}. This takes about ten seconds and happens on this device.</p>${pairs.length > 1 ? `<p class="note">${i + 1} of ${pairs.length}</p>` : ''}</section>`;
    try { done.push(await runCheck(a, b)); } catch (e) { bad++; toast(e.message, true); }
  }
  if (done.length === 1) go('#/check/' + done[0].id); else if (done.length) go('#/checks'); else { go('#/photos'); route(); }
}

/* ---------- words for findings ---------- */
const pct = (r) => Math.round(Math.abs(r - 1) * 100);
const KIND = {
  new: ['New spot', () => 'Nothing was picked out here in the earlier photo. Compare the two pictures yourself.'],
  'maybe-new': ['Possibly new', () => 'There was something much fainter here before, or the earlier photo wasn’t clear enough to say.'],
  bigger: ['Looks bigger', (r) => `${r.size > 1.9 ? `About ${r.size.toFixed(1).replace('.0', '')} times as wide` : `About ${pct(r.size)}% wider`} as before, allowing for camera distance.`.replace('wider as', 'wider than')],
  smaller: ['Looks smaller', (r) => `About ${pct(r.size)}% narrower than before, allowing for camera distance.`],
  darker: ['Looks darker', () => 'Darker against the skin around it, allowing for the light.'],
  lighter: ['Looks paler', () => 'Paler against the skin around it, allowing for the light. A removed mole can look like this.'],
  gone: ['No longer visible', () => 'It was here before. If it wasn’t removed or treated, mention it to your dermatologist.'],
};
const VERDICT = { ask: 'Ask my dermatologist', watch: 'Track it', known: 'Already known', not: 'Not a mole' };
const pink = (r) => r.b && r.b.brown < 0.32 && ['new', 'maybe-new', 'bigger', 'darker'].includes(r.kind);
const sizeOf = (s, p) => (s && s.d && p && p.mm ? mmText(s.d * p.mm) : '');
const open = (c) => (c.ok ? c.rows.filter((r) => r.top && !r.v) : []);

/* ---------- overview ---------- */
function lastFor(id) {
  const l = wides().filter((p) => p.region === id || (COVERS[p.region] || []).includes(id)); return l.length ? l[l.length - 1].taken : null;
}
function freshness(id) { const t = lastFor(id); if (!t) return 'none'; return days(t, today()) > settings().every * 30.5 ? 'due' : 'ok'; }
const freshWord = { none: 'no photo yet', due: 'due a new photo', ok: 'up to date' };
const moleDots = () => [...db.mole.values()].filter((m) => m.seen.length || m.region).map((m) => {
  const s = m.seen[m.seen.length - 1], p = s && db.photo.get(s.photo), L = p && Math.max(p.w, p.h);
  return { id: m.id, title: m.name, region: p ? p.region : m.region, fx: p ? (s.x * L) / p.w : 0.5, fy: p ? (s.y * L) / p.h : 0.5, cls: m.status === 'ask' ? 'ask' : m.status === 'gone' ? 'past' : '' };
});

function urgent() {
  return `<aside class="urgent"><h2>Don’t wait for your next appointment if</h2><ul><li>a mole is changing over weeks, bleeding, crusting, or sore</li><li>a lump is firm, raised and growing, whatever its colour, even pink or skin-coloured</li><li>a sore or scaly patch hasn’t healed in four weeks</li><li>one mole looks unlike all your others, or you are simply worried</li></ul><p>Call your dermatology team or GP and say what has changed.</p></aside>`;
}

function home() {
  const photos = wides(), s = settings(), checks = [...db.check.values()], todo = checks.filter((c) => open(c).length || !c.ok).sort((a, b) => (a.at < b.at ? 1 : -1));
  if (!photos.length && !db.mole.size) return `
    <section class="hello"><div><h1>Keep an eye on your moles between appointments</h1>
      <p class="lead">Photograph your skin the same way every few months. Mole Check lines the new photos up with the old ones and points out what looks new or different, so you can show your dermatologist.</p>
      <p class="btns"><a class="btn" href="#/add">Add your first photos</a> ${isDemo ? '' : '<a class="btn secondary" href="/admin/moles/?demo=1">See an example</a>'}</p></div>
      <ol class="steps"><li><b>Take a first set.</b> These become the baseline that later photos are compared with. Ideally do it just after a skin check, when a professional has looked at everything.</li><li><b>Repeat them.</b> Same place, same pose, same light. The camera here can show your last photo faintly on screen to line up with.</li><li><b>Look through the differences.</b> You decide what matters: track it, ask about it, or dismiss it.</li><li><b>Take the summary with you.</b> One page to print or save as a PDF, with photos side by side.</li></ol></section>${urgent()}`;
  const asks = [...db.mole.values()].filter((m) => m.status === 'ask'), due = [...new Set(photos.map((p) => p.region))].filter((r) => freshness(r) === 'due');
  const latest = photos[photos.length - 1];
  return `<div class="cols"><section class="panel mapcard"><h1>Your skin</h1><p class="note">Tap a part to see or add its photos.</p>
      ${bodyMap({ state: (id) => 's-' + freshness(id), label: (id) => freshWord[freshness(id)], dots: moleDots() })}
      <ul class="key"><li><i class="k ok"></i>Up to date</li><li><i class="k due"></i>Due</li><li><i class="k none"></i>No photo yet</li><li><i class="k dot"></i>Tracked mole</li><li><i class="k dot ask"></i>To ask about</li></ul></section>
    <div><section class="panel"><h2 class="h">To look at</h2>${todo.length ? `<ul class="rows">${todo.slice(0, 6).map(checkRow).join('')}</ul>` : `<p>${checks.length ? 'You have been through every finding.' : 'No comparisons yet. Take a second photo of the same place, or pick one in Photos, to compare.'}</p>`}
        ${checks.length ? '<p class="more"><a href="#/checks">All comparisons</a></p>' : ''}</section>
      <section class="panel"><h2 class="h">Next check</h2>
        <p>${due.length ? `<b>${count(due.length, 'area is', 'areas are')} due:</b> ${due.slice(0, 5).map((r) => esc(region(r).name)).join(', ')}${due.length > 5 ? ' and more' : ''}.` : latest ? `Latest photos ${fmt(latest.taken)}. Next due ${fmt(new Date(+new Date(latest.taken) + s.every * 30.5 * DAY).toISOString().slice(0, 10))}.` : 'Add wide photos of each area to start.'}</p>
        <div class="grid2"><div><label class="f" for="every">Photograph every</label><select class="f" id="every">${[1, 2, 3, 6].map((n) => `<option value="${n}"${n === +s.every ? ' selected' : ''}>${n === 1 ? 'month' : n + ' months'}</option>`).join('')}</select></div>
        <div><label class="f" for="appt">Next appointment</label><input class="f" type="date" id="appt" value="${esc(s.next || '')}"></div></div>
        <p class="btns"><a class="btn" href="#/add">Add photos</a> <a class="btn secondary" href="#/report">Prepare for appointment${asks.length ? ` (${asks.length})` : ''}</a></p>
        <p class="note">Look over your whole skin each month as well, including the places you don’t photograph. Your dermatologist may suggest different timing.</p></section>${urgent()}</div></div>`;
}
const checkRow = (c) => {
  const a = db.photo.get(c.a), b = db.photo.get(c.b), n = open(c).length; if (!a || !b) return '';
  return `<li><a href="#/check/${c.id}"><img src="${photoUrl(b.id, 'thumb')}" alt=""><span><b>${esc(region(b.region).name)}</b><small>${fmt(a.taken, 1)} to ${fmt(b.taken, 1)}</small></span><em class="${!c.ok || n ? 'on' : ''}">${!c.ok ? 'Couldn’t line up' : n ? `${n} to look at` : 'Done'}</em></a></li>`;
};
const checksView = () => { const l = [...db.check.values()].sort((a, b) => (a.at < b.at ? 1 : -1) || (a.id < b.id ? 1 : -1)); return `<h1>Comparisons</h1><section class="panel">${l.length ? `<ul class="rows">${l.map(checkRow).join('')}</ul>` : '<p>None yet. Choose photos in <a href="#/photos">Photos</a> to compare.</p>'}</section>`; };

/* ---------- adding photos ---------- */
let drafts = [], addTo = 'back-whole';
const opts = (sel) => REGIONS.map((r) => `<option value="${r.id}"${r.id === sel ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
function addView() {
  const r = region(addTo), prev = wides(addTo).pop();
  return `<h1>Add photos</h1><div class="cols add"><section class="panel"><h2 class="h">1. Which part?</h2>${bodyMap({ state: (id) => (id === addTo || (COVERS[addTo] || []).includes(id) ? 's-on' : 's-' + freshness(id)), label: (id) => freshWord[freshness(id)] })}
      <label class="f" for="add-region">Or choose from the list</label><select class="f" id="add-region">${opts(addTo)}</select></section>
    <div><section class="panel"><h2 class="h">2. Take or choose photos: ${esc(r.name.toLowerCase())}</h2><p>${esc(r.tip)}</p>
        ${prev ? `<div class="prev"><img src="${photoUrl(prev.id, 'thumb')}" alt="Your last photo of this area"><p>Match your last one, from ${fmt(prev.taken)}: same distance, same pose, same light.</p></div>` : ''}
        <p class="btns"><button class="btn" data-act="camera">${prev ? 'Line up with the camera' : 'Use the camera'}</button><label class="btn secondary filebtn">Choose photos<input type="file" accept="image/*" multiple id="files"></label></p>
        <ul class="tips"><li>Daylight or an evenly lit room. No flash if you can avoid it.</li><li>Plain background, camera square-on, in focus.</li><li>Lay a ruler or a coin on the skin in one photo, and Mole Check can give sizes in millimetres.</li></ul></section>
      ${drafts.length ? `<section class="panel"><h2 class="h">3. Check and save</h2><ul class="drafts">${drafts.map((d, i) => `<li><img src="${d.url || ''}" alt=""><div>${d.error ? `<p class="err">${esc(d.error)}</p>` : `<div class="grid2"><div><label class="f" for="dr${i}">Part</label><select class="f" id="dr${i}" data-draft="${i}" data-k="region">${opts(d.region)}</select></div><div><label class="f" for="dt${i}">Date taken</label><input class="f" id="dt${i}" type="date" max="${today()}" value="${d.taken || ''}" data-draft="${i}" data-k="taken"></div></div>${d.busy ? '<p class="note">Checking the photo…</p>' : d.notes.length ? d.notes.map((n) => `<p class="warn">${esc(n.t)}</p>`).join('') : '<p class="good">Sharp and well lit</p>'}`}<button class="link-btn" data-act="undraft" data-i="${i}">Remove</button></div></li>`).join('')}</ul>
        <p class="btns"><button class="btn" data-act="save-compare"${drafts.some((d) => d.busy) ? ' disabled' : ''}>Save and compare</button><button class="btn secondary" data-act="save"${drafts.some((d) => d.busy) ? ' disabled' : ''}>Save only</button></p></section>` : ''}</div></div>`;
}
async function takeFiles(files, reg = addTo) {
  for (const f of files) {
    const d = { region: reg, busy: true, notes: [], url: '' }; drafts.push(d); if (location.hash === '#/add') render();
    try {
      const p = await importPhoto(f); Object.assign(d, p, { taken: p.taken || today(), noDate: !p.taken && f.name !== 'camera.jpg', url: URL.createObjectURL(p.thumb) }); if (location.hash === '#/add') render();
      const q = await engine('check', { img: pixels(p.small) }); delete d.small; d.notes = qualityNotes(q); if (d.noDate) d.notes.push({ t: 'This photo doesn’t say when it was taken. Check the date above.' }); d.focus = Math.round(q.focus * 1000) / 1000;
    } catch (e) { d.error = e.message; }
    d.busy = false; if (location.hash === '#/add') render();
  }
}
async function saveDrafts(compare) {
  const ready = drafts.filter((d) => !d.error && !d.busy), ids = [];
  if (!ready.length) return toast('There is nothing to save yet', true);
  if (ready.some((d) => !d.taken)) return toast('Give each photo a date', true);
  view.innerHTML = '<section class="panel busy"><div class="spin" aria-hidden="true"></div><h1>Saving your photos</h1></section>';
  try {
    for (const d of ready) {
      await store.addPhoto({ id: d.id, view: 'wide', region: d.region, taken: d.taken, w: d.w, h: d.h, focus: d.focus }, d.full, d.thumb);
      ids.push(d.id); drafts = drafts.filter((x) => x !== d);
    }
  } catch (e) { toast(e.message, true); return render(); }
  const pairs = compare ? plan(ids) : [];
  if (pairs.length) return runPlan(pairs);
  toast(compare ? 'Saved. There is no earlier photo of the same place to compare with yet.' : 'Saved'); go('#/photos');
}

/* ---------- photo library ---------- */
const picked = new Set(); let only = '';
function photosView() {
  const all = wides(), regs = REGIONS.filter((r) => all.some((p) => p.region === r.id)); if (only && !regs.some((r) => r.id === only)) only = '';
  const shown = regs.filter((r) => !only || r.id === only), n = [...picked].filter((i) => db.photo.has(i)), pairs = plan(n);
  if (!all.length) return '<h1>Photos</h1><section class="panel"><p>No photos yet.</p><p class="btns"><a class="btn" href="#/add">Add photos</a></p></section>';
  return `<div class="titlebar"><h1>Photos</h1><label>Show <select id="only"><option value="">all areas</option>${regs.map((r) => `<option value="${r.id}"${r.id === only ? ' selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label></div>
    <p class="sub">Tick one photo to compare it with earlier ones of the same place, or tick two to compare them with each other.</p>
    ${shown.map((r) => `<section class="lib"><h2 class="h">${esc(r.name)}</h2><ul class="grid">${wides(r.id).reverse().map((p) => `<li class="${picked.has(p.id) ? 'sel' : ''}"><a href="#/photo/${p.id}"><img loading="lazy" src="${photoUrl(p.id, 'thumb')}" alt="${esc(r.name)}, ${fmt(p.taken)}"></a><label><input type="checkbox" data-pick="${p.id}"${picked.has(p.id) ? ' checked' : ''}> ${fmt(p.taken, 1)}</label></li>`).join('')}</ul></section>`).join('')}
    <div class="actbar${n.length ? ' up' : ''}" ${n.length ? '' : 'hidden'}><span>${count(n.length, 'photo')} ticked. ${pairs.length ? (pairs.length === 1 ? `${fmt(db.photo.get(pairs[0][0]).taken, 1)} against ${fmt(db.photo.get(pairs[0][1]).taken, 1)}.` : count(pairs.length, 'comparison') + '.') : 'There is no earlier photo of the same place to compare with.'}</span><button class="btn secondary" data-act="unpick">Clear</button><button class="btn" data-act="analyse"${pairs.length ? '' : ' disabled'}>Compare</button></div>`;
}

/* ---------- one photo: track a mole, set the scale ---------- */
const COINS = [['5p', 18], ['1p', 20.3], ['20p', 21.4], ['£1', 23.4], ['10p', 24.5], ['2p', 25.9], ['50p', 27.3], ['£2', 28.4]];
let tool = 'look', zoom = 1, taps = [];
function photoView(id) {
  const p = db.photo.get(id); if (!p) return missing(); const L = Math.max(p.w, p.h), at = (s) => `left:${((s.x * L) / p.w) * 100}%;top:${((s.y * L) / p.h) * 100}%`;
  const here = [...db.mole.values()].map((m) => ({ m, s: m.seen.find((s) => s.photo === id) })).filter((x) => x.s), cmp = [...db.check.values()].filter((c) => c.a === id || c.b === id), pairs = plan([id]);
  return `<p class="crumb"><a href="#/photos">Photos</a></p><div class="titlebar"><h1>${esc(region(p.region).name)}, ${fmt(p.taken)}</h1></div>
    <div class="pv-bar"><div class="seg" role="group" aria-label="Tool"><button data-act="tool" data-t="look" aria-pressed="${tool === 'look'}">Look</button><button data-act="tool" data-t="track" aria-pressed="${tool === 'track'}">Track a mole</button><button data-act="tool" data-t="scale" aria-pressed="${tool === 'scale'}">Set the scale</button></div>
      <div class="pv-right"><button class="ib" data-act="zoom" data-d="1" aria-label="Zoom in">+</button><button class="ib" data-act="zoom" data-d="-1" aria-label="Zoom out">&minus;</button></div></div>
    ${tool === 'track' ? '<p class="toolnote">Tap the middle of a mole to start tracking it. Zoom in first if it’s small.</p>' : ''}
    ${tool === 'scale' ? `<div class="toolnote"><p>Tap both ends of something you know the size of: two marks on a ruler, or straight across a coin.${taps.length ? ` ${taps.length} of 2 marked.` : ''}</p><p class="inline"><label>That distance is <select id="coin"><option value="10">10 mm on a ruler</option><option value="20">20 mm on a ruler</option><option value="50">50 mm on a ruler</option>${COINS.map(([n, d]) => `<option value="${d}">across a ${n} coin (${d} mm)</option>`).join('')}</select></label> <button class="btn small" data-act="scale-save"${taps.length === 2 ? '' : ' disabled'}>Use this scale</button></p></div>` : ''}
    <div class="one t-${tool}"><div class="one-in" style="width:${zoom * 100}%"><img id="one" src="${photoUrl(id)}" alt="${esc(region(p.region).name)}, ${fmt(p.taken)}" draggable="false">
      ${here.map(({ m, s }) => `<a class="pin ${m.status}" style="${at(s)}" href="#/mole/${m.id}" title="${esc(m.name)}"><span>${esc(m.name)}</span></a>`).join('')}${taps.map((t) => `<i class="tap" style="${at(t)}"></i>`).join('')}</div></div>
    <div class="cols"><section class="panel"><h2 class="h">About this photo</h2><div class="grid2"><div><label class="f" for="p-region">Part</label><select class="f" id="p-region">${opts(p.region)}</select></div><div><label class="f" for="p-taken">Date taken</label><input class="f" type="date" id="p-taken" value="${p.taken}" max="${today()}"></div></div>
        <p>${p.mm ? `Scale: the photo is about ${Math.round(p.mm / 10)} cm along its long side${p.mmBy === 'match' ? ', worked out from a photo it was matched with' : ''}. Sizes are approximate where skin curves away.` : 'No scale set, so sizes can only be compared, not given in millimetres.'}</p>
        <p class="btns"><button class="btn danger small" data-act="del-photo" data-id="${id}">Delete photo</button></p></section>
      <section class="panel"><h2 class="h">Comparisons</h2>${cmp.length ? `<ul class="rows">${cmp.map(checkRow).join('')}</ul>` : '<p>Not compared yet.</p>'}${pairs.length ? `<p class="btns"><button class="btn" data-act="analyse-one" data-id="${id}">Compare with earlier photos</button></p>` : ''}</section></div>`;
}
async function trackAt(p, x, y) {                          // x, y as fractions of the long edge
  const img = await picture(p.id), R = 0.035, c = crop(img, x, y, R, 400), m = await engine('lesion', { img: pixels(c), opt: { seed: [200, 200], level: 0.3 } });
  let s = { photo: p.id, x, y, d: 0.012 };
  if (m.ok && Math.hypot(m.cx / m.f - 200, m.cy / m.f - 200) < Math.max(40, m.d)) { const k = (2 * R) / 400; s = { photo: p.id, x: x + (m.cx / m.f - 200) * k, y: y + (m.cy / m.f - 200) * k, d: m.d * k }; }
  const dup = [...db.mole.values()].find((q) => q.seen.some((t) => t.photo === p.id && close2(t, s, 0.008))); if (dup) return dup;
  return newMole(s, p.region);
}
function newMole(s, reg, status = 'watch', extra = {}) {
  const n = [...db.mole.values()].filter((m) => m.region === reg).length + 1;
  return { id: uid('m'), name: `${region(reg).name} ${n}`, region: reg, status, note: '', since: today(), seen: [s], checks: [], fresh: true, ...extra };
}

/* ---------- a comparison ---------- */
let viewer = null, focusOn = -1;
function checkView(id) {
  const c = db.check.get(id); if (!c) return missing(); const a = db.photo.get(c.a), b = db.photo.get(c.b); if (!a || !b) return missing('One of these photos has been deleted.');
  const name = region(b.region).name, gap = span(days(a.taken, b.taken));
  const head = `<p class="crumb"><a href="#/checks">Comparisons</a></p><h1>${esc(name)}</h1><p class="sub">${fmt(a.taken)} against ${fmt(b.taken)}, ${gap} apart</p>`;
  if (!c.ok || handMode) return head + byHand(c, a, b);
  const top = c.rows.filter((r) => r.top), left = open(c).length, minor = c.rows.filter((r) => !r.top && KIND[r.kind]), dim = c.rows.filter((r) => ['unsure', 'outside'].includes(r.kind)).length, same = c.rows.filter((r) => r.kind === 'same').length;
  const blur = c.focus.some((f) => f < 0.13), weak = c.quality !== 'good';
  return `${head}
    <div class="sum"><p><b>${top.length ? `${count(top.length, 'difference stands', 'differences stand')} out.` : 'No differences stood out.'}</b> ${same} spots looked the same in both.${top.length ? '' : ' That isn’t an all-clear: small, pale and skin-coloured spots can be missed.'}</p>
      <p class="note">Lined up using ${c.byHand ? 'the moles you tapped' : `${c.matched} matching marks on your skin`}${weak ? '. Check that the photos really do line up: “Flick between” shows it best' : ''}.${blur ? ' One of the photos is soft, which hides small changes.' : ''} <button class="link-btn" data-act="hand">Line up by hand</button></p></div>
    <div id="pair"></div>
    ${top.length ? `<h2 class="h find-h">Look at these${left && left < top.length ? ` (${left} left)` : ''}</h2><ul class="finds">${top.map((r) => findCard(c, r, a, b)).join('')}</ul>` : ''}
    <details class="panel" id="minor"><summary>${count(minor.length, 'smaller or fainter difference')}</summary><p class="note">Mostly freckles, marks and tricks of the light. Skim them for anything you recognise as a change.</p><ul class="finds small">${minor.slice(0, 80).map((r) => findCard(c, r, a, b, true)).join('')}</ul>${minor.length > 80 ? `<p class="note">The ${minor.length - 80} faintest aren’t shown.</p>` : ''}</details>
    ${dim ? `<p class="note">${count(dim, 'spot')} couldn’t be compared, because that skin was out of frame, turned away, or had too few marks nearby. Look at those edges by eye.</p>` : ''}
    <p class="note">In wide photos, growth of less than about half is usually missed. For one you’re concerned about, add close-ups on its own page.</p>`;
}
function findCard(c, r, a, b, small) {
  const i = c.rows.indexOf(r), [t, why] = KIND[r.kind], n = r.top ? c.rows.filter((x) => x.top).indexOf(r) + 1 : 0, sa = !['new', 'gone', 'maybe-new'].includes(r.kind) ? sizeOf(r.a, a) : r.kind === 'gone' ? sizeOf(r.a, a) : '', sb = r.kind !== 'gone' ? sizeOf(r.b, b) : '';
  const m = r.mole && db.mole.get(r.mole);
  return `<li class="find${r.v ? ' done' : ''}" data-row="${i}"><button class="pics" data-act="show" data-i="${i}" aria-label="Show ${n ? 'number ' + n : 'this'} in the photos"><canvas data-crop="a" data-i="${i}" width="10" height="10"></canvas><canvas data-crop="b" data-i="${i}" width="10" height="10"></canvas><span>${fmt(a.taken, 1)}${sa ? '<br>' + sa : ''}</span><span>${fmt(b.taken, 1)}${sb ? '<br>' + sb : ''}</span></button>
    <div><h3>${n ? `<i>${n}</i>` : ''}${t}</h3>${small ? '' : `<p>${why(r)}</p>${pink(r) ? '<p class="note">Pink or red, so it may be a spot, bite or scratch. Look again in four weeks and get it seen if it’s still there or growing.</p>' : ''}`}
    ${r.v ? `<p class="said">${m ? `<a href="#/mole/${m.id}">${esc(m.name)}</a>: ` : ''}${VERDICT[r.v].toLowerCase()} <button class="link-btn" data-act="verdict" data-i="${i}" data-v="">Change</button></p>` : `<div class="vs">${Object.entries(VERDICT).map(([k, w]) => `<button class="${k === 'ask' ? 'main' : ''}" data-act="verdict" data-i="${i}" data-v="${k}">${w}</button>`).join('')}</div>`}</div></li>`;
}
async function drawCrops(c) {
  const [ia, ib] = await Promise.all([picture(c.a), picture(c.b)]).catch((e) => { toast(e.message, true); return []; }); if (!ib) return;
  const put = (cv) => {
    const r = c.rows[cv.dataset.i], w = cv.dataset.crop, s = r[w], px = Math.round((cv.clientWidth || 130) * (devicePixelRatio || 1)); if (!s) return;
    const base = Math.max(0.016, (r.a ? r.a.d : r.b.d * c.scale) * 2.2, r.b && r.b.d ? r.b.d * c.scale * 2.2 : 0), k = crop(w === 'a' ? ia : ib, s.x, s.y, w === 'a' ? base : base / c.scale, px);
    cv.width = cv.height = px; cv.getContext('2d').drawImage(k, 0, 0);
  };
  const io = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { io.unobserve(e.target); put(e.target); } }), { rootMargin: '300px' });
  view.querySelectorAll('canvas[data-crop]').forEach((x) => io.observe(x));
}
async function mountCheck(id) {
  const c = db.check.get(id); if (!c || !c.ok || handMode || !$('#pair')) return; const a = db.photo.get(c.a), b = db.photo.get(c.b); drawCrops(c); let n = 0;
  const el = $('#pair');
  try { viewer = await pairViewer(el, { urlA: photoUrl(c.a), urlB: photoUrl(c.b), labelA: fmt(a.taken, 1), labelB: fmt(b.taken, 1), m: c.m, rows: c.rows.map((r) => ({ a: r.a, b: r.b, n: r.top ? ++n : 0 })), onPick: (i) => { focusRow(i); const li = view.querySelector(`[data-row="${i}"]`); if (li) li.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }); }
  catch (e) { el.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function focusRow(i) { focusOn = i; if (viewer) viewer.focus(i); view.querySelectorAll('.find').forEach((l) => l.classList.toggle('now', +l.dataset.row === i)); }

async function verdict(c, i, v) {
  const row = { ...c.rows[i] }, recs = []; const old = row.mole && db.mole.get(row.mole); delete row.v; delete row.mole;
  if (v) row.v = v;
  if (v === 'ask' || v === 'watch') {
    const side = row.kind === 'gone' ? ['a', c.a] : ['b', c.b], s = row[side[0]], reg = db.photo.get(side[1]).region;
    let m = old || [...db.mole.values()].find((q) => q.seen.some((t) => t.photo === side[1] && close2(t, s, 0.008)));
    if (m) m = { ...m, status: v }; else {
      m = newMole({ photo: side[1], x: s.x, y: s.y, d: s.d }, reg, v, { found: { kind: row.kind, from: db.photo.get(c.a).taken, to: db.photo.get(c.b).taken } }); delete m.fresh;
      if (row.a && row.b && !['new', 'gone', 'maybe-new'].includes(row.kind)) m.seen.unshift({ photo: c.a, x: row.a.x, y: row.a.y, d: row.a.d });
      else m.place = row.kind === 'gone' ? { photo: c.b, x: row.b.x, y: row.b.y } : { photo: c.a, x: row.a.x, y: row.a.y };
    }
    row.mole = m.id; recs.push(['mole', m]);
  }
  const rows = c.rows.slice(); rows[i] = row; await store.save(['check', { ...c, rows }], ...recs);
}

/* ---------- lining up by hand ---------- */
let handMode = false, handPts = [];
function byHand(c, a, b) {
  const nA = handPts.filter((p) => p.a).length, nB = handPts.filter((p) => p.b).length, both = Math.min(nA, nB), dots = (w, p) => handPts.map((q, i) => q[w] ? `<i class="tap n" style="left:${((q[w][0] * Math.max(p.w, p.h)) / p.w) * 100}%;top:${((q[w][1] * Math.max(p.w, p.h)) / p.h) * 100}%">${i + 1}</i>` : '').join('');
  return `<section class="panel"><h2 class="h">${c.ok ? 'Line the photos up by hand' : 'These two didn’t line up by themselves'}</h2>
    <p>${c.ok ? '' : `${c.why === 'few' ? 'There weren’t enough marks on the skin to match.' : 'The marks in one didn’t match the other well enough to be sure.'} That can happen with few moles, a different pose, or a different part of the body. If they do show the same skin, you can help. `}Tap a mole in the earlier photo, then the same mole in the later one. Do this for three or more, spread well apart.</p>
    <div class="hand"><div class="one-in" data-side="a"><img src="${photoUrl(a.id)}" alt="${fmt(a.taken)}" draggable="false"><b>${fmt(a.taken, 1)}</b>${dots('a', a)}</div><div class="one-in" data-side="b"><img src="${photoUrl(b.id)}" alt="${fmt(b.taken)}" draggable="false"><b>${fmt(b.taken, 1)}</b>${dots('b', b)}</div></div>
    <p class="toolnote">${nA === nB ? `Tap mole ${nA + 1} in the earlier photo.` : `Now tap the same mole, ${nB + 1}, in the later photo.`}</p>
    <p class="btns"><button class="btn" data-act="hand-go"${both >= 3 && nA === nB ? '' : ' disabled'}>Compare using these</button><button class="btn secondary" data-act="hand-undo"${handPts.length ? '' : ' disabled'}>Undo last</button>${c.ok ? '<button class="btn secondary" data-act="hand-off">Cancel</button>' : ''}</p></section>`;
}

/* ---------- moles ---------- */
const STATUS = { ask: 'To ask about', watch: 'Tracking', seen: 'Checked by a professional', gone: 'Removed' };
function molesView() {
  const l = [...db.mole.values()].sort((a, b) => (a.status === 'ask' ? 0 : a.status === 'gone' ? 2 : 1) - (b.status === 'ask' ? 0 : b.status === 'gone' ? 2 : 1) || (a.name < b.name ? -1 : 1));
  return `<h1>Moles</h1><p class="sub">The ones you’re tracking or want to ask about. To add one, open a <a href="#/photos">photo</a> and choose “Track a mole”.</p>${l.length ? `<ul class="mgrid">${l.map((m) => `<li><a href="#/mole/${m.id}"><canvas data-mole-pic="${m.id}" width="10" height="10"></canvas><b>${esc(m.name)}</b><span class="tag ${m.status}">${STATUS[m.status]}</span></a></li>`).join('')}</ul>` : '<section class="panel"><p>None yet.</p></section>'}`;
}
async function drawMole(cv, s, ring) { const p = db.photo.get(s.photo); if (!p) return; try { const img = await picture(s.photo), px = Math.round((cv.clientWidth || 160) * (devicePixelRatio || 1)), k = p.view === 'close' ? crop(img, img.naturalWidth / 2 / Math.max(img.naturalWidth, img.naturalHeight), img.naturalHeight / 2 / Math.max(img.naturalWidth, img.naturalHeight), 0.4, px) : crop(img, s.x, s.y, Math.max(0.016, (s.d || 0.01) * 2.2), px, ring && s.d); cv.width = cv.height = px; cv.getContext('2d').drawImage(k, 0, 0); } catch { /* leave blank */ } }
const Q = [
  ['size', 2, 'It has changed size'], ['shape', 2, 'Its shape is irregular, or has become so'], ['colour', 2, 'Its colour is uneven, or has changed'],
  ['wide', 1, 'It is 7 mm or more across'], ['red', 1, 'It is inflamed'], ['ooze', 1, 'It oozes, crusts or bleeds'], ['feel', 1, 'It itches, hurts or feels different'],
];
const FLAGS = [['lump', 'It’s a firm, raised lump that is growing'], ['heal', 'It’s a sore that hasn’t healed in four weeks'], ['duck', 'It looks unlike all my other moles']];
const score = (k) => Q.reduce((s, [id, n]) => s + (k.ticks.includes(id) ? n : 0), 0);
function advice(k) {
  const s = score(k), f = FLAGS.some(([id]) => k.ticks.includes(id));
  if (s >= 3 || f) return ['now', `Contact your dermatology team or GP now. Don’t wait for your next appointment.${s >= 3 ? ` Your answers score ${s} on the checklist UK guidance gives GPs. At 3 or more, a suspicious pigmented mole should be referred urgently.` : ''} Most moles that get checked turn out to be harmless, but this needs a professional to look at it.`];
  if (s) return ['soon', 'Show this at your next appointment. If it changes again, or you’re worried, call sooner.'];
  return ['ok', 'Nothing ticked today. Keep comparing it, and answer again if anything changes.'];
}
const closeups = (m) => [...db.photo.values()].filter((p) => p.view === 'close' && p.mole === m.id).sort(byDate);
let cu = null;
function moleView(id) {
  const m = db.mole.get(id); if (!m) return missing();
  const seen = m.seen.filter((s) => db.photo.has(s.photo)).map((s) => ({ ...s, p: db.photo.get(s.photo) })).sort((x, y) => byDate(x.p, y.p)), cl = closeups(m), last = m.checks[m.checks.length - 1], adv = last && advice(last);
  const sized = seen.filter((s) => s.p.mm);
  return `<p class="crumb"><a href="#/moles">Moles</a></p><div class="titlebar"><h1>${esc(m.name)}</h1><span class="tag ${m.status}">${STATUS[m.status]}</span></div>
    ${m.found ? `<p class="sub">${KIND[m.found.kind][0]} between ${fmt(m.found.from)} and ${fmt(m.found.to)}</p>` : ''}
    <section class="panel"><h2 class="h">In your photos</h2><ul class="film">${m.place && db.photo.has(m.place.photo) && m.found && m.found.kind !== 'gone' ? `<li><canvas data-place width="10" height="10"></canvas><b>${fmt(db.photo.get(m.place.photo).taken, 1)}</b><span>same place, earlier</span></li>` : ''}${seen.map((s, i) => `<li><a href="#/photo/${s.photo}"><canvas data-seen="${i}" width="10" height="10"></canvas><b>${fmt(s.p.taken, 1)}</b>${s.p.mm ? `<span>${mmText(s.d * s.p.mm)}</span>` : ''}</a></li>`).join('')}</ul>
      ${sized.length ? '<p class="note">Sizes from wide photos are approximate, to within about a fifth.</p>' : '<p class="note">Set the scale on one of these photos to see sizes in millimetres.</p>'}</section>
    <section class="panel" id="closeups"><h2 class="h">Close-ups</h2><p>Close-ups show change far better than wide photos. Fill about a third of the frame with the mole, hold the camera square-on, and lay a ruler or coin beside it, level with the skin.</p>
      ${cl.length ? `<ul class="film">${cl.map((p) => `<li><img src="${photoUrl(p.id, 'thumb')}" alt="Close-up, ${fmt(p.taken)}"><b>${fmt(p.taken, 1)}</b><button class="link-btn" data-act="del-close" data-id="${p.id}">Delete</button></li>`).join('')}</ul>` : ''}
      <p class="btns"><label class="btn secondary filebtn">Add a close-up<input type="file" accept="image/*" id="close-file"></label></p><div id="cu">${cl.length ? closeupHtml(cl) : ''}</div></section>
    <div class="cols"><section class="panel"><h2 class="h">How is it today?</h2><form id="ask"><fieldset><legend class="note">Tick anything that’s true</legend>${Q.map(([k, , t]) => `<label class="ck"><input type="checkbox" value="${k}"> <span>${t}${k === 'wide' && sized.length ? ` <small class="note">(about ${mmText(sized[sized.length - 1].d * sized[sized.length - 1].p.mm)} in your last photo)</small>` : ''}</span></label>`).join('')}${FLAGS.map(([k, t]) => `<label class="ck"><input type="checkbox" value="${k}"> ${t}</label>`).join('')}</fieldset><p class="btns"><button class="btn">Save today’s answers</button></p></form>
        ${last ? `<div class="adv ${adv[0]}"><b>${fmt(last.at)}</b><p>${adv[1]}</p>${last.ticks.length ? `<p class="note">You ticked: ${[...Q.map((q) => [q[0], q[2]]), ...FLAGS].filter(([k]) => last.ticks.includes(k)).map((x) => x[1].toLowerCase()).join('; ')}.</p>` : ''}</div>` : ''}</section>
      <section class="panel"><h2 class="h">Details</h2><label class="f" for="m-name">Name</label><input class="f" id="m-name" value="${esc(m.name)}" maxlength="80"><label class="f" for="m-status">Status</label><select class="f" id="m-status">${Object.entries(STATUS).map(([k, t]) => `<option value="${k}"${k === m.status ? ' selected' : ''}>${t}</option>`).join('')}</select>
        <label class="f" for="m-note">Notes and questions</label><textarea class="f" id="m-note" maxlength="2000" placeholder="What your dermatologist said, what you want to ask">${esc(m.note)}</textarea><p class="btns"><button class="btn danger small" data-act="del-mole" data-id="${id}">Stop tracking</button></p></section></div>`;
}
/* Close-up measuring */
const WOBBLE = { size: 0.16, shade: 0.2, asymmetry: 0.08, irregular: 0.1, variety: 0.1 };   // 95% of repeat photos of an unchanged mole stay within this
function closeupHtml(cl) {
  const o = (sel) => cl.map((p) => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${fmt(p.taken, 1)}</option>`).join('');
  if (!cu || !cl.some((p) => p.id === cu.b)) cu = { a: cl.length > 1 ? cl[0].id : null, b: cl[cl.length - 1].id };
  if (cl.length > 1 && !cl.some((p) => p.id === cu.a)) cu.a = cl[0].id;
  const pane = (w, id) => `<div class="cu-p"><canvas data-cu="${w}" width="10" height="10"></canvas><label class="f">${cl.length > 1 ? `<select data-cusel="${w}" aria-label="${w === 'a' ? 'Earlier' : 'Later'} close-up">${o(id)}</select>` : fmt(db.photo.get(id).taken)}</label><label class="f">Outline: tighter to looser<input type="range" min="0" max="100" value="${100 - Math.round((db.photo.get(id).level ?? 0.25) * 100)}" data-culev="${id}"></label><button class="btn small secondary" data-act="cu-scale" data-id="${id}">${db.photo.get(id).mm ? 'Change scale' : 'Set scale'}</button></div>`;
  return `<div class="cu">${cu.a ? pane('a', cu.a) : ''}${pane('b', cu.b)}</div><div id="cu-out" aria-live="polite"></div>`;
}
let cuTap = null;
async function mountCloseup() {
  if (!$('.cu')) return; const out = $('#cu-out'), res = {};
  for (const w of ['a', 'b']) {
    const cv = $(`[data-cu="${w}"]`); if (!cv) continue; const p = db.photo.get(cu[w]);
    try {
      const img = await picture(p.id), c = canvasOf(img, 1000), k = Math.max(c.width, c.height), r = await engine('lesion', { img: pixels(c), opt: { level: p.level ?? 0.25, seed: p.seed ? [p.seed[0] * k, p.seed[1] * k] : undefined } });
      cv.width = c.width; cv.height = c.height; const g = cv.getContext('2d'); g.drawImage(c, 0, 0); if (r.ok) { res[w] = { r, mm: p.mm ? k / p.mm : null, p }; outline(g, r); }
      if (cuTap && cuTap.id === p.id) { g.fillStyle = '#c4622d'; for (const t of cuTap.pts) { g.beginPath(); g.arc(t[0] * k, t[1] * k, k / 90, 0, 7); g.fill(); } }
      cv.onclick = (e) => { const b = cv.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * c.width / k, y = ((e.clientY - b.top) / b.height) * c.height / k; cuClick(p, [x, y]); };
    } catch (e) { out.innerHTML = `<p class="err">${esc(e.message)}</p>`; return; }
  }
  const scaling = cuTap ? `<div class="toolnote"><p>Tap both ends of a known length in the ${fmt(db.photo.get(cuTap.id).taken, 1)} close-up. ${cuTap.pts.length} of 2 marked.</p><p class="inline"><label>That distance is <select id="cu-coin"><option value="5">5 mm on a ruler</option><option value="10" selected>10 mm on a ruler</option><option value="20">20 mm on a ruler</option>${COINS.map(([n, d]) => `<option value="${d}">across a ${n} coin</option>`).join('')}</select></label> <button class="btn small" data-act="cu-scale-save"${cuTap.pts.length === 2 ? '' : ' disabled'}>Use this scale</button> <button class="link-btn" data-act="cu-scale-off">Cancel</button></p></div>` : '<p class="note">If the outline is on the wrong thing, tap the middle of the mole. If it’s too tight or loose, move the slider. Use the same setting for both.</p>';
  const { a, b } = res; if (!b) { out.innerHTML = scaling + '<p>The mole couldn’t be picked out in this close-up. Tap the middle of it.</p>'; return; }
  const one = (x) => (x.mm ? mmText(x.r.longest / x.mm) : 'no scale'), P = (v) => Math.round(v * 100) + '%';
  if (!a) { out.innerHTML = scaling + `<table class="cmp"><tbody><tr><th>Widest across</th><td>${one(b)}</td></tr><tr><th>Lopsidedness</th><td>${P(b.r.asymmetry)}</td></tr><tr><th>Edge irregularity</th><td>${P(b.r.irregular)}</td></tr></tbody></table><p class="note">These describe the mole. They don’t say whether it is harmful. Add another close-up later to compare.</p>`; return; }
  const q = await engine('lesions', { a: a.r, b: b.r, mmA: a.mm, mmB: b.mm }), row = (t, x, y, moved, dir) => `<tr class="${moved ? 'mv' : ''}"><th>${t}</th><td>${x}</td><td>${y}</td><td>${moved ? dir : 'Within normal variation'}</td></tr>`;
  out.innerHTML = scaling + `<table class="cmp"><thead><tr><th></th><th>${fmt(a.p.taken, 1)}</th><th>${fmt(b.p.taken, 1)}</th><th>Change</th></tr></thead><tbody>
    ${q.size ? row('Widest across', one(a), one(b), Math.abs(Math.log(q.size)) > WOBBLE.size, `${q.size > 1 ? 'Bigger' : 'Smaller'}, ${pct(q.size)}% by average width`) : `<tr><th>Widest across</th><td>${one(a)}</td><td>${one(b)}</td><td>Set the scale on both to compare</td></tr>`}
    ${row('Darkness against skin', '100%', P(q.shade), Math.abs(Math.log(q.shade)) > WOBBLE.shade, q.shade > 1 ? 'Darker' : 'Paler')}${row('Lopsidedness', P(a.r.asymmetry), P(b.r.asymmetry), Math.abs(q.asymmetry) > WOBBLE.asymmetry, q.asymmetry > 0 ? 'More lopsided' : 'More even')}
    ${row('Edge irregularity', P(a.r.irregular), P(b.r.irregular), Math.abs(q.irregular) > WOBBLE.irregular, q.irregular > 0 ? 'More irregular' : 'Smoother')}${row('Range of shades', P(a.r.variety), P(b.r.variety), Math.abs(q.variety) > WOBBLE.variety, q.variety > 0 ? 'More varied' : 'More even')}</tbody></table>
    <p class="note">“Normal variation” is how far the same measurements moved in 95% of repeat photos of moles that hadn’t changed. Those were taken with clinic equipment, so phone photos will vary more. A real change should also be visible to you.</p>`;
}
function outline(g, r) {
  const at = (x, y) => x >= 0 && y >= 0 && x < r.w && y < r.h && r.mask[y * r.w + x], k = 1 / r.f;
  for (const [col, w] of [['#fff', 4], ['#1f5fa8', 2]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (at(x, y)) { if (!at(x - 1, y)) { g.moveTo(x * k, y * k); g.lineTo(x * k, (y + 1) * k); } if (!at(x + 1, y)) { g.moveTo((x + 1) * k, y * k); g.lineTo((x + 1) * k, (y + 1) * k); } if (!at(x, y - 1)) { g.moveTo(x * k, y * k); g.lineTo((x + 1) * k, y * k); } if (!at(x, y + 1)) { g.moveTo(x * k, (y + 1) * k); g.lineTo((x + 1) * k, (y + 1) * k); } } g.stroke(); }
}
async function cuClick(p, pt) {
  if (cuTap) { if (cuTap.id === p.id) { cuTap.pts = [...cuTap.pts, pt].slice(-2); mountCloseup(); } return; }
  try { await store.save(['photo', { ...p, seed: pt }]); mountCloseup(); } catch (e) { toast(e.message, true); }
}

/* ---------- for the doctor ---------- */
function reportView() {
  const s = settings(), from = s.last || '', ask = [...db.mole.values()].filter((m) => m.status === 'ask'), other = [...db.mole.values()].filter((m) => m.status === 'watch' || m.status === 'seen'), P = wides().filter((p) => p.taken >= from), chk = [...db.check.values()].filter((c) => c.ok && db.photo.has(c.b) && db.photo.get(c.b).taken >= from);
  const regs = [...new Set(P.map((p) => p.region))], card = (m) => {
    const seen = m.seen.filter((x) => db.photo.has(x.photo)).map((x) => ({ ...x, p: db.photo.get(x.photo) })).sort((x, y) => byDate(x.p, y.p)), k = m.checks[m.checks.length - 1], cl = closeups(m), first = seen[0], last = seen[seen.length - 1];
    const old = m.place && db.photo.get(m.place.photo);
    return `<article class="rp"><div class="rp-pics">${old && (!first || old.taken < first.p.taken) ? `<figure><canvas data-rplace="${m.id}" width="10" height="10"></canvas><figcaption>${fmt(old.taken, 1)}<br>same place</figcaption></figure>` : ''}${(first && last !== first ? [first, last] : first ? [first] : []).map((x) => `<figure><canvas data-rseen="${m.id}" data-photo="${x.photo}" width="10" height="10"></canvas><figcaption>${fmt(x.p.taken, 1)}${x.p.mm ? '<br>about ' + mmText(x.d * x.p.mm) : ''}</figcaption></figure>`).join('')}${cl.slice(-2).map((p) => `<figure><canvas data-rclose="${p.id}" width="10" height="10"></canvas><figcaption>${fmt(p.taken, 1)}<br>close-up</figcaption></figure>`).join('')}</div>
      <div><h3>${esc(m.name)}</h3>${m.found ? `<p>${KIND[m.found.kind][0]} between ${fmt(m.found.from)} and ${fmt(m.found.to)}.</p>` : ''}${k && k.ticks.length ? `<p>Patient reports (${fmt(k.at, 1)}): ${[...Q.map((q) => [q[0], q[2]]), ...FLAGS].filter(([i]) => k.ticks.includes(i)).map((x) => x[1].toLowerCase()).join('; ')}. Weighted 7-point checklist, self-scored: ${score(k)}.</p>` : ''}${m.note ? `<p class="q">${esc(m.note)}</p>` : ''}</div></article>`;
  };
  return `<div class="noprint"><h1>For the doctor</h1><p class="sub">One summary to print, save as a PDF, or show on screen.</p><section class="panel"><div class="grid3"><div><label class="f" for="r-name">Name to print <span class="opt">(optional)</span></label><input class="f" id="r-name" value="${esc(s.name || '')}" maxlength="80" autocomplete="name"></div><div><label class="f" for="r-last">Last appointment</label><input class="f" type="date" id="r-last" value="${esc(s.last || '')}"></div><div><label class="f" for="r-next">This appointment</label><input class="f" type="date" id="r-next" value="${esc(s.next || '')}"></div></div><p class="btns"><button class="btn" data-act="print">Print or save as PDF</button></p></section></div>
    <section class="sheet"><header><div><h1>Skin photo summary</h1><p>${s.name ? esc(s.name) + ', p' : 'P'}repared ${fmt(today())}${s.next ? ' for appointment on ' + fmt(s.next) : ''}</p></div><p class="cov">${from ? `Since ${fmt(from)}:` : 'To date:'}<br>${count(P.length, 'wide photo')}, ${count(regs.length, 'area')}<br>${count(chk.length, 'comparison')}</p></header>
      <h2>Please look at${ask.length ? ` (${ask.length})` : ''}</h2>${ask.length ? ask.map(card).join('') : '<p>Nothing has been marked to ask about. Mark a finding “Ask my dermatologist”, or set a mole’s status, and it appears here.</p>'}
      ${other.length ? `<h2>Also being tracked (${other.length})</h2>${other.map(card).join('')}` : ''}
      ${regs.length ? `<h2>Areas photographed</h2><p>${regs.map((r) => { const l = P.filter((p) => p.region === r); return `${esc(region(r).name)} (${l.map((p) => fmt(p.taken, 1)).join(', ')})`; }).join('; ')}.</p>` : ''}
      <footer><b>About this summary.</b> Photos taken by the patient. Software lined up pairs of photos using the patient’s own moles as landmarks and flagged differences in size (allowing for camera distance) and darkness (allowing for lighting); the patient chose which to include. It gives no diagnosis or risk score, isn’t a certified medical device, and an area with nothing flagged has not been cleared. Sizes are approximate.</footer></section>`;
}

/* ---------- guide ---------- */
const missing = (t = 'That isn’t here any more.') => `<section class="panel"><p>${t}</p><p class="btns"><a class="btn secondary" href="#/">Back to overview</a></p></section>`;

/* ---------- drawing and events ---------- */
const parts = () => location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
let guideText = null;
async function guideView() { if (!guideText) guideText = await (await fetch('/admin/moles/guide.html')).text(); return guideText; }
async function render() {
  const [v, id] = parts(); viewer = null;
  const tab = { '': 0, checks: 0, check: 0, add: 1, photos: 2, photo: 2, moles: 3, mole: 3, report: 4, guide: 5 }[v] ?? 0;
  document.querySelectorAll('.mc-tabs a').forEach((a, i) => (i === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  { const t = $('.mc-tabs'), a = t.children[tab]; t.scrollLeft = a.offsetLeft - t.offsetLeft - (t.clientWidth - a.offsetWidth) / 2; }
  const V = { add: addView, photos: photosView, photo: photoView, check: checkView, checks: checksView, moles: molesView, mole: moleView, report: reportView };
  view.innerHTML = v === 'guide' ? await guideView() : (V[v] || home)(id);
  if (v === 'guide') { const u = $('#g-used'); if (u) u.textContent = isDemo ? 'Example: nothing is stored.' : `Photos use ${(store.usage.used / 1e6).toFixed(0)} MB of the ${(store.usage.limit / 1e6).toFixed(0)} MB set aside.`; }
  if (v === 'check') mountCheck(id);
  if (v === 'moles') view.querySelectorAll('[data-mole-pic]').forEach((c) => { const m = db.mole.get(c.dataset.molePic), l = m.seen.filter((s) => db.photo.has(s.photo)); if (l.length) drawMole(c, l[l.length - 1]); });
  if (v === 'mole') { const m = db.mole.get(id); if (m) { const seen = m.seen.filter((s) => db.photo.has(s.photo)).sort((x, y) => byDate(db.photo.get(x.photo), db.photo.get(y.photo))); view.querySelectorAll('[data-seen]').forEach((c) => drawMole(c, seen[c.dataset.seen])); const pl = $('[data-place]'); if (pl) drawMole(pl, { ...m.place, d: m.seen[0] ? m.seen[0].d : 0.01 }); mountCloseup(); } }
  if (v === 'report') {
    view.querySelectorAll('[data-rseen]').forEach((c) => drawMole(c, db.mole.get(c.dataset.rseen).seen.find((s) => s.photo === c.dataset.photo)));
    view.querySelectorAll('[data-rplace]').forEach((c) => { const m = db.mole.get(c.dataset.rplace); drawMole(c, { ...m.place, d: m.seen[0] ? m.seen[0].d : 0.01 }); });
    view.querySelectorAll('[data-rclose]').forEach((c) => drawMole(c, { photo: c.dataset.rclose }));
  }
}
let lastHash = null;
function route() {
  if (location.hash !== lastHash) { tool = 'look'; zoom = 1; taps = []; handMode = false; handPts = []; cu = null; cuTap = null; focusOn = -1; lastHash = location.hash; scrollTo(0, 0); render().then(() => view.focus({ preventScroll: true })); } else render();
}
addEventListener('hashchange', route);
const keepScroll = async (fn) => { const y = scrollY; await fn(); scrollTo(0, y); };

const ACT = {
  camera: async () => { const prev = wides(addTo).pop(), f = await openCamera({ ghost: prev && photoUrl(prev.id), title: region(addTo).name }); if (f) takeFiles([f]); },
  undraft: (b) => { drafts.splice(+b.dataset.i, 1); render(); },
  save: () => saveDrafts(false), 'save-compare': () => saveDrafts(true),
  unpick: () => { picked.clear(); keepScroll(render); }, analyse: () => { const p = plan([...picked]); picked.clear(); return runPlan(p); }, 'analyse-one': (b) => runPlan(plan([b.dataset.id])),
  tool: (b) => { tool = b.dataset.t; taps = []; keepScroll(render); },
  zoom: (b) => { const box = $('.one'), z = zoom, cx = (box.scrollLeft + box.clientWidth / 2) / z, cy = (box.scrollTop + box.clientHeight / 2) / z; zoom = Math.min(8, Math.max(1, zoom * (b.dataset.d > 0 ? 1.6 : 1 / 1.6))); $('.one-in').style.width = zoom * 100 + '%'; box.scrollLeft = cx * zoom - box.clientWidth / 2; box.scrollTop = cy * zoom - box.clientHeight / 2; },
  'scale-save': async () => { const p = db.photo.get(parts()[1]), d = Math.hypot(taps[0].x - taps[1].x, taps[0].y - taps[1].y); if (d < 0.004) return toast('Those two points are too close together', true); await store.save(...spreadScale({ ...p, mm: +$('#coin').value / d, mmBy: 'set' })); tool = 'look'; taps = []; render(); toast('Scale set'); },
  'del-photo': (b) => window.confirmClick(b, 'Really delete it?', async () => { const id = b.dataset.id, recs = [...db.mole.values()].filter((m) => m.seen.some((s) => s.photo === id) || (m.place && m.place.photo === id)).map((m) => ['mole', { ...m, seen: m.seen.filter((s) => s.photo !== id), place: m.place && m.place.photo === id ? undefined : m.place }]); try { if (recs.length) await store.save(...recs); for (const c of [...db.check.values()]) if (c.a === id || c.b === id) await store.drop('check', c.id); await store.dropPhoto(id); pics.delete(id); toast('Photo deleted'); go('#/photos'); } catch (e) { toast(e.message, true); } }),
  show: (b) => { focusRow(+b.dataset.i); $('#pair').scrollIntoView({ block: 'start', behavior: 'smooth' }); },
  verdict: async (b) => { const c = db.check.get(parts()[1]), i = +b.dataset.i; await verdict(c, i, b.dataset.v); const n = db.check.get(c.id), a = db.photo.get(c.a), p = db.photo.get(c.b), li = b.closest('.find'), t = document.createElement('ul'); t.innerHTML = findCard(n, n.rows[i], a, p, !n.rows[i].top); const nu = t.firstElementChild; nu.querySelector('.pics').replaceWith(li.querySelector('.pics')); li.replaceWith(nu); const l = open(n).length, h = $('.find-h'); if (h) h.textContent = l ? `Look at these (${l} left)` : 'You’ve been through these'; const f = nu.querySelector('.said button, .vs button'); if (f) f.focus({ preventScroll: true }); if (b.dataset.v === 'ask') toast('Added to your summary for the doctor'); },
  hand: () => { handMode = true; handPts = []; render(); }, 'hand-off': () => { handMode = false; render(); }, 'hand-undo': () => { const l = handPts[handPts.length - 1]; if (l.b) delete l.b; else handPts.pop(); keepScroll(render); },
  'hand-go': async () => { const c = db.check.get(parts()[1]), pts = handPts; handMode = false; handPts = []; view.innerHTML = '<section class="panel busy"><div class="spin" aria-hidden="true"></div><h1>Comparing</h1></section>'; await runCheck(c.a, c.b, pts); render(); },
  'del-mole': (b) => window.confirmClick(b, 'Really stop?', async () => { try { for (const p of closeups(db.mole.get(b.dataset.id))) await store.dropPhoto(p.id); await store.drop('mole', b.dataset.id); go('#/moles'); } catch (e) { toast(e.message, true); } }),
  'del-close': (b) => window.confirmClick(b, 'Really?', async () => { await store.dropPhoto(b.dataset.id); cu = null; keepScroll(render); }),
  'cu-scale': (b) => { cuTap = { id: b.dataset.id, pts: [] }; mountCloseup(); }, 'cu-scale-off': () => { cuTap = null; mountCloseup(); },
  'cu-scale-save': async () => { const p = db.photo.get(cuTap.id), [a, b] = cuTap.pts; await store.save(['photo', { ...p, mm: +$('#cu-coin').value / Math.hypot(a[0] - b[0], a[1] - b[1]) }]); cuTap = null; keepScroll(render); },
  print: () => window.print(),
  backup: async (b) => { const t = b.textContent; b.disabled = true; try { const z = await store.backup((i, n) => { b.textContent = `Packing ${i} of ${n}…`; }), a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = `mole-check-${today()}.zip`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } finally { b.disabled = false; b.textContent = t; } },
  erase: (b) => window.confirmClick(b, 'Erase every photo and note?', async () => { try { await store.eraseAll(); pics.clear(); toast('Everything has been erased'); go('#/'); } catch (e) { toast(e.message, true); } }),
};
view.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (b) { e.preventDefault(); try { await ACT[b.dataset.act](b); } catch (err) { toast(err.message, true); render(); } return; }
  const dot = e.target.closest('[data-mole]'); if (dot) return go('#/mole/' + dot.dataset.mole);
  const reg = e.target.closest('[data-region]'); if (reg) return pickRegion(reg.dataset.region);
  const inn = e.target.closest('.one-in');
  if (inn && e.target.tagName === 'IMG') {
    const r = inn.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    try {
      if (inn.dataset.side) { const c = db.check.get(parts()[1]), p = db.photo.get(c[inn.dataset.side]), L = Math.max(p.w, p.h), pt = [(fx * p.w) / L, (fy * p.h) / L], l = handPts[handPts.length - 1], need = !l || l.b ? 'a' : 'b'; if (inn.dataset.side !== need) return toast(need === 'a' ? 'Tap a mole in the earlier photo first' : 'Now tap the same mole in the later photo', true); if (need === 'a') handPts.push({ a: pt }); else l.b = pt; return keepScroll(render); }
      const p = db.photo.get(parts()[1]), L = Math.max(p.w, p.h), x = (fx * p.w) / L, y = (fy * p.h) / L;
      if (tool === 'scale') { taps = [...taps, { x, y }].slice(-2); const box = $('.one'), s = [box.scrollLeft, box.scrollTop]; await keepScroll(render); const nb = $('.one'); [nb.scrollLeft, nb.scrollTop] = s; }
      if (tool === 'track') { toast('Finding its outline…'); const m = await trackAt(p, x, y); if (m.fresh) { delete m.fresh; const recs = [['mole', m]]; await store.save(...recs); for (const c of db.check.values()) if (c.ok && (c.a === p.id || c.b === p.id)) { const extra = carry(c); if (extra.length) await store.save(...extra); } } go('#/mole/' + m.id); }
    } catch (err) { toast(err.message, true); }
  }
});
view.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; const g = e.target.closest('g[data-region]'); if (g) { e.preventDefault(); pickRegion(g.dataset.region); } });
function pickRegion(id) { if (parts()[0] === 'add') { addTo = id; return keepScroll(render); } const has = wides(id).length ? id : Object.keys(COVERS).find((w) => COVERS[w].includes(id) && wides(w).length); if (has) { only = has; go('#/photos'); } else { addTo = id; go('#/add'); } }

view.addEventListener('change', async (e) => {
  const t = e.target, [v, id] = parts();
  try {
    if (t.id === 'files') { const f = [...t.files]; t.value = ''; return takeFiles(f); }
    if (t.id === 'add-region') { addTo = t.value; return keepScroll(render); }
    if (t.dataset.draft) { drafts[t.dataset.draft][t.dataset.k] = t.value; return; }
    if (t.dataset.pick) { t.checked ? picked.add(t.dataset.pick) : picked.delete(t.dataset.pick); return keepScroll(render); }
    if (t.id === 'only') { only = t.value; return render(); }
    if (t.id === 'every' || t.id === 'appt' || t.id.startsWith('r-')) { const k = { every: 'every', appt: 'next', 'r-name': 'name', 'r-last': 'last', 'r-next': 'next' }[t.id]; await store.save(['settings', { ...settings(), [k]: k === 'every' ? +t.value : t.value.trim() }]); return keepScroll(render); }
    if (t.id === 'p-region' || t.id === 'p-taken') { if (!t.value) return; await store.save(['photo', { ...db.photo.get(id), [t.id.slice(2)]: t.value }]); return keepScroll(render); }
    if (t.id.startsWith('m-')) { const k = t.id.slice(2), val = t.value.trim(); if (k === 'name' && !val) return render(); await store.save(['mole', { ...db.mole.get(id), [k]: val }]); toast('Saved'); if (k !== 'note') keepScroll(render); return; }
    if (t.dataset.cusel) { cu[t.dataset.cusel] = t.value; cuTap = null; return keepScroll(render); }
    if (t.dataset.culev) { await store.save(['photo', { ...db.photo.get(t.dataset.culev), level: 1 - t.value / 100 }]); return mountCloseup(); }
    if (t.id === 'close-file' && t.files[0]) {
      const f = t.files[0]; t.value = ''; toast('Adding the close-up…'); const p = await importPhoto(f), q = await engine('check', { img: pixels(p.small) }), notes = qualityNotes(q, true);
      await store.addPhoto({ id: p.id, view: 'close', mole: id, region: db.mole.get(id).region, taken: p.taken || today(), w: p.w, h: p.h, focus: q.focus }, p.full, p.thumb); cu = null; await keepScroll(render); return notes.length ? toast('Added. ' + notes[0].t, true) : toast('Close-up added');
    }
    if (t.id === 'restore' && t.files[0]) { const f = t.files[0]; t.value = ''; toast('Restoring…'); const r = await store.restore(f, (i, n) => toast(`Restoring ${i} of ${n}…`)); toast(`Restored ${count(r.photos, 'photo')} and ${count(r.records, 'record')}`); return go('#/'); }
  } catch (err) { toast(err.message, true); }
});
view.addEventListener('submit', async (e) => {
  if (e.target.id !== 'ask') return; e.preventDefault(); const m = db.mole.get(parts()[1]), k = { at: today(), ticks: [...e.target.querySelectorAll('input:checked')].map((i) => i.value) }, a = advice(k)[0];
  try { await store.save(['mole', { ...m, checks: [...m.checks.filter((x) => x.at !== k.at), k], status: a !== 'ok' && m.status !== 'gone' ? 'ask' : m.status }]); await keepScroll(render); const el = $('.adv'); if (el) el.scrollIntoView({ block: 'center' }); } catch (err) { toast(err.message, true); }
});

$('#demo-note').hidden = !isDemo;
store.load().then(route).catch((e) => { view.innerHTML = `<section class="panel"><p class="err">${esc(e.message)}</p><p class="btns"><button class="btn" data-act="reload">Try again</button></p></section>`; });
ACT.reload = () => location.reload();
