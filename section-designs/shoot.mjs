// node section-designs/shoot.mjs  -> full-page renders: hero from the running site + the new sections
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
const sharp = createRequire('D:/Competition/Aethermind/Website/site/package.json')('sharp');
const out = 'D:/Competition/Aethermind/Website/hero-designs/';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=d3d11', '--enable-gpu'] });
for (const [name, w, h, dpr] of [['Desktop', 1440, 900, 1], ['Phone', 390, 844, 1.5]]) for (const theme of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, colorScheme: theme, hasTouch: w < 900 });
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:3000/', { waitUntil: 'networkidle' }); await p.waitForTimeout(400);
  const hero = await p.screenshot();
  await p.goto('file:///D:/Competition/Aethermind/Website/section-designs/index.html#' + theme, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  const rest = await p.screenshot({ fullPage: true });
  const [a, c] = await Promise.all([sharp(hero).metadata(), sharp(rest).metadata()]);
  await sharp({ create: { width: a.width, height: a.height + c.height, channels: 3, background: '#000' } }).composite([{ input: hero, top: 0, left: 0 }, { input: rest, top: a.height, left: 0 }]).png().toFile(`${out}Website ${name} - ${theme === 'dark' ? 'night' : 'light'}.png`);
  console.log(name, theme, a.height + c.height); await ctx.close();
}
await b.close();
