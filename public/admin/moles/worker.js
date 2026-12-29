/* Runs the image engine off the main thread so the page stays responsive. */
import * as V from './vision.js';

const lesion = (r) => (r.ok ? r : { ok: false, why: r.why });
const OPS = {
  compare: ({ A, B, hint }) => {
    const LA = Math.max(A.w, A.h), LB = Math.max(B.w, B.h);
    const h = hint && hint.map((p) => ({ a: p.a.map((v) => v * LA), b: p.b.map((v) => v * LB) }));
    return V.pack(V.comparePhotos(A, B, { hint: h }), A, B);
  },
  check: ({ img }) => V.photoCheck(img),
  lesion: ({ img, opt }) => lesion(V.measureLesion(img, opt)),
  lesions: ({ a, b, mmA, mmB }) => V.compareLesions(a, b, mmA, mmB),
};
onmessage = ({ data: { id, op, args } }) => {
  try { postMessage({ id, ok: true, out: OPS[op](args) }); }
  catch (e) { postMessage({ id, ok: false, error: String((e && e.message) || e) }); }
};
