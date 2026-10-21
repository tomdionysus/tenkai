# From a saved in-game state: dump the tile set at $3808a and the map at $4808a, and compose the map into
# one picture with the play area's palette.
#   python tools/dumpmap.py <state> [rows]
import sys, os, struct
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine, resume
import wreckers  # noqa: F401 (puts the kit on the path)
from pic import png

m = resume(sys.argv[1]); m.run_frames(1)
pal = m.line_palettes[100][:16]
print('play palette', ' '.join('%03x' % c for c in pal))
tiles = m.read(0x3808a, 0x10000)
os.makedirs('build/data', exist_ok=True)
open('build/data/tiles.bin', 'wb').write(tiles)
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
cols = [rgb(c) for c in pal]

def tile_pixels(t):
    """A tile: 16 rows of four longwords, one per 8-pixel column, each the four planes' bytes."""
    out = []
    base = t * 256
    for row in range(16):
        line = []
        for col in range(4):
            b = tiles[base + row * 16 + col * 4: base + row * 16 + col * 4 + 4]
            for bit in range(8):
                ci = 0
                for p in range(4):
                    if (b[p] >> (7 - bit)) & 1:
                        ci |= 1 << p
                line.append(ci)
        out.append(line)
    return out

cache = {}
def tile(t):
    if t not in cache:
        cache[t] = tile_pixels(t)
    return cache[t]

# Tile sheet: 16 by 16 tiles
sheet = bytearray(16 * 32 * 16 * 16 * 3)
W = 16 * 32
for t in range(256):
    px = tile(t)
    tx, ty = (t % 16) * 32, (t // 16) * 16
    for y in range(16):
        for x in range(32):
            o = ((ty + y) * W + tx + x) * 3
            sheet[o:o + 3] = cols[px[y][x]]
png('build/data/tiles.png', W, 16 * 16, sheet)

rows = int(sys.argv[2]) if len(sys.argv) > 2 else 64
mapdata = m.read(0x4808a, 128 * rows)
open('build/data/map.bin', 'wb').write(mapdata)
W = 128 * 32
img = bytearray(W * rows * 16 * 3)
for r in range(rows):
    for c in range(128):
        px = tile(mapdata[r * 128 + c])
        for y in range(16):
            o = ((r * 16 + y) * W + c * 32) * 3
            img[o:o + 32 * 3] = b''.join(cols[v] for v in px[y])
png('build/data/map.png', W, rows * 16, img)
print('tiles and %d map rows written' % rows)
