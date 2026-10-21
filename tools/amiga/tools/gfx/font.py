"""Bitmap fonts: one-bit glyphs stored as rows of bytes, to a PNG sheet and JSON metrics.

Game fonts are usually a run of glyphs of fixed size, each `height` rows of `row_bytes` bytes with the leftmost
pixel in the top bit, plus a table mapping characters to glyph numbers. Narrow glyphs keep their pixels in the
top bits of each byte (a 4-pixel font may hold its row in the high nibble, with the low nibble a copy or 0). Find
a font by drawing candidate regions with this tool (a glyph run shows letters at once) or from the routine that
prints text (it multiplies the glyph number by the glyph size and adds the font's address).

    from font import glyphs
    g = glyphs(data, offset, count, width=8, height=8)   # g[n] = rows of 0/1

Command line:
    font.py <file> <offset hex> <count> <width> <height> <out.png> [--row-bytes=n] [--stride=n] [--cols=16]
            [--map=<offset hex>:<first char>:<count>]   (a byte table: character code -> glyph number)
        writes the sheet and <out>.json (glyph size, sheet columns, and the character map if given)
"""
import json
import os
import sys


def glyphs(data, offset, count, width, height, row_bytes=None, stride=None):
    row_bytes = row_bytes or (width + 7) // 8
    stride = stride or row_bytes * height
    out = []
    for n in range(count):
        base = offset + n * stride
        rows = []
        for y in range(height):
            bits = int.from_bytes(data[base + y * row_bytes:base + (y + 1) * row_bytes], 'big')
            total = row_bytes * 8
            rows.append([(bits >> (total - 1 - x)) & 1 for x in range(width)])
        out.append(rows)
    return out


def sheet(glyph_list, width, height, cols=16, gap=1):
    """RGBA bytes and size of a sheet: glyphs white on clear, `gap` pixels apart."""
    rows_n = (len(glyph_list) + cols - 1) // cols
    cw, ch = width + gap, height + gap
    W, H = cols * cw, rows_n * ch
    px = bytearray(W * H * 4)
    for n, g in enumerate(glyph_list):
        gx, gy = (n % cols) * cw, (n // cols) * ch
        for y, row in enumerate(g):
            for x, on in enumerate(row):
                if on:
                    o = ((gy + y) * W + gx + x) * 4
                    px[o:o + 4] = b'\xff\xff\xff\xff'
    return W, H, px


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    from pic import png
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 6:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    off, count, w, h, out = int(args[1], 16), int(args[2]), int(args[3]), int(args[4]), args[5]
    cols = int(opts.get('cols', 16))
    g = glyphs(data, off, count, w, h, int(opts['row-bytes']) if 'row-bytes' in opts else None,
               int(opts['stride']) if 'stride' in opts else None)
    W, H, px = sheet(g, w, h, cols)
    png(out, W, H, px, rgba=True)
    meta = {'width': w, 'height': h, 'count': count, 'columns': cols, 'cell': [w + 1, h + 1]}
    if 'map' in opts:
        moff, first, n = opts['map'].split(':')
        first = int(first, 0) if not (len(first) == 1 and not first.isdigit()) else ord(first)
        table = data[int(moff, 16):int(moff, 16) + int(n)]
        meta['chars'] = {chr(first + i): table[i] for i in range(len(table)) if 32 <= first + i < 127}
    json.dump(meta, open(os.path.splitext(out)[0] + '.json', 'w'), indent=1)
    for k in range(min(count, 3)):
        print('\n'.join(''.join('#' if v else '.' for v in row) for row in g[k]))
        print()
    print('%s: %d glyphs of %d x %d' % (out, count, w, h))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
