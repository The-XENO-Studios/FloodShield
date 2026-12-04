import './hero3.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import D from './feni.json';
import maskUrl from '../assets/flood-mask.png';
import radarUrl from '../assets/radar-before.jpg';

const [MW, MH] = D.size, NIGHT = 0x0d2233, hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const canvas = document.getElementById('c'), r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
const scene = new THREE.Scene(); scene.background = new THREE.Color(NIGHT); scene.fog = new THREE.Fog(NIGHT, 2300, 5600);
const cam = new THREE.PerspectiveCamera(34, 1, 60, 12000), ctl = new OrbitControls(cam, canvas);
const TARGET = new THREE.Vector3(-420, 0, 130); cam.position.set(-1060, 1330, 1780); ctl.target.copy(TARGET);
Object.assign(ctl, { enableDamping: true, dampingFactor: .06, minDistance: 500, maxDistance: 3600, maxPolarAngle: 1.22, zoomSpeed: .6, screenSpacePanning: false });

// light: low warm sun, cool sky
scene.add(new THREE.HemisphereLight(0x9cc3e6, 0x3a3f52, 1.9));
const sun = new THREE.DirectionalLight(0xffe0bd, 4.3); sun.position.set(-2300, 1650, 620); sun.target.position.set(0, 0, 100); sun.castShadow = true; sun.shadow.mapSize.set(8192, 8192); sun.shadow.bias = -.0004; sun.shadow.normalBias = 1.2;
Object.assign(sun.shadow.camera, { left: -2700, right: 2700, top: 2300, bottom: -2300, near: 10, far: 6500 }); scene.add(sun, sun.target);

const tl = new THREE.TextureLoader(), radar = tl.load(radarUrl, () => draw()), mask = tl.load(maskUrl, () => draw()); radar.anisotropy = 8;
// ground: deep blue land with the real radar texture showing through
const ground = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshStandardMaterial({ color: 0x1b4057, roughness: 1, map: radar })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
ground.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'float g=texture2D(map,vMapUv).r; diffuseColor.rgb*=.62+.75*g;'); };
scene.add(ground); const far = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), new THREE.MeshBasicMaterial({ color: NIGHT })); far.rotation.x = -Math.PI / 2; far.position.y = -3; scene.add(far);

// flood: real mask, spreading outward from the deepest parts
const U = { lvl: { value: 1 } }, flood = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH), new THREE.MeshBasicMaterial({ color: 0x4a5cff, toneMapped: false, transparent: true, map: mask, polygonOffset: true, polygonOffsetFactor: -2 })); flood.rotation.x = -Math.PI / 2; flood.position.y = 2.2; flood.receiveShadow = true;
flood.material.onBeforeCompile = (s) => { s.uniforms.lvl = U.lvl; s.fragmentShader = 'uniform float lvl;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec4 q=texture2D(map,vMapUv); float a=smoothstep(.36,.58,q.r)*smoothstep(1.-lvl*1.35,1.12-lvl*1.35,q.g+.14); if(a<.02||lvl<.01) discard; diffuseColor.a=a*.97; diffuseColor.rgb=mix(vec3(.3,.42,1.),diffuseColor.rgb,smoothstep(.55,.8,q.r));'); };
scene.add(flood);

// flat things: roads, rivers, ponds, rail
const ribbon = (f, i0, w, y) => { const P = [], I = []; const n = (f.length - i0) / 2; for (let i = 0; i < n; i++) { const x = f[i0 + i * 2] / 2, z = f[i0 + i * 2 + 1] / 2, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = (f[i0 + b * 2] - f[i0 + a * 2]) / 2, dz = (f[i0 + b * 2 + 1] - f[i0 + a * 2 + 1]) / 2, l = Math.hypot(dx, dz) || 1; P.push(x - dz / l * w / 2, y, z + dx / l * w / 2, x + dz / l * w / 2, y, z - dx / l * w / 2); if (i) { const k = i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
const flat = (geos, color, o = 1, order = 1) => { const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); m.renderOrder = order; scene.add(m); return m; };
flat(D.v.map((f) => ribbon(f, 1, f[0] * 6.5, 1.4)), 0x2f5f93, .95);
flat(D.w.map((f) => { const s = new THREE.Shape(); for (let i = 0; i < f.length; i += 2) s[i ? 'lineTo' : 'moveTo'](f[i] / 2, -f[i + 1] / 2); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, 1.5, 0); }), 0x2f5f93);
for (const [lv, w, o] of [[0, 2.4, .22], [1, 3.6, .38], [2, 8, .62], [3, 14, .8]]) flat(D.r.filter((f) => f[0] === lv).map((f) => ribbon(f, 1, w, 2.6 + lv * .2)), 0xb7d0e2, o, 2);
flat(D.l.map((f) => ribbon(f, 0, 3.5, 2.8)), 0xffb885, .6, 2);

// 19,805 real buildings, extruded into one mesh
{
  const P = [], C = [], N = [], top = new THREE.Color(), A = new THREE.Color(0xffbd8c), B = new THREE.Color(0xf08a55);
  D.b.forEach((f, id) => {
    const pts = []; for (let i = 0; i < f.length; i += 2) pts.push(new THREE.Vector2(f[i] / 2, f[i + 1] / 2));
    let area = THREE.ShapeUtils.area(pts); if (area < 0) { pts.reverse(); area = -area; } if (area < 12) return;
    const cx = pts[0].x, cz = pts[0].y, core = Math.exp(-(((cx + 1500) / 1150) ** 2 + ((cz - 420) / 900) ** 2));
    const h = 5 + Math.min(20, Math.sqrt(area) * .42) * (.45 + .55 * hash(id)) + core * (6 + 30 * hash(id * 3) ** 3);
    top.copy(A).lerp(B, hash(id * 7) * .75); const put = (x, y, z, n, k) => { P.push(x, y, z); N.push(...n); C.push(top.r * k, top.g * k, top.b * k); };
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of [t[0], t[2], t[1]]) put(pts[i].x, h, pts[i].y, [0, 1, 0], 1);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1, n = [dz / l, 0, -dx / l], q = (p, y) => put(p.x, y, p.y, n, y ? .92 : .34); q(a, 0); q(a, h); q(b, h); q(a, 0); q(b, h); q(b, 0); }
  });
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; scene.add(m);
}

// place names painted on the ground
let label3d; const ground_text = (t, x, z, w, rot) => document.fonts.load('600 120px Anek').then(() => { const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 200 }), k = c.getContext('2d'); k.font = '600 120px Anek'; k.textAlign = 'center'; k.fillStyle = '#fff'; k.fillText(t, 512, 130); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 330 / 1024), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .95, depthWrite: false, depthTest: false })); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 9, z); m.renderOrder = 4; scene.add(m); label3d = m; draw(); });
ground_text('Feni, August 2024', 400, 95, 600, -.41);

// plots: real buttons that follow the map
const PINS = [[-24, -424, "Karim's plot"], [1061, 1400, "Rahima's plot"], [-64, 696, 'Plot 3'], [1765, 220, 'Plot 4'], [380, -236, 'Plot 5'], [1401, 32, 'Plot 6'], [1177, -1300, 'Plot 7']], host = document.getElementById('pins');
const els = PINS.map(([x, z, n], i) => { const b = document.createElement('button'); b.innerHTML = `<svg viewBox="0 0 46 56"><path d="M23 55C18 44 2 37 2 22a21 21 0 0 1 42 0c0 15-16 22-21 33Z" fill="#fff"/><path d="M12 19c4-5 7-5 11 0s7 5 11 0M12 28c4-5 7-5 11 0s7 5 11 0" fill="none" stroke="#4a58ff" stroke-width="4" stroke-linecap="round"/></svg><span class="tip">${n}<b></b></span>`; b.onclick = () => { els.forEach((e) => e.classList.toggle('on', e === b)); }; host.append(b); if (!i) b.classList.add('on'); return b; });
const v = new THREE.Vector3(); let busy = 0;
function draw() {
  if (label3d) label3d.rotation.z = ctl.getAzimuthalAngle(); r.render(scene, cam); const W = innerWidth, H = innerHeight;
  PINS.forEach(([x, z], i) => { v.set(x, 12, z).project(cam); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H, hid = v.z > 1 || Y < 120 || X < 0 || X > W - 30 || (X < W * .47 && Y > H * .5); els[i].style.transform = `translate(${X}px,${Y}px)`; els[i].classList.toggle('flip', X > W - 270); els[i].style.opacity = hid ? 0 : 1; els[i].style.pointerEvents = hid ? 'none' : ''; });
}
const loop = () => { ctl.update(); draw(); if (busy-- > 0) requestAnimationFrame(loop); };
const wake = () => { const idle = busy <= 0; busy = 70; if (idle) requestAnimationFrame(loop); };
ctl.addEventListener('start', wake); canvas.addEventListener('pointermove', (e) => e.buttons && wake()); canvas.addEventListener('wheel', wake, { passive: true });
const fit = () => { r.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); draw(); };
addEventListener('resize', fit); ctl.update(); fit();

// date switch: the flood spreads or drains
const btns = [...document.querySelectorAll('.time button')], label = (on) => els.forEach((e) => { e.querySelector('b').textContent = on ? 'Payout started' : 'Dry'; }); label(1); let raf;
btns.forEach((b) => b.onclick = () => { btns.forEach((x) => x.setAttribute('aria-pressed', x === b)); const to = +b.dataset.l, from = U.lvl.value, t0 = performance.now(), d = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1500; label(to); cancelAnimationFrame(raf); const step = (t) => { const k = Math.min(1, (t - t0) / d); U.lvl.value = from + (to - from) * k * k * (3 - 2 * k); draw(); if (k < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); });
window.__cam = (p, t) => { cam.position.set(...p); ctl.target.set(...t); ctl.update(); draw(); };
