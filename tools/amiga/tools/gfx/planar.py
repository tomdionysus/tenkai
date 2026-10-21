"""Amiga bitplane graphics to palette indices and pictures.

Amiga graphics are planar: each bit of a pixel's colour number lives in a different bitplane. Games store the
planes in a few layouts; decode() turns any of them into rows of colour numbers (palette indices):

    planes   each plane whole, one after another (a screen: plane p of row y at p * plane_stride + y * row_bytes)
    lines    line-interleaved: each row holds plane 0's bytes, then plane 1's, ... (a common blitter layout)
    words    word-interleaved: for each 16 pixels, one word per plane (sprites and pictures of many games)
    bytes    byte-interleaved: for each 8 pixels, one byte per plane (tiles drawn with movep)

Hardware sprites (16 pixels wide, two planes as word pairs per line, optionally attached in pairs for 16 colours)
are decoded by decode_sprite(). Masks: colour 0 transparent (the usual "mask = OR of the planes"), or an explicit
mask plane with decode_mask().

    from planar import decode, to_rgb
    rows = decode(data, 320, 200, 4, 'planes')
    rgb = to_rgb(rows, palette)                     # palette: 12-bit words $0RGB
    rgba = to_rgb(rows, palette, transparent=0)     # colour 0 clear

Command line:
    planar.py <file> <out.png> <width> <height> <planes> <layout> [--offset=hex] [--row-bytes=n]
              [--plane-stride=n] [--palette=<file>:<offset hex> | --colours=000,fff,...] [--transparent=0]
              [--count=n]   (n images of that size one after another, drawn side by side)
Without a palette, colour numbers are drawn as grey levels.
"""
import os
import struct
import sys

LAYOUTS = ('planes', 'lines', 'words', 'bytes')


def decode(data, width, height, planes, layout='planes', offset=0, row_bytes=None, plane_stride=None):
    """Rows of colour numbers. width is in pixels (a multiple of 8; of 16 for 'words'). row_bytes is the
    distance between rows (default: what the layout needs, so a wider buffer can be given); plane_stride is
    the distance between planes for 'planes' (default row_bytes * height)."""
    if layout not in LAYOUTS:
        raise ValueError('layout must be one of %s' % ', '.join(LAYOUTS))
    plane_row = (width + 7) // 8
    if layout == 'planes':
        row_bytes = row_bytes or plane_row
        plane_stride = plane_stride or row_bytes * height
    elif layout == 'lines':
        row_bytes = row_bytes or plane_row * planes
    elif layout == 'words':
        row_bytes = row_bytes or ((width + 15) // 16) * 2 * planes
    else:
        row_bytes = row_bytes or plane_row * planes
    out = []
    for y in range(height):
        row = [0] * width
        for x in range(width):
            ci = 0
            for p in range(planes):
                if layout == 'planes':
                    a = offset + p * plane_stride + y * row_bytes + (x >> 3)
                    bit = 7 - (x & 7)
                elif layout == 'lines':
                    a = offset + y * row_bytes + p * plane_row + (x >> 3)
                    bit = 7 - (x & 7)
                elif layout == 'words':
                    a = offset + y * row_bytes + (x >> 4) * 2 * planes + p * 2 + ((x >> 3) & 1)
                    bit = 7 - (x & 7)
                else:
                    a = offset + y * row_bytes + (x >> 3) * planes + p
                    bit = 7 - (x & 7)
                if (data[a] >> bit) & 1:
                    ci |= 1 << p
            row[x] = ci
        out.append(row)
    return out


def decode_mask(data, width, height, offset=0, row_bytes=None):
    """Rows of booleans from a 1-bit mask plane (1 = opaque)."""
    row_bytes = row_bytes or (width + 7) // 8
    return [[bool((data[offset + y * row_bytes + (x >> 3)] >> (7 - (x & 7))) & 1) for x in range(width)]
            for y in range(height)]


def decode_sprite(data, height, offset=0, attached_offset=None, header=True):
    """A hardware sprite's rows of colour numbers. Each line is two words: the first holds bit 0 of each pixel,
    the second bit 1. With header=True the data starts with the two control words (SPRxPOS, SPRxCTL), as a
    sprite does in memory. attached_offset: the odd sprite of an attached pair, giving bits 2 and 3 (16
    colours, from colour register 16)."""
    def plane_words(at):
        at += 4 if header else 0
        return [struct.unpack('>HH', data[at + 4 * y:at + 4 * y + 4]) for y in range(height)]
    even = plane_words(offset)
    odd = plane_words(attached_offset) if attached_offset is not None else None
    out = []
    for y in range(height):
        a, b = even[y]
        row = []
        for x in range(16):
            s = 15 - x
            c = ((a >> s) & 1) | ((b >> s) & 1) << 1
            if odd:
                c |= ((odd[y][0] >> s) & 1) << 2 | ((odd[y][1] >> s) & 1) << 3
            row.append(c)
        out.append(row)
    return out


def rgb12(c):
    """8-bit (r, g, b) of a 12-bit Amiga colour word $0RGB (each 4-bit level times 17)."""
    return (((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17)


def to_rgb(rows, palette=None, transparent=None, mask=None):
    """Pixel bytes for pic.png: RGB, or RGBA when transparent (a colour number drawn clear) or mask (rows of
    booleans) is given. Without a palette, colour numbers are grey levels."""
    alpha = transparent is not None or mask is not None
    top = max((max(r) for r in rows if r), default=0) or 1
    out = bytearray()
    for y, row in enumerate(rows):
        for x, ci in enumerate(row):
            px = rgb12(palette[ci]) if palette else (ci * 255 // top,) * 3
            out += bytes(px)
            if alpha:
                clear = (transparent is not None and ci == transparent) or (mask is not None and not mask[y][x])
                out.append(0 if clear else 255)
    return out


def side_by_side(images, gap=0):
    """One set of rows from several, left to right, padded with colour 0 to the tallest."""
    h = max(len(i) for i in images)
    rows = [[] for _ in range(h)]
    for im in images:
        w = len(im[0]) if im else 0
        for y in range(h):
            rows[y] += (im[y] if y < len(im) else [0] * w) + [0] * gap
    return rows


def palette_from(spec):
    """A palette from '--palette=<file>:<offset hex>' (32 colour words at most) or '--colours=000,fff,...'."""
    if ':' in spec:
        path, off = spec.rsplit(':', 1)
        raw = open(path, 'rb').read()[int(off, 16):int(off, 16) + 64]
        return list(struct.unpack('>%dH' % (len(raw) // 2), raw[:len(raw) // 2 * 2]))
    return [int(c, 16) for c in spec.split(',')]


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    from pic import png
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 6:
        print(__doc__)
        return 2
    path, out, w, h, planes, layout = args[0], args[1], int(args[2]), int(args[3]), int(args[4]), args[5]
    data = open(path, 'rb').read()
    offset = int(opts.get('offset', '0'), 16)
    row_bytes = int(opts['row-bytes']) if 'row-bytes' in opts else None
    stride = int(opts['plane-stride']) if 'plane-stride' in opts else None
    count = int(opts.get('count', 1))
    pal = palette_from(opts['palette']) if 'palette' in opts else (palette_from(opts['colours']) if 'colours' in opts else None)
    transparent = int(opts['transparent']) if 'transparent' in opts else None
    one = image_bytes(w, h, planes, layout, row_bytes, stride)
    images = [decode(data, w, h, planes, layout, offset + k * one, row_bytes, stride) for k in range(count)]
    rows = side_by_side(images)
    png(out, len(rows[0]), len(rows), to_rgb(rows, pal, transparent), rgba=transparent is not None)
    print('%s: %d x %d, %d image(s) of %d bytes from offset $%x' % (out, len(rows[0]), len(rows), count, one, offset))
    return 0


def image_bytes(width, height, planes, layout, row_bytes=None, plane_stride=None):
    """The number of bytes one image of that size and layout takes."""
    if layout == 'planes':
        rb = row_bytes or (width + 7) // 8
        return (plane_stride or rb * height) * (planes - 1) + rb * height
    if layout == 'words':
        return (row_bytes or ((width + 15) // 16) * 2 * planes) * height
    return (row_bytes or ((width + 7) // 8) * planes) * height


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
