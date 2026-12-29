/* Where the records and photos live. Two versions with the same methods:
 *   server — the signed-in database (src/moles.js)
 *   demo   — example photos held in memory; nothing is saved anywhere
 * A record is {kind, id, data}. `data` is replaced whole on save. */

const API = '/admin/api/moles';
export const isDemo = new URLSearchParams(location.search).has('demo');

async function call(url, opts) {
  const res = await fetch(url, { credentials: 'same-origin', ...opts });
  if (res.status === 401) { location.href = '/signin/?next=' + encodeURIComponent(location.pathname); throw new Error('Signed out'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'The site answered with an error (' + res.status + ')');
  return data;
}

const maps = () => ({ photo: new Map(), mole: new Map(), check: new Map(), settings: new Map() });
export const db = maps();
export let usage = { used: 0, limit: 0 };
const urls = new Map();                                   // demo and just-added photos, by id + size

export async function load() {
  if (isDemo) {
    const d = await (await fetch('/admin/moles/demo/data.json')).json();
    for (const r of d.records) db[r.kind].set(r.id, r.data);
    for (const p of db.photo.values()) { urls.set(p.id + 'full', '/admin/moles/demo/' + p.id + '.jpg'); urls.set(p.id + 'thumb', '/admin/moles/demo/' + p.id + '-thumb.jpg'); }
    return;
  }
  const d = await call(API);
  for (const r of d.records) if (db[r.kind]) db[r.kind].set(r.id, r.data);
  usage = { used: d.used, limit: d.limit };
}

export async function save(...recs) {                      // [kind, data], ...
  const updatedAt = new Date().toISOString();
  const before = recs.map(([k, d]) => db[k].get(d.id));
  for (const [k, d] of recs) db[k].set(d.id, d);
  if (isDemo) return;
  try {
    await call(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(recs.map(([kind, data]) => ({ kind, id: data.id, data, updatedAt }))) });
  } catch (e) {                                            // don't show as saved what wasn't
    recs.forEach(([k, d], i) => (before[i] ? db[k].set(d.id, before[i]) : db[k].delete(d.id)));
    throw e;
  }
}
export async function drop(kind, id) {
  if (!isDemo) await call(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, id, deleted: true }) });
  db[kind].delete(id);
}

export async function addPhoto(data, full, thumb) {
  if (!isDemo) {
    const f = new FormData(); f.set('id', data.id); f.set('full', full, 'full.jpg'); f.set('thumb', thumb, 'thumb.jpg');
    const r = await call(API + '/photos', { method: 'POST', body: f }); usage.used += r.bytes;
  }
  await save(['photo', data]);
  urls.set(data.id + 'full', URL.createObjectURL(full)); urls.set(data.id + 'thumb', URL.createObjectURL(thumb));
}
export async function dropPhoto(id) {
  if (!isDemo) await call(API + '/photos/' + encodeURIComponent(id), { method: 'DELETE' });
  await drop('photo', id);
  for (const s of ['full', 'thumb']) { const u = urls.get(id + s); if (u && u.startsWith('blob:')) URL.revokeObjectURL(u); urls.delete(id + s); }
}
export async function eraseAll() {
  if (!isDemo) await call(API, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: '{"confirm":"ERASE"}' });
  for (const m of Object.values(db)) m.clear();
  urls.clear(); usage.used = 0;
}
export const photoUrl = (id, size = 'full') => urls.get(id + size) || API + '/photos/' + encodeURIComponent(id) + (size === 'thumb' ? '?size=thumb' : '');

export const uid = (p) => p + '-' + Date.now().toString(36) + '-' + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(36).padStart(2, '0')).join('');

/* ---------- backup: one plain .zip with the photos and a data file ---------- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function makeZip(files) {                           // [{name, bytes}]; stored, not compressed (JPEGs already are)
  const enc = new TextEncoder(), out = [], dir = []; let at = 0;
  for (const { name, bytes } of files) {
    const n = enc.encode(name), h = new DataView(new ArrayBuffer(30)), c = crc(bytes);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, c, true); h.setUint32(18, bytes.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, n.length, true);
    const d = new DataView(new ArrayBuffer(46));
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x0800, true); d.setUint16(14, 0x21, true);
    d.setUint32(16, c, true); d.setUint32(20, bytes.length, true); d.setUint32(24, bytes.length, true); d.setUint16(28, n.length, true); d.setUint32(42, at, true);
    out.push(h.buffer, n, bytes); dir.push(d.buffer, n); at += 30 + n.length + bytes.length;
  }
  const size = dir.reduce((s, b) => s + b.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, e.buffer], { type: 'application/zip' });
}
export function readZip(buf) {
  const v = new DataView(buf), dec = new TextDecoder(), out = new Map();
  let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That isn’t a backup file from this page');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint16(p + 10, true) !== 0) throw new Error('That zip has been re-compressed. Use the original backup file.');
    const len = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = dec.decode(new Uint8Array(buf, p + 46, nl)), s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    out.set(name, new Uint8Array(buf, s, len)); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
export async function backup(note = () => {}) {
  const photos = [...db.photo.values()], files = []; let n = 0;
  for (const p of photos) for (const s of ['full', 'thumb']) {
    const r = await fetch(photoUrl(p.id, s)); if (!r.ok) throw new Error('A photo couldn’t be read (' + p.taken + '). No backup was made.');
    files.push({ name: `photos/${p.taken}_${p.region}_${p.id}${s === 'thumb' ? '-thumb' : ''}.jpg`, bytes: new Uint8Array(await r.arrayBuffer()) });
    if (s === 'full') note(++n, photos.length);
  }
  const records = Object.entries(db).flatMap(([kind, m]) => [...m.entries()].map(([id, data]) => ({ kind, id, data })));
  files.unshift({ name: 'mole-check.json', bytes: new TextEncoder().encode(JSON.stringify({ app: 'mole-check', version: 1, made: new Date().toISOString(), records }, null, 1)) });
  return makeZip(files);
}
export async function restore(file, note = () => {}) {
  const z = readZip(await file.arrayBuffer()), j = z.get('mole-check.json');
  if (!j) throw new Error('That isn’t a backup file from this page');
  const { records } = JSON.parse(new TextDecoder().decode(j)); let n = 0, added = 0;
  for (const r of records.filter((x) => x.kind === 'photo')) {
    note(++n, records.length); if (db.photo.has(r.id)) continue;
    const get = (s) => { for (const [k, b] of z) if (k.endsWith('_' + r.id + s + '.jpg')) return new Blob([b], { type: 'image/jpeg' }); return null; };
    const full = get(''), thumb = get('-thumb'); if (!full || !thumb) continue;
    await addPhoto(r.data, full, thumb); added++;
  }
  const rest = records.filter((x) => x.kind !== 'photo' && db[x.kind] && !db[x.kind].has(x.id));
  for (let i = 0; i < rest.length; i += 20) await save(...rest.slice(i, i + 20).map((r) => [r.kind, r.data]));
  return { photos: added, records: rest.length };
}
