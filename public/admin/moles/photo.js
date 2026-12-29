/* Getting photos in: read the date, make a clean copy, check its quality.
 * The saved copy is redrawn, which also strips the location and other hidden
 * details a phone writes into its files. */
import { uid } from './store.js';

/* Comparing works at 2400 px, so 3600 keeps detail to spare; the size limit lets
 * the photo fit one database row and leaves room for a few hundred of them. */
const LONG = 3600, MAX = 1_350_000;

export function canvasOf(src, long, w = src.naturalWidth || src.width, h = src.naturalHeight || src.height) {
  const k = Math.min(1, long / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d', { willReadFrequently: long <= 2400 }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
export const pixels = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); return { w: d.width, h: d.height, data: d.data }; };
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This browser couldn’t save the photo'))), 'image/jpeg', q));

export function loadImage(url) {
  return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That photo couldn’t be opened')); i.src = url; });
}
async function decode(file) {
  const u = URL.createObjectURL(file);
  try { const i = await loadImage(u); if (i.decode) await i.decode().catch(() => {}); return i; }
  catch { throw new Error(/hei[cf]/i.test(file.type + file.name) ? 'This browser can’t open iPhone HEIC photos. Add it from the phone itself, or export it as a JPEG first.' : 'That file couldn’t be opened as a photo.'); }
  finally { setTimeout(() => URL.revokeObjectURL(u), 10000); }
}

export async function importPhoto(file) {
  const img = await decode(file); let c = canvasOf(img, LONG), q = 0.9, full = await toBlob(c, q);
  while (full.size > MAX) { if (q > 0.76) q -= 0.05; else c = canvasOf(c, Math.max(c.width, c.height) * 0.88); full = await toBlob(c, q); }
  const thumb = await toBlob(canvasOf(c, 480), 0.82);
  const taken = file.type === 'image/jpeg' ? exifDate(await file.slice(0, 262144).arrayBuffer()) : null;
  return { id: uid('p'), full, thumb, w: c.width, h: c.height, taken, small: canvasOf(c, 1600) };
}

/* Just the date the photo was taken, from a JPEG's EXIF block. */
export function exifDate(buf) {
  try {
    const v = new DataView(buf); if (v.getUint16(0) !== 0xffd8) return null;
    for (let o = 2; o + 10 < v.byteLength;) {
      const mark = v.getUint16(o), len = v.getUint16(o + 2);
      if (mark === 0xffe1 && v.getUint32(o + 4) === 0x45786966) {
        const t = o + 10, le = v.getUint16(t) === 0x4949, u16 = (p) => v.getUint16(t + p, le), u32 = (p) => v.getUint32(t + p, le);
        const tag = (ifd, want) => { for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === want) return u32(ifd + 10 + i * 12); return null; };
        const ifd0 = u32(4), sub = tag(ifd0, 0x8769), at = (sub && tag(sub, 0x9003)) || tag(ifd0, 0x0132); if (!at) return null;
        let s = ''; for (let i = 0; i < 10; i++) s += String.fromCharCode(v.getUint8(t + at + i));
        const m = /^(\d{4}):(\d\d):(\d\d)$/.exec(s); return m && +m[1] > 1990 && +m[2] ? `${m[1]}-${m[2]}-${m[3]}` : null;
      }
      if ((mark & 0xff00) !== 0xff00) return null;
      o += 2 + len;
    }
  } catch { /* unreadable: leave the date to the person */ }
  return null;
}

/* Plain advice from the engine's numbers. `bad` means a comparison is likely to suffer. */
export function qualityNotes(q, close) {
  const n = [];
  if (q.skin < 0.12) n.push({ bad: true, t: 'Not much skin found. Fill the frame, against a plain wall.' });
  if (q.skin >= 0.12 && q.focus < 0.13) n.push({ bad: true, t: 'Looks blurred. Hold still, tap to focus, and use more light.' });
  if (q.skin >= 0.12 && q.bright < 65) n.push({ bad: true, t: 'Quite dark. Face a window or turn more lights on.' });
  if (q.glare > 0.06) n.push({ bad: true, t: 'Part of the skin is washed out. Turn the flash off or step away from the light.' });
  return close && q.skin < 0.12 ? n.slice(1) : n;
}
