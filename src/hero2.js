import './hero2.css';
import D from './feni.json';
import maskUrl from '../assets/flood-mask.png';
import radarUrl from '../assets/radar-before.jpg';

const hero = document.querySelector('.h2'), [dry, wet] = hero.querySelectorAll('canvas'), [MW, MH] = D.size;
const load = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
const PLOT = { x: 1385, y: 278, w: 78, h: 58, r: -.2 };

Promise.all([load(maskUrl), load(radarUrl)]).then(([mask, radar]) => {
  const m = Object.assign(document.createElement('canvas'), { width: mask.width, height: mask.height }), mc = m.getContext('2d');
  mc.drawImage(mask, 0, 0); const px = mc.getImageData(0, 0, m.width, m.height);
  for (let i = 0; i < px.data.length; i += 4) { px.data[i + 3] = px.data[i]; px.data[i] = 68; px.data[i + 1] = 83; px.data[i + 2] = 242; }
  mc.putImageData(px, 0, 0);

  const paint = () => {
    const W = innerWidth, H = innerHeight, R = Math.min(2, devicePixelRatio || 1), k = Math.max(W / 4700, H / 2650), cx = 1000, cy = 90;
    const X = (v) => (v - cx) * k + W / 2, Y = (v) => (v - cy) * k + H / 2 + 44;
    const trace = (c, f, i = 0) => { c.moveTo(X(f[i] / 2), Y(f[i + 1] / 2)); for (i += 2; i < f.length; i += 2) c.lineTo(X(f[i] / 2), Y(f[i + 1] / 2)); };
    [dry, wet].forEach((cv, flooded) => {
      cv.width = W * R; cv.height = H * R; const c = cv.getContext('2d'); c.scale(R, R); c.lineJoin = c.lineCap = 'round';
      c.fillStyle = flooded ? '#cfe0b0' : '#d6e7b2'; c.fillRect(0, 0, W, H);
      c.globalAlpha = .2; c.globalCompositeOperation = 'multiply'; c.drawImage(radar, X(-MW / 2), Y(-MH / 2), MW * k, MH * k); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      if (flooded) c.drawImage(m, X(-MW / 2), Y(-MH / 2), MW * k, MH * k);
      c.fillStyle = '#8fb6dc'; c.beginPath(); for (const f of D.w) { trace(c, f); c.closePath(); } c.fill();
      c.strokeStyle = flooded ? '#4453f2' : '#8fb6dc'; for (const f of D.v) { c.lineWidth = f[0] * (flooded ? 2.1 : 1.5); c.beginPath(); trace(c, f, 1); c.stroke(); }
      c.strokeStyle = '#f7faee'; for (let lv = 0; lv < 4; lv++) { c.lineWidth = [1.2, 2.2, 4.5, 7.5][lv]; c.beginPath(); for (const f of D.r) if (f[0] === lv) trace(c, f, 1); c.stroke(); }
      c.strokeStyle = '#12312a'; c.lineWidth = 2; c.setLineDash([9, 5]); c.beginPath(); for (const f of D.l) trace(c, f); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#2b5545'; c.beginPath(); for (const f of D.b) { trace(c, f); c.closePath(); } c.fill();
      c.save(); c.translate(X(PLOT.x), Y(PLOT.y)); c.rotate(PLOT.r); c.lineWidth = 5; c.strokeStyle = '#12312a'; c.fillStyle = flooded ? 'rgba(255,255,255,.35)' : '#f2f7df'; c.beginPath(); c.rect(-PLOT.w * k / 2 - 6, -PLOT.h * k / 2 - 6, PLOT.w * k + 12, PLOT.h * k + 12); c.fill(); c.stroke(); c.restore();
    });
    hero.style.setProperty('--px', X(PLOT.x) + 18 + 'px'); hero.style.setProperty('--py', Y(PLOT.y) + 'px');
  };
  paint(); addEventListener('resize', paint);
});
hero.querySelector('.drag').addEventListener('input', (e) => { hero.style.setProperty('--x', e.target.value + '%'); const pin = hero.querySelector('.pin'); pin.style.opacity = e.target.value / 100 * innerWidth > pin.offsetLeft - 20 ? 0 : 1; });
