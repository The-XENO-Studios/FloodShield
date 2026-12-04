// node pack.mjs  -> turns the baked PNG stills into small AVIF/WebP files for the site
import { createRequire } from 'node:module'; import fs from 'node:fs';
const sharp = createRequire('D:/Competition/Aethermind/Website/site/package.json')('sharp');
const out = 'D:/Competition/Aethermind/Website/site/public/map'; fs.mkdirSync(out, { recursive: true });
const W = { wide: [1280, 1920, 2560], mid: [828, 1536], tall: [640, 828, 1080] }; let tot = {};
for (const c in W) for (const m of ['light', 'dark']) for (const s of ['flood', 'dry']) for (const w of W[c]) {
  const img = sharp(`D:/tmp/bake/${c}-${m}-${s}.png`).resize({ width: w }), n = `${out}/${c}-${m}-${s}-${w}`;
  const a = await img.clone().avif({ quality: w > 1900 ? 46 : 50, effort: 6, chromaSubsampling: '4:2:0' }).toFile(n + '.avif');
  const b = await img.clone().webp({ quality: 68, effort: 5 }).toFile(n + '.webp'); if (s === 'flood') console.log(c, m, w, Math.round(a.size / 1024) + 'K avif', Math.round(b.size / 1024) + 'K webp');
}
