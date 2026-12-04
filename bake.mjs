// node bake.mjs outDir [comp...]  -> PNG stills of the map with no interface, plus pin positions
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const [out, ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const COMPS = { wide: [2560, 1440], mid: [1536, 2048], tall: [1080, 2340] }, pins = {};
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const [c, [w, h]] of Object.entries(COMPS)) { if (only.length && !only.includes(c)) continue;
  for (const [mode, hash] of [['light', '3-2'], ['dark', '1-2']]) {
    const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.goto('file:///D:/Competition/Aethermind/Website/hero-designs/3d-kantha-lines.html#' + hash); await p.waitForFunction('window.READY', null, { timeout: 90000 }); await p.waitForTimeout(5000);
    pins[c] = await p.evaluate(() => [...document.querySelectorAll('#pins button')].map((e) => { const r = e.getBoundingClientRect(); return [e.querySelector('span').textContent, +((r.x + r.width / 2) / innerWidth * 100).toFixed(2), +((r.y + r.height / 2) / innerHeight * 100).toFixed(2)]; }));
    await p.addStyleTag({ content: 'header,.copy,.time,.note,.shade,#pins{visibility:hidden!important}.soft{backdrop-filter:blur(' + (h / 1080 * 5).toFixed(1) + 'px)!important;height:' + (w > h ? 34 : 16) + '%!important}' });
    await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${c}-${mode}-flood.png` });
    await p.evaluate(() => document.querySelector('[data-l="0"]').click()); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/${c}-${mode}-dry.png` }); await p.close(); console.log(c, mode);
  } }
fs.writeFileSync(`${out}/pins-${only.join('-') || 'all'}.json`, JSON.stringify(pins, null, 1)); console.log(JSON.stringify(pins)); await b.close();
