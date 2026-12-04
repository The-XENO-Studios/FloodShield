// Ink scenes. paint(L, scene, t, d) draws scene at local time t (s) of duration d, and returns compositor options.
// The field is always the same painting seen from the same place; only what happens to it changes.
import { mk, draw, mass, blot, qpts } from './ink.js';
import { vn2 } from './land.js';
import { mulberry, lerp, clamp, seg, ss, eo, eio, hash, vnoise } from './lib.js';
import { farmer, mohajon, FARMER, mixP } from './people.js';

const W = 1920, H = 1080, RED = [176, 46, 34], BLUE = [88, 100, 255];
const HZ = 452;                      // horizon
const tw = t => Math.floor(t * 12) / 12; // figures move on twos

// ---------- cached far landscape: tree line, palms, huts, field dikes ----------
let BG;
function bg() {
  if (BG) return BG;
  const mkc = () => { const c = document.createElement('canvas'); c.width = W + 400; c.height = H; return c; };
  const wet = mkc(), dry = mkc(), L = { wet: wet.getContext('2d'), dry: dry.getContext('2d') };
  const R = mulberry(21);
  for (let k = 0; k < 3; k++) {       // three tree lines, far to near: overlapping leafy clumps
    const base = HZ - 4 + k * 5, hgt = [40, 34, 24][k], tone = [.05, .075, .11][k];
    for (let x = -20; x < W + 420; x += [15, 17, 19][k]) {
      const gap = clamp((vnoise(x * .0036 + k * 9) - .3) * 3); if (gap < .08) continue;
      const h = hgt * gap * (.45 + .8 * vnoise(x * .023 + k * 31));
      for (let m = 0; m < 3; m++) blot(L.wet, x + (R() - .5) * 18, base - h * (.3 + m * .3), (13 + 9 * R()) * (1 - m * .16), tone * (1.3 - m * .2), R() * 3, .72, x + m + k * 50);
      blot(L.wet, x, base - 3, 17, tone * 1.6, 0, .34, x);
    }
  }
  const palm = (x, h, a) => {
    const y = HZ + 2, b = (R() - .5) * 18;
    draw(L, mk([[x, y], [x + b * .4, y - h * .5], [x + b, y - h]], { w: 3.4, tone: a, dry: .4, wet: .5, prof: 'press', seed: x | 0 }));
    for (let i = 0; i < 8; i++) { const g = -Math.PI * (.02 + i / 7 * .96), r = 24 + R() * 12; draw(L, mk([[x + b, y - h], [x + b + Math.cos(g) * r * .6, y - h + Math.sin(g) * r * .55], [x + b + Math.cos(g) * r, y - h + Math.sin(g) * r * .3 + 8]], { w: 4, tone: a, dry: .4, wet: .4, prof: 'lens', seed: (x | 0) * 9 + i })); }
  };
  [[250, 104], [286, 78], [1492, 92], [1530, 120], [1580, 84], [2080, 100]].forEach(([x, h], i) => palm(x, h, [.34, .28, .34, .4, .28, .3][i]));
  const hut = (x, s) => {
    const y = HZ + 6;
    mass(L.wet, [[x - 34 * s, y - 26 * s], [x, y - 50 * s], [x + 38 * s, y - 26 * s]], .42, 1.2, x);
    mass(L.wet, [[x - 25 * s, y - 27 * s], [x + 28 * s, y - 27 * s], [x + 27 * s, y], [x - 25 * s, y]], .16, 1, x + 1);
    draw(L, mk([[x - 37 * s, y - 24 * s], [x, y - 51 * s], [x + 41 * s, y - 24 * s]], { w: 3 * s, tone: .75, dry: .4, prof: 'even', seed: x }));
    draw(L, mk([[x - 4 * s, y - 18 * s], [x - 4 * s, y]], { w: 6 * s, tone: .5, dry: .2, prof: 'even', seed: x + 3 }));
  };
  hut(1640, 1.05); hut(1724, .8); hut(370, .75);
  // dikes between the plots
  [[[-40, 634], [800, 606], [2340, 618]], [[-40, 830], [900, 786], [2340, 806]]].forEach((p, i) => {
    draw(L, mk(p, { w: 26 + i * 16, tone: .1, dry: .3, wet: 1, prof: 'even', seed: 690 + i, ds: 8 }));
    draw(L, mk(p, { w: 5 + i * 2, tone: .34, dry: .66, wet: .3, prof: 'tip', seed: 700 + i }));
  });
  return (BG = { wet, dry });
}

// ---------- rice ----------
const TUFTS = (() => {
  const R = mulberry(8), out = [], N = 17;
  for (let r = 0; r < N; r++) { const z = r / (N - 1), y = lerp(486, 1090, Math.pow(z, 1.5)), s = lerp(.2, 1.25, Math.pow(z, 1.15)), step = 88 * s + 10; for (let x = -60 + (r % 2) * step / 2; x < W + 80; x += step) out.push({ x: x + (R() - .5) * step * .4, y: y + (R() - .5) * 12 * s, s, k: R(), z, v: (R() * 5) | 0 }); }
  return out;
})();
const SPR = {}, SW = 300, SH = 230;
function sprite(v, g, dd, w) {        // one tuft: variant, growth 0..7, dead 0..3, wind -2..2
  const key = `${v}|${g}|${dd}|${w}`; if (SPR[key]) return SPR[key];
  const mkc = () => { const c = document.createElement('canvas'); c.width = SW; c.height = SH; return c; };
  const cw = mkc(), cd = mkc(), L = { wet: cw.getContext('2d'), dry: cd.getContext('2d') }, G = (g + 1) / 8, D = dd / 3, n = 5 + Math.round(G * 3), h = 190 * (.3 + .7 * G);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) - .5 : 0, r = hash(v * 31 + i * 7.3), a = u * 1.15 + (r - .5) * .3, hh = h * (.68 + .36 * hash(v * 5 + i * 3.1)) * (1 - Math.abs(u) * .25);
    const lean = w * .09 * (1 - D), drop = (Math.sign(u || r - .5)) * (.35 + .5 * r) + D * Math.sign(r - .5) * 1.1, k = 1 - D * .5;
    const x0 = SW / 2 + u * 9, y0 = SH - 6 - 7 * r, x1 = x0 + Math.sin(a * .6 + lean) * hh * .55, y1 = y0 - hh * .6 * k, x2 = x0 + Math.sin(a + lean * 2) * hh * .72 + drop * hh * .12, y2 = y0 - hh * .93 * k, x3 = x2 + drop * hh * .3, y3 = y2 + hh * (.04 + .16 * Math.abs(drop)) * (G > .5 ? 1 : .3);
    draw(L, mk([[x0, y0], [x1, y1], [x2, y2], [x3, y3]], { w: lerp(4.4, 7, G) * (.7 + .5 * r), tone: lerp(.8, .42, r) * (1 - D * .35), dry: .25 + D * .4 + r * .25, wet: .5, prof: u => Math.pow(Math.sin(Math.PI * Math.min(1, u * .86 + .12)), .6), seed: v * 100 + i + 1, nb: 5, gapLen: 160 }));
    if (G > .8 && i % 3 === 1 && D < .5) for (let m = 0; m < 6; m++) blot(L.wet, lerp(x2, x3, m / 5) + (hash(m + i) - .5) * 7, lerp(y2, y3, m / 5) + m * 2, 3.2, .6, 1, .6, m + i); // grain
  }
  return (SPR[key] = { wet: cw, dry: cd });
}
// grow 0..1, dead 0..1 (bent and broken), water = the field is under water down to this y
function rice(L, o) {
  const t = tw(o.t || 0);
  if (o.grow > .1 && !o.y0) mass(L.wet, [[-60, HZ + 14], [W + 60, HZ + 14], [W + 60, 1150], [-60, 1150]], .13 * clamp(o.grow) * (o.a ?? 1) * (o.water ? .4 : 1), 0, 6, [0, HZ, 0, 1120, 1, .7]);
  for (const u of TUFTS) {
    if (o.keep && !o.keep(u) || o.y0 && u.y <= o.y0 || o.y1 && u.y > o.y1) continue;
    const g = clamp(o.grow * 1.3 - u.k * .3); if (g <= .03) continue;
    const sub = o.water ? clamp((o.water - u.y) / 150 + .25) : 0; if (sub >= .96) continue;
    const w = Math.round(clamp(Math.sin(t * 1.5 + u.x * .006 + u.z * 2) * .9 + (o.wind || 0) * 2.2, -2, 2)), S = sprite(u.v, Math.min(7, Math.floor(g * 8)), Math.round(clamp((o.dead || 0) * 1.4 - u.k * .4) * 3), w);
    const k = u.s * .78 * clamp(.75 + g * .4), hh = SH * (1 - sub), al = lerp(.38, .8, u.z) * (o.a ?? 1);
    for (const q of ['wet', 'dry']) { L[q].globalAlpha = al; L[q].drawImage(S[q], 0, 0, SW, hh, u.x - SW * k / 2, u.y - hh * k, SW * k, hh * k); L[q].globalAlpha = 1; }
  }
}
function back(L, a = 1, dx = 0) { const b = bg(); for (const k of ['wet', 'dry']) { L[k].globalAlpha = a; L[k].drawImage(b[k], -dx, 0); L[k].globalAlpha = 1; } }

// rising water: wash from the horizon to front y, long wave lines, a heavier crest at the front
function water(L, y1, t, a = 1) {
  if (y1 <= HZ + 4) return;
  const pts = [[-60, HZ + 4], [W + 60, HZ + 4]], N = 40, edge = x => y1 + (vnoise(x * .004 + t * .35) - .5) * 52 + Math.sin(x * .011 + t * 1.3) * 9;
  for (let i = N; i >= 0; i--) { const x = -60 + (W + 120) * i / N; pts.push([x, edge(x)]); }
  mass(L.wet, pts, .4 * a, 0, 4, [0, HZ, 0, Math.max(y1, HZ + 200), .35, 1.15]);
  for (let i = 0; i < 54; i++) {
    const z = hash(i * 3.3), y = lerp(HZ + 14, y1 - 8, Math.pow(z, .75)), s = (y - HZ) / 560, x = ((hash(i * 7.1) * 2600 + t * 90 * (.4 + s)) % 2600) - 350, w = (150 + 420 * hash(i * 1.9)) * (.3 + s), b = 16 * s + 4;
    draw(L, mk([[x, y], [x + w * .25, y - b], [x + w * .5, y], [x + w * .75, y + b * .6], [x + w, y - 2]], { w: 2.5 + 9 * s, tone: .62, dry: .5, wet: .4, prof: 'tip', seed: 40 + i, gapLen: 300, ds: 5 }), 1, .8 * a);
  }
  if (y1 < 1150) draw(L, mk(Array.from({ length: 17 }, (_, i) => { const x = -60 + i * 127; return [x, edge(x)]; }), { w: 20, tone: .7, dry: .45, wet: .5, prof: 'even', seed: 77, ds: 6 }), 1, a);
}
// a figure standing in water: cut it at the surface, add rings
function wade(L, x, y, w, t, fig) {
  for (const k of [L.wet, L.dry]) { k.save(); k.beginPath(); k.rect(-200, -400, 2500, y + 400); k.clip(); }
  fig(); for (const k of [L.wet, L.dry]) k.restore();
  for (let i = 0; i < 3; i++) { const u = (t * .35 + i / 3) % 1, r = w * (.42 + u * 1.15); draw(L, mk(Array.from({ length: 25 }, (_, k) => { const g = i + k / 24 * 5.7; return [x + Math.cos(g) * r, y + Math.sin(g) * r * .17]; }), { w: 8, tone: .85, dry: .45, wet: .4, prof: 'brush', seed: 15 + i }), 1, 1 - u); }
}
function rain(L, t, a) {
  if (a <= 0) return; const k = Math.floor(t * 12);
  for (let i = 0; i < 120; i++) { const x = hash(k * 17 + i * 3.1) * 2200 - 100, y = hash(k * 5 + i * 9.7) * 1100 - 60, l = 46 + hash(i + k) * 90; draw(L, mk([[x, y], [x - l * .26, y + l]], { w: 1.6 + hash(i) * 1.6, tone: .55, dry: .5, wet: 0, prof: 'tip', seed: i + 1, nb: 4 }), 1, a * .55); }
}

// ---------- loan paper and the red seal (ঋণ = loan) ----------
export function sealAt(c, x, y, S, a, rot = 0, txt = 'ঋণ') {
  if (a <= 0) return;
  c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = clamp(a); c.beginPath();
  for (let i = 0; i < 28; i++) { const q = i / 7, k = Math.floor(q), u = q - k, j = () => (vnoise(i * 1.7 + k * 9) - .5) * S * .05; const p = [[u, 0], [1, u], [1 - u, 1], [0, 1 - u]][k]; const X = (p[0] - .5) * S + j(), Y = (p[1] - .5) * S + j(); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }
  c.closePath(); c.fillStyle = `rgb(${RED})`; c.fill();
  c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${S * (txt.length > 3 ? .215 : .56)}px "Nirmala UI", "Space Grotesk Variable"`; c.fillText(txt, 0, S * .04);
  for (let i = 0; i < 46; i++) { c.globalAlpha = .7 * hash(i); c.beginPath(); c.arc((hash(i * 3.7) - .5) * S, (hash(i * 2.9 + 4) - .5) * S, S * (.004 + .013 * hash(i * 5.3)), 0, 7); c.fill(); }
  c.restore();
}
function loan(L, x, y, s, o = {}) {
  const a = o.a ?? 1, r = o.rot || 0, c = Math.cos(r), q = Math.sin(r), T = (u, v) => [x + (u * c - v * q) * s, y + (u * q + v * c) * s]; if (a <= 0) return;
  // the sheet lifts the ink behind it, so it reads as paper
  for (const k of [L.wet, L.dry]) { k.save(); k.globalCompositeOperation = 'destination-out'; k.globalAlpha = a; k.fillStyle = '#000'; k.beginPath(); [[-100, -130], [100, -130], [100, 130], [-100, 130]].forEach((p, i) => k[i ? 'lineTo' : 'moveTo'](...T(...p))); k.fill(); k.restore(); }
  mass(L.wet, [T(-100, -130), T(100, -130), T(100, 130), T(-100, 130)], .05 * a, 1, 5);
  [[-100, -130, 100, -130], [100, -130, 100, 130], [100, 130, -100, 130], [-100, 130, -100, -130]].forEach((e, i) => draw(L, mk([T(e[0], e[1]), T((e[0] + e[2]) / 2 + 1, (e[1] + e[3]) / 2 + 1), T(e[2], e[3])], { w: 4.6 * s, tone: .88, dry: .4, wet: .2, prof: 'even', seed: 60 + i }), 1, a));
  for (let i = 0; i < 3; i++) draw(L, mk([T(-74, 2 + i * 24), T(i === 2 ? 4 : 70, 3 + i * 24)], { w: 4 * s, tone: .42, dry: .5, prof: 'even', seed: 80 + i }), 1, a);
  const d = L.dry; d.save(); d.translate(x, y); d.rotate(r); d.scale(s, s); d.globalAlpha = a * .94; d.fillStyle = '#000'; d.textAlign = 'center';
  d.font = '500 48px "Cormorant Garamond"'; d.fillText('LOAN', 0, -78); d.font = '600 40px "Cormorant Garamond"'; if (o.amount !== false) d.fillText('Tk 40,000', 0, -28); d.restore();
  const k = o.seal ?? 1; if (k > 0) sealAt(L.col, ...T(50, 84), 72 * s * lerp(1.7, 1, eo(k)), a * clamp(k * 3), r - .07, o.txt);
}

function bankHouse(L, x, y, s, p = 1, a = 1) {
  const T = (u, v) => [x + u * s, y + v * s]; let n = 0; const tot = 22;
  const S = (pts, q) => { const k = clamp(p * (tot + 4) - n, 0, 1); n++; draw(L, mk(pts.map(v => T(...v)), { ...q, w: q.w * s, seed: 500 + n }), k, a); };
  mass(L.wet, [T(-150, -150), T(150, -150), T(150, 0), T(-150, 0)], .12 * a * clamp(p * 2), 2, 3);
  S([[-190, -150], [2, -238]], { w: 13, tone: .9, dry: .35, wet: .3, prof: 'even' }); S([[-2, -238], [190, -150]], { w: 13, tone: .9, dry: .35, wet: .3, prof: 'even' });
  S([[-196, -148], [0, -145], [196, -148]], { w: 11, tone: .92, dry: .35, wet: .3, prof: 'even' });
  for (let i = 0; i < 5; i++) { const u = -132 + i * 66; S([[u, -138], [u + 1, -70], [u, -6]], { w: 17, tone: .7, darkDir: [-1, 0], side: .9, brWet: true, body: .3, dry: .3, wet: .8, prof: 'even' }); S([[u - 13, -137], [u + 13, -138]], { w: 5, tone: .85, dry: .3, prof: 'even' }); }
  S([[-184, 4], [0, 7], [184, 4]], { w: 9, tone: .9, dry: .35, prof: 'even' }); S([[-206, 20], [0, 24], [206, 20]], { w: 9, tone: .85, dry: .45, prof: 'even' });
  const d = L.dry; d.save(); d.globalAlpha = clamp(p * 2 - 1) * a * .9; d.fillStyle = '#000'; d.textAlign = 'center'; d.font = `600 ${40 * s}px "Cormorant Garamond"`; d.letterSpacing = '6px'; d.fillText('BANK', x, y - 168 * s); d.restore();
}

const label = (L, txt, x, y, size, a, o = {}) => { if (a <= 0) return; for (const [c, k] of [[L.wet, clamp(1 - a) * .8], [L.dry, .92]]) { c.save(); c.globalAlpha = clamp(a * k); c.fillStyle = '#000'; c.font = `italic 500 ${size}px "Cormorant Garamond"`; c.textAlign = o.align || 'left'; c.fillText(txt, x, y); c.restore(); } };

// blue drop + blooming ring (the only moment FloodShield's colour enters the ink world)
function blueDrop(L, x, y0, y1, t, hit, end) {
  const c = L.col;
  if (t < hit) { const u = ss(clamp(t / hit)), y = lerp(y0, y1, Math.pow(u, 2)); c.save(); c.fillStyle = `rgb(${BLUE})`; c.beginPath(); c.moveTo(x, y - 46 - 60 * u); c.bezierCurveTo(x + 8, y - 20, x + 19, y - 6, x + 19, y + 6); c.arc(x, y + 6, 19, 0, Math.PI); c.bezierCurveTo(x - 19, y - 6, x - 8, y - 20, x, y - 46 - 60 * u); c.fill(); c.restore(); return; }
  const a = t - hit;
  for (let i = 0; i < 3; i++) { const r = 70 + 620 * Math.pow(Math.max(0, a - i * .22), .62) * (1 - i * .2); const al = clamp(1 - (a - i * .22) / 1.9) * .85; if (a > i * .22) draw(L, mk(Array.from({ length: 41 }, (_, k) => { const g = i + k / 40 * Math.PI * 1.9; return [x + Math.cos(g) * r, y1 + Math.sin(g) * r * .26]; }), { w: 13 - i * 3, color: BLUE, tone: .95, dry: .4, prof: 'brush', seed: 30 + i }), 1, al); }
  const fl = end - hit - .85, R0 = 34 + 120 * Math.sqrt(a) + 3000 * Math.pow(clamp((a - fl) / .85), 2.2); // a puddle that finally floods the frame
  c.save(); c.beginPath(); for (let k = 0; k <= 72; k++) { const g = k / 72 * Math.PI * 2, r = R0 * (.84 + .34 * vnoise(Math.cos(g) * 2.2 + 9 + a * .25 + Math.sin(g) * 1.7) ); k ? c.lineTo(x + Math.cos(g) * r, y1 + Math.sin(g) * r * lerp(.3, 1, clamp((a - fl) / .6))) : c.moveTo(x + Math.cos(g) * r, y1 + Math.sin(g) * r * lerp(.3, 1, clamp((a - fl) / .8))); }
  c.fillStyle = `rgba(${BLUE},.92)`; c.fill(); c.restore();
}

// ---------- scenes ----------
const cam = (LS, s, x, y) => LS.xf(s, W / 2 - x * s, H / 2 - y * s); // centre the view on (x,y)
export function paint(LS, scene, t, d, q = {}) {
  const L = LS.ink, v = tw(t), o = { bleed: 5, rim: .8, warm: .45 };
  const push = (a, b, x = 960, y = 560) => { const s = lerp(a, b, ss(t / d)); cam(LS, s, lerp(960, x, (s - 1) / (Math.max(a, b) - 1 || 1)), lerp(540, y, (s - 1) / (Math.max(a, b) - 1 || 1))); };

  if (scene === 'hook') {                       // one wet stroke takes the harvest, the sealed paper stays
    const cut = q.cut, k = ss(seg(t, cut - .4, cut + 1.15)), fx = lerp(-500, W + 700, k);
    push(1.0, 1.05); back(L, 1 - k * .55);
    rice(L, { t, grow: 1, keep: u => u.x > fx - 120 });
    if (k > 0 && k < 1) {                         // a wall of water crosses the field
      const fr = y => fx + Math.sin(y * .006 + t * 5) * 46 - (y - 470) * .42 + (vnoise(y * .013 + t * 2) - .5) * 70, ys = Array.from({ length: 17 }, (_, i) => HZ + 8 + i * 42);
      mass(L.wet, [[fx - 1500, HZ + 8], ...ys.map(y => [fr(y), y]), [fx - 1700, 1124]], .66, 0, 3, [fx - 1300, 0, fx, 0, 0, 1.2]);
      [[0, 62, .95], [70, 34, .7], [150, 26, .55], [260, 20, .4]].forEach(([o, w, a], i) => draw(L, mk(ys.map(y => [fr(y) - o, y]), { w, tone: a, darkDir: [1, 0], side: .7, brWet: true, body: .5, dry: .4, wet: .8, prof: 'even', seed: 11 + i, ds: 8, gapLen: 900 })));
      for (let i = 0; i < 70; i++) { const y = HZ + 620 * hash(i * 3); blot(L.wet, fr(y) + hash(i) * 190 - 20, y - 40 * hash(i * 5), 3 + 15 * hash(i * 7) ** 3, .8, i, .7, i); }
    }
    const p = seg(t, cut + .75, cut + 1.3); loan(L, 960, 640 - (1 - eo(p)) * 24, 1.25, { a: p, amount: false, seal: seg(t, q.stay, q.stay + .28) });
  }

  if (scene === 'karim') {                      // same framing as 'replant'
    push(1.0, 1.07, 1120, 640); back(L);
    const g = seg(t, q.plant - .2, d); rice(L, { t, grow: g * .5 + .06, y1: 880 });
    const b = ss(seg(t, q.plant - .6, q.plant)), cyc = .5 + .5 * Math.sin((v - q.plant) * 5.2);
    const P = mixP(FARMER.stand, mixP(FARMER.plant, FARMER.plant2, cyc), b);
    farmer(L, 1250, 890, 4.9, P, { seed: 100 }); rice(L, { t, grow: g * .5 + .06, y0: 880 });
    const p = eo(seg(t, q.loan, q.loan + .55)), out = ss(seg(t, d - .5, d)); loan(L, 560, 560 + (1 - p) * 70, 1.35, { a: p * (1 - out * 0), rot: -.05, seal: seg(t, q.loan + .7, q.loan + .95) });
  }

  if (scene === 'flood') {
    const rise = ss(seg(t, .1, q.dead - .2)), fall = ss(seg(t, q.dead + .1, q.dead + 1.4)), y = lerp(lerp(HZ, 1130, rise), 640, fall);
    push(1.07, 1.12, 1120, 640); back(L, 1 - rise * .35);
    water(L, y, t, 1); rice(L, { t, grow: .56, dead: seg(t, q.dead - 1, q.dead + .3), water: y, wind: -.5 * (1 - fall) });
    const P = mixP(FARMER.stand, FARMER.slump, ss(seg(t, q.dead + .75, q.dead + 1.6)));
    const dp = rise * 165 * (1 - fall), fig = () => farmer(L, 1250, 890, 4.9, P, { seed: 100 });
    dp > 16 ? wade(L, 1262, 900 - dp, 170, t, fig) : fig();
    rain(L, t, seg(t, 0, .5) * (1 - fall));
    LS.xf(1, 0, 0);
    const n = Math.min(6, 1 + Math.floor(seg(t, .2, q.dead - .1) * 6)); // day count, one brush tick a day
    label(L, `Day ${n}`, 190, 250, 92, clamp(t * 3));
    for (let i = 0; i < n; i++) draw(L, mk([[196 + i * 42, 292], [190 + i * 42, 346]], { w: 11, tone: .92, dry: .3, wet: .3, prof: 'nail', seed: 20 + i }), 1);
    o.shake = [0, 0];
  }

  if (scene === 'endings') {                    // one stroke forks in two
    LS.xf(1, 0, 0); const p = seg(t, .05, .6), f1 = seg(t, .5, 1.15);
    farmer(L, 300, 720, 5.4, FARMER.slump, { seed: 100 });
    const q0 = { w: 30, tone: .92, dry: .32, wet: .35, prof: 'even', ds: 5 };
    draw(L, mk([[560, 640], [700, 628], [820, 606]], { ...q0, seed: 3 }), p);
    draw(L, mk([[812, 604], [980, 480], [1230, 372]], { ...q0, prof: 'nail', seed: 5 }), f1);
    draw(L, mk([[812, 610], [980, 720], [1230, 800]], { ...q0, prof: 'nail', seed: 6 }), clamp(f1 * 1.2 - .2));
    bankHouse(L, 1520, 440, 1.15, seg(t, .8, 1.5)); const m = eo(seg(t, 1.1, 1.7)); mohajon(L, 1500 + (1 - m) * 60, 945, 3.4, { a: m, seed: 900, flip: true });
  }

  if (scene === 'bank') {
    push(1.04, 1.0); bankHouse(L, 1330, 820, 2.0, seg(t, 0, .8), 1 - .5 * seg(t, q.lose, d));
    farmer(L, 330, 880, 4.6, FARMER.stand, { seed: 100 });
    const k = ss(seg(t, q.lose - .1, q.lose + 1.2)); // the loan sinks out of the bank's hands
    loan(L, 720, lerp(560, 640, k), 1.25, { rot: lerp(-.03, .24, k), seal: 1 });
    if (k > .3) { LS.xf(1, 0, 0); sealAt(L.col, 712, 560, 250 * lerp(1.5, 1, eo(seg(t, q.lose + .2, q.lose + .45))), seg(t, q.lose + .2, q.lose + .32), -.16, 'UNPAID'); }
  }

  if (scene === 'mohajon') {                    // he comes back, larger every season
    const V = [[0, 'September', 4.2, 600], [.27, 'December', 5.2, 590], [.5, 'March', 6.3, 560], [.72, 'June', 7.6, 500]], u = t / d;
    let i = 0; while (i < 3 && u >= V[i + 1][0]) i++;
    const a0 = V[i][0] * d, lt = t - a0, inn = eo(clamp(lt / .5)), nx = i < 3 ? V[i + 1][0] * d : 1e9, out = clamp((t - nx + .22) / .22);
    cam(LS, 1 + .05 * (t / d), 960, 560); if (i === 3) o.shake = [0, 0];
    mass(L.wet, [[-60, 968], [W + 60, 950], [W + 60, 1130], [-60, 1130]], .2, 3, 2, [0, 940, 0, 1100, .2, 1.1]);
    draw(L, mk([[-60, 968], [900, 952], [W + 60, 966]], { w: 11, tone: .7, dry: .6, wet: .3, prof: 'even', seed: 9 }));
    mohajon(L, V[i][3] - (1 - inn) * 190, 975 + i * 16, V[i][2], { arm: ss(seg(lt, .4, .75)), step: 1 - inn, a: inn * (1 - out * .9), seed: 900 });
    farmer(L, 1500, 972, 4.3 - i * .25, mixP(FARMER.stand, FARMER.plead, clamp(i * .6 + ss(seg(lt, .4, .9)) * .6)), { seed: 100, flip: true });
    LS.xf(1, 0, 0); label(L, V[i][1], 1120, 300, 104, clamp(lt * 4) * (1 - out));
    for (let k = 0; k <= i; k++) sealAt(L.col, 1160 + k * 104, 384, 78 * (k === i ? lerp(1.6, 1, eo(clamp(lt / .25))) : 1), k === i ? clamp(lt * 8) : 1, -.06 + k * .04); // one more debt each visit
  }

  if (scene === 'third') {                      // silence, one blue drop
    cam(LS, lerp(1, 1.06, ss(t / d)), 960, 540);
    farmer(L, 960, 890, 2.7, mixP(FARMER.slump, FARMER.stand, ss(seg(t, q.hit, q.hit + .9))), { seed: 100 });
    draw(L, mk([[640, 896], [960, 890], [1290, 898]], { w: 7, tone: .5, dry: .65, prof: 'tip', seed: 4 }));
    blueDrop(L, 1240, -60, 800, t, q.hit, d);
  }

  if (scene === 'replant') {                    // the opening field, planted again
    push(1.07, 1.0, 1120, 640); back(L);
    const gr = .12 + .5 * seg(t, q.plant - 1, d); rice(L, { t, grow: gr, y1: 880 });
    const gone = seg(t, q.home - .3, d); mohajon(L, lerp(760, 330, gone), lerp(660, 560, gone), lerp(2.1, .95, gone), { flip: true, step: .5 + .5 * Math.sin(v * 9), a: 1 - clamp((gone - .86) * 7), seed: 900 });
    const cyc = .5 + .5 * Math.sin(v * 5.2); farmer(L, 1250, 890, 4.9, mixP(mixP(FARMER.plead, FARMER.stand, seg(t, 0, .8)), mixP(FARMER.plant, FARMER.plant2, cyc), ss(seg(t, q.plant - .5, q.plant + .1))), { seed: 100 }); rice(L, { t, grow: gr, y0: 880 });
    const p = eo(seg(t, .05, .5)); loan(L, 470, 400, 1.1, { a: p * (1 - ss(seg(t, q.home - .1, q.home + .4))), rot: -.05, seal: 1 });
    if (t > .4) { const c = L.col, k = eo(seg(t, .4, .75)), a = 1 - ss(seg(t, q.home - .1, q.home + .4)); draw(L, mk([[410, 420], [462, 480], [590, 320]], { w: 26, color: BLUE, tone: .96, dry: .2, prof: 'press', seed: 7 }), k, a); }
  }

  if (scene === 'close') {                      // he isn't alone
    push(1.0, 1.04); back(L); const g = .8;
    const F = [[1120, 640, 1.5, 3], [1400, 690, 2.0, 1], [1690, 720, 2.3, 4], [960, 735, 2.4, 2]], k = i => eo(seg(t, .2 + i * .28, 1 + i * .28)); let y = 0;
    for (const [x, fy, s0, i] of [...F, [1260, 905, 4.4, 0]].sort((a, b) => a[1] - b[1])) {
      rice(L, { t, grow: g, y0: y || undefined, y1: fy - 8 }); y = fy - 8;
      farmer(L, x, fy, s0, i ? mixP(FARMER.walk, FARMER.stand, k(i)) : mixP(FARMER.stand, FARMER.cheer, ss(seg(t, .5, 1.1))), { seed: 100 + i * 50, a: i ? k(i) : 1, flip: i % 2 === 1 });
    }
    rice(L, { t, grow: g, y0: y });
  }

  if (scene === 'paper') LS.xf(1, 0, 0);
  return o;
}

export { back, rice, rain, HZ };
