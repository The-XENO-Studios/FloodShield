import './mist.css';
import { THREE, D, start, floodSurface, ribbon, flat, buildings, words, hash, clamp, MW, MH } from './core3d.js';
(async () => {
  const S = await start({ cam: [60, 1500, 2350], target: [260, 0, 420], fov: 38, bg: 0x2c3f52, fog: [1700, 4300, 0x50697a], exposure: 1.18, sky: [0x9fd8e0, 0x05231d, .75], sun: { color: 0xe9ffe0, power: 3.1, from: [1900, 900, -1500], nb: 3 } });
  // land: the radar picture becomes relief; flooded basins sink
  const soft = (x, z) => { let s = 0; for (let i = 0; i < 9; i++) s += S.radar(x + Math.cos(i * 2.4) * (i * 9), z + Math.sin(i * 2.4) * (i * 9)); return s / 9; };
  const H = (x, z) => { const m = S.mask(x, z, 1); return (Math.pow(soft(x, z), 1.7) * 92 - 5 + Math.sin(x * .0021 + 1) * Math.cos(z * .0026) * 16) * (1 - clamp(m * 2.4)) ; };
  const g = new THREE.PlaneGeometry(MW, MH, 620, 480).rotateX(-Math.PI / 2), p = g.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0x052b22), b = new THREE.Color(0x14724a), c = new THREE.Color(0x9fe3b4), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = H(x, z), k = clamp(y / 36), n = S.radar(x, z); p.setY(i, y); t.copy(a).lerp(b, clamp(k * 1.5 + n * .25)).lerp(c, clamp(k * 1.3 - .78) * .75); t.offsetHSL(Math.sin(x * .0015) * .035, 0, (n - .4) * .07); t.toArray(col, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 })); land.receiveShadow = land.castShadow = true; S.scene.add(land);
  floodSurface(S, new THREE.MeshBasicMaterial({ color: 0x3f55ff, toneMapped: false }), { y: 7, frag: 'float e=smoothstep(.5,1.,q.r)*smoothstep(.05,.5,q.g); diffuseColor.rgb=mix(vec3(.72,.95,1.),diffuseColor.rgb,e); ' });
  const line = (f, i, w, o, color) => flat(S, f.map((q) => { const m = ribbon(q, i, w, 0), v = m.attributes.position; for (let k = 0; k < v.count; k++) v.setY(k, H(v.getX(k), v.getZ(k)) + 9); return m; }), { color, opacity: o, toneMapped: false, depthTest: true }, 2);
  line(D.v, 1, 16, .75, 0x8fd8ff); line(D.r.filter((r) => r[0] > 1), 1, 7, .35, 0xd8ffe9);
  const gold = new THREE.Color(0xffcf85), rust = new THREE.Color(0xd98a3f);
  buildings(S, { base: H, height: (A, x, z, id) => 4 + Math.sqrt(A) * .4 * (.4 + hash(id)), foot: .35, color: (id) => new THREE.Color().copy(gold).lerp(rust, hash(id * 3)), mat: { emissive: 0x7a4208, emissiveIntensity: .5 } });
  // place name, letter by letter across the land
  [['F', -1120, -60], ['E', -330, -330], ['N', 520, -330], ['I', 1270, -60]].forEach(([l, x, z]) => words(S, l, x, z, l === 'I' ? 190 : 330, 0, { font: '450 200px Anek', color: '#e2fff6', y: 60, sy: 1.7, o: .95 }));
  if (0) words(S, 'Flooded farmland', 1030, 1180, 620, 0, { font: '500 120px Anek', color: '#fff', y: 20, track: '14px', o: .9 });
  // drifting mist
  const mc = Object.assign(document.createElement('canvas'), { width: 256, height: 128 }), k = mc.getContext('2d'), gr = k.createRadialGradient(128, 64, 4, 128, 64, 126); gr.addColorStop(0, 'rgba(210,232,236,.55)'); gr.addColorStop(1, 'rgba(210,232,236,0)'); k.setTransform(1, 0, 0, .5, 0, 32); k.fillStyle = gr; k.fillRect(0, -64, 256, 256);
  const mt = new THREE.CanvasTexture(mc), fogs = Array.from({ length: 26 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mt, transparent: true, opacity: .16 + .2 * hash(i), depthWrite: false, fog: false })); s.scale.set(1500 + 900 * hash(i * 3), 260 + 160 * hash(i * 5), 1); s.position.set((hash(i * 7) - .5) * 5200, 80 + 110 * hash(i * 11), -700 - 1500 * hash(i * 13)); s.renderOrder = 5; S.scene.add(s); return s; });
  S.tick.push((T) => fogs.forEach((s, i) => { s.position.x = (hash(i * 7) - .5) * 5200 + Math.sin(T * .05 + i) * 160; }));
  [[-24, -424, "Karim's plot"], [1061, 1400, "Rahima's plot"], [-64, 696, 'Plot 3'], [1765, 220, 'Plot 4']].forEach(([x, z, n]) => S.pin(x, z, `<span>${n}</span>`, 22)); S.hide = (x, y) => y > .6 || y < .13;
  S.go(true);
})();