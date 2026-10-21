"""Crop (and optionally enlarge) a PNG, such as an emulator screenshot, without libraries.

Command line:
    crop.py <in.png> <out.png> <x> <y> <w> <h> [--zoom=n]
"""
import os
import sys


def crop(w, n, pixels, x, y, cw, ch, zoom=1):
    out = bytearray()
    for r in range(y, y + ch):
        row = pixels[(r * w + x) * n:(r * w + x + cw) * n]
        if zoom > 1:
            row = b''.join(bytes(row[i:i + n]) * zoom for i in range(0, len(row), n))
        out += bytes(row) * zoom
    return out


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    from pic import png, read_png
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 6:
        print(__doc__)
        return 2
    w, h, n, px = read_png(args[0])
    x, y, cw, ch = map(int, args[2:6])
    if x < 0 or y < 0 or x + cw > w or y + ch > h:
        print('outside the picture (%d x %d)' % (w, h))
        return 1
    zoom = int(opts.get('zoom', 1))
    png(args[1], cw * zoom, ch * zoom, crop(w, n, px, x, y, cw, ch, zoom), rgba=n == 4)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
