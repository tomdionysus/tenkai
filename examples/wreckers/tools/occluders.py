# Render the original's occluders (per zone, list at $13B3A; shapes at $15870, patterns at $15B5E) as masks
# over the composed map, to check the reading of F_13846: build/data/occluders.png.
#   python tools/occluders.py [state]
import sys, os, struct, json, zlib
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
from pic import png

m = resume(sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].endswith('.state') else 'build/states/control.state') if __name__ == '__main__' else None
h16 = lambda a: struct.unpack('>h', m.read(a, 2))[0]

def occluders():
    out = []
    for zid in range(41):  # zones 0-33, 34-38 the lift cars (riders take their car's zone), 39-40 the outside
        lst = m.long(0x13b3a + zid * 4)
        if not 0x7dc <= lst < 0x80000:
            continue
        n = h16(lst) + 1
        for i in range(n):
            r = m.read(lst + 2 + i * 16, 16)
            x0, x1, y0, y1, tx, ty, w7 = struct.unpack('>7h', r[:14])
            out.append({'zone': zid, 'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1, 'tx': tx, 'ty': ty, 'b14': r[14], 'shape': r[15],
                        'address': lst + 2 + i * 16})
    return out

def shape_mask(shape, w, h):
    """The mask over a w by h rectangle: True where the occluder covers what is behind it."""
    t = m.long(0x15870 + shape * 4)
    stride = m.read(t, 1)[0]
    data = m.read(t + 1, 256)
    mask = [[False] * w for _ in range(h)]
    for cy in range(h // 16):
        for cx in range(w // 16):
            idx = data[cy * stride + cx // 2] if cy * stride + cx // 2 < len(data) else 0
            if not idx:
                continue
            for r in range(16):
                word = struct.unpack('>H', m.read(0x15b5e + idx * 64 + r * 4 + (cx & 1) * 2, 2))[0]
                for b in range(16):
                    # the pattern is ANDed into the sprite's mask: a 0 bit hides the sprite there
                    if not (word >> (15 - b)) & 1:
                        y, x = cy * 16 + r, cx * 16 + b
                        if y < h and x < w:
                            mask[y][x] = True
    return mask

if __name__ == '__main__':
    occ = occluders()
    json.dump(occ, open('build/data/occluders.json', 'w'))
    print(len(occ), 'occluders')

    d = open('build/data/map.png', 'rb').read()
    W, H = struct.unpack('>II', d[16:24])
    idat = b''
    o = 8
    while o < len(d):
        n = struct.unpack('>I', d[o:o + 4])[0]
        if d[o + 4:o + 8] == b'IDAT':
            idat += d[o + 8:o + 8 + n]
        o += 12 + n
    raw = zlib.decompress(idat)
    img = bytearray()
    for y in range(H):
        img += raw[y * (W * 3 + 1) + 1:(y + 1) * (W * 3 + 1)]
    for oc in occ:
        w, h = oc['x1'] - oc['x0'], oc['y1'] - oc['y0']
        if not (0 < w <= 512 and 0 < h <= 512):
            continue
        mask = shape_mask(oc['shape'], w, h)
        for y in range(h):
            for x in range(w):
                px, py = oc['x0'] + x, oc['y0'] + y
                if 0 <= px < W and 0 <= py < H and mask[y][x]:
                    i = (py * W + px) * 3
                    img[i] = min(255, img[i] + 120)      # tint covered pixels red
    png('build/data/occluders.png', W, H, img)
