"""The original's full-screen pictures (the IFF ILBM files among the unpacked .mgl files: the Tetracorp and Sci-Tek
screens, the satellite picture, the hologram, the language choice, the three outros) as pictures of palette numbers,
each by its name: remake/data/ilbm/<name>.png (each number a grey level, the number times 8, opaque) and
remake/data/ilbm.json (each picture's size, its colours as CSS and its colour cycles, CRNG: the first and last
number cycled, the rate in the IFF's units of 1/16384 of a step a sixtieth of a second, and whether it is on and
reversed).

    ../amiga-tools/.venv/bin/python -I tools/export/pictures.py      (after tools/mgl.py)
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../amiga-tools/tools'))
import kitpath  # noqa: E402,F401
from pic import png  # noqa: E402
from gfx.ilbm import decode, chunks  # noqa: E402

ROOT = os.path.join(HERE, '../..')
PICTURES = {
    'tetracorp': '2/tetra.mgl',
    'hologram': '2/hologram.mgl',
    'languages': '2/lang.mgl',
    'scitek': '3/scitek.mgl',
    'satellite': '3/satpic.mgl',
    'outro1': '3/outro1.mgl',
    'outro2': '3/outro2.mgl',
    'outro3': '3/outro3.mgl',
}
SCALE = 8


def cycles(data):
    out = []
    for name, body in chunks(data):
        if name == b'CRNG':
            _, rate, flags, low, high = struct.unpack('>hhhBB', body[:8])
            if rate and high > low:
                out.append({'low': low, 'high': high, 'rate': rate, 'on': bool(flags & 1), 'reverse': bool(flags & 2)})
    return out


def main():
    out_dir = os.path.join(ROOT, 'remake/data/ilbm')
    os.makedirs(out_dir, exist_ok=True)
    table = {}
    for name, path in PICTURES.items():
        data = open(os.path.join(ROOT, 'build/mgl', path), 'rb').read()
        w, h, rows, pal, _ = decode(data)
        px = bytearray()
        for row in rows:
            for n in row:
                px += bytes((n * SCALE,) * 3)
        png(os.path.join(out_dir, name + '.png'), w, h, px)
        table[name] = {'width': w, 'height': h, 'colours': ['#%02x%02x%02x' % c for c in pal], 'cycles': cycles(data)}
        print('%s: %d x %d, %d colours' % (name, w, h, len(pal)))
    with open(os.path.join(ROOT, 'remake/data/ilbm.json'), 'w') as f:
        json.dump(table, f, indent=1)
        f.write('\n')


main()
