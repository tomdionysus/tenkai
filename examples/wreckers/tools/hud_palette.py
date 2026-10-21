# The original shows the play screen in two palettes (notes/ui.md, "Screen, palettes and frame timing"): the
# copper interrupt on beam line 204 switches colours 0-15 from palette A ($1A46) to palette B ($1A86), so screen
# lines 0-134 (the top of the HUD and the view) use A and lines 135-199 (the bottom HUD) use B. remake/data/hud.png
# was captured with A throughout; this maps each colour of A to the same index in B from line 135 down. Colours
# A and B share stay as they are, so running it again changes nothing.
#
#   python3 tools/hud_palette.py [remake/data/hud.png]
import struct
import sys
import zlib

SPLIT = 135
A = '000 000 ccc 600 00a aaa 888 666 00e 080 0a0 820 c42 c80 ee0 eee'.split()
B = '000 00c ccc 600 2a2 aaa 888 666 024 046 268 48a c00 c80 664 242'.split()


def rgb(c):
    return bytes(int(ch * 2, 16) for ch in c)


def read_png(path):
    data = open(path, 'rb').read()
    i, idat = 8, b''
    while i < len(data):
        n = struct.unpack('>I', data[i:i + 4])[0]
        kind, chunk = data[i + 4:i + 8], data[i + 8:i + 8 + n]
        if kind == b'IHDR':
            width, height, depth, colour = struct.unpack('>IIBB', chunk[:10])
            assert depth == 8 and colour == 6, 'expects 8-bit RGBA'
        elif kind == b'IDAT':
            idat += chunk
        i += 12 + n
    raw, stride, rows, prev, o = zlib.decompress(idat), width * 4, [], bytearray(width * 4), 0
    for _ in range(height):
        f, line = raw[o], bytearray(raw[o + 1:o + 1 + stride])
        o += 1 + stride
        for x in range(stride):
            a = line[x - 4] if x >= 4 else 0
            b = prev[x]
            c = prev[x - 4] if x >= 4 else 0
            if f == 1:
                line[x] = (line[x] + a) & 255
            elif f == 2:
                line[x] = (line[x] + b) & 255
            elif f == 3:
                line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line)
        prev = line
    return width, height, rows


def write_png(path, width, height, rows):
    def chunk(kind, body):
        return struct.pack('>I', len(body)) + kind + body + struct.pack('>I', zlib.crc32(kind + body) & 0xffffffff)
    raw = b''.join(b'\x00' + bytes(r) for r in rows)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
                           + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def main(path):
    width, height, rows = read_png(path)
    # Index 1 is black in A as index 0 is; the HUD's black is index 0, so black stays black
    swap = {rgb(a): rgb(b) for i, (a, b) in enumerate(zip(A, B)) if a != b and i != 1}
    changed = 0
    for y in range(SPLIT, height):
        line = rows[y]
        for x in range(0, width * 4, 4):
            if line[x + 3] and bytes(line[x:x + 3]) in swap:
                line[x:x + 3] = swap[bytes(line[x:x + 3])]
                changed += 1
    write_png(path, width, height, rows)
    print('%s: %d pixels from line %d into palette B' % (path, changed, SPLIT))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'remake/data/hud.png')
