import './kantha.css';
import { THREE, D, start, floodSurface, painted, plots, trace, buildings, hash, lerp, MW, MH } from './core3d.js';
import ST from './stitches.json';
(async () => {
  const WIN = [-1150, -900, 3100, 2350], [x0, z0, ww, wh] = WIN, cx = x0 + ww / 2, cz = z0 + wh / 2, B = 150, inside = (x, z, m = 0) => x > x0 + m && x < x0 + ww - m && z > z0 + m && z < z0 + wh - m;
  const S = await start({ cam: [cx - 150, 2180, cz + 2330], target: [cx - 10, 0, cz - 70], fov: 38, bg: 0xf3b229, exposure: 1, max: 5200, sky: [0xffffff, 0xd9a45a, 1.5], sun: { color: 0xfff3df, power: 2.5, from: [cx - 1900, 1500, cz - 700], box: 2300, soft: 4, nb: 2 } });
  S.r.toneMapping = THREE.NoToneMapping;
  const C = ['#c22f45', '#a8213a', '#e8e0cf', '#1f6f5c', '#d8596f', '#7a1f3d', '#efe9da', '#e58c2f', '#2c8a6d', '#c22f45'], inkOn = (c) => (['#e8e0cf', '#efe9da'].includes(c) ? '#b3263f' : c === '#e58c2f' ? '#7a1f3d' : '#fbf4e4');
  const wob = (x, z) => Math.sin(x * .006 + z * .003) * 9 + Math.sin(z * .011 - x * .002) * 6;
  // the quilt: patches cut from old saris, filled with running stitch
  const q = painted(S, WIN, (t, X, Z, k) => {
    t.fillStyle = '#efe9da'; t.fillRect(0, 0, t.canvas.width, t.canvas.height);
    const poly = (p) => { t.beginPath(); p.forEach(([x, z], i) => t[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); t.closePath(); };
    plots(WIN, 246, 188, (p, id, px, pz) => {
      const c = C[Math.floor(hash(id * 1.7) * C.length)], s = inkOn(c); poly(p); t.fillStyle = c; t.fill(); t.save(); t.clip();
      t.strokeStyle = s; t.globalAlpha = .62; t.lineWidth = 2.5 * k; t.setLineDash([9 * k, 8 * k]); const [a, b, e, d] = p, n = 13, v = hash(id * 5) > .5; for (let i = 1; i < n; i++) { const u = i / n; t.lineDashOffset = (i % 2) * 8 * k; t.beginPath(); if (v) { t.moveTo(X(lerp(a[0], d[0], u)), Z(lerp(a[1], d[1], u))); t.lineTo(X(lerp(b[0], e[0], u)), Z(lerp(b[1], e[1], u))); } else { t.moveTo(X(lerp(a[0], b[0], u)), Z(lerp(a[1], b[1], u))); t.lineTo(X(lerp(d[0], e[0], u)), Z(lerp(d[1], e[1], u))); } t.stroke(); }
      t.globalAlpha = 1; t.setLineDash([]);
      if (hash(id * 9) > .62) { const X0 = X(px), Y0 = Z(pz); t.fillStyle = c; t.beginPath(); t.arc(X0, Y0, 62 * k, 0, 7); t.fill(); for (let r = 0; r < 8; r++) { t.save(); t.translate(X0, Y0); t.rotate(r * Math.PI / 4); t.fillStyle = s; t.beginPath(); t.ellipse(0, -30 * k, 9.5 * k, 23 * k, 0, 0, 7); t.fill(); t.strokeStyle = c; t.lineWidth = 2 * k; t.beginPath(); t.moveTo(0, -14 * k); t.lineTo(0, -46 * k); t.stroke(); t.restore(); } t.fillStyle = c === '#e58c2f' ? '#b3263f' : '#f3b229'; t.beginPath(); t.arc(X0, Y0, 9 * k, 0, 7); t.fill(); } // sewn flower
      t.restore(); poly(p); t.strokeStyle = 'rgba(40,10,20,.35)'; t.lineWidth = 4 * k; t.stroke(); poly(p); t.strokeStyle = '#fbf4e4'; t.lineWidth = 3 * k; t.setLineDash([12 * k, 9 * k]); t.stroke(); t.setLineDash([]);
    });
    const line = (fs, i, w, c, dash) => { t.strokeStyle = c; t.lineWidth = w * k; t.setLineDash(dash.map((v) => v * k)); for (const f of fs) { t.beginPath(); trace(t, f, X, Z, i); t.stroke(); } t.setLineDash([]); };
    const R2 = D.r.filter((r) => r[0] > 1), R1 = D.r.filter((r) => r[0] === 1); line(R2, 1, 22, '#3a1222', []); line(R2, 1, 8, '#f3b229', [20, 15]); line(R1, 1, 9, 'rgba(58,18,34,.75)', []); line(R1, 1, 4, '#fbf4e4', [11, 9]);
    line(D.v, 1, 30, '#2f3dc9', []); line(D.v, 1, 5, '#dfe4ff', [16, 12]);
    // border with a sewn zigzag
    t.strokeStyle = '#7a1f3d'; t.lineWidth = B * 1.1 * k; t.strokeRect(0, 0, t.canvas.width, t.canvas.height); t.strokeStyle = '#fbf4e4'; t.lineWidth = 6 * k; t.setLineDash([16 * k, 11 * k]); for (const m of [26, 72]) t.strokeRect(m * k, m * k, t.canvas.width - 2 * m * k, t.canvas.height - 2 * m * k); t.setLineDash([]); t.fillStyle = '#f3b229'; const W = t.canvas.width, Hh = t.canvas.height, st = 46 * k, dia = (x, y) => { t.beginPath(); t.moveTo(x, y - 14 * k); t.lineTo(x + 14 * k, y); t.lineTo(x, y + 14 * k); t.lineTo(x - 14 * k, y); t.fill(); }; for (let x = 49 * k; x < W - 40 * k; x += st) { dia(x, 49 * k); dia(x, Hh - 49 * k); } for (let y = 49 * k + st; y < Hh - 60 * k; y += st) { dia(49 * k, y); dia(W - 49 * k, y); }
  }, { px: 6144, y: 0, mat: { roughness: .95 } });
  q.material.bumpMap = q.material.map; q.material.bumpScale = 3.2;
  q.geometry.dispose(); const g = new THREE.PlaneGeometry(ww, wh, 160, 120).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, wob(p.getX(i) + cx, p.getZ(i) + cz)); g.computeVertexNormals(); q.geometry = g; q.castShadow = true;
  const body = new THREE.Mesh(new THREE.BoxGeometry(ww - 8, 34, wh - 8), new THREE.MeshStandardMaterial({ color: 0x6b1a34, roughness: 1 })); body.position.set(cx, -32, cz); body.castShadow = true; S.scene.add(body);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .3, color: 0x5c2500 })); table.position.y = -52; table.receiveShadow = true; S.scene.add(table);
  // flood: blue silk, with stitches that echo its shoreline
  S.r.localClippingEnabled = true; const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -x0 - 92), new THREE.Plane(new THREE.Vector3(-1, 0, 0), x0 + ww - 92), new THREE.Plane(new THREE.Vector3(0, 0, 1), -z0 - 92), new THREE.Plane(new THREE.Vector3(0, 0, -1), z0 + wh - 92)];
  const sc = Object.assign(document.createElement('canvas'), { width: 6144, height: Math.round(6144 * MH / MW) }), st = sc.getContext('2d'), K = 6144 / MW; st.fillStyle = '#3446ee'; st.fillRect(0, 0, sc.width, sc.height); st.lineCap = 'round'; st.lineJoin = 'round'; st.strokeStyle = '#e4e8ff'; st.lineWidth = 4.2 * K; st.setLineDash([11 * K, 9 * K]);
  for (const f of ST) { st.beginPath(); trace(st, f, (x) => (x + MW / 2) * K, (z) => (z + MH / 2) * K); st.stroke(); }
  const stx = new THREE.CanvasTexture(sc); stx.colorSpace = THREE.SRGBColorSpace; stx.anisotropy = 16;
  const fl = floodSurface(S, new THREE.MeshStandardMaterial({ map: stx, roughness: .4, clippingPlanes: planes }), { y: 5, seg: 260, frag: 'diffuseColor.rgb=mix(vec3(1.,.96,.88),diffuseColor.rgb,smoothstep(.6,.82,q.r));' });
  { const v = fl.geometry.attributes.position; for (let i = 0; i < v.count; i++) v.setY(i, wob(v.getX(i), v.getZ(i))); fl.geometry.computeVertexNormals(); fl.receiveShadow = true; }
  // houses: little felt blocks
  const F = ['#f7efdd', '#f3b229', '#f7efdd', '#ffd98a'].map((c) => new THREE.Color(c)); buildings(S, { keep: (x, z, id, A) => inside(x, z, 115) && A > 34, base: wob, height: (A, x, z, id) => 13 + Math.sqrt(A) * .55 + 6 * hash(id), grow: 1.5, foot: .72, color: (id) => F[Math.floor(hash(id * 3) * 4)], mat: { roughness: 1 } });
  [[-24, -424, "Karim's plot"], [1061, 1130, "Rahima's plot"], [-64, 696, 'Plot 3'], [1401, 32, 'Plot 4']].forEach(([x, z, n]) => S.pin(x, z, `<span>${n}</span>`, 14)); S.hide = (x, y) => y < .3 || y > .9;
  S.go();
})();
