"""IFF ILBM pictures (the Amiga's standard picture format, as written by Deluxe Paint) to PNG.

Not used by Wreckers (its pictures are raw planar data), but common on games with an AmigaDOS disk. An ILBM is an
IFF FORM of chunks: BMHD (width, height, planes, masking, compression), CMAP (RGB triples), optional CAMG (display
mode) and BODY (the planes line-interleaved, each row of each plane padded to 16 bits, ByteRun1-compressed when
compression = 1). EHB (64 colours) and HAM are not expanded.

Command line:
    ilbm.py <file.iff> <out.png> [--transparent]    (colour numbers equal to BMHD's transparent colour clear)
"""
import os
import struct
import sys


def chunks(data):
    """The chunks of an IFF FORM: [(id, body)]; raises ValueError if it is not a FORM ILBM."""
    if data[:4] != b'FORM' or data[8:12] not in (b'ILBM', b'PBM '):
        raise ValueError('not an IFF ILBM')
    out = []
    o, end = 12, 8 + struct.unpack('>I', data[4:8])[0]
    while o + 8 <= min(end, len(data)):
        cid, n = data[o:o + 4], struct.unpack('>I', data[o + 4:o + 8])[0]
        out.append((cid, data[o + 8:o + 8 + n]))
        o += 8 + n + (n & 1)
    return out


def byterun1(src, size):
    """Unpack ByteRun1 (PackBits): n in 0-127 copies n + 1 bytes, -1 to -127 repeats the next byte 1 - n times."""
    out = bytearray()
    i = 0
    while len(out) < size and i < len(src):
        n = src[i]
        i += 1
        if n < 128:
            out += src[i:i + n + 1]
            i += n + 1
        elif n > 128:
            out += bytes([src[i]]) * (257 - n)
            i += 1
    return bytes(out[:size])


def decode(data):
    """(width, height, rows of colour numbers, palette as (r, g, b), transparent colour number or None)."""
    c = dict(chunks(data))
    w, h, _, _, planes, masking, comp, _, transparent = struct.unpack('>HHhhBBBBH', c[b'BMHD'][:14])
    cmap = c.get(b'CMAP', b'')
    pal = [tuple(cmap[i:i + 3]) for i in range(0, len(cmap) - 2, 3)]
    row_bytes = ((w + 15) // 16) * 2
    rows_planes = planes + (1 if masking == 1 else 0)
    size = row_bytes * rows_planes * h
    body = byterun1(c[b'BODY'], size) if comp == 1 else c[b'BODY'][:size]
    rows = []
    for y in range(h):
        row = []
        for x in range(w):
            ci = 0
            for p in range(planes):
                b = body[(y * rows_planes + p) * row_bytes + (x >> 3)]
                if (b >> (7 - (x & 7))) & 1:
                    ci |= 1 << p
            row.append(ci)
        rows.append(row)
    return w, h, rows, pal, (transparent if masking == 2 else None)


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    from pic import png
    args = [a for a in argv if not a.startswith('--')]
    if len(args) != 2:
        print(__doc__)
        return 2
    w, h, rows, pal, tr = decode(open(args[0], 'rb').read())
    alpha = '--transparent' in argv and tr is not None
    px = bytearray()
    for row in rows:
        for ci in row:
            px += bytes(pal[ci] if ci < len(pal) else (ci, ci, ci))
            if alpha:
                px.append(0 if ci == tr else 255)
    png(args[1], w, h, px, rgba=alpha)
    print('%s: %d x %d, %d colours' % (args[1], w, h, len(pal)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
