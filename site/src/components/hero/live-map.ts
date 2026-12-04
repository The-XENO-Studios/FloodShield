// Light, draggable version of the stitched 3D map. Loaded on desktop only, on demand.
// Stitches are drawn by the graphics card from plain geometry, so there are no big textures.
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Data3DTexture,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  HemisphereLight,
  LinearFilter,
  type Material,
  MOUSE,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NeutralToneMapping,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  RedFormat,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  ShapeUtils,
  SpotLight,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Day, Theme } from "./map-images";

type Pt = [number, number];
type Data = { size: Pt; b: number[][]; r: number[][]; v: number[][]; w: number[][]; st: number[][] };

const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const looks = {
  light: {
    bg: "#fcf6ea", cloth: ["#f6efe0", "#f9f3e6", "#f2eada", "#f7f0e2", "#f4ecdd"], rare: ["#f3dfd0", "#e9e6dc"],
    thread: ["#d0103a", "#008a4e", "#e08a00", "#8a1fb0", "#0090a8"], threadA: 0.5, edgeA: 0.55, busy: 0.6,
    seam: "#e2d5c0", road: ["#8f1832", "#ffe9cf"], lane: "#b3213f", river: ["#6f93d8", "#ffffff"], flood: "#2c40e8",
    floodThread: "#e8ebff", rim: "vec3(1.)", houses: ["#f08a5e", "#d4583c"], foot: 0.62, exposure: 0.98,
    sun: { color: 0xfff0da, power: 2.9, from: [-2300, 1500, 300] }, sky: [0xffffff, 0xd9c6b6, 1.55],
  },
  dark: {
    bg: "#0a1428", cloth: ["#622a30", "#25463a", "#574529", "#47303f", "#1c3752"], rare: [],
    thread: ["#d3dcf0", "#d3dcf0", "#d3dcf0", "#d3dcf0", "#d3dcf0"], threadA: 0.26, edgeA: 0.3, busy: 0.54,
    seam: "#0a1a36", road: ["#081226", "#ffc07a"], lane: "#d8c4a8", river: ["#214f9c", "#a9c8ff"], flood: "#3a4dff",
    floodThread: "#e4e8ff", rim: "vec3(.93,.95,1.)", houses: ["#ffc79a", "#f08b55"], foot: 0.4, exposure: 1.1,
    sun: { color: 0xb4ccff, power: 1.7, from: [1500, 1500, -1500] }, sky: [0x9ab6f0, 0x3a4470, 1.5],
  },
} as const;

const CAM = new Vector3(-760, 1010, 1640);
const AT = new Vector3(-40, 0, 250);
const FOV = 35;
const LEN = 2900;
const MOON = new Vector3(0.5, 1, -0.42).normalize();

// Let the page breathe between pieces of work.
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

const undelta = (f: number[], i = 0) => {
  for (let k = i + 2; k < f.length; k++) f[k] += f[k - 2];
  return f;
};

let dataPromise: Promise<Data> | undefined;
const loadData = () =>
  (dataPromise ??= fetch("/map/feni.json")
    .then((r) => r.json())
    .then((d: Data) => {
      for (const k of ["b", "w", "st"] as const) d[k].forEach((f) => undelta(f));
      for (const k of ["r", "v"] as const) d[k].forEach((f) => undelta(f, 1));
      return d;
    }));

// A flat strip along a line, with the distance along and across it for drawing stitches.
function strips(lines: number[][], from: number, width: number, y: number) {
  const P: number[] = [], U: number[] = [], I: number[] = [];
  for (const f of lines) {
    const n = (f.length - from) / 2, base = P.length / 3;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const x = f[from + i * 2] / 2, z = f[from + i * 2 + 1] / 2;
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      if (i) along += Math.hypot(x - f[from + a * 2] / 2, z - f[from + a * 2 + 1] / 2);
      const dx = f[from + b * 2] - f[from + a * 2], dz = f[from + b * 2 + 1] - f[from + a * 2 + 1];
      const l = Math.hypot(dx, dz) || 1, ox = ((-dz / l) * width) / 2, oz = ((dx / l) * width) / 2;
      P.push(x + ox, y, z + oz, x - ox, y, z - oz);
      U.push(along, width / 2, along, -width / 2);
      if (i) {
        const k = base + i * 2;
        I.push(k - 2, k, k - 1, k - 1, k, k + 1);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("line", new Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

const stitchGlsl = /* glsl */ `
  float band(float d, float w, float f) { return 1. - smoothstep(w * .5 - f, w * .5 + f, abs(d)); }
  float dash(float u, float on, float off) { float p = u / (on + off), f = fwidth(u) * .7; return mix(band((fract(p) - .5) * (on + off), on, f), on / (on + off), smoothstep(.2, .6, fwidth(p))); }
  vec3 ink(vec3 a, vec3 b, float k) { vec3 c = mix(sqrt(a), sqrt(b), k); return c * c; }
`;

function stitched(m: MeshLambertMaterial, thread: string, width: number, on: number, off: number) {
  const c = new Color(thread);
  m.onBeforeCompile = (s) => {
    s.uniforms.thread = { value: c };
    s.vertexShader = "attribute vec2 line; varying vec2 vL;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vL = line;");
    s.fragmentShader =
      `uniform vec3 thread; varying vec2 vL;\n${stitchGlsl}` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `diffuseColor.rgb = ink(diffuseColor.rgb, thread, band(vL.y, ${width.toFixed(1)}, fwidth(vL.y) * .7) * dash(vL.x, ${on.toFixed(1)}, ${off.toFixed(1)}));`,
      );
  };
  m.customProgramCacheKey = () => `stitched${width}${on}${off}`;
  return m;
}

// Small lanes are only a running stitch.
function lane(m: MeshLambertMaterial) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = "attribute vec2 line; varying vec2 vL;\n" + s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vL = line;");
    s.fragmentShader =
      `varying vec2 vL;\n${stitchGlsl}` +
      s.fragmentShader.replace("#include <color_fragment>", "diffuseColor.a *= band(vL.y, 3., fwidth(vL.y) * .7) * dash(vL.x, 9., 8.);");
  };
  m.customProgramCacheKey = () => "lane";
  return m;
}

// Irregular patches, as in a real patchwork quilt.
function quilt(D: Data, look: (typeof looks)[Theme]) {
  const [MW, MH] = D.size, SZ = 250;
  const site = (i: number, j: number): Pt => [
    (i + 0.5 + (hash(i * 37.1 + j * 11.3) - 0.5) * 0.95) * SZ - MW / 2,
    (j + 0.5 + (hash(i * 13.7 + j * 71.9) - 0.5) * 0.95) * SZ * 0.86 - MH / 2,
  ];
  const patches: { P: Pt[]; x: number; z: number; id: number; c: number }[] = [];
  for (let j = -1; j < MH / SZ / 0.86 + 1; j++)
    for (let i = -1; i < MW / SZ + 1; i++) {
      const [x, z] = site(i, j);
      let P: Pt[] = [[x - 600, z - 600], [x + 600, z - 600], [x + 600, z + 600], [x - 600, z + 600]];
      for (let b = -2; b < 3; b++)
        for (let a = -2; a < 3; a++) {
          if (!a && !b) continue;
          const [u, v] = site(i + a, j + b), mx = (x + u) / 2, mz = (z + v) / 2, nx = u - x, nz = v - z;
          const d = (p: Pt) => (p[0] - mx) * nx + (p[1] - mz) * nz;
          const Q: Pt[] = [];
          P.forEach((p, k) => {
            const q = P[(k + 1) % P.length], e = d(p), f = d(q);
            if (e <= 0) Q.push(p);
            if (e * f < 0) Q.push([lerp(p[0], q[0], e / (e - f)), lerp(p[1], q[1], e / (e - f))]);
          });
          P = Q;
        }
      patches.push({ P, x, z, id: i * 131 + j * 17, c: 0 });
    }
  // neighbours never share a colour
  patches.forEach((p, i) => {
    const n = [0, 0, 0, 0, 0];
    for (let j = 0; j < i; j++) {
      const d = Math.hypot(patches[j].x - p.x, patches[j].z - p.z);
      if (d < 420) n[patches[j].c] += d < 330 ? 10 : 1;
    }
    const m = Math.min(...n), o = [0, 1, 2, 3, 4].filter((c) => n[c] === m);
    p.c = o[Math.floor(hash(p.id * 2.3) * o.length)];
  });

  const town = new Map<string, number>(), key = (x: number, z: number) => Math.round(x / 200) + "|" + Math.round(z / 200);
  for (const f of D.b) {
    const k = key(f[0] / 2, f[1] / 2);
    town.set(k, (town.get(k) || 0) + 1);
  }
  const pos: number[] = [], col: number[] = [], thr: number[] = [], row: number[] = [], edge: number[] = [];
  const a = new Color(), b = new Color();
  for (const { P, x, z, id, c } of patches) {
    if (P.length < 3) continue;
    const busy = (town.get(key(x, z)) || 0) > 14, r = hash(id * 1.7);
    a.set(look.rare.length ? (!busy && hash(id * 4.1) > 0.88 ? look.rare[Math.floor(r * 2)]! : look.cloth[Math.floor(r * 5)]) : look.cloth[c]);
    b.set(look.thread[c]);
    let L = 0, ux = 1, uz = 0;
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l > L) [L, ux, uz] = [l, (q[0] - p[0]) / l, (q[1] - p[1]) / l];
    });
    const first = Math.min(...P.map((p) => p[1] * ux - p[0] * uz));
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const far = Math.abs((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / l;
      const mid = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / l;
      for (const [v, e, s] of [[[x, z], far, mid], [q, 0, l], [p, 0, 0]] as [Pt, number, number][]) {
        pos.push(v[0], 0, v[1]);
        col.push(a.r, a.g, a.b);
        thr.push(b.r, b.g, b.b, busy ? look.busy : 1);
        row.push(v[0] * ux + v[1] * uz + id * 7.3, (v[1] * ux - v[0] * uz - first) / 11 - 0.75);
        edge.push(e, s);
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  g.setAttribute("thr", new Float32BufferAttribute(thr, 4));
  g.setAttribute("row", new Float32BufferAttribute(row, 2));
  g.setAttribute("edge", new Float32BufferAttribute(edge, 2));
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.seam = { value: new Color(look.seam) };
    s.vertexShader =
      "attribute vec4 thr; attribute vec2 row, edge; varying vec4 vT; varying vec2 vR, vE;\n" +
      s.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vT = thr; vR = row; vE = edge;");
    s.fragmentShader =
      `uniform vec3 seam; varying vec4 vT; varying vec2 vR, vE;\n${stitchGlsl}` +
      s.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float n = floor(vR.y + .5), fy = fwidth(vR.y) * 11.;
        float rows = mix(band((vR.y - n) * 11., 2.1, fy * .7), .19, smoothstep(4., 9., fy)) * dash(vR.x + mod(n, 2.) * 9. + fract(sin(n * 12.9) * 43.7) * 3., 10., 8.) * smoothstep(7.5, 9.5, vE.x);
        float ring = band(vE.x - 6.2, 2.1, fwidth(vE.x) * .7) * dash(vE.y, 10., 8.);
        diffuseColor.rgb = ink(diffuseColor.rgb, vT.rgb, vT.a * max(rows * ${look.threadA.toFixed(2)}, ring * ${look.edgeA.toFixed(2)}));
        diffuseColor.rgb = ink(diffuseColor.rgb, seam, band(vE.x, 4., fwidth(vE.x) * .7));`,
      );
  };
  const mesh = new Mesh(g, m);
  mesh.receiveShadow = true;
  return mesh;
}

async function houses(D: Data, look: (typeof looks)[Theme], night: boolean) {
  const P: number[] = [], N: number[] = [], C: number[] = [];
  const A = new Color(look.houses[0]), B = new Color(look.houses[1]), c = new Color();
  let t = performance.now();
  for (let id = 0; id < D.b.length; id++) {
    if (id % 200 === 0 && performance.now() - t > 8) {
      await pause();
      t = performance.now();
    }
    const f = D.b[id];
    const pts: Vector2[] = [];
    for (let i = 0; i < f.length; i += 2) pts.push(new Vector2(f[i] / 2, f[i + 1] / 2));
    let area = ShapeUtils.area(pts);
    if (area < 0) {
      pts.reverse();
      area = -area;
    }
    if (area < 12) continue;
    let x = 0, z = 0;
    for (const p of pts) {
      x += p.x / pts.length;
      z += p.y / pts.length;
    }
    const centre = Math.exp(-(((x + 1500) / 1150) ** 2 + ((z - 420) / 900) ** 2));
    const h = 1.12 * (5 + Math.min(20, Math.sqrt(area) * 0.42) * (0.45 + 0.55 * hash(id)) + centre * (6 + 30 * hash(id * 3) ** 3));
    c.copy(A).lerp(B, hash(id * 7) ** 1.4).multiplyScalar(0.86);
    const put = (px: number, y: number, pz: number, nx: number, ny: number, nz: number, k: number) => {
      P.push(px, y, pz);
      N.push(nx * 127, ny * 127, nz * 127, 0);
      C.push(c.r * k * 255, c.g * k * 255, c.b * k * 255, 255);
    };
    const faces = pts.length === 4 ? [[0, 1, 2], [0, 2, 3]] : ShapeUtils.triangulateShape(pts, []);
    for (const q of faces) for (const i of [q[0], q[2], q[1]]) put(pts[i].x, h, pts[i].y, 0, 1, 0, 1);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.y - a.y, l = Math.hypot(dx, dz) || 1;
      for (const [p, y] of [[a, -4], [a, h], [b, h], [a, -4], [b, h], [b, -4]] as [Vector2, number][])
        put(p.x, y, p.y, dz / l, 0, -dx / l, y === h ? 0.93 : look.foot);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new BufferAttribute(new Int8Array(N), 4, true));
  g.setAttribute("color", new BufferAttribute(new Uint8Array(C), 4, true));
  const m = new Mesh(
    g,
    new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, ...(night ? { emissive: 0xff9a55, emissiveIntensity: 0.24 } : {}) }),
  );
  m.castShadow = m.receiveShadow = true;
  return m;
}

export type LiveMap = { setDay(day: Day): void; dispose(): void };

export async function createLiveMap(
  canvas: HTMLCanvasElement,
  theme: Theme,
  day: Day,
  ground: readonly (readonly [number, number])[],
  onPins: (at: Pt[]) => void,
  onGrab: () => void,
  signal: AbortSignal,
): Promise<LiveMap | undefined> {
  const look = looks[theme], night = theme === "dark";
  const [D, mask] = await Promise.all([loadData(), new TextureLoader().loadAsync("/map/flood-mask.webp")]);
  if (signal.aborted) return;
  await pause();

  const r = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  r.toneMapping = NeutralToneMapping;
  r.toneMappingExposure = look.exposure;
  r.shadowMap.enabled = true;
  r.shadowMap.type = PCFSoftShadowMap;
  r.shadowMap.autoUpdate = false; // nothing moves, so shadows are drawn once
  r.shadowMap.needsUpdate = true;

  const scene = new Scene();
  scene.background = new Color(look.bg);
  scene.fog = new Fog(look.bg, 2000, 4300);
  const camera = new PerspectiveCamera(FOV, 16 / 9, 100, 9000);
  camera.position.copy(CAM);
  const level = { value: day === "flood" ? 1 : 0 };

  const [skyTop, skyLow, skyPower] = look.sky;
  scene.add(new HemisphereLight(skyTop, skyLow, skyPower));
  const sun = new DirectionalLight(look.sun.color, look.sun.power);
  sun.position.fromArray(look.sun.from);
  sun.target.position.copy(AT);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 1;
  Object.assign(sun.shadow.camera, { left: -2300, right: 2300, top: 2300, bottom: -2300, near: 10, far: 7000 });
  scene.add(sun, sun.target);
  if (night)
    for (const [x, z, R, power] of [[-50, 745, 390, 8], [60, -330, 400, 4.6], [1180, 20, 420, 4.4]]) {
      const l = new SpotLight(0xc4d6ff, power, 0, Math.atan(R / LEN), 0.85, 0);
      l.position.copy(MOON).multiplyScalar(LEN).add(new Vector3(x, 0, z));
      l.target.position.set(x, 0, z);
      scene.add(l, l.target);
    }

  scene.add(quilt(D, look));
  await pause();
  const flat = (f: number[][], from: number, w: number, y: number, colour: string, thread?: [string, number, number, number], o = 1) => {
    const m = new MeshLambertMaterial({ color: colour, side: DoubleSide, transparent: o < 1, opacity: o });
    const mesh = new Mesh(strips(f, from, w, y), thread ? stitched(m, ...thread) : lane(m));
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  flat(D.r.filter((f) => f[0] === 1), 1, 5, 0.6, look.lane, undefined, 0.75);
  flat(D.r.filter((f) => f[0] > 1), 1, 19, 1.1, look.road[0], [look.road[1], 6.5, 17, 13]);
  flat(D.v, 1, 27, 1.6, look.river[0], [look.river[1], 4, 13, 11]);
  {
    const P: number[] = [];
    for (const f of D.w) {
      const pts: Vector2[] = [];
      for (let i = 0; i < f.length; i += 2) pts.push(new Vector2(f[i] / 2, f[i + 1] / 2));
      for (const q of ShapeUtils.triangulateShape(pts, [])) for (const i of [q[0], q[2], q[1]]) P.push(pts[i].x, 1.5, pts[i].y);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(P, 3));
    g.setAttribute("normal", new Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    scene.add(new Mesh(g, new MeshLambertMaterial({ color: look.river[0], side: DoubleSide })));
  }
  await pause();

  // Flood: the real water outline, filled with blue silk and white running stitch.
  const [MW, MH] = D.size;
  const pools = night
    ? "float ml = 0.; " +
      [[-50, 745, 390, 1], [60, -330, 400, 0.68], [1180, 20, 420, 0.58]]
        .map(([x, z, R, k]) => `ml += ${k.toFixed(2)} * smoothstep(${R.toFixed(1)}, ${(R * 0.25).toFixed(1)}, length(wp - vec2(${x.toFixed(1)}, ${z.toFixed(1)})));`)
        .join(" ") +
      " diffuseColor.rgb *= mix(.8, 1.45, clamp(ml, 0., 1.));"
    : "";
  const wet = (m: MeshBasicMaterial, body: string, head = "", vertex = "") => {
    m.transparent = true;
    m.depthWrite = false;
    m.onBeforeCompile = (s) => {
      s.uniforms.lvl = level;
      s.uniforms.mk = { value: mask };
      s.vertexShader = `varying vec2 wp; ${head}\n` + s.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>\n wp = position.xz; ${vertex}`);
      s.fragmentShader =
        `uniform float lvl; uniform sampler2D mk; varying vec2 wp; ${head.replace(/attribute[^;]+;/, "")}\n${stitchGlsl}` +
        s.fragmentShader.replace(
          "#include <color_fragment>",
          `vec4 q = texture2D(mk, vec2(wp.x / ${MW.toFixed(1)} + .5, .5 - wp.y / ${MH.toFixed(1)}));
          float a = smoothstep(.36, .58, q.r) * smoothstep(1. - lvl * 1.35, 1.12 - lvl * 1.35, q.g + .14);
          if (a < .02 || lvl < .01) discard; diffuseColor.a *= a; ${body} ${pools}`,
        );
    };
    m.customProgramCacheKey = () => "wet" + body.length + theme;
    return m;
  };
  mask.anisotropy = 8;
  const water = new Mesh(
    new PlaneGeometry(MW, MH).rotateX(-Math.PI / 2),
    wet(
      new MeshBasicMaterial({ color: look.flood }),
      `float sh = sin(wp.x * .0105 + wp.y * .017 + sin(wp.y * .009) * 2.2) * .5 + .5; diffuseColor.rgb *= mix(.74, 1.22, sh * sh);
       diffuseColor.rgb = mix(${look.rim}, diffuseColor.rgb, smoothstep(.56, .74, q.r));`,
    ),
  );
  water.position.y = 2.4;
  water.renderOrder = 2;
  const thread = new Mesh(
    strips(D.st, 0, 4.4, 3),
    wet(
      new MeshBasicMaterial({ color: look.floodThread, side: DoubleSide }),
      "diffuseColor.a *= dash(vL.x, 9., 9.) * band(vL.y, 3.3, fwidth(vL.y) * .7);",
      "attribute vec2 line; varying vec2 vL;",
      "vL = line;",
    ),
  );
  thread.renderOrder = 3;
  scene.add(water, thread);

  scene.add(await houses(D, look, night));
  if (signal.aborted) {
    r.dispose();
    return;
  }

  // Clouds and moonlight, placed exactly where the still picture has them.
  const ctl = new OrbitControls(camera, canvas);
  ctl.target.copy(AT);
  const home = Math.atan2(CAM.x - AT.x, CAM.z - AT.z);
  Object.assign(ctl, {
    enableDamping: true, dampingFactor: 0.07, rotateSpeed: 0.45, enableZoom: false, screenSpacePanning: false,
    minPolarAngle: 0.45, maxPolarAngle: 1.12, minAzimuthAngle: home - 1.1, maxAzimuthAngle: home + 1.1,
  });
  // left-drag moves the map, right-drag (or Shift + drag) turns it
  ctl.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: null, RIGHT: MOUSE.ROTATE };
  canvas.style.touchAction = "pan-y";
  ctl.update();
  camera.updateMatrixWorld();
  const ray = new Raycaster();
  const N = 48, noise = new Uint8Array(N * N * N);
  {
    const grid = (p: number) => {
      const a = Float32Array.from({ length: p * p * p }, (_, i) => hash(i * 1.37 + p * 91));
      const f = (v: number) => v * v * (3 - 2 * v);
      const g = (q: number, s: number, t: number) => a[((t % p) * p + (s % p)) * p + (q % p)];
      return (x: number, y: number, z: number) => {
        x *= p; y *= p; z *= p;
        const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = f(x - i), v = f(y - j);
        const layer = (t: number) => lerp(lerp(g(i, j, t), g(i + 1, j, t), u), lerp(g(i, j + 1, t), g(i + 1, j + 1, t), u), v);
        return lerp(layer(k), layer(k + 1), f(z - k));
      };
    };
    const o = [grid(5), grid(10), grid(20)], b = (v: number) => 1 - Math.abs(v * 2 - 1);
    for (let z = 0, q = 0; z < N; z++) {
      if (z % 8 === 0) await pause();
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++, q++)
          noise[q] = 255 * (b(o[0](x / N, y / N, z / N)) * 0.55 + b(o[1](x / N, y / N, z / N)) * 0.3 + b(o[2](x / N, y / N, z / N)) * 0.15);
    }
  }
  const n3 = new Data3DTexture(noise, N, N, N);
  n3.format = RedFormat;
  n3.minFilter = n3.magFilter = LinearFilter;
  n3.wrapS = n3.wrapT = n3.wrapR = RepeatWrapping;
  n3.unpackAlignment = 1;
  n3.needsUpdate = true;
  const from = (night ? new Vector3(0.75, 0.62, -0.3) : new Vector3(-0.8, 0.6, 0.12)).normalize();
  const spots = [[-0.9, 0.5, 250], [-0.66, 0.2, 215], [-0.42, 0.74, 270], [-0.2, 0.7, 200], [-0.97, -0.02, 230], [0.07, 0.77, 260], [0.42, 0.72, 230], [0.7, 0.8, 270], [0.3, 0.1, 200], [0.66, 0.06, 215], [0.9, -0.14, 235], [-0.4, -0.02, 175], [0.82, -0.46, 165]];
  const box = new BoxGeometry(1, 1, 1);
  spots.forEach(([nx, ny, w], i) => {
    if (night && ![0, 2, 6, 10].includes(i)) return;
    ray.setFromCamera(new Vector2(nx, ny), camera);
    const k = (210 - ray.ray.origin.y) / ray.ray.direction.y;
    const m = new Mesh(
      box,
      new ShaderMaterial({
        side: BackSide, transparent: true, depthTest: false, depthWrite: false,
        uniforms: {
          n3: { value: n3 }, sun: { value: from }, seed: { value: hash(i * 5.7) * 9 },
          hi: { value: night ? new Vector3(0.6, 0.72, 1.05) : new Vector3(1.12, 1.11, 1.1) },
          lo: { value: night ? new Vector3(0.07, 0.11, 0.3) : new Vector3(0.5, 0.54, 0.78) },
        },
        vertexShader: "varying vec3 o, d; void main() { o = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; d = position - o; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: /* glsl */ `precision highp sampler3D; uniform sampler3D n3; uniform vec3 sun, hi, lo; uniform float seed; varying vec3 o, d;
          float h(float n) { return fract(sin(n * 127.1 + seed * 311.7) * 43758.5453); }
          float blob(vec3 p, vec3 c, float r) { return 1. - length((p - c) * vec3(1., 1.12, 1.)) / r; }
          float den(vec3 p) {
            if (max(abs(p.x), max(abs(p.y), abs(p.z))) > .5) return 0.;
            float s = blob(p, vec3(0., -.1, 0.), .33);
            for (float i = 0.; i < 5.; i++) { float a = i * 1.2566 + h(i) * 1.1; s = max(s, blob(p, vec3(cos(a) * (.15 + .13 * h(i + 9.)), -.17 + .16 * h(i + 20.), sin(a) * .18), .17 + .1 * h(i + 5.))); }
            s = min(s, (p.y + .33) * 5.); if (s < -.1) return 0.;
            float n = texture(n3, p * .95 + seed).r * .72 + texture(n3, p * 2.3 + seed * 1.7).r * .28;
            return clamp((s - (1. - n) * .62 + .05) * 3.1, 0., 1.);
          }
          void main() {
            vec3 r = normalize(d), inv = 1. / r, a = (vec3(-.5) - o) * inv, b = (vec3(.5) - o) * inv, mn = min(a, b), mx = max(a, b);
            float t0 = max(max(mn.x, max(mn.y, mn.z)), 0.), t1 = min(mx.x, min(mx.y, mx.z)); if (t0 >= t1) discard;
            const float S = 34.; float dt = 1.5 / S, j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453), T = 1.; vec3 p = o + r * (t0 + dt * j), C = vec3(0.);
            for (float i = 0.; i < S; i++) {
              if (t0 + dt * (i + j) > t1) break; float q = den(p);
              if (q > .01) { float L = den(p + sun * .09) * 1.5 + den(p + sun * .22) * 2.2; vec3 c = mix(lo, hi, clamp(exp(-L * .8) * .82 + smoothstep(-.3, .3, p.y) * .42, 0., 1.)); float al = 1. - exp(-q * dt * ${night ? "3.9" : "6.4"}); C += T * al * c; T *= 1. - al; if (T < .02) break; }
              p += r * dt;
            }
            float A = 1. - T; if (A < .004) discard; gl_FragColor = vec4(C / A, A * .97);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    m.scale.set(w * 1.25, w * 0.78, w * 0.95);
    m.position.copy(ray.ray.direction).multiplyScalar(k).add(ray.ray.origin);
    m.renderOrder = 10;
    scene.add(m);
  });
  if (night)
    for (const [x, z, R, o] of [[-250, 900, 120, 0.17], [-60, 640, 190, 0.2], [190, 930, 105, 0.15], [60, 420, 70, 0.12], [330, 660, 80, 0.1], [-90, -420, 130, 0.12], [170, -250, 80, 0.1], [1060, -60, 120, 0.1], [1360, 120, 170, 0.09], [820, 160, 60, 0.07]]) {
      const m = new Mesh(
        new CylinderGeometry(R * 0.42, R, LEN, 40, 1, true),
        new ShaderMaterial({
          transparent: true, depthWrite: false, depthTest: false, blending: AdditiveBlending, uniforms: { o: { value: o } },
          vertexShader: "varying vec3 n, v; varying float h; void main() { vec4 w = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-w.xyz); h = uv.y; gl_Position = projectionMatrix * w; }",
          fragmentShader: "uniform float o; varying vec3 n, v; varying float h; void main() { float e = pow(max(0., dot(normalize(n), normalize(v))), 1.9); gl_FragColor = vec4(vec3(.5, .68, 1.) * e * o * 1.15 * smoothstep(0., .1, h), 1.); }",
        }),
      );
      m.position.copy(MOON).multiplyScalar(LEN / 2).add(new Vector3(x, 0, z));
      m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), MOON);
      m.renderOrder = 9;
      scene.add(m);
    }

  // Draw only when something changes.
  let W = 1, H = 1, frames = 0, raf = 0, grabbed = false;
  const v = new Vector3();
  const draw = () => {
    r.render(scene, camera);
    if (!grabbed) return;
    onPins(ground.map(([x, z]) => {
      v.set(x, 4, z).project(camera);
      return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H];
    }));
  };
  // keep the view on the map: past these limits its edge would show
  const stay = new Vector3();
  const loop = () => {
    ctl.update();
    stay.set(clamp(ctl.target.x, -1350, 1350), 0, clamp(ctl.target.z, -800, 800)).sub(ctl.target);
    ctl.target.add(stay);
    camera.position.add(stay);
    draw();
    raf = --frames > 0 ? requestAnimationFrame(loop) : 0;
  };
  const wake = (n = 60) => {
    frames = Math.max(frames, n);
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const fit = () => {
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    r.setPixelRatio(Math.min(1.5, devicePixelRatio));
    r.setSize(W, H, false);
    // same crop as the still picture, so the switch is invisible
    const a = W / H, half = Math.tan((FOV * Math.PI) / 360);
    camera.fov = (Math.atan(a > 16 / 9 ? (half * 16) / 9 / a : half) * 360) / Math.PI;
    camera.aspect = a;
    camera.updateProjectionMatrix();
    wake(1);
  };
  ctl.addEventListener("start", () => {
    grabbed = true;
    onGrab();
    wake();
  });
  ctl.addEventListener("change", () => wake());
  await r.compileAsync(scene, camera);
  if (signal.aborted) {
    ctl.dispose();
    r.dispose();
    return;
  }
  const size = new ResizeObserver(fit);
  size.observe(canvas);
  fit();

  let fade = 0;
  return {
    setDay(next) {
      const start = level.value, end = next === "flood" ? 1 : 0, t0 = performance.now();
      const still = !grabbed || matchMedia("(prefers-reduced-motion: reduce)").matches;
      cancelAnimationFrame(fade);
      const step = (t: number) => {
        const k = still ? 1 : clamp((t - t0) / 1500);
        level.value = lerp(start, end, k * k * (3 - 2 * k));
        wake(2);
        if (k < 1) fade = requestAnimationFrame(step);
      };
      step(t0);
    },
    dispose() {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(fade);
      size.disconnect();
      ctl.dispose();
      scene.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (o.material as Material).dispose();
        }
      });
      n3.dispose();
      mask.dispose();
      r.dispose();
    },
  };
}
