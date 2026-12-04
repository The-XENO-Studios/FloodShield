// One whole cloth, sewn the kantha way: close wavy rows of running stitch that pucker the fabric.
import { THREE, D, painted, floodSurface, trace, hash, lerp, MW, MH } from './core3d.js';

// classic kantha threads: off-white, red, blue, green, black (lighter versions at night)
const THREAD = {
  day: { cloth: '#f8f1e2', white: '#ffffff', red: '#b51f3a', blue: '#2b4c9b', green: '#2c7552', black: '#2d2735', road: ['#8f1832', '#c43a50'], river: ['#4a74c4', '#86a9e4'], drop: 'rgba(74,44,40,.34)' },
  night: { cloth: '#1a3b6d', white: '#a9c0ec', red: '#ff8f86', blue: '#8fb9ff', green: '#7fd8b4', black: '#b9a27c', road: ['#c9783a', '#ffc27c'], river: ['#2450a6', '#5f8fe6'], drop: 'rgba(3,9,26,.5)' },
};

// shared by the cloth and the flood, so the rows run straight through both
const STITCH = `
  float kh(float n){ return fract(sin(n*91.345+47.85)*43758.5453); }
  float kn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); float a=i.x+i.y*57.; return mix(mix(kh(a),kh(a+1.),f.x),mix(kh(a+57.),kh(a+58.),f.x),f.y); }
  const float SP=13.5, LN=23.;
  float row(vec2 p){ return (p.y+sin(p.x*.0088+p.y*.0021)*36.+sin(p.x*.0205-p.y*.0052+1.3)*8.)/SP; }
  float thread(vec2 p){ float v=row(p), r=floor(v), f=(v-r-.5)*SP, u=p.x/LN+kh(r)*.5+.5*mod(r,2.), k=floor(u), g=(u-k-.5)*LN, a=kh(r*13.7+k*3.1); f+=g*(a-.5)*.14+(a-.5)*1.6; return length(vec2(max(abs(g)-5.8-a*2.2,0.),f))-2.1; }
  // x thread, y its shadow, z light and dark of the puckered cloth
  vec3 sew(vec2 p){
    float px=max(.35,max(length(dFdx(p)),length(dFdy(p)))*.55), far=smoothstep(5.,11.,px);
    float t=1.-smoothstep(-px,px,thread(p)), s=1.-smoothstep(-px-1.4,px+1.4,thread(p-vec2(1.5,2.6)));
    float v=row(p), puff=sin((v-floor(v))*6.2832)*(.45+.75*kn(p*vec2(.045,.03)));
    vec2 q=vec2(p.x*.075,v*.62), L=vec2(.34,.3); float wr=kn(q)-kn(q+L)+.6*(kn(q*2.1+9.)-kn(q*2.1+9.+L*1.3));
    return vec3(mix(t,.24,far),mix(s*(1.-t),.1,far),(puff*.5+wr*1.9)*(1.-far));
  }`;

export function sewnCloth(S, { NIGHT, PATCH, town, tk, rim, flood, moonlit }) {
  const C = NIGHT ? THREAD.night : THREAD.day, warp = (x, z) => [x + Math.sin(z * .013 + x * .004) * 15 + Math.sin(z * .031) * 5, z + Math.sin(x * .012 - z * .005) * 15 + Math.sin(x * .029 + 2) * 5];
  const pick = (id) => { const r = hash(id * 1.7 + 3); return r < .3 ? 'white' : r < .6 ? 'red' : r < .74 ? 'blue' : r < .9 ? 'green' : 'black'; };
  const edge = (a, b) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14)), o = []; for (let i = 0; i <= n; i++) o.push(warp(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n))); return o; };

  // which thread each field is sewn with
  const tc = Object.assign(document.createElement('canvas'), { width: 4096, height: Math.round(4096 * MH / MW) }), tt = tc.getContext('2d'), K = 4096 / MW; tt.fillStyle = C.white; tt.fillRect(0, 0, tc.width, tc.height);
  for (const { P, id } of PATCH) { if (P.length < 3) continue; tt.fillStyle = C[pick(id)]; tt.beginPath(); P.forEach((p, i) => edge(p, P[(i + 1) % P.length]).forEach(([x, z], j) => tt[i || j ? 'lineTo' : 'moveTo']((x + MW / 2) * K, (z + MH / 2) * K))); tt.fill(); }
  const ttex = new THREE.CanvasTexture(tc); ttex.colorSpace = THREE.SRGBColorSpace; ttex.anisotropy = 8;

  // each seam once, in the colour of one of its two fields
  const seams = new Map(); for (const { P, id, x, z } of PATCH) P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 3) return; const k = Math.round((a[0] + b[0]) / 4) + '|' + Math.round((a[1] + b[1]) / 4), c = pick(id), busy = (town.get(tk(x, z)) || 0) > 14, o = seams.get(k); if (!o || (o.c === 'white' && c !== 'white')) seams.set(k, { p: edge(a, b), c, busy }); });

  const cloth = (t, X, Z, k) => {
    t.fillStyle = C.cloth; t.fillRect(0, 0, t.canvas.width, t.canvas.height);
    const draw = (paths, w, col, dash, cap, dx = 0, dz = 0) => { t.lineCap = cap; t.strokeStyle = col; t.lineWidth = w * k; t.setLineDash(dash.map((v) => v * k)); t.save(); t.translate(dx * k, dz * k); for (const f of paths) { t.beginPath(); f(); t.stroke(); } t.restore(); t.setLineDash([]); t.lineCap = 'round'; };
    const sewLine = (paths, w, col, dash) => { draw(paths, w * 1.1, C.drop, dash, 'round', 1.5, 2.4); draw(paths, w, col, dash, 'round'); t.globalAlpha = .38; draw(paths, w * .3, '#ffffff', dash, 'round', -.5, -w * .2); t.globalAlpha = 1; };
    // satin stitch: short threads side by side
    const satin = (paths, w, [a, b]) => { draw(paths, w + 2, C.drop, [], 'round', 2, 3.4); draw(paths, w, a, [], 'round'); draw(paths, w * .94, b, [2.7, 1.5], 'butt'); };
    for (const c of ['white', 'green', 'blue', 'black', 'red']) for (const busy of [true, false]) { const g = [...seams.values()].filter((s) => s.c === c && s.busy === busy).map((s) => () => s.p.forEach(([x, z], i) => t[i ? 'lineTo' : 'moveTo'](X(x), Z(z)))); t.globalAlpha = 1; sewLine(g, busy ? 3.6 : 5.4, C[c], busy ? [8, 8] : [13, 11]); }
    const of = (fs, i) => fs.map((f) => () => trace(t, f, X, Z, i));
    sewLine(of(D.r.filter((r) => r[0] === 1), 1), 3.2, NIGHT ? C.black : C.red, [7, 7.5]);
    satin(of(D.v, 1), 25, C.river); satin(of(D.r.filter((r) => r[0] > 1), 1), 13, C.road);
    t.beginPath(); for (const f of D.w) { trace(t, f, X, Z); t.closePath(); } t.fillStyle = C.river[0]; t.fill();
  };

  const stitchInto = (m) => { m.material.onBeforeCompile = (s) => {
    s.uniforms.tcol = { value: ttex }; s.uniforms.base = { value: new THREE.Color(C.cloth) };
    s.vertexShader = 'varying vec2 wq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n wq=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = `uniform sampler2D tcol; uniform vec3 base; varying vec2 wq;\n${STITCH}\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 k=sew(wq); float bare=1.-smoothstep(.015,.09,distance(diffuseColor.rgb,base)); vec3 th=texture2D(tcol,vec2(wq.x/${MW.toFixed(1)}+.5,.5-wq.y/${MH.toFixed(1)})).rgb;
        diffuseColor.rgb*=1.+k.z*${NIGHT ? '.46' : '.34'}*(.35+.65*bare); diffuseColor.rgb*=1.-k.y*bare*${NIGHT ? '.5' : '.3'}; diffuseColor.rgb=mix(diffuseColor.rgb,th,k.x*bare*${NIGHT ? '.5' : '.8'}); }`);
  }; };
  stitchInto(painted(S, [-MW / 2, -MH / 2, MW, MH], cloth, { px: 4096, y: -1.5 })); stitchInto(painted(S, [-1750, -1150, 3700, 2900], cloth, { px: 8192, y: 0 }));

  // flood: blue silk under the same rows of thread
  const fl = floodSurface(S, new THREE.MeshBasicMaterial({ color: flood }), { y: 2.2, frag: `vec3 k=sew(wp); float sh=sin(wp.x*.0105+wp.y*.017+sin(wp.y*.009)*2.2)*.5+.5; diffuseColor.rgb*=mix(.74,1.2,sh*sh)*(1.+k.z*.3)*(1.-k.y*.45); diffuseColor.rgb=mix(diffuseColor.rgb,${NIGHT ? "vec3(.4,.5,1.)" : "vec3(.8,.85,1.)"},k.x*${NIGHT ? ".55" : ".8"}); diffuseColor.rgb=mix(${rim},diffuseColor.rgb,smoothstep(.56,.74,q.r)); ${moonlit}` });
  const f0 = fl.material.onBeforeCompile; fl.material.onBeforeCompile = (s) => { f0(s); s.fragmentShader = STITCH + '\n' + s.fragmentShader; };
}
