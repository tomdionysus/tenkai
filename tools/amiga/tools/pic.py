# PNG in and out, without libraries, and the commonest Amiga picture layout to RGB.
#
#   png(path, w, h, pixels, rgba=False)        write 8-bit RGB (or RGBA) pixels, row by row
#   png_indexed(path, w, h, indices, palette, transparent=None)
#                                              write a palette picture: one byte a pixel, its colour number
#   read_png(path) -> (w, h, channels, pixels) read an 8-bit RGB, RGBA, grey or palette PNG (not interlaced)
#   interleaved_to_rgb(data, pal, w, h, planes) planes' words interleaved per 16 pixels, 12-bit palette
#
# Command line (a picture stored with its planes' words interleaved, as many games keep full screens):
#   python tools/pic.py <planar file> <out.png> --palette=<file>:<offset hex> [--offset=hex] [--width=320]
#                       [--height=200] [--planes=4]
# For other layouts (planes one after another, line-interleaved, byte-interleaved tiles) use gfx/planar.py.
import struct
import sys
import zlib


def png(path, w, h, pixels, rgba=False):
    """Write 8-bit RGB (or RGBA, with rgba=True) pixels, row by row, as a PNG."""
    n = 4 if rgba else 3
    raw = b''.join(b'\x00' + bytes(pixels[y * w * n:(y + 1) * w * n]) for y in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6 if rgba else 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b''))


def png_indexed(path, w, h, indices, palette, transparent=None):
    """Write a palette PNG: indices one byte a pixel (row by row), palette a list of (r, g, b) or 12-bit Amiga
    colours ($RGB), transparent the one colour number shown as clear (or None). Readers that keep palette numbers
    (Tenkai's PNG) get the indices back exactly."""
    rgb = []
    for c in palette:
        if isinstance(c, int):
            c = (((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17)
        rgb.extend(c)
    raw = b''.join(b'\x00' + bytes(indices[y * w:(y + 1) * w]) for y in range(h))
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    chunks = ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0)) + ch(b'PLTE', bytes(rgb))
    if transparent is not None:
        chunks += ch(b'tRNS', bytes(255 if i != transparent else 0 for i in range(len(palette))))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunks + ch(b'IDAT', zlib.compress(raw, 9)) + ch(b'IEND', b''))


def _paeth(a, b, c):
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def read_png(path):
    """(width, height, channels, pixels) of an 8-bit, non-interlaced PNG. Palette and grey images are expanded
    to RGB (RGBA if the palette has transparency); pixels is a bytearray, row by row."""
    d = open(path, 'rb').read()
    if d[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError('not a PNG')
    o, idat, plte, trns = 8, b'', None, None
    while o < len(d):
        n = struct.unpack('>I', d[o:o + 4])[0]
        t, body = d[o + 4:o + 8], d[o + 8:o + 8 + n]
        if t == b'IHDR':
            w, h, depth, ctype, _, _, interlace = struct.unpack('>IIBBBBB', body)
        elif t == b'IDAT':
            idat += body
        elif t == b'PLTE':
            plte = body
        elif t == b'tRNS':
            trns = body
        o += 12 + n
    if depth != 8 or interlace:
        raise ValueError('only 8-bit, non-interlaced PNGs')
    bpp = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[ctype]
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    for y in range(h):
        f = raw[y * (stride + 1)]
        line = bytearray(raw[y * (stride + 1) + 1:(y + 1) * (stride + 1)])
        for i in range(stride):
            a = line[i - bpp] if i >= bpp else 0
            b = prev[i]
            c = prev[i - bpp] if i >= bpp else 0
            if f == 1:
                line[i] = (line[i] + a) & 255
            elif f == 2:
                line[i] = (line[i] + b) & 255
            elif f == 3:
                line[i] = (line[i] + ((a + b) >> 1)) & 255
            elif f == 4:
                line[i] = (line[i] + _paeth(a, b, c)) & 255
        out[y * stride:(y + 1) * stride] = line
        prev = line
    if ctype == 3:
        alpha = trns is not None
        n = 4 if alpha else 3
        exp = bytearray(w * h * n)
        for i, ci in enumerate(out):
            exp[i * n:i * n + 3] = plte[ci * 3:ci * 3 + 3]
            if alpha:
                exp[i * n + 3] = trns[ci] if ci < len(trns) else 255
        return w, h, n, exp
    if ctype in (0, 4):
        n = 3 if ctype == 0 else 4
        exp = bytearray(w * h * n)
        for i in range(w * h):
            g = out[i * bpp]
            exp[i * n:i * n + 3] = bytes((g, g, g))
            if n == 4:
                exp[i * n + 3] = out[i * bpp + 1]
        return w, h, n, exp
    return w, h, bpp, out


def interleaved_to_rgb(data, pal, w=320, h=200, planes=4):
    """RGB bytes of a picture whose rows hold, for each 16 pixels, one word per plane (planes 0 first); pal is
    a list of 12-bit colour words ($0RGB)."""
    rgb = bytearray(w * h * 3)
    words = w // 16
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * planes * 2
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(planes)]
            for b in range(16):
                ci = 0
                for p in range(planes):
                    if (pw[p] >> (15 - b)) & 1:
                        ci |= 1 << p
                c = pal[ci]
                o = (y * w + wx * 16 + b) * 3
                rgb[o:o + 3] = bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
    return rgb


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 2 or 'palette' not in opts:
        print('usage: pic.py <planar file> <out.png> --palette=<file>:<offset hex> '
              '[--offset=hex] [--width=320] [--height=200] [--planes=4]')
        return 2
    w, h, planes = int(opts.get('width', 320)), int(opts.get('height', 200)), int(opts.get('planes', 4))
    data = open(args[0], 'rb').read()[int(opts.get('offset', '0'), 16):]
    pfile, poff = opts['palette'].rsplit(':', 1)
    praw = open(pfile, 'rb').read()[int(poff, 16):]
    pal = list(struct.unpack('>%dH' % (1 << planes), praw[:2 << planes]))
    png(args[1], w, h, interleaved_to_rgb(data, pal, w, h, planes))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
