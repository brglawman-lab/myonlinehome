/* The body map: which parts there are, and the front and back figures. */
const S = {                                                // half figures; mirrored about x = 100
  head: 'M100 9C87 9 80 19 80.5 33C81 47 90 58 100 58Z',
  neck: 'M100 60L90 57Q90.5 66 86 71L100 74Z',
  chest: 'M100 76L85 73Q76 80 63 84L66 112L70 137L100 137Z',
  belly: 'M100 139L70 139Q73 160 71 172Q67 186 66 200L100 200Z',
  hips: 'M100 202L66 202Q63 212 63 222L97 240L100 240Z',
  uarm: 'M61 85Q49 88 47 103L41 151L55 154L63 118Z',
  farm: 'M40.5 153L54.5 156L46 211L34.5 208Z',
  hand: 'M34 210L46 213L46 228Q42 247 34 246Q26 243 30 226Z',
  thigh: 'M62.5 224L97 243L93 316L70 316Q62 268 62.5 224Z',
  shin: 'M70 318L93 318Q94 350 88 398L76 398Q66 356 70 318Z',
  foot: 'M76 400L88 400L90 416Q82 426 68 419Q68 412 76 400Z',
};
/* id: [name, which figure, shape, side (viewer's left/right), how to photograph it] */
const LIMB = 'Whole section, side-on to the camera, plain background.';
const D = [
  ['face', 'Face and front of neck', 'f', ['head', 'neck'], 0, 'Hair tied back, no make-up, looking straight ahead.'],
  ['chest', 'Chest', 'f', ['chest'], 0, 'Shoulders to bottom ribs, arms slightly out.'],
  ['abdomen', 'Abdomen', 'f', ['belly'], 0, 'Bottom ribs to hips, standing straight.'],
  ['hips-front', 'Lower abdomen and groin', 'f', ['hips'], 0, 'Optional. Leave out anything you would rather not photograph, and check it by eye.'],
  ['arm-upper-r-front', 'Right upper arm, front', 'f', ['uarm'], 1, LIMB], ['arm-upper-l-front', 'Left upper arm, front', 'f', ['uarm'], 2, LIMB],
  ['forearm-r-front', 'Right forearm, inner', 'f', ['farm'], 1, LIMB], ['forearm-l-front', 'Left forearm, inner', 'f', ['farm'], 2, LIMB],
  ['hand-r-palm', 'Right palm', 'f', ['hand'], 1, 'Fingers spread. Check between fingers and under nails.'], ['hand-l-palm', 'Left palm', 'f', ['hand'], 2, 'Fingers spread. Check between fingers and under nails.'],
  ['thigh-r-front', 'Right thigh, front', 'f', ['thigh'], 1, LIMB], ['thigh-l-front', 'Left thigh, front', 'f', ['thigh'], 2, LIMB],
  ['shin-r', 'Right shin', 'f', ['shin'], 1, LIMB], ['shin-l', 'Left shin', 'f', ['shin'], 2, LIMB],
  ['foot-r', 'Right foot, top', 'f', ['foot'], 1, 'From above. Check toes, between toes and nails.'], ['foot-l', 'Left foot, top', 'f', ['foot'], 2, 'From above. Check toes, between toes and nails.'],
  ['scalp', 'Scalp and back of neck', 'b', ['head', 'neck'], 0, 'Part the hair in rows. Ask someone to help, or use a hairdryer and mirror.'],
  ['back-upper', 'Upper back', 'b', ['chest'], 0, 'Neck to bottom of the shoulder blades, arms slightly out. Ask someone to take it.'],
  ['back-lower', 'Lower back', 'b', ['belly'], 0, 'Shoulder blades to hips, standing straight.'],
  ['buttocks', 'Buttocks', 'b', ['hips'], 0, 'Optional. Check by eye with a mirror if you would rather not photograph it.'],
  ['arm-upper-l-back', 'Left upper arm, back', 'b', ['uarm'], 1, LIMB], ['arm-upper-r-back', 'Right upper arm, back', 'b', ['uarm'], 2, LIMB],
  ['forearm-l-back', 'Left forearm, outer', 'b', ['farm'], 1, LIMB], ['forearm-r-back', 'Right forearm, outer', 'b', ['farm'], 2, LIMB],
  ['hand-l-back', 'Back of left hand', 'b', ['hand'], 1, 'Fingers spread, nails showing.'], ['hand-r-back', 'Back of right hand', 'b', ['hand'], 2, 'Fingers spread, nails showing.'],
  ['thigh-l-back', 'Left thigh, back', 'b', ['thigh'], 1, LIMB], ['thigh-r-back', 'Right thigh, back', 'b', ['thigh'], 2, LIMB],
  ['calf-l', 'Left calf', 'b', ['shin'], 1, LIMB], ['calf-r', 'Right calf', 'b', ['shin'], 2, LIMB],
  ['sole-l', 'Left sole', 'b', ['foot'], 1, 'Sit down, sole facing the camera. Easy to forget, worth checking.'], ['sole-r', 'Right sole', 'b', ['foot'], 2, 'Sit down, sole facing the camera. Easy to forget, worth checking.'],
];
export const REGIONS = D.map(([id, name, fig, parts, side, tip]) => ({ id, name, fig, parts, side, tip }));
REGIONS.push({ id: 'back-whole', name: 'Whole back', fig: null, parts: [], side: 0, tip: 'Neck to waist, arms slightly out, plain wall behind. Ask someone to take it.' });
REGIONS.push({ id: 'front-whole', name: 'Whole front', fig: null, parts: [], side: 0, tip: 'Neck to waist, arms slightly out, plain wall behind.' });
REGIONS.push({ id: 'other', name: 'Somewhere else', fig: null, parts: [], side: 0, tip: 'Use the same framing each time.' });
export const region = (id) => REGIONS.find((r) => r.id === id) || REGIONS[REGIONS.length - 1];
/* A whole-back photo covers both halves of the back, and likewise in front. */
export const COVERS = { 'back-whole': ['back-upper', 'back-lower'], 'front-whole': ['chest', 'abdomen'] };

/* Rough middle of each shape, for placing dots: [x, y, half-width, half-height] */
const C = { head: [100, 34, 14, 18], neck: [100, 66, 8, 5], chest: [100, 106, 30, 24], belly: [100, 170, 25, 26], hips: [100, 218, 28, 13], uarm: [53, 118, 5, 26], farm: [44, 182, 4, 22], hand: [38, 227, 5, 12], thigh: [79, 272, 11, 36], shin: [81, 356, 7, 32], foot: [80, 411, 6, 6] };
function spotOn(id, fx, fy) {
  if (id === 'back-whole' || id === 'front-whole') return { fig: id === 'back-whole' ? 'b' : 'f', x: 100 + (fx - 0.5) * 60, y: 82 + fy * 112 };
  const r = region(id); if (!r.fig) return null;
  const [cx, cy, w, h] = C[r.parts[0]], x = cx + (fx - 0.5) * 1.7 * w, y = cy + (fy - 0.5) * 1.7 * h;
  return { fig: r.fig, x: r.side === 2 ? 200 - (cx - (fx - 0.5) * 1.7 * w) : x, y };
}

/* opt.state(id) -> css class; opt.dots [{region, fx, fy, cls, title, id}]; opt.label(id) extra words */
export function bodyMap(opt = {}) {
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fig = (f, title) => {
    const parts = REGIONS.filter((r) => r.fig === f).map((r) => {
      const whole = r.side === 0, draw = r.parts.map((p) => `<path d="${S[p]}"/>` + (whole ? `<path d="${S[p]}" transform="matrix(-1 0 0 1 200 0)"/>` : '')).join('');
      return `<g class="bp ${opt.state ? opt.state(r.id) : ''}" data-region="${r.id}" tabindex="0" role="button" aria-label="${e(r.name + (opt.label ? ', ' + opt.label(r.id) : ''))}"${r.side === 2 ? ' transform="matrix(-1 0 0 1 200 0)"' : ''}><title>${e(r.name)}</title>${draw}</g>`;
    }).join('');
    const dots = (opt.dots || []).map((d) => ({ ...d, p: spotOn(d.region, d.fx, d.fy) })).filter((d) => d.p && d.p.fig === f)
      .map((d) => `<circle class="bdot ${d.cls || ''}" cx="${d.p.x.toFixed(1)}" cy="${d.p.y.toFixed(1)}" r="3.4" data-mole="${e(d.id)}"><title>${e(d.title)}</title></circle>`).join('');
    return `<figure class="bfig"><svg viewBox="18 2 164 430" role="group" aria-label="${title}">${parts}${dots}</svg><figcaption>${title}<span>${f === 'f' ? 'your right is on the left' : 'your left is on the left'}</span></figcaption></figure>`;
  };
  return `<div class="bmap">${fig('f', 'Front')}${fig('b', 'Back')}</div>`;
}
