// node mapdata.mjs  -> compact data for the live 3D map
import fs from 'node:fs'; import zlib from 'node:zlib'; import { createRequire } from 'node:module';
const sharp = createRequire('D:/Competition/Aethermind/Website/site/package.json')('sharp');
const D = JSON.parse(fs.readFileSync('src/feni.json')), ST = JSON.parse(fs.readFileSync('src/stitches.json')), out = 'site/public/map/';
const delta = (f, i = 0) => f.map((v, k) => (k < i + 2 ? v : Math.round(v) - Math.round(f[k - 2])));
const J = { size: D.size.map((v) => +v.toFixed(1)), b: D.b.map((f) => delta(f)), r: D.r.filter((r) => r[0] > 0).map((f) => delta(f, 1)), v: D.v.map((f) => delta(f, 1)), w: D.w.map((f) => delta(f)), st: ST.filter((f) => f.length >= 34).map((f) => delta(f.map(Math.round))) };
const s = JSON.stringify(J); fs.writeFileSync(out + 'feni.json', s); console.log('json', s.length, 'gz', zlib.gzipSync(s).length, 'br', zlib.brotliCompressSync(s).length);
const m = await sharp('assets/flood-mask.png').resize({ width: 1344 }).webp({ quality: 88, smartSubsample: true }).toFile(out + 'flood-mask.webp'); console.log('mask', m.size);
