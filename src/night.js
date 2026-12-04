import './night.css';
import { THREE, D, start, floodSurface, painted, plots, trace, buildings, tall, words, hash, lerp, MW, MH } from './core3d.js';
import ST from './stitches.json';
(async () => {
  const S = await start({ cam: [-1060, 1330, 1780], target: [-420, 0, 130], fov: 34, bg: 0x0c1c30, fog: [2300, 5200], exposure: 1.2, min: 450, max: 3500, polar: 1.22, sky: [0xa9c6f0, 0x3a3f52, 1.9], sun: { color: 0xffe0bd, power: 4.1, from: [-2300, 1650, 620], box: 2700, nb: 1.2 } });
  // night-dyed sari patches. cool indigos carry the land, a few warm ones keep the kantha alive
  const C = ['#16385a', '#1b466a', '#12304f', '#205a73', '#16385a', '#1a3d63', '#1b466a', '#174f58', '#701d3c', '#12304f', '#7a2c2a', '#1f5d5e', '#4c1b40', '#205a73'], warm = new Set(['#701d3c', '#7a2c2a', '#4c1b40']);
  const town = new Map(), tk = (x, z) => Math.round(x / 220) + '|' + Math.round(z / 220); for (const f of D.b) { const k = tk(f[0] / 2, f[1] / 2); town.set(k, (town.get(k) || 0) + 1); }
  const quilt = () => (t, X, Z, k) => {
    t.fillStyle = '#16385a'; t.fillRect(0, 0, t.canvas.width, t.canvas.height); const poly = (p) => { t.beginPath(); p.forEach(([x, z], i) => t[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); t.closePath(); };
    plots([-MW / 2, -MH / 2, MW, MH], 236, 182, (p, id, px, pz) => {
      if (X(px) < -200 * k || X(px) > t.canvas.width + 200 * k || Z(pz) < -200 * k || Z(pz) > t.canvas.height + 200 * k) return;
      const busy = (town.get(tk(px, pz)) || 0) > 22, c = busy ? ['#16385a', '#12304f', '#1b466a', '#174f58', '#4c1b40'][Math.floor(hash(id * 1.7) * 5)] : C[Math.floor(hash(id * 1.7) * C.length)], w = warm.has(c), s = w ? '#ffd9b0' : hash(id * 7) > .72 ? '#ffb06e' : '#a9c8ea'; poly(p); t.fillStyle = c; t.fill(); t.save(); t.clip();
      t.strokeStyle = s; t.globalAlpha = busy ? .2 : w ? .6 : .4; t.lineWidth = 2.8 * k; t.setLineDash([10 * k, 9 * k]); const [a, b, e, d] = p, n = 12, v = hash(id * 5) > .5;
      for (let i = 1; i < n; i++) { const q = i / n; t.lineDashOffset = (i % 2) * 9 * k; t.beginPath(); if (v) { t.moveTo(X(lerp(a[0], d[0], q)), Z(lerp(a[1], d[1], q))); t.lineTo(X(lerp(b[0], e[0], q)), Z(lerp(b[1], e[1], q))); } else { t.moveTo(X(lerp(a[0], b[0], q)), Z(lerp(a[1], b[1], q))); t.lineTo(X(lerp(d[0], e[0], q)), Z(lerp(d[1], e[1], q))); } t.stroke(); }
      t.globalAlpha = 1; t.setLineDash([]);
      if (!busy && hash(id * 9) > .77) { const x = X(px), y = Z(pz), f = w ? '#ffe3c2' : '#ff9d5c'; t.fillStyle = c; t.beginPath(); t.arc(x, y, 60 * k, 0, 7); t.fill(); for (let r = 0; r < 8; r++) { t.save(); t.translate(x, y); t.rotate(r * Math.PI / 4); t.fillStyle = f; t.beginPath(); t.ellipse(0, -30 * k, 9.5 * k, 23 * k, 0, 0, 7); t.fill(); t.strokeStyle = c; t.lineWidth = 2 * k; t.beginPath(); t.moveTo(0, -14 * k); t.lineTo(0, -46 * k); t.stroke(); t.restore(); } t.fillStyle = w ? '#ff9d5c' : '#ffe3c2'; t.beginPath(); t.arc(x, y, 9 * k, 0, 7); t.fill(); }
      t.restore(); poly(p); t.strokeStyle = 'rgba(5,14,28,.55)'; t.lineWidth = 5 * k; t.stroke(); poly(p); t.strokeStyle = 'rgba(214,230,250,.75)'; t.lineWidth = 2.8 * k; t.setLineDash([12 * k, 10 * k]); t.stroke(); t.setLineDash([]);
    });
    const line = (fs, i, w, c, dash) => { t.strokeStyle = c; t.lineWidth = w * k; t.setLineDash(dash.map((v) => v * k)); for (const f of fs) { t.beginPath(); trace(t, f, X, Z, i); t.stroke(); } t.setLineDash([]); };
    line(D.r.filter((r) => r[0] === 1), 1, 9, 'rgba(5,14,28,.8)', []); line(D.r.filter((r) => r[0] === 1), 1, 3.6, '#e9d9c2', [11, 9]);
    const R = D.r.filter((r) => r[0] > 1); line(R, 1, 23, '#071222', []); line(R, 1, 8.5, '#ffb45f', [21, 15]);
    line(D.v, 1, 31, '#23549c', []); line(D.v, 1, 5, '#cfe0ff', [16, 12]); t.fillStyle = '#23549c'; t.beginPath(); for (const f of D.w) { trace(t, f, X, Z); t.closePath(); } t.fill();
  };
  painted(S, [-MW / 2, -MH / 2, MW, MH], quilt(), { px: 4096, y: -1.5 });
  const q = painted(S, [-1950, -1250, 3950, 2950], quilt(), { px: 6144, y: 0 }); q.material.bumpMap = q.material.map; q.material.bumpScale = 2.4;
  const far = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0c1c30 })); far.position.y = -6; S.scene.add(far);
  // flood: blue silk, stitched along its own shoreline
  const c = Object.assign(document.createElement('canvas'), { width: 6144, height: Math.round(6144 * MH / MW) }), t = c.getContext('2d'), K = 6144 / MW; t.fillStyle = '#3c50ff'; t.fillRect(0, 0, c.width, c.height); t.lineCap = t.lineJoin = 'round'; t.strokeStyle = '#dfe4ff'; t.lineWidth = 4.4 * K; t.setLineDash([11 * K, 9 * K]); for (const f of ST) { t.beginPath(); trace(t, f, (x) => (x + MW / 2) * K, (z) => (z + MH / 2) * K); t.stroke(); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 16; floodSurface(S, new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }), { y: 2.4, frag: 'diffuseColor.rgb=mix(vec3(1.,.93,.82),diffuseColor.rgb,smoothstep(.6,.84,q.r));' });
  // the city
  const A = new THREE.Color(0xffbd8c), B = new THREE.Color(0xf08a55); buildings(S, { height: tall, color: (id) => new THREE.Color().copy(A).lerp(B, hash(id * 7) * .75), mat: { roughness: .82 } });
  const label = words(S, 'Feni, August 2024', 400, 95, 600, 0, { sy: 1.65 }); S.tick.push(() => { label.rotation.z = S.ctl.getAzimuthalAngle(); });
  const icon = '<svg viewBox="0 0 46 56"><path d="M23 55C18 44 2 37 2 22a21 21 0 0 1 42 0c0 15-16 22-21 33Z" fill="#fff6e6"/><path d="M12 19c4-5 7-5 11 0s7 5 11 0M12 28c4-5 7-5 11 0s7 5 11 0" fill="none" stroke="#3c50ff" stroke-width="4" stroke-linecap="round"/></svg>';
  [[-24, -424, "Karim's plot"], [1061, 1400, "Rahima's plot"], [-64, 696, 'Plot 3'], [1765, 220, 'Plot 4'], [380, -236, 'Plot 5'], [1401, 32, 'Plot 6'], [1177, -1300, 'Plot 7']].forEach(([x, z, n], i) => { const p = S.pin(x, z, `${icon}<span>${n}<i></i></span>`); if (!i) p.el.classList.add('on'); }); S.hide = (x, y) => y < .12 || (x < .47 && y > .5) || (x > .76 && y > .82);
  S.go();
})();