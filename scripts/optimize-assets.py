#!/usr/bin/env python3
"""Compress raw Poly Haven downloads into web-ready assets under public/3d.

  models   -> .gltf + .bin kept, textures re-encoded to 512px WebP (1024 for close-up props)
  textures -> 1024px WebP (roughness 512px)
  hdri     -> copied

usage: python3 -I scripts/optimize-assets.py <raw-dir> <ffmpeg-binary>
"""
import json, shutil, subprocess, sys
from pathlib import Path

raw, ff = Path(sys.argv[1]), sys.argv[2]
out = Path(__file__).resolve().parent.parent / 'public' / '3d'
CLOSE_UP = {'sofa_02', 'painted_wooden_sofa', 'WoodenTable_02', 'street_lamp_02'}


def webp(src: Path, dst: Path, width: int, q: int):
    dst.parent.mkdir(parents=True, exist_ok=True)
    r = subprocess.run([ff, '-v', 'error', '-y', '-i', str(src), '-vf', f"scale='min({width},iw)':-2",
                    '-c:v', 'libwebp', '-quality', str(q), str(dst)])
    if r.returncode: print('SKIP bad', src.name)


for mdir in sorted((raw / 'models').iterdir()):
    name = mdir.name
    gltf = json.loads((mdir / f'{name}.gltf').read_text())
    dst = out / 'models' / name
    dst.mkdir(parents=True, exist_ok=True)
    for b in gltf.get('buffers', []):
        shutil.copy(mdir / b['uri'], dst / Path(b['uri']).name)
        b['uri'] = Path(b['uri']).name
    size = 1024 if name in CLOSE_UP else 512
    for img in gltf.get('images', []):
        src = mdir / img['uri']
        new = Path(img['uri']).with_suffix('.webp').name
        webp(src, dst / new, size if '_diff' in src.name else size // 2 if size > 512 else 512, 70)
        img['uri'] = new
        img['mimeType'] = 'image/webp'
    (dst / f'{name}.gltf').write_text(json.dumps(gltf, separators=(',', ':')))
    print('model', name, sum(f.stat().st_size for f in dst.iterdir()) // 1024, 'KB')

for f in sorted((raw / 'tex').glob('*.jpg')):
    rough = f.stem.endswith('_rough')
    webp(f, out / 'tex' / f'{f.stem}.webp', 512 if rough else 1024, 60 if rough else 72)

(out / 'hdri').mkdir(parents=True, exist_ok=True)
for f in (raw / 'hdri').glob('*.hdr'):
    shutil.copy(f, out / 'hdri' / f.name)
print('done')
