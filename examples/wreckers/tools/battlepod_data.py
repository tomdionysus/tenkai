# The Battlepod's data for the remake (notes/battlepod.md), from the program and a save state:
#
#   remake/data/battlepod.json   the tables: stick moves ($1B342), nozzle and beam offsets ($1B23C, $1B25C), beam
#                                arcs ($1B218) and colours ($1B29E), catch boxes ($1B37C), the quarter sine with its
#                                typing errors ($1B3BC), the sine ($1DF04) and the 90 words before it, the wobble ($1B2E2), spore frames by
#                                pull ($1B082), the pod's starting state ($1B1E0-$1B297) and the stars ($5D332)
#                                as a game starts (build/states/ingame.state)
#   remake/data/battlepod.png    16 by 16 frames in a row: 0-7 the nozzle by facing, 8 the ball ($1B738), then the
#                                five spore frames ($1BC38); colour 0 clear; then the hull strip, 256 by 16 ($1B718)
#
#   ../amiga-tools/.venv/bin/python -I tools/battlepod_data.py
import json
import struct
import sys

sys.path.insert(0, 'tools')
from wreckers import resume  # noqa: E402
from hud_palette import write_png  # noqa: E402

# The play area's palette (A), which the pod screen keeps
PALETTE = '000 000 ccc 600 00a aaa 888 666 00e 080 0a0 820 c42 c80 ee0 eee'.split()

m = resume('build/states/ingame.state')
read = m.read


def sb(a, n):
    return list(struct.unpack('>%db' % n, read(a, n)))


def ub(a, n):
    return list(read(a, n))


def sw(a, n):
    return list(struct.unpack('>%dh' % n, read(a, 2 * n)))


def uw(a, n):
    return list(struct.unpack('>%dH' % n, read(a, 2 * n)))


def sprite(a):
    # 16 rows of 4 plane words, bit 15 leftmost: colour indices
    rows = []
    for y in range(16):
        p = uw(a + 8 * y, 4)
        rows.append([sum(((p[b] >> (15 - x)) & 1) << b for b in range(4)) for x in range(16)])
    return rows


def hull_block(a):
    # 16 rows of two 4-word groups (planes 0-3 for 16 pixels each): 32 by 16
    rows = []
    for y in range(16):
        line = []
        for g in range(2):
            p = uw(a + 16 * y + 8 * g, 4)
            line += [sum(((p[b] >> (15 - x)) & 1) << b for b in range(4)) for x in range(16)]
        rows.append(line)
    return rows


frames = [sprite(0x1b738 + 128 * n) for n in range(9)] + [sprite(0x1bc38 + 128 * n) for n in range(5)]
hull = [hull_block(p) for p in struct.unpack('>8I', read(0x1b718, 32))]
width = max(16 * len(frames), 256)
height = 32
rows = [bytearray(width * 4) for _ in range(height)]


def put(x, y, ci, opaque):
    if ci == 0 and not opaque:
        return
    c = PALETTE[ci]
    rows[y][x * 4:x * 4 + 4] = bytes(int(ch * 2, 16) for ch in c) + b'\xff'


for n, f in enumerate(frames):
    for y in range(16):
        for x in range(16):
            put(16 * n + x, y, f[y][x], False)
for k, block in enumerate(hull):
    for y in range(16):
        for x in range(32):
            put(32 * k + x, 16 + y, block[y][x], True)
write_png('remake/data/battlepod.png', width, height, rows)

# Each facing's two arcs are the 4-byte entries f and f + 1 (angle, step, y sign, x sign): neighbours share one
arcs = [[list(struct.unpack('>BbBB', read(0x1b218 + 4 * f + 4 * k, 4))) for k in (0, 1)] for f in range(8)]
stick = [sb(0x1b342 + 3 * j, 3) for j in range(16)]
data = {
    'stick': stick,
    'nozzle': [sw(0x1b23c + 4 * f, 2) for f in range(8)],
    'beamOrigin': [sw(0x1b25c + 4 * f, 2) for f in range(8)],
    'arcs': arcs,
    'catchBox': [sw(0x1b37c + 8 * f, 4) for f in range(8)],
    'quarterSine': ub(0x1b3bc, 91),
    'sine': sw(0x1df04, 360),
    # The starfield reads the sine at angle - 90, so stars at angles below 90 read the 90 words before the table
    # (the end of the bulb console's knob pictures): kept, so they move as in the original
    'sineBefore': sw(0x1df04 - 180, 90),
    'wobble': sb(0x1b2e2, 42),
    'sporeFrames': ub(0x1b082, 10),
    'start': {
        'x': sw(0x1b1e0, 1)[0], 'y': sw(0x1b1e2, 1)[0], 'facing': read(0x1b1ea, 1)[0],
        'trail': [sw(0x1b1ec + 4 * k, 2) for k in range(11)],
        'phase': read(0x1b283, 1)[0], 'lockout': read(0x1b286, 1)[0], 'hold': read(0x1b287, 1)[0]
    },
    'stars': [sw(0x5d332 + 6 * i, 3) for i in range(45)],
    'palette': ['#' + ''.join(ch * 2 for ch in c) for c in PALETTE]
}
json.dump(data, open('remake/data/battlepod.json', 'w'))
print('remake/data/battlepod.json and battlepod.png: %d frames, the hull, %d stars' % (len(frames), len(data['stars'])))
