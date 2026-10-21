"""Find tables of sprite frames in a memory image, and draw a table's frames as a sheet.

Many games keep each animated object's frames as a table of fixed-size entries: a width, a height and a pointer
to the graphics. Such tables stand out in memory as runs of entries whose widths are multiples of 16, whose
heights are small and whose pointers are even, inside the program, and follow one another without overlapping.
This scans an image (a dump of chip memory, or a program file at its load address) for such runs.

The entry layout is given as fields: <name>=<offset>:<type> with type B (byte), H (word) or L (long), for
w (width in pixels), h (height in lines) and p (graphics pointer).

Command line:
    frametables.py scan <image> [--base=hex] [--entry=6] [--w=0:B] [--h=1:B] [--p=2:L] [--widths=16,32,48,64]
                   [--hmax=80] [--min=3] [--lo=hex] [--hi=hex]
    frametables.py dump <image> <table address hex> <out.png> [same layout options] [--planes=4]
                   [--layout=words] [--palette=<file>:<offset hex> | --colours=...] [--max=256]
        draws each frame (colour 0 clear) from the graphics the table points at, in the given planar layout
--base is the address of the image's first byte (0 for a chip memory dump). --lo/--hi bound the pointers
(default: inside the image).
"""
import os
import struct
import sys

SIZES = {'B': 1, 'H': 2, 'L': 4}


def field(spec):
    off, t = spec.split(':')
    return int(off), t.upper()


class Layout:
    """How to read one entry of a frame table."""

    def __init__(self, entry=6, w='0:B', h='1:B', p='2:L'):
        self.entry = entry
        self.w, self.h, self.p = field(w), field(h), field(p)

    def read(self, data, o):
        def get(f):
            off, t = f
            return int.from_bytes(data[o + off:o + off + SIZES[t]], 'big')
        return get(self.w), get(self.h), get(self.p)


def scan(data, base, layout, widths=(16, 32, 48, 64), hmax=80, minimum=3, lo=None, hi=None):
    """[(table address, frame count)] of runs of plausible entries."""
    lo = base if lo is None else lo
    hi = base + len(data) if hi is None else hi

    def ok(o):
        if o + layout.entry > len(data):
            return False
        w, h, p = layout.read(data, o)
        return w in widths and 1 <= h <= hmax and lo <= p < hi and not p & 1

    out = []
    o = 0
    while o < len(data) - layout.entry:
        if ok(o):
            n = 0
            while ok(o + n * layout.entry):
                n += 1
            if n >= minimum:
                out.append((base + o, n))
                o += n * layout.entry
                continue
        o += 2
    return out


def frames(data, base, table, layout, widths=(16, 32, 48, 64), hmax=80, limit=256):
    """The entries (w, h, pointer) of a table, up to the first implausible one."""
    out = []
    for i in range(limit):
        o = table - base + i * layout.entry
        if o + layout.entry > len(data):
            break
        w, h, p = layout.read(data, o)
        if w not in widths or not 1 <= h <= hmax or not base <= p < base + len(data):
            break
        out.append((w, h, p))
    return out


def options(argv):
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    layout = Layout(int(opts.get('entry', 6)), opts.get('w', '0:B'), opts.get('h', '1:B'), opts.get('p', '2:L'))
    widths = tuple(int(x) for x in opts.get('widths', '16,32,48,64').split(','))
    return opts, layout, widths, int(opts.get('hmax', 80))


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import kitpath  # noqa: F401
    from pic import png
    from planar import decode, side_by_side, to_rgb, palette_from
    args = [a for a in argv if not a.startswith('--')]
    if not args or args[0] not in ('scan', 'dump') or (args[0] == 'scan' and len(args) != 2) or \
            (args[0] == 'dump' and len(args) != 4):
        print(__doc__)
        return 2
    opts, layout, widths, hmax = options(argv)
    data = open(args[1], 'rb').read()
    base = int(opts.get('base', '0'), 16)
    if args[0] == 'scan':
        lo = int(opts['lo'], 16) if 'lo' in opts else None
        hi = int(opts['hi'], 16) if 'hi' in opts else None
        found = scan(data, base, layout, widths, hmax, int(opts.get('min', 3)), lo, hi)
        for t, n in found:
            w, h, p = layout.read(data, t - base)
            print('$%06x %3d frames  first %dx%d at $%x' % (t, n, w, h, p))
        print('%d tables' % len(found))
        return 0
    table = int(args[2], 16)
    planes = int(opts.get('planes', 4))
    lay = opts.get('layout', 'words')
    fr = frames(data, base, table, layout, widths, hmax, int(opts.get('max', 256)))
    if not fr:
        print('no frames at $%x' % table)
        return 1
    images = [decode(data, w, h, planes, lay, p - base) for w, h, p in fr]
    rows = side_by_side(images, gap=2)
    pal = palette_from(opts['palette']) if 'palette' in opts else (palette_from(opts['colours']) if 'colours' in opts else None)
    png(args[3], len(rows[0]), len(rows), to_rgb(rows, pal, transparent=0), rgba=True)
    print('%d frames: %s' % (len(fr), ' '.join('%dx%d@%x' % f for f in fr[:12])))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
