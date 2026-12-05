// node bake-mask.mjs -> houses (red) and clouds (green) for the desktop tide, from the wide camera
import { chromium } from 'playwright-core'; import { createRequire } from 'node:module';
const sharp = createRequire('D:/Competition/Aethermind/Website/site/package.json')('sharp');
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const theme of ['3', '1']) {
  const p = await b.newPage({ viewport: { width: 2560, height: 1440 } }); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`file:///D:/Competition/Aethermind/Website/hero-designs/3d-kantha-lines.html#${theme}-2-mask`); await p.waitForFunction('window.READY', null, { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.addStyleTag({ content: 'header,.copy,.time,.note,.shade,.soft,#pins{visibility:hidden!important}' }); await p.waitForTimeout(300);
  const png = await p.screenshot(), name = theme === '3' ? 'light' : 'dark';
  const r = await sharp(png).resize({ width: 1280 }).png({ compressionLevel: 9, palette: false }).toFile(`D:/Competition/Aethermind/Website/site/public/map/mask-wide-${name}.png`);
  await sharp(png).resize({ width: 640 }).toFile(`D:/tmp/mask-${name}.png`); console.log(name, r.size); await p.close();
}
await b.close();
