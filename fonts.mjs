// node fonts.mjs  -> trims the Anek fonts to what the site needs
import subset from 'subset-font'; import fs from 'node:fs';
const F = 'node_modules/@fontsource-variable/', out = 'site/src/fonts/'; fs.mkdirSync(out, { recursive: true });
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)).join('');
const axes = { variationAxes: { wght: { min: 400, max: 750 }, wdth: { min: 75, max: 100 } }, targetFormat: 'woff2' };
const save = async (name, src, text, o = axes) => { const b = await subset(fs.readFileSync(F + src), text, o); fs.writeFileSync(out + name, b); console.log(name, Math.round(b.length / 1024) + 'K'); };
const bn = 'anek-bangla/files/anek-bangla-bengali-standard-normal.woff2';
await save('anek-latin.woff2', 'anek-latin/files/anek-latin-latin-standard-normal.woff2', range(0x20, 0x7e) + '\u00a0©×·–—‘’“”…');
await save('anek-bangla.woff2', bn, range(0x980, 0x9ff) + ' \u0964\u0965\u200c\u200d,.-–()');
await save('anek-label.woff2', bn, 'বাংলা', { variationAxes: { wght: 500, wdth: 100 }, targetFormat: 'woff2' });
