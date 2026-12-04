import './hero1.css';
import { makeComp, layerSet } from './ink/comp.js';
import { back, rice, rain } from './ink/story.js';
import { farmer, FARMER } from './ink/people.js';
import { mk, draw } from './ink/ink.js';
import { vnoise } from './ink/lib.js';

// 1. paint the scene once with the ink engine, in cool rain-grey instead of cream
const gl = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
const L = layerSet(), I = L.ink;
L.xf(1.12, -190, 10); back(I, .95);
rice(I, { t: 1, grow: .95, y1: 1080 });
L.xf(1, 0, 0);
for (const k of [I.wet, I.dry]) { k.save(); k.globalCompositeOperation = 'destination-out'; const g = k.createLinearGradient(0, 640, 0, 800); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)'); k.fillStyle = g; k.fillRect(0, 600, 1920, 480); k.restore(); }
farmer(I, 1350, 1010, 7.6, FARMER.stand, { seed: 100 });
rain(I, 2.4, .9);
makeComp(gl)(L, null, { bleed: 5, rim: .8, warm: 0, vig: .05, paperCol: [.885, .915, .918] });

// 2. the flood: everything below the line turns into water
const c = document.getElementById('c').getContext('2d'), W = 1920, H = 1080;
const edge = (x, y, t) => y + Math.sin(x * .006 + t) * 9 + (vnoise(x * .004 + t * .4) - .5) * 26;
function paint(level, t = 0) {
  const y = 785 - (785 - 662) * Math.min(1, (level - 1) / 4);
  c.drawImage(gl, 0, 0);
  c.save(); c.beginPath(); c.moveTo(0, H);
  for (let x = 0; x <= W; x += 12) c.lineTo(x, edge(x, y, t));
  c.lineTo(W, H); c.closePath(); c.clip();
  c.fillStyle = '#4a57f5'; c.fillRect(0, 0, W, H);
  // reflection, broken into ripples
  c.globalCompositeOperation = 'multiply';
  for (let d = 0; d < H - y + 30; d += 5) { const sy = y - d * 1.02; if (sy < 5) break; c.globalAlpha = .62 * Math.max(0, 1 - d / 400); c.drawImage(gl, 0, sy, W, 5, Math.sin(d * .16 + t * 2) * (2 + d * .035), y + d, W, 5.6); }
  c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  // brush waves
  for (let i = 0; i < 44; i++) { const z = (i * .618) % 1, yy = y + 22 + (H - y) * Math.pow(z, 1.25), s = .35 + z, x = ((i * 397.3) % 2300) - 260, w = (170 + (i * 91) % 300) * s; if (yy > 840 && x < 730) continue; draw({ wet: c, dry: c, col: c }, mk([[x, yy], [x + w * .25, yy - 9 * s], [x + w * .5, yy], [x + w * .75, yy + 6 * s], [x + w, yy - 2]], { w: 4 + 7 * s, color: i % 3 ? [52, 62, 206] : [134, 144, 255], tone: .8, dry: .45, prof: 'tip', seed: i + 5, ds: 4 }), 1, .85); }
  c.restore();
  draw({ wet: c, dry: c, col: c }, mk(Array.from({ length: 41 }, (_, i) => [i * 48, edge(i * 48, y, t) + 2]), { w: 13, color: [30, 38, 140], tone: .9, dry: .42, prof: 'even', seed: 9, ds: 5 }), 1, 1);
}
const lvl = document.getElementById('lvl'), day = document.getElementById('day'), sms = document.querySelector('.sms');
const set = () => { const v = +lvl.value; paint(v); day.textContent = 'Day ' + Math.round(v); sms.classList.toggle('off', v < 4.5); };
lvl.addEventListener('input', set); set();
