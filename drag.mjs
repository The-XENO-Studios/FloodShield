// node drag.mjs out theme  -> load, hover, drag the map, screenshot before and after
import { chromium } from 'playwright-core';
const [out, theme = 'light', w = 1920, h = 1080] = process.argv.slice(2), b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: +w, height: +h }, colorScheme: theme })).newPage();
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 900))); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' }); await p.evaluate(() => { window.long = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => long.push(Math.round(e.duration)))).observe({ type: 'longtask' }); });
const t = Date.now(); await p.mouse.move(1300, 500); await p.mouse.move(1310, 500);
await p.waitForSelector('[data-live="ready"]', { timeout: 30000 }).catch(() => console.log('never ready')); console.log('ready in', Date.now() - t, 'ms; long tasks', JSON.stringify(await p.evaluate(() => window.long)));
await p.mouse.move(1300, 560); await p.mouse.down(); await p.waitForTimeout(900); await p.screenshot({ path: out + '-a.png' });
const fps = await p.evaluate(() => { window.n = 0; const f = () => { window.n++; requestAnimationFrame(f); }; f(); window.t0 = performance.now(); }); await p.mouse.move(1000, 480, { steps: 50 }); console.log('fps', await p.evaluate(() => Math.round(window.n / (performance.now() - window.t0) * 1000))); await p.mouse.up(); await p.waitForTimeout(1200); await p.screenshot({ path: out + '-b.png' }); await b.close();
