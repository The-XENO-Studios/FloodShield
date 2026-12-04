// node view.mjs outPrefix name:WxH[@dpr][:theme][:js] ...
import { chromium } from 'playwright-core';
const [pre, ...list] = process.argv.slice(2), b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const l of list) { const [n, size, theme = 'light', js] = l.split(':'), [wh, d = 1] = size.split('@'), [w, h] = wh.split('x').map(Number);
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +d, colorScheme: theme, hasTouch: w < 1100, isMobile: w < 1100 }), p = await c.newPage();
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(n, m.text().slice(0, 300))); p.on('pageerror', (e) => console.log(n, 'ERR', e.message)); p.on('response', (r) => r.status() >= 400 && console.log(n, r.status(), r.url()));
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); if (js) { await p.locator(js).first().click(); await p.waitForTimeout(2500); } await p.waitForTimeout(500);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) console.log(n, 'sideways scroll', o); await p.screenshot({ path: `${pre}${n}.png` }); await c.close(); }
await b.close();
