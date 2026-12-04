import './oldmap.css';
import { THREE, D, start, floodSurface, painted, trace, words, hash, clamp, lerp, MW, MH } from './core3d.js';
import { mk, draw, blot, mass } from './ink/ink.js';
const pc = (d) => (d - 1) / 30 * 100 + '%', add = (q, h) => document.querySelector(q).insertAdjacentHTML('beforeend', h);
[1, 5, 10, 15, 20, 25, 31].forEach((d) => add('.scale', `<span style="left:${pc(d)}">${d} Aug</span>`));
[4, 6, 9, 16, 18, 21, 28, 30].forEach((d) => add('.lane.a', d === 16 || d === 28 ? `<button data-l="${+(d === 28)}" aria-pressed="${d === 28}" aria-label="Show ${d} August" style="left:${pc(d)}"></button>` : `<i style="left:${pc(d)}"></i>`));
add('.lane.b', `<div class="bar" style="left:${pc(22)};right:${100 - 27 / 30 * 100}%"></div>`); add('.lane.c', `<div class="bar" style="left:${pc(28)};width:5%"></div>`);
(async () => {
  await document.fonts.load('80px Galada'); await document.fonts.load('80px Galada', 'ফেনী');
  const S = await start({ cam: [60, 1780, 2050], target: [330, 0, 330], fov: 36, bg: 0x2b241c, fog: [2600, 5200, 0x2b241c], exposure: 1, shadow: false, max: 4000, sky: [0xffffff, 0xffffff, 3.1] });
  S.r.toneMapping = THREE.NoToneMapping;
  const L = (c) => ({ wet: c, dry: c, col: c }), BR = [43, 33, 24], ink = (o) => ({ color: BR, tone: .92, dry: .35, prof: 'even', ...o }), WIN = [-MW / 2, -MH / 2, MW, MH];
  // parchment with inked roads and rivers
  painted(S, WIN, (t, X, Z, k) => {
    const W = t.canvas.width, H = t.canvas.height; t.fillStyle = '#b8a98c'; t.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { const r = 30 + 330 * hash(i * 3) ** 2, x = hash(i) * W, y = hash(i * 7) * H, g = t.createRadialGradient(x, y, 0, x, y, r), c = hash(i * 11) > .5 ? '222,208,178' : '96,78,54'; g.addColorStop(0, `rgba(${c},.11)`); g.addColorStop(1, `rgba(${c},0)`); t.fillStyle = g; t.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let i = 0; i < 26000; i++) { t.fillStyle = `rgba(50,38,24,${.05 + .12 * hash(i)})`; t.fillRect(hash(i * 1.3) * W, hash(i * 2.7) * H, 1 + 2 * hash(i * 5), 1); }
    const line = (f, i, w, o) => { if (f.length - i < 4) return; const P = []; for (; i < f.length; i += 2) P.push([X(f[i] / 2), Z(f[i + 1] / 2)]); if (Math.max(...P.map((p) => p[0])) < -50 || Math.min(...P.map((p) => p[0])) > W + 50) return; draw(L(t), mk(P, ink({ w, seed: P.length * 7 + (P[0][0] | 0), ds: 4, per: 2, ...o })), 1, 1); };
    for (const f of D.v) { line(f, 1, f[0] * 2.5, { color: [96, 80, 58], tone: .55, dry: .1 }); line(f.map((v, i) => i && i % 2 ? v + 16 : v), 1, 4.5, {}); line(f.map((v, i) => i && i % 2 ? v - 16 : v), 1, 3.5, {}); }
    t.strokeStyle = 'rgba(43,33,24,.75)'; t.lineWidth = 3; t.setLineDash([13, 9]); for (const f of D.r) if (f[0] === 2) { t.beginPath(); trace(t, f, X, Z, 1); t.stroke(); } t.setLineDash([]); for (const f of D.r) if (f[0] === 3) line(f, 1, 8, { dry: .2 });
    // clumps of trees
    for (let i = 0; i < 5200; i++) { const x = (hash(i * 3.1) - .5) * MW, z = (hash(i * 5.3) - .5) * MH; if (S.radar(x, z) < .56 || S.mask(x, z, 1) > .05) continue; const a = X(x), b = Z(z), r = 6 + 5 * hash(i); t.strokeStyle = 'rgba(43,33,24,.72)'; t.lineWidth = 1.7; t.fillStyle = 'rgba(180,164,132,.9)'; t.beginPath(); t.arc(a, b - r, r, 2.6, 6.9); t.fill(); t.stroke(); t.beginPath(); t.arc(a + r, b - r * .6, r * .7, 3.6, 7.3); t.stroke(); t.beginPath(); t.moveTo(a, b); t.lineTo(a, b - r * .5); t.stroke(); }
  }, { px: 6144, mat: { roughness: 1 } });
  // flood: brushed waves in blue ink, cut to the real shoreline
  const wc = Object.assign(document.createElement('canvas'), { width: 4096, height: Math.round(4096 * MH / MW) }), w = wc.getContext('2d'); w.fillStyle = '#5467d8'; w.fillRect(0, 0, 4096, wc.height);
  for (let y = 0, r = 0; y < wc.height; y += 13, r++) for (let x = -60 + (r % 3) * 37; x < 4096; x += 112 + 40 * hash(r * 7 + x)) { const u = x / 4096 - .5, v = y / wc.height - .5; if (S.mask(u * MW, v * MH, 1) < .02) continue; const l = 66 + 40 * hash(x + r); draw(L(w), mk([[x, y], [x + l * .25, y - 5], [x + l * .5, y], [x + l * .75, y + 5], [x + l, y]], { w: 4.6, color: hash(x * 3 + r) > .3 ? [24, 30, 92] : [226, 232, 255], tone: .9, dry: .3, prof: 'tip', seed: (x + r * 99) | 0, ds: 3, nb: 4 }), 1, .9); }
  const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.anisotropy = 16;
  floodSurface(S, new THREE.MeshBasicMaterial({ map: wt }), { y: 3, frag: 'diffuseColor.rgb=mix(vec3(.05,.05,.16),diffuseColor.rgb,smoothstep(.56,.74,q.r));' });
  // inked huts that stand up from the paper, one for every cluster of real homes
  const icon = (n, f) => Array.from({ length: n }, (_, v) => { const c = Object.assign(document.createElement('canvas'), { width: 220, height: 220 }), t = c.getContext('2d'); f(t, v); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 8; return x; }), fill = (t, p, c = '#c9bb9d') => { t.fillStyle = c; t.beginPath(); p.forEach(([x, y], i) => t[i ? 'lineTo' : 'moveTo'](x, y)); t.fill(); };
  const hutAt = (t, x, y, s, v) => { const T = (a, b) => [x + a * s, y + b * s], st = (p, wd = 6) => draw(L(t), mk(p.map((q) => T(...q)), ink({ w: wd * s, seed: v * 31 + p[0][0] + 99 })), 1, 1); fill(t, [T(-30, 0), T(-30, -30), T(30, -30), T(30, 0)]); fill(t, [T(-42, -28), T(-22, -62), T(24, -62), T(42, -28)], '#8d7a5b'); st([[-30, -28], [-30, 0]]); st([[30, -28], [30, 0]]); st([[-34, 0], [34, 0]], 5); st([[-44, -28], [-23, -62]], 7); st([[-23, -62], [24, -62]], 7); st([[24, -62], [44, -28]], 7); st([[-44, -28], [44, -28]], 7); for (let i = -2; i < 3; i++) st([[i * 14, -30], [i * 9, -60]], 2.6); fill(t, [T(-7, 0), T(-7, -20), T(7, -20), T(7, 0)], '#2b2118'); };
  const palm = (t, x, y, h, v) => { draw(L(t), mk([[x, y], [x + 5, y - h * .5], [x + 2, y - h]], ink({ w: 6, seed: v + 3 })), 1, 1); for (let i = 0; i < 7; i++) { const a = -Math.PI * i / 6; draw(L(t), mk([[x + 2, y - h], [x + 2 + Math.cos(a) * 18, y - h + Math.sin(a) * 15], [x + 2 + Math.cos(a) * 33, y - h + Math.sin(a) * 9 + 9]], ink({ w: 6, prof: 'lens', seed: v * 9 + i })), 1, 1); } };
  const huts = icon(4, (t, v) => { if (v % 2) palm(t, 172, 206, 130, v); hutAt(t, v === 3 ? 78 : 104, 208, 1.35, v); if (v === 3) hutAt(t, 160, 212, .9, 9); }), town = icon(1, (t) => { [[40, 190, .8], [104, 178, 1.05], [172, 190, .85], [70, 212, .95], [142, 214, 1]].forEach(([x, y, s], i) => { const f = i % 2 ? 78 : 112; fill(t, [[x - 24 * s, y], [x - 24 * s, y - f * s], [x + 24 * s, y - f * s], [x + 24 * s, y]]); const st = (p) => draw(L(t), mk(p, ink({ w: 5, seed: i * 7 + p[0][0] })), 1, 1); st([[x - 24 * s, y], [x - 24 * s, y - f * s]]); st([[x - 24 * s, y - f * s], [x + 24 * s, y - f * s]]); st([[x + 24 * s, y - f * s], [x + 24 * s, y]]); t.fillStyle = '#2b2118'; for (let r = 0; r < f / 22 - 1; r++) for (const q of [-12, 4]) t.fillRect(x + q * s, y - (r + 1) * 21 * s, 8 * s, 10 * s); }); });
  const cell = 150, M = new Map(); D.b.forEach((f) => { const k = Math.floor(f[0] / 2 / cell) + ',' + Math.floor(f[1] / 2 / cell), m = M.get(k) || [0, 0, 0]; m[0]++; m[1] += f[0] / 2; m[2] += f[1] / 2; M.set(k, m); });
  let id = 0; for (const [n, sx, sz] of M.values()) { id++; if (n < 5) continue; const x = sx / n, z = sz / n; if (S.mask(x, z, 1) > .12 || hash(id * 3) < .12) continue; const big = n > 46, s = new THREE.Sprite(new THREE.SpriteMaterial({ map: big ? town[0] : huts[Math.floor(hash(id) * 4)], transparent: true, alphaTest: .25, fog: true })), k = big ? 178 : 96 + 5 * Math.min(n, 12); s.center.set(.5, .03); s.scale.set(k, k, 1); s.position.set(x, 2, z); s.renderOrder = 6; S.scene.add(s); }
  const G = { font: '150px Galada', color: '#231a12', sy: 1.25 };
  words(S, 'Feni  ফেনী', 560, 700, 760, 0, { ...G, y: 5 });
  [[-24, -424, "Karim's plot"], [1061, 1400, ''], [1765, 220, ''], [-64, 696, '']].forEach(([x, z, n], i) => { const p = S.pin(x, z, `<u></u>${n ? `<span>${n}</span>` : ''}`, 4); if (!i) p.el.classList.add('on'); }); S.hide = (x, y) => y > .66 || (x < .36 && y > .46);
  S.go();
})();
