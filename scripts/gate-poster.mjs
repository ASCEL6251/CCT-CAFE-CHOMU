// Makes the loader's photographs of the haveli gate (public/media/gate + src/data/gate.ts).
// They are taken by the site itself, from the same camera the opening shot starts at, so the live gate can take
// the photograph's place without anyone noticing. Re-run whenever src/scripts/scene/gate.ts changes:
//   1. npm run dev     2. node scripts/gate-poster.mjs
//   3. in the page's console, once by day and once by night:  await __shoot()
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const OUT = 'public/media/gate', DATA = 'src/data/gate.json', pending = {};
createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', 'http://localhost:4321');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method !== 'POST') return res.end();
  const u = new URL(req.url, 'http://x'), name = u.searchParams.get('name') ?? '';
  if (!/^(day|night)-(wide|tall)$/.test(name)) { res.statusCode = 400; return res.end(); }
  const parts = []; for await (const c of req) parts.push(c);
  const img = sharp(Buffer.concat(parts)).removeAlpha();
  const avif = await img.clone().avif({ quality: 58, effort: 7, chromaSubsampling: '4:2:0' }).toFile(`${OUT}/${name}.avif`);
  const webp = await img.clone().webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(`${OUT}/${name}.webp`);
  const tiny = await img.clone().resize(name.endsWith('wide') ? 36 : 20).blur(0.6).webp({ quality: 40 }).toBuffer();
  let data = {}; try { data = JSON.parse(await readFile(DATA, 'utf8')); } catch { /* first run */ }
  pending[name] = { tiny: `data:image/webp;base64,${tiny.toString('base64')}`, lamps: JSON.parse(u.searchParams.get('lamps')) };
  // written once per pair: the dev server reloads the page as soon as this file changes
  if (name.endsWith('tall')) setTimeout(() => writeFile(DATA, JSON.stringify(Object.assign(data, pending), null, 1) + '\n'), 1500);
  console.log(name, avif.size, webp.size, tiny.length);
  res.end('ok');
}).listen(4399, '127.0.0.1', () => console.log('ready for photographs'));
