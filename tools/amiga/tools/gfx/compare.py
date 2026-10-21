"""Compares two pictures of the same screen (the original's, from the emulator, and a remake's) pixel for pixel:
how many differ, the rectangles where they do (differing pixels joined when within `gap` of each other), and a
picture to look at: the original, the remake and the differences side by side, enlarged.

    compare.py <original.png> <remake.png> [--out=side.png] [--scale=3] [--gap=4] [--crop=x,y,w,h]

The pictures must be the same size (or --crop both to the same part). Library: `Comparison(a, b)`.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pic import read_png, png  # noqa: E402


class Picture:
    """An RGB picture: width, height and a pixel(x, y) lookup."""

    def __init__(self, path, crop=None):
        w, h, n, pixels = read_png(path)
        self.n = n
        self.pixels = pixels
        self.full_width = w
        self.x0, self.y0, self.width, self.height = crop or (0, 0, w, h)

    def pixel(self, x, y):
        o = ((self.y0 + y) * self.full_width + self.x0 + x) * self.n
        return tuple(self.pixels[o:o + 3])


class Comparison:
    def __init__(self, a, b, gap=4):
        assert (a.width, a.height) == (b.width, b.height), 'sizes differ: %dx%d and %dx%d' % (a.width, a.height, b.width, b.height)
        self.a, self.b = a, b
        self.differs = [[a.pixel(x, y) != b.pixel(x, y) for x in range(a.width)] for y in range(a.height)]
        self.count = sum(sum(r) for r in self.differs)
        self.regions = self.group(gap)

    def group(self, gap):
        """Rectangles [x0, y0, x1, y1] (inclusive) covering the differing pixels, near ones merged."""
        rects = []
        for y, row in enumerate(self.differs):
            for x, d in enumerate(row):
                if not d:
                    continue
                for r in rects:
                    if r[0] - gap <= x <= r[2] + gap and r[1] - gap <= y <= r[3] + gap:
                        r[0], r[1], r[2], r[3] = min(r[0], x), min(r[1], y), max(r[2], x), max(r[3], y)
                        break
                else:
                    rects.append([x, y, x, y])
        merged = True
        while merged:
            merged = False
            for i in range(len(rects)):
                for j in range(i + 1, len(rects)):
                    p, q = rects[i], rects[j]
                    if p[0] - gap <= q[2] and q[0] - gap <= p[2] and p[1] - gap <= q[3] and q[1] - gap <= p[3]:
                        rects[i] = [min(p[0], q[0]), min(p[1], q[1]), max(p[2], q[2]), max(p[3], q[3])]
                        del rects[j]
                        merged = True
                        break
                if merged:
                    break
        return rects

    def side_by_side(self, path, scale=3):
        """The original, the remake and the differences (red on the original darkened), enlarged."""
        w, h = self.a.width, self.a.height
        gap = 4
        W = (w * 3 + gap * 2) * scale
        H = h * scale
        out = bytearray(W * H * 3)
        for y in range(h):
            for x in range(w):
                pa, pb = self.a.pixel(x, y), self.b.pixel(x, y)
                pd = (255, 0, 0) if self.differs[y][x] else tuple(c // 3 for c in pa)
                for k, p in enumerate((pa, pb, pd)):
                    bx = (k * (w + gap) + x) * scale
                    for sy in range(scale):
                        o = ((y * scale + sy) * W + bx) * 3
                        out[o:o + 3 * scale] = bytes(p) * scale
        png(path, W, H, out)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 2:
        print(__doc__)
        return 2
    crop = tuple(int(v) for v in opts['crop'].split(',')) if 'crop' in opts else None
    c = Comparison(Picture(args[0], crop), Picture(args[1], crop), int(opts.get('gap', 4)))
    print('%d of %d pixels differ' % (c.count, c.a.width * c.a.height))
    for r in c.regions:
        print('  x %d-%d, y %d-%d (%d x %d)' % (r[0], r[2], r[1], r[3], r[2] - r[0] + 1, r[3] - r[1] + 1))
    if 'out' in opts:
        c.side_by_side(opts['out'], int(opts.get('scale', 3)))
        print('wrote ' + opts['out'])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
