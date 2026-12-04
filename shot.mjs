// node shot.mjs out.png hero-1.html [w h] [waitMs]
import { chromium } from 'playwright-core';
const [out, page, w = 1920, h = 1080, wait = 2500, js] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(m.text().slice(0, 400))); p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('file:///D:/Competition/Aethermind/website/hero-designs/' + page); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(+wait); if (js) { await p.evaluate(js); await p.waitForTimeout(1500); }
await p.screenshot({ path: out }); await b.close();