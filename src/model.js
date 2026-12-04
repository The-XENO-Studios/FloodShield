import './model.css';
import { THREE, D, start, floodSurface, ribbon, flat, pond, buildings, tall, hash } from './core3d.js';
(async () => {
  const BX = [-900, 1500, -750, 1350], [x0, x1, z0, z1] = BX, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, inside = (x, z, m = 0) => x > x0 + m && x < x1 - m && z > z0 + m && z < z1 - m;
  const S = await start({ cam: [cx - 1500, 2900, cz + 3350], target: [cx - 830, -60, cz + 80], fov: 34, bg: 0xd9dde3, exposure: 1.02, max: 5200, sky: [0xffffff, 0xc9ced8, 1.7], sun: { color: 0xfff6ea, power: 1.75, from: [cx - 2300, 1900, cz + 1500], soft: 5, box: 2100, nb: 2 } });
  S.r.toneMapping = THREE.NoToneMapping;
  const white = new THREE.MeshStandardMaterial({ color: 0xdfe2e6, roughness: 1 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 110, z1 - z0), white); slab.position.set(cx, -55, cz); slab.castShadow = slab.receiveShadow = true; S.scene.add(slab);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 130, 46, z1 - z0 + 130), new THREE.MeshStandardMaterial({ color: 0xc79a6b, roughness: .8 })); tray.position.set(cx, -133, cz); tray.castShadow = tray.receiveShadow = true; S.scene.add(tray);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(20000, 20000).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .2 })); table.position.y = -156; table.receiveShadow = true; S.scene.add(table);
  // clip flat layers to the model's edges
  S.r.localClippingEnabled = true; const planes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -x0), new THREE.Plane(new THREE.Vector3(-1, 0, 0), x1), new THREE.Plane(new THREE.Vector3(0, 0, 1), -z0), new THREE.Plane(new THREE.Vector3(0, 0, -1), z1)];
  const M = (color, o = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: planes });
  flat(S, D.r.filter((r) => r[0] > 0).map((r) => ribbon(r, 1, [0, 6, 11, 18][r[0]], 1)), M(0xc6cad1));
  flat(S, D.v.map((f) => ribbon(f, 1, f[0] * 6, 1.2)), M(0xa9bfe0)); flat(S, D.w.map((f) => pond(f, 1.2)), M(0xa9bfe0));
  floodSurface(S, new THREE.MeshPhysicalMaterial({ color: 0x3848ee, roughness: .16, clearcoat: 1, opacity: .93, clippingPlanes: planes }), { y: 3.4, frag: 'diffuseColor.rgb*=mix(1.5,1.,smoothstep(.2,.9,q.r));' });
  const w = new THREE.Color(0xffffff), w2 = new THREE.Color(0xf6f6f4);
  buildings(S, { keep: (x, z) => inside(x, z, 14), height: (A, x, z, id) => tall(A, x, z, id) * 1.9 + 6, grow: 1.12, foot: .86, color: (id) => new THREE.Color().copy(w).lerp(w2, hash(id)), mat: { roughness: 1 } });
  // trees: little white balls on pins, as on a real site model
  const spots = []; D.b.forEach((f, i) => { if (hash(i * 5) > .34) return; const x = f[0] / 2 + (hash(i) - .5) * 70, z = f[1] / 2 + (hash(i * 2) - .5) * 70; if (inside(x, z, 20) && S.mask(x, z) < .1) spots.push([x, z, 7 + 8 * hash(i * 9)]); });
  const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xc9d6bf, roughness: 1 }), spots.length), m4 = new THREE.Matrix4(); spots.forEach(([x, z, s], i) => im.setMatrixAt(i, m4.makeScale(s, s, s).setPosition(x, s + 5, z))); im.castShadow = true; S.scene.add(im);
  [[-24, -424, "Karim's plot"], [1000, 1080, "Rahima's plot"], [-64, 696, 'Plot 3']].forEach(([x, z, n]) => S.pin(x, z, `<span>${n}<i>Payout started</i></span>`, 4)); S.hide = (x) => x < .36;
  S.go();
})();