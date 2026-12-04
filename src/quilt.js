// The sari patchwork of the first merged design (night.js), in a night and a day palette.
import { D, plots, trace, hash, lerp, MW, MH } from './core3d.js';

const NIGHT_C = {
  base: '#16385a', busy: ['#16385a', '#12304f', '#1b466a', '#174f58', '#4c1b40'],
  // [patch, its thread, warm?]
  all: [['#16385a'], ['#932a2a', 1], ['#1b466a'], ['#12304f'], ['#1f7466'], ['#1a3d63'], ['#b5762c', 1], ['#205a73'], ['#84301f', 1], ['#12304f'], ['#5c1d4c', 1], ['#1b466a']],
  cool: ['#a9c8ea', '#ffb06e'], warm: '#ffd08f', sa: [.2, .44, .62], seam: ['rgba(5,14,28,.6)', 'rgba(222,234,250,.85)'], lane: ['rgba(5,14,28,.8)', '#e9d9c2'], road: ['#071222', '#ffb45f'], river: ['#23549c', '#cfe0ff'], flower: ['#ffa04a', '#fff0d8'],
};
const DAY_C = {
  base: '#f6ecd8', busy: ['#f6ecd8', '#f2e4cb', '#f8f0e0', '#f3dccb', '#e9e6d0'],
  all: [['#f6ecd8'], ['#c2374e', 1], ['#f8f0e0'], ['#f2e4cb'], ['#2f7f6b', 1], ['#f6ecd8'], ['#eab54e', 1], ['#f8f0e0'], ['#e98a78', 1], ['#f2e4cb'], ['#8c2145', 1], ['#f6ecd8']],
  cool: ['#c2374e', '#2f7f6b'], warm: '#fff6e4', sa: [.28, .55, .72], seam: ['rgba(122,26,54,.72)', '#fff6e4'], lane: ['rgba(122,26,54,.6)', '#fff6e4'], road: ['#5d1230', '#ffc860'], river: ['#4f7fd0', '#f0f5ff'], flower: ['#c2374e', '#eab54e'],
};

export function quilt({ S, NIGHT, town, free }) {
  const C = NIGHT ? NIGHT_C : DAY_C, tk = (x, z) => Math.round(x / 200) + '|' + Math.round(z / 200), spots = new Map();
  // a flower only where the whole bloom fits on open cloth
  const spot = (id, px, pz) => { if (!spots.has(id)) { let best = null; if (hash(id * 9) > .42) for (const [a, b] of [[0, 0], [28, 0], [-28, 0], [0, 22], [0, -22]]) { const d = free(px + a, pz + b); if (d > 54 && (!best || d > best[2] + 12)) best = [px + a, pz + b, d]; } spots.set(id, best); } return spots.get(id); };
  return (t, X, Z, k) => {
    t.fillStyle = C.base; t.fillRect(0, 0, t.canvas.width, t.canvas.height); const poly = (p) => { t.beginPath(); p.forEach(([x, z], i) => t[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); t.closePath(); };
    plots([-MW / 2, -MH / 2, MW, MH], 236, 182, (p, id, px, pz) => {
      if (X(px) < -200 * k || X(px) > t.canvas.width + 200 * k || Z(pz) < -200 * k || Z(pz) > t.canvas.height + 200 * k) return;
      const busy = (town.get(tk(px, pz)) || 0) > 16, r = hash(id * 1.7), [c, w] = busy ? [C.busy[Math.floor(r * 5)]] : C.all[Math.floor(r * C.all.length)], s = w ? C.warm : C.cool[hash(id * 7) > .72 ? 1 : 0];
      poly(p); t.fillStyle = c; t.fill(); t.save(); t.clip();
      t.strokeStyle = s; t.globalAlpha = C.sa[busy ? 0 : w ? 2 : 1]; t.lineWidth = 3 * k; t.lineCap = 'round'; t.setLineDash([9 * k, 10 * k]); const [a, b, e, d] = p, n = 12, v = hash(id * 5) > .5;
      for (let i = 1; i < n; i++) { const q = i / n; t.lineDashOffset = (i % 2) * 9.5 * k; t.beginPath(); if (v) { t.moveTo(X(lerp(a[0], d[0], q)), Z(lerp(a[1], d[1], q))); t.lineTo(X(lerp(b[0], e[0], q)), Z(lerp(b[1], e[1], q))); } else { t.moveTo(X(lerp(a[0], b[0], q)), Z(lerp(a[1], b[1], q))); t.lineTo(X(lerp(d[0], e[0], q)), Z(lerp(d[1], e[1], q))); } t.stroke(); }
      t.globalAlpha = 1; t.setLineDash([]); t.lineDashOffset = 0;
      const f = !busy && spot(id, px, pz);
      if (f) { const x = X(f[0]), y = Z(f[1]), [pc, hc] = w ? [C.warm, C.flower[NIGHT ? 0 : 1]] : C.flower; t.fillStyle = c; t.beginPath(); t.arc(x, y, 58 * k, 0, 7); t.fill(); for (let i = 0; i < 8; i++) { t.save(); t.translate(x, y); t.rotate(i * Math.PI / 4); t.fillStyle = pc; t.beginPath(); t.ellipse(0, -30 * k, 10 * k, 22 * k, 0, 0, 7); t.fill(); t.strokeStyle = c; t.lineWidth = 2 * k; t.beginPath(); t.moveTo(0, -14 * k); t.lineTo(0, -45 * k); t.stroke(); t.restore(); } t.fillStyle = hc; t.beginPath(); t.arc(x, y, 9 * k, 0, 7); t.fill(); }
      t.restore(); poly(p); t.strokeStyle = C.seam[0]; t.lineWidth = 6 * k; t.stroke(); poly(p); t.strokeStyle = C.seam[1]; t.lineWidth = 3.2 * k; t.setLineDash([12 * k, 10 * k]); t.stroke(); t.setLineDash([]);
    });
    const line = (fs, i, w, c, dash) => { t.lineCap = dash.length ? 'butt' : 'round'; t.strokeStyle = c; t.lineWidth = w * k; t.setLineDash(dash.map((v) => v * k)); for (const f of fs) { t.beginPath(); trace(t, f, X, Z, i); t.stroke(); } t.setLineDash([]); };
    const L = D.r.filter((r) => r[0] === 1), R = D.r.filter((r) => r[0] > 1); line(L, 1, 8, C.lane[0], []); line(L, 1, 3.4, C.lane[1], [11, 9]); line(R, 1, 22, C.road[0], []); line(R, 1, 8.5, C.road[1], [21, 15]);
    line(D.v, 1, 30, C.river[0], []); line(D.v, 1, 5, C.river[1], [16, 12]); t.fillStyle = C.river[0]; t.beginPath(); for (const f of D.w) { trace(t, f, X, Z); t.closePath(); } t.fill();
  };
}
