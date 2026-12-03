#!/usr/bin/env python3
"""Compress the vintage-library CC0 downloads into public/3d using macOS `sips` (JPEG).

usage: python3 -I scripts/optimize-library.py <raw-dir>
  <raw-dir>/models/<Name>/<Name>.gltf (+ .bin + textures/*.jpg)
  <raw-dir>/tex/<name>_{diff,nor,rough}.jpg
"""
import json, shutil, subprocess, sys
from pathlib import Path

raw = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / 'public' / '3d'
CLOSE_UP = {'WoodenTable_03', 'painted_wooden_bench', 'GothicCabinet_01'}


def jpg(src: Path, dst: Path, size: int, q: int):
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['sips', '-Z', str(size), '-s', 'format', 'jpeg', '-s', 'formatOptions', str(q), str(src), '--out', str(dst)],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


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
        new = Path(img['uri']).with_suffix('.jpg').name
        jpg(src, dst / new, size if '_diff' in src.name else max(512, size // 2), 72)
        img['uri'] = new
        img['mimeType'] = 'image/jpeg'
    (dst / f'{name}.gltf').write_text(json.dumps(gltf, separators=(',', ':')))
    print('model', name, sum(f.stat().st_size for f in dst.iterdir()) // 1024, 'KB')

for f in sorted((raw / 'tex').glob('*.jpg')):
    rough = f.stem.endswith('_rough')
    jpg(f, out / 'tex' / f'{f.stem}.jpg', 512 if rough else 1024, 60 if rough else 72)
print('textures done')
