// Converts a Radiance .hdr sky into a tone-mapped 24-bit BMP (then `sips` makes it a JPEG).
// usage: node scripts/hdr-to-sky.mjs <in.hdr> <out.bmp> [exposure]
import fs from 'node:fs';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';

const [, , inPath, outPath, expArg] = process.argv;
const exposure = Number(expArg ?? 1.0);
const buf = fs.readFileSync(inPath);
const loader = new HDRLoader();
loader.setDataType(THREE.FloatType);
const { data, width, height } = loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));

// ACES filmic (Narkowicz fit): keeps bright cloud tops soft instead of clipping
const aces = (x) => {
  x *= exposure;
  const v = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  return Math.min(1, Math.max(0, v));
};
const toSRGB = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

const rowSize = Math.ceil((width * 3) / 4) * 4;
const out = Buffer.alloc(54 + rowSize * height);
out.write('BM', 0);
out.writeUInt32LE(out.length, 2);
out.writeUInt32LE(54, 10);
out.writeUInt32LE(40, 14);
out.writeInt32LE(width, 18);
out.writeInt32LE(height, 22); // bottom-up rows
out.writeUInt16LE(1, 26);
out.writeUInt16LE(24, 28);
out.writeUInt32LE(rowSize * height, 34);
for (let y = 0; y < height; y++) {
  const srcRow = height - 1 - y; // BMP is stored bottom-up
  for (let x = 0; x < width; x++) {
    const i = (srcRow * width + x) * 4;
    const o = 54 + y * rowSize + x * 3;
    out[o] = Math.round(toSRGB(aces(data[i + 2])) * 255);
    out[o + 1] = Math.round(toSRGB(aces(data[i + 1])) * 255);
    out[o + 2] = Math.round(toSRGB(aces(data[i])) * 255);
  }
}
fs.writeFileSync(outPath, out);
console.log(`wrote ${outPath} ${width}x${height}`);
