// Xieyi figures for this film: Karim (bamboo mathal hat, lungi) and the mohajon (long panjabi, umbrella, ledger).
// Local space: feet at (0,0), about 100 units tall, y up is negative, facing right.
import { mk, draw, mass, blot, TONE } from './ink.js';
import { lerp, clamp } from './lib.js';

const LOAD = (w, tone, dark, o = {}) => ({ w, tone, darkDir: dark, side: .85, brWet: true, body: .2, dry: .36, wet: .9, prof: o.prof || 'robe', rough: .1, ...o });
export const mixP = (a, b, t) => Array.isArray(a) ? a.map((v, i) => mixP(v, b[i], t)) : typeof a === 'object' ? Object.fromEntries(Object.keys(a).map(k => [k, mixP(a[k], b[k], t)])) : lerp(a, b, t);

// hip, chest, head, front arm (elbow, hand), back arm, front leg (knee, foot), back leg, hat tilt, hem = how far the lungi reaches down the leg
export const FARMER = {
  stand:  { H: [0, -47], C: [1, -74], Hd: [3, -85], aF: [[8, -60], [11, -46]], aB: [[-5, -60], [-4, -46]], lF: [[4, -23], [5, 0]], lB: [[-3, -23], [-5, 0]], tilt: .02, hem: .78 },
  walk:   { H: [0, -46], C: [3, -73], Hd: [6, -84], aF: [[-3, -60], [-6, -48]], aB: [[10, -61], [16, -50]], lF: [[8, -24], [13, 0]], lB: [[-5, -22], [-12, -2]], tilt: .04, hem: .68 },
  plant:  { H: [-8, -45], C: [14, -58], Hd: [25, -55], aF: [[21, -34], [27, -12]], aB: [[16, -34], [20, -15]], lF: [[2, -24], [4, 0]], lB: [[-11, -23], [-9, 0]], tilt: .5, hem: .5 },
  plant2: { H: [-8, -46], C: [12, -62], Hd: [23, -62], aF: [[22, -44], [30, -30]], aB: [[14, -38], [17, -18]], lF: [[2, -24], [4, 0]], lB: [[-11, -23], [-9, 0]], tilt: .42, hem: .5 },
  slump:  { H: [-6, -11], C: [-1, -37], Hd: [8, -44], aF: [[9, -26], [18, -22]], aB: [[7, -24], [16, -18]], lF: [[15, -28], [20, 0]], lB: [[11, -26], [14, 0]], tilt: .5, hem: .55 },
  plead:  { H: [-1, -25], C: [5, -50], Hd: [11, -59], aF: [[16, -47], [24, -56]], aB: [[14, -44], [21, -52]], lF: [[10, -20], [9, 0]], lB: [[6, -3], [-14, -1]], tilt: .12, hem: .8 },
  cheer:  { H: [0, -47], C: [0, -75], Hd: [1, -87], aF: [[11, -84], [17, -101]], aB: [[-7, -61], [-6, -47]], lF: [[4, -23], [5, 0]], lB: [[-3, -23], [-5, 0]], tilt: -.14, hem: .78 },
};

const knee = (h, l, u) => u < .5 ? [lerp(h[0], l[0][0], u * 2), lerp(h[1], l[0][1], u * 2)] : [lerp(l[0][0], l[1][0], u * 2 - 1), lerp(l[0][1], l[1][1], u * 2 - 1)];

function hide(L, polys, lines, a) {
  for (const k of [L.wet, L.dry]) {
    k.save(); k.globalCompositeOperation = 'destination-out'; k.globalAlpha = a; k.fillStyle = k.strokeStyle = '#000'; k.lineCap = 'round';
    for (const g of polys) { k.beginPath(); g.forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](...p)); k.closePath(); k.fill(); }
    for (const [p, q, w] of lines) { k.lineWidth = w; k.beginPath(); k.moveTo(...p); k.lineTo(...q); k.stroke(); }
    k.restore();
  }
}

export function farmer(L, x, y, s, P, o = {}) {
  const f = o.flip ? -1 : 1, am = o.a ?? 1, seed = o.seed || 100; let n = 0;
  const T = p => [x + p[0] * s * f, y + p[1] * s];
  const S = (pts, q) => draw(L, mk(pts.map(p => p.length > 2 ? [...T(p), p[2]] : T(p)), { ...q, w: q.w * s, seed: seed + n++, darkDir: q.darkDir && [q.darkDir[0] * f, q.darkDir[1]] }), 1, am);
  const M = (pts, a) => mass(L.wet, pts.map(T), a * am, .7 * s, seed + n++);
  const { H, C, Hd } = P;
  if (o.solid !== false) {
    const kf = knee(H, P.lF, P.hem), kb = knee(H, P.lB, P.hem), c0 = Math.cos(P.tilt), q0 = Math.sin(P.tilt), R0 = p => [Hd[0] + p[0] * c0 - p[1] * q0, Hd[1] + p[0] * q0 + p[1] * c0];
    hide(L, [[[H[0] - 9, H[1] - 3], [H[0] + 9, H[1] - 3], [kf[0] + 7, kf[1] + 1], [kb[0] - 7, kb[1] + 1]], [R0([0, -15]), R0([-20, -3]), R0([0, -1]), R0([21, -2.6])]].map(g => g.map(T)),
      [[C, H, 17], [P.lF[0], P.lF[1], 5], [P.lB[0], P.lB[1], 5], [[C[0] + 2, C[1]], P.aF[0], 5], [P.aF[0], P.aF[1], 5], [Hd, [Hd[0], Hd[1] + 5], 9]].map(([a, b, w]) => [T(a), T(b), w * s]), am);
  }
  const kF = knee(H, P.lF, P.hem), kB = knee(H, P.lB, P.hem);
  // legs
  S([knee(H, P.lB, P.hem - .05), P.hem < .5 ? P.lB[0] : kB, P.lB[1]], { w: 3.6, tone: .72, dry: .25, wet: .3, prof: 'even' });
  S([knee(H, P.lF, P.hem - .05), P.hem < .5 ? P.lF[0] : kF, P.lF[1]], { w: 4, tone: .86, dry: .2, wet: .25, prof: 'even' });
  for (const l of [P.lB, P.lF]) S([[l[1][0] - 1.5, l[1][1] - .6], [l[1][0] + 5.5, l[1][1]]], { w: 2.8, tone: .9, dry: .2, prof: 'lens' });
  // back arm
  S([[C[0] - 3, C[1] + 2], P.aB[0], P.aB[1]], { w: 3.4, tone: .55, dry: .3, wet: .4, prof: 'even' });
  // lungi: one pale mass + two loaded strokes, darker than the skin
  const ax = C[0] - H[0], ay = C[1] - H[1], al = Math.hypot(ax, ay) || 1, nx = -ay / al * 7.5, ny = ax / al * 7.5;
  M([[H[0] - nx, H[1] - ny - 2], [H[0] + nx, H[1] + ny - 2], [kF[0] + 6, kF[1] + 1], [(kF[0] + kB[0]) / 2, Math.max(kF[1], kB[1]) + 2], [kB[0] - 6, kB[1] + 1]], .42);
  S([[H[0] - 5, H[1] - 2], [(H[0] + kB[0]) / 2 - 6, (H[1] + kB[1]) / 2], [kB[0] - 3.5, kB[1]]], LOAD(9, .8, [-1, 0]));
  S([[H[0] + 4, H[1] - 1], [(H[0] + kF[0]) / 2 + 4, (H[1] + kF[1]) / 2], [kF[0] + 3, kF[1]]], LOAD(8, .62, [1, 0]));
  // torso (bare back, gamcha on the shoulder)
  S([[C[0], C[1] - 2], [(C[0] + H[0]) / 2 - 1, (C[1] + H[1]) / 2], [H[0], H[1]]], { w: 15, tone: .28, wet: 1, dry: .05, prof: 'press' });
  S([[C[0] - 6, C[1] - 1], [(C[0] + H[0]) / 2 - 7, (C[1] + H[1]) / 2], [H[0] - 6, H[1]]], { w: 3, tone: .82, dry: .4, wet: .25, prof: 'press' });
  S([[C[0] - 3, C[1] - 4], [C[0] + 4, C[1] + 5], [C[0] + 4, C[1] + 17]], { w: 4.6, tone: .5, dry: .5, wet: .4, prof: 'brush' });
  // head under the hat
  S([[Hd[0] + .5, Hd[1] - 2], [Hd[0] + 2, Hd[1] + 2], [Hd[0] + 1, Hd[1] + 6]], { w: 8.5, tone: .34, wet: 1, dry: 0, prof: 'lens' });
  S([[Hd[0] + 4, Hd[1] - 2], [Hd[0] + 5.4, Hd[1] + 1], [Hd[0] + 2.6, Hd[1] + 6]], { w: 1.3, tone: .85, dry: .3, prof: 'tip' });
  // front arm
  S([[C[0] + 2, C[1] + 1], P.aF[0], P.aF[1]], { w: 4, tone: .84, dry: .25, wet: .3, prof: 'even' });
  // mathal hat
  const c = Math.cos(P.tilt), q = Math.sin(P.tilt), R = p => [Hd[0] + p[0] * c - p[1] * q, Hd[1] + p[0] * q + p[1] * c];
  M([R([0, -15]), R([-20, -3]), R([0, -1]), R([21, -2.6])], .6);
  S([R([0, -15]), R([-10, -9.6]), R([-20, -3])], { w: 2.6, tone: .95, dry: .4, wet: .2, prof: 'nail' });
  S([R([0, -15]), R([11, -9]), R([21, -2.6])], { w: 2.4, tone: .95, dry: .45, wet: .2, prof: 'nail' });
  S([R([-21, -2.8]), R([0, -.6]), R([22, -2.4])], { w: 2.4, tone: .96, dry: .35, wet: .1, prof: 'tip' });
  S([R([1, -13]), R([5, -2])], { w: 1.1, tone: .8, dry: .8, prof: 'tip' });
}

// Mohajon: heavy, upright, dark. arm: 0 resting on the umbrella, 1 pointing at the debtor
export function mohajon(L, x, y, s, o = {}) {
  const f = o.flip ? -1 : 1, am = o.a ?? 1, seed = o.seed || 900, arm = o.arm ?? 0, step = o.step ?? 0; let n = 0;
  const T = p => [x + p[0] * s * f, y + p[1] * s];
  const S = (pts, q) => draw(L, mk(pts.map(T), { ds: Math.max(.6, q.w * s * .14), ...q, w: q.w * s, seed: seed + n++, darkDir: q.darkDir && [q.darkDir[0] * f, q.darkDir[1]] }), 1, am);
  const M = (pts, a, j = .8) => mass(L.wet, pts.map(T), a * am, j * s, seed + n++);
  // legs
  S([[-5, -22], [-7 - step * 4, -1]], { w: 6, tone: .8, dry: .2, wet: .3, prof: 'even' });
  S([[5, -22], [7 + step * 5, -1]], { w: 6, tone: .88, dry: .2, wet: .3, prof: 'even' });
  for (const k of [-7 - step * 4, 7 + step * 5]) S([[k - 3, -1], [k + 8, 0]], { w: 4, tone: .95, dry: .15, prof: 'lens' });
  hide(L, [[[-11, -77], [10, -77], [15, -50], [14, -17], [-14, -17], [-14, -50]], [[-33, -100], [-18, -116], [3, -122], [24, -116], [39, -100]]].map(g => g.map(T)), [[T([2, -90]), T([2, -78]), 13 * s]], am);
  // long panjabi and shawl
  M([[-10, -77], [9, -77], [14, -58], [15, -40], [13, -18], [0, -15], [-13, -17], [-13, -50]], .55);
  S([[-7, -76], [-11, -50], [-10, -17]], LOAD(16, .9, [-1, 0], { nb: 40, dry: .28 }));
  S([[5, -76], [12, -52], [9, -17]], LOAD(14, .86, [1, 0], { nb: 34, dry: .28 }));
  S([[-14, -17], [0, -14], [15, -18]], { w: 2.4, tone: .9, dry: .4, prof: 'tip' });
  S([[-9, -78], [0, -71], [8, -56], [9, -34]], { w: 9, tone: .95, dry: .28, wet: .5, prof: 'brush' });
  // head: no features, in the umbrella's shadow
  S([[1, -84], [1, -76]], { w: 7, tone: .75, wet: .5, dry: .1, prof: 'even' });
  for (const [k, r, a] of [[L.wet, 8, .72], [L.dry, 7.2, .5]]) { k.save(); k.globalAlpha = a * am; k.fillStyle = '#000'; k.beginPath(); k.ellipse(...T([1.5, -90]), r * s, r * 1.15 * s, 0, 0, 7); k.fill(); k.restore(); }
  // umbrella: shaft in the near hand, wide canopy
  S([[-8, -73], [-15, -64], [-9, -74]], { w: 6.5, tone: .88, dry: .25, wet: .4, prof: 'press' });
  S([[-9, -66], [-4, -92], [2, -120]], { w: 2.2, tone: .96, dry: .15, prof: 'even' });
  M([[-34, -99], [-27, -110], [-12, -119], [3, -122], [19, -119], [33, -110], [40, -99], [28, -102], [16, -98], [3, -102], [-10, -98], [-22, -102]], .9, .5);
  S([[-34, -99], [-22, -115], [3, -122], [28, -115], [40, -99]], { w: 3.4, tone: .96, dry: .3, wet: .3, prof: 'even' });
  for (const k of [-20, -6, 12, 26]) S([[3, -121], [k * .7 + 2, -112], [k + 2, -100]], { w: 1.2, tone: .95, dry: .4, prof: 'tip' });
  // far arm: at rest, or pointing at the debtor
  const el = [lerp(14, 23, arm), lerp(-58, -71, arm)], hd = [lerp(15, 42, arm), lerp(-42, -71, arm)];
  S([[7, -73], el, hd], { w: 6.8, tone: .92, dry: .2, wet: .4, prof: 'press' });
  if (arm > .5) S([hd, [hd[0] + 8, hd[1] + .5]], { w: 2.4, tone: .95, dry: .15, prof: 'nail' });
}
