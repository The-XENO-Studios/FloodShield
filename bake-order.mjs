// node bake-order.mjs -> spread-order maps for the flood growth, one per screen shape
import { chromium } from 'playwright-core'; import { createRequire } from 'node:module';
const sharp = createRequire('D:/Competition/Aethermind/Website/site/package.json')('sharp');
const COMPS = { wide: [2560, 1440, 1280], mid: [1536, 2048, 828], tall: [1080, 2340, 640] };
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [c, [w, h, out]] of Object.entries(COMPS)) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('file:///D:/Competition/Aethermind/Website/hero-designs/3d-kantha-lines.html#3-2-order'); await p.waitForFunction('window.READY', null, { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.addStyleTag({ content: 'header,.copy,.time,.note,.shade,.soft,#pins{visibility:hidden!important}' }); await p.waitForTimeout(300);
  const png = await p.screenshot();
  const r = await sharp(png).greyscale().resize({ width: out }).webp({ quality: 90 }).toFile(`D:/Competition/Aethermind/Website/site/public/map/order-${c}.webp`);
  await sharp(png).resize({ width: 640 }).toFile(`D:/tmp/order-${c}.png`); console.log(c, r.size); await p.close();
}
await b.close();
