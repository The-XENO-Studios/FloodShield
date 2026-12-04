// Shared 3D map of Feni. Each style brings its own materials, camera and layout.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import D from './feni.json';
import maskUrl from '../assets/flood-mask.png';
import radarUrl from '../assets/radar-before.jpg';
export { THREE, D, mergeGeometries };
export const [MW, MH] = D.size;
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
const img = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
const pixels = (i) => { const c = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }), k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(i, 0, 0); const d = k.getImageData(0, 0, i.width, i.height).data, w = i.width, h = i.height; return (x, z, ch = 0) => { const u = Math.round((x / MW + .5) * w), v = Math.round((z / MH + .5) * h); return u < 0 || v < 0 || u >= w || v >= h ? 0 : d[(v * w + u) * 4 + ch] / 255; }; };

export async function start({ cam, target, fov = 34, bg, fog, exposure = 1.1, max = 3600, min = 300, polar = 1.25, shadow = true, sun, sky }) {
  const [mi, ri] = await Promise.all([img(maskUrl), img(radarUrl), document.fonts.ready]);
  const canvas = document.getElementById('c'), r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = exposure; r.shadowMap.enabled = shadow; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(bg); if (fog) scene.fog = new THREE.Fog(fog[2] ?? bg, fog[0], fog[1]);
  const camera = new THREE.PerspectiveCamera(fov, 1, 20, 14000); camera.position.set(...cam);
  const ctl = new OrbitControls(camera, canvas); ctl.target.set(...target); Object.assign(ctl, { enableDamping: true, dampingFactor: .06, minDistance: min, maxDistance: max, maxPolarAngle: polar, zoomSpeed: .6, screenSpacePanning: false });
  const S = { r, scene, camera, ctl, mask: pixels(mi), radar: pixels(ri), maskTex: new THREE.Texture(mi), radarTex: new THREE.Texture(ri), lvl: { value: 1 }, tick: [], on: 1, live: false };
  for (const t of [S.maskTex, S.radarTex]) { t.needsUpdate = true; t.anisotropy = 8; }
  if (sky) scene.add(new THREE.HemisphereLight(...sky));
  if (sun) { const l = new THREE.DirectionalLight(sun.color, sun.power); l.position.set(...sun.from); l.target.position.set(...target); l.castShadow = shadow; l.shadow.mapSize.set(6144, 6144); l.shadow.bias = -.0005; l.shadow.normalBias = sun.nb ?? 1; l.shadow.radius = sun.soft ?? 2; const b = sun.box ?? 2300; Object.assign(l.shadow.camera, { left: -b, right: b, top: b, bottom: -b, near: 10, far: 9000 }); scene.add(l, l.target); S.sun = l; }
  // pins: real buttons that follow the ground
  const host = document.getElementById('pins'), v = new THREE.Vector3(); S.pins = [];
  S.draw = () => {
    for (const f of S.tick) f(performance.now() / 1000); S.composer ? S.composer.render() : r.render(scene, camera); const W = innerWidth, H = innerHeight;
    for (const p of S.pins) { v.set(p.x, p.y ?? 12, p.z).project(camera); const X = (v.x + 1) / 2 * W, Y = (1 - v.y) / 2 * H, hid = v.z > 1 || X < 20 || X > W - 20 || Y < 60 || Y > H - 20 || (S.hide && S.hide(X / W, Y / H)); p.el.style.transform = `translate(${X}px,${Y}px)`; p.el.classList.toggle('flip', X > W - 280); p.el.style.opacity = hid ? 0 : 1; p.el.style.pointerEvents = hid ? 'none' : ''; }
  };
  S.pin = (x, z, html, y) => { const el = document.createElement('button'); el.innerHTML = html; el.onclick = () => S.pins.forEach((p) => p.el.classList.toggle('on', p.el === el)); host.append(el); const p = { x, z, y, el }; S.pins.push(p); return p; };
  let busy = 0; const loop = () => { ctl.update(); S.draw(); if (S.live || busy-- > 0) requestAnimationFrame(loop); else busy = 0; };
  S.wake = () => { const idle = busy <= 0 && !S.live; busy = 70; if (idle) requestAnimationFrame(loop); };
  ctl.addEventListener('start', S.wake); canvas.addEventListener('pointermove', (e) => e.buttons && S.wake()); canvas.addEventListener('wheel', S.wake, { passive: true });
  const fit = () => { r.setSize(innerWidth, innerHeight, false); S.composer?.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); S.draw(); };
  S.go = (live) => { addEventListener('resize', fit); ctl.update(); fit(); S.live = live && !matchMedia('(prefers-reduced-motion: reduce)').matches; if (S.live) requestAnimationFrame(loop); window.__cam = (p, t) => { camera.position.set(...p); ctl.target.set(...t); ctl.update(); S.draw(); }; window.READY = true; };
  // date switch: the flood spreads or drains
  let raf; S.setFlood = (to) => { S.on = to; document.querySelectorAll('[data-l]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.l === to)); document.body.classList.toggle('dry', !to); const from = S.lvl.value, t0 = performance.now(), d = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1500; cancelAnimationFrame(raf); const step = (t) => { const k = clamp((t - t0) / d); S.lvl.value = from + (to - from) * k * k * (3 - 2 * k); S.draw(); if (k < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); };
  document.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => S.setFlood(+b.dataset.l));
  return S;
}

// flood surface: alpha comes from the real mask; `frag` may recolour diffuseColor (q = mask sample, wp = world xz)
export function floodSurface(S, material, { y = 2.2, frag = '', seg = 1 } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(MW, MH, seg, seg).rotateX(-Math.PI / 2), material); m.position.y = y; material.transparent = true; material.polygonOffset = true; material.polygonOffsetFactor = -2;
  material.onBeforeCompile = (s) => {
    s.uniforms.lvl = S.lvl; s.uniforms.mk = { value: S.maskTex };
    s.vertexShader = 'varying vec2 muv; varying vec2 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n muv=uv; wp=position.xz;');
    s.fragmentShader = 'uniform float lvl; uniform sampler2D mk; varying vec2 muv; varying vec2 wp;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n vec4 q=texture2D(mk,muv); float a=smoothstep(.36,.58,q.r)*smoothstep(1.-lvl*1.35,1.12-lvl*1.35,q.g+.14); if(a<.02||lvl<.01) discard; diffuseColor.a*=a; ${frag}`);
  };
  S.scene.add(m); return m;
}

export const ribbon = (f, i0, w, y) => { const P = [], I = [], n = (f.length - i0) / 2; for (let i = 0; i < n; i++) { const x = f[i0 + i * 2] / 2, z = f[i0 + i * 2 + 1] / 2, a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = (f[i0 + b * 2] - f[i0 + a * 2]) / 2, dz = (f[i0 + b * 2 + 1] - f[i0 + a * 2 + 1]) / 2, l = Math.hypot(dx, dz) || 1; P.push(x - dz / l * w / 2, y, z + dx / l * w / 2, x + dz / l * w / 2, y, z - dx / l * w / 2); if (i) { const k = i * 2; I.push(k - 2, k, k - 1, k - 1, k, k + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; };
export const flat = (S, geos, mat, order = 1) => { const m = new THREE.Mesh(mergeGeometries(geos), mat.isMaterial ? mat : new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, ...mat })); m.renderOrder = order; S.scene.add(m); return m; };
export const pond = (f, y) => { const s = new THREE.Shape(); for (let i = 0; i < f.length; i += 2) s[i ? 'lineTo' : 'moveTo'](f[i] / 2, -f[i + 1] / 2); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, y, 0); };

// every real building as an extruded block. height(area,x,z,id), color(id,area) -> THREE.Color, base(x,z) ground height, foot = darkness at the bottom
export function buildings(S, { height, color, base = () => 0, foot = .34, keep = () => true, mat = {}, grow = 1 }) {
  const P = [], C = [], N = [];
  D.b.forEach((f, id) => {
    let pts = []; for (let i = 0; i < f.length; i += 2) pts.push(new THREE.Vector2(f[i] / 2, f[i + 1] / 2));
    let A = THREE.ShapeUtils.area(pts); if (A < 0) { pts.reverse(); A = -A; } if (A < 12) return; const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length, cz = pts.reduce((s, p) => s + p.y, 0) / pts.length; if (!keep(cx, cz, id, A)) return;
    if (grow !== 1) pts = pts.map((p) => new THREE.Vector2(cx + (p.x - cx) * grow, cz + (p.y - cz) * grow));
    const y0 = base(cx, cz), h = y0 + height(A, cx, cz, id), c = color(id, A, cx, cz), put = (x, y, z, n, k) => { P.push(x, y, z); N.push(...n); C.push(c.r * k, c.g * k, c.b * k); };
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) for (const i of [t[0], t[2], t[1]]) put(pts[i].x, h, pts[i].y, [0, 1, 0], 1);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1, n = [dz / l, 0, -dx / l], q = (p, y) => put(p.x, y, p.y, n, y === h ? .93 : foot); q(a, y0 - 4); q(a, h); q(b, h); q(a, y0 - 4); q(b, h); q(b, y0 - 4); }
  });
  const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, side: THREE.DoubleSide, ...mat })); m.castShadow = m.receiveShadow = true; S.scene.add(m); return m;
}
export const tall = (A, x, z, id) => 5 + Math.min(20, Math.sqrt(A) * .42) * (.45 + .55 * hash(id)) + Math.exp(-(((x + 1500) / 1150) ** 2 + ((z - 420) / 900) ** 2)) * (6 + 30 * hash(id * 3) ** 3);

// words lying on the ground
export function words(S, t, x, z, w, rot = 0, { font = '600 120px Anek', color = '#fff', o = .95, y = 9, sy = 1.6, track = '0px', add } = {}) { const c = Object.assign(document.createElement('canvas'), { width: 2048, height: 256 }), k = c.getContext('2d'); k.font = font; k.letterSpacing = track; const tw = k.measureText(t).width; c.width = Math.ceil(tw + 60); k.font = font; k.letterSpacing = track; k.fillStyle = color; k.fillText(t, 30, 170); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 256 / c.width * sy), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: o, depthWrite: false, depthTest: false, toneMapped: false, fog: true, ...(add ? { blending: THREE.AdditiveBlending } : {}) })); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, y, z); m.renderOrder = 4; S.scene.add(m); return m; }

// a painted ground picture covering a window of the map. paint(ctx, X, Z, k) draws in world metres through X(), Z()
export function painted(S, [x0, z0, w, h], paint, { px = 4096, y = 0, mat = {}, transparent } = {}) { const c = Object.assign(document.createElement('canvas'), { width: px, height: Math.round(px * h / w) }), k = px / w, t = c.getContext('2d'); t.lineJoin = t.lineCap = 'round'; paint(t, (x) => (x - x0) * k, (z) => (z - z0) * k, k); const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 1, transparent: !!transparent, ...mat })); m.position.set(x0 + w / 2, y, z0 + h / 2); m.receiveShadow = true; S.scene.add(m); return m; }
export const trace = (t, f, X, Z, i = 0) => { t.moveTo(X(f[i] / 2), Z(f[i + 1] / 2)); for (i += 2; i < f.length; i += 2) t.lineTo(X(f[i] / 2), Z(f[i + 1] / 2)); };

// small farm plots on a warped grid: cb(points, id, centreX, centreZ)
export function plots([x0, z0, w, h], a, b, cb) { const nx = Math.ceil(w / a), nz = Math.ceil(h / b), ph = (i, j) => { const x = x0 + i * a, z = z0 + j * b; return [x + Math.sin(z * .004 + 1) * 55 + Math.sin(z * .017) * 11 + (hash(i * 31 + j * 7) - .5) * a * .22, z + Math.sin(x * .0035) * 60 + Math.sin(x * .013 + 2) * 12 + (hash(i * 13 + j * 57) - .5) * b * .22]; }; for (let j = -2; j < nz + 2; j++) for (let i = -2; i < nx + 2; i++) { const p = [ph(i, j), ph(i + 1, j), ph(i + 1, j + 1), ph(i, j + 1)]; cb(p, i * 131 + j * 17, (p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2); } }
