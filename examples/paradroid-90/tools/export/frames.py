"""The original's object frames (droids, robots, shots, explosions...) from play memory.

The object drawer (the listing's F_36760) finds an object's picture in a table of 12-byte entries at $3B416,
fixed up at start: graphics address (long), height less one, y offset, width code ($10 for 16 pixels wide, else 32),
x offset (words). Each row of a picture is the mask then the four planes: 16 wide, one word each (10 bytes a row);
32 wide, one long each (20 bytes a row).

    python -I tools/export/frames.py <chip.bin> <palette.json> <out dir>

Writes frames.json (per frame: width, height, dx, dy, pixels as rows of palette numbers, -1 transparent) and
frames.png (every frame on a sheet, for looking at).
"""
import json
import os
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../../../tools/amiga/tools'))
import kitpath  # noqa: E402,F401
from pic import png  # noqa: E402

TABLE = 0x3B416


def frames(chip):
    out = []
    a = TABLE
    while True:
        p, h1, dy, wc, dx = struct.unpack('>Ihhhh', chip[a:a + 12])
        if not (0x1000 <= p < 0x80000) or not (0 <= h1 < 256):
            break
        width = 16 if wc == 0x10 else 32
        h = h1 + 1
        unit = width // 8
        row = unit * 5
        rows = []
        for y in range(h):
            r = chip[p + y * row: p + (y + 1) * row]
            mask = int.from_bytes(r[0:unit], 'big')
            planes = [int.from_bytes(r[unit * (k + 1): unit * (k + 2)], 'big') for k in range(4)]
            line = []
            for x in range(width):
                bit = width - 1 - x
                if not (mask >> bit) & 1:
                    line.append(-1)
                else:
                    line.append(sum(((planes[k] >> bit) & 1) << k for k in range(4)))
            rows.append(line)
        out.append({'width': width, 'height': h, 'dx': dx, 'dy': dy, 'wc': wc, 'address': p, 'pixels': rows})
        a += 12
    return out


def main(argv):
    if len(argv) != 3:
        print(__doc__)
        return 2
    chip = open(argv[0], 'rb').read()
    palette = json.load(open(argv[1]))[100][:16]
    rgb = [tuple(int(c[i], 16) * 17 for i in range(3)) for c in palette]
    fs = frames(chip)
    os.makedirs(argv[2], exist_ok=True)
    json.dump([{k: v for k, v in f.items()} for f in fs], open(os.path.join(argv[2], 'frames.json'), 'w'))
    cols = 16
    cell = 36
    rows_n = (len(fs) + cols - 1) // cols
    W, H = cols * cell, rows_n * cell
    pix = [[(40, 0, 40)] * W for _ in range(H)]
    for i, f in enumerate(fs):
        ox, oy = (i % cols) * cell, (i // cols) * cell
        for y, line in enumerate(f['pixels'][:cell]):
            for x, c in enumerate(line[:cell]):
                if c >= 0:
                    pix[oy + y][ox + x] = rgb[c]
    png(os.path.join(argv[2], 'frames.png'), W, H, bytes(v for r in pix for p in r for v in p))
    print('%d frames' % len(fs))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
