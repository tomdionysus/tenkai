# Draw the game's logical map over the composed tile map: the zone rectangles (per deck) and each zone's
# collision rectangles, projected with the game's own formula (F_2440): sx = 2(Y - X + 1024), sy = 3072 - X - Y - Z.
#   python tools/overlay.py <state>
import sys, os, struct, zlib, json
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
import wreckers  # noqa: F401
from pic import png

m = resume(sys.argv[1])
w16 = lambda a: struct.unpack('>h', m.read(a, 2))[0]
l32 = lambda a: struct.unpack('>I', m.read(a, 4))[0]

def zones(table):
    out = []
    for i in range(17):
        a = table + i * 10
        x0, x1, y0, y1, zid = (w16(a + k * 2) for k in range(5))
        out.append((x0, x1, y0, y1, zid))
    return out

decks = {'upper': (0x2d60, 896), 'lower': (0x2e0a, None)}
data = {'zones': {}, 'rects': {}}
for name, (table, z) in decks.items():
    data['zones'][name] = zones(table)
ids = sorted(set(zid for d in data['zones'].values() for *_, zid in d if zid >= 0))
for zid in ids:
    lst = l32(0x44ea + zid * 4)
    n = w16(lst) + 1
    rects = []
    for i in range(n):
        a = lst + 2 + i * 10
        rects.append(tuple(w16(a + k * 2) for k in range(5)))
    data['rects'][zid] = rects
json.dump(data, open('build/data/logic.json', 'w'), indent=1)
print('zones per deck:', {k: len(v) for k, v in data['zones'].items()}, 'zone ids', ids)
print('collision rectangles:', sum(len(v) for v in data['rects'].values()))

# Read the composed map PNG back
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

def plot(x, y, col):
    if 0 <= x < W and 0 <= y < H:
        img[(y * W + x) * 3:(y * W + x) * 3 + 3] = col

def project(X, Y, Z):
    return 2 * (Y - X + 1024), 3072 - X - Y - Z

def line(p, q, col):
    (x0, y0), (x1, y1) = p, q
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(n + 1):
        plot(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n), col)

def box(x0, x1, y0, y1, Z, col):
    c = [project(x0, y0, Z), project(x1, y0, Z), project(x1, y1, Z), project(x0, y1, Z)]
    for i in range(4):
        line(c[i], c[(i + 1) % 4], col)

PALETTE = [(255, 60, 60), (60, 200, 255), (255, 200, 0), (120, 255, 120), (255, 120, 255), (255, 255, 255)]
deck_z = {'upper': 896}
# The lower deck's height: find it from the player's records later; draw with a guess offset to compare
lower_z = int(os.environ.get('LOWER_Z', '384'))
for name, zl in data['zones'].items():
    Z = 896 if name == 'upper' else lower_z
    for x0, x1, y0, y1, zid in zl:
        if zid < 0:
            continue
        box(x0, x1, y0, y1, Z, (0, 255, 0))
        for rx0, rx1, ry0, ry1, typ in data['rects'].get(zid, []):
            box(rx0, rx1, ry0, ry1, Z, PALETTE[0] if typ == 0 else PALETTE[1 + typ % 5])
s = 4
out = bytearray((W // s) * (H // s) * 3)
for y in range(H // s):
    for x in range(W // s):
        # keep overlay lines visible when shrinking: take the brightest of the block's first column
        o = ((y * s) * W + x * s) * 3
        out[(y * (W // s) + x) * 3:(y * (W // s) + x) * 3 + 3] = img[o:o + 3]
png('build/data/logic-small.png', W // s, H // s, out)
png('build/data/logic.png', W, H, img)
