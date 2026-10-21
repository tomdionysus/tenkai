# The data terminal (mode 7) and the promotion letter (mode 10) for the remake (notes/terminals.md), from
# build/game.bin and build/terminals/data.json (tools/terminals_data.py):
#   remake/data/terminals.png    one sheet, RGBA, each picture in the colours it is shown in:
#                                the three letter portraits (96 x 121, letter palette, opaque), the operator's
#                                desk (128 x 32, palette A, colour 0 clear), the monitor as it shows over the
#                                desk for each of the 32 starting rows (16 x 9 each, opaque: F_1CD12's planes
#                                worked through on the desk's pixels), the seal (32 x 32, letter palette, colour 0
#                                clear), the two wings and the eight rank emblems (16 x 16, letter palette,
#                                opaque: F_1ECF8 copies them unmasked)
#   remake/data/terminals.json   where each is in the sheet and where it is drawn, the palettes, the frame's
#                                lines, the text layouts, the per-zone status routines, the consoles
#   python -I tools/terminals_assets.py
import json, os, struct, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, '..', 'amiga-tools', 'tools'))
from pic import png
B = open(os.path.join(ROOT, 'build/game.bin'), 'rb').read()
DATA = json.load(open(os.path.join(ROOT, 'build/terminals/data.json')))
OUT = os.path.join(ROOT, 'remake/data')

def r(a, n): return B[a - 0x7dc:a - 0x7dc + n]
def pal(a): return [struct.unpack('>H', r(a + 2 * i, 2))[0] for i in range(16)]
def rgb(c): return ((c >> 8 & 15) * 17, (c >> 4 & 15) * 17, (c & 15) * 17)
def hexes(p): return ['#%02x%02x%02x' % rgb(c) for c in p]
def bits(word, x): return (word >> (15 - x)) & 1
LETTER = pal(0x1f6e6)          # faded in by L_1EBB8 (F_2392C) into palettes A and B
PLAY_A = pal(0x1cdc)           # palette A in play, which mode 7 keeps

# Portraits: $20268 + $1200 * officer, six strips (table $1F6CE: buffer offset, rows - 1) of 32 x 64, 3 planes
# (12 bytes a row: planes 0-2 of pixels 0-15, then of 16-31); the second row of strips starts 57 lines down and
# overwrites the first row's last 7 lines (F_1F520)
def portrait(k):
    w, h = 96, 121
    img = [0] * (w * h)
    a = 0x20268 + 0x1200 * k
    for i in range(6):
        off, rows = struct.unpack('>HH', r(0x1f6ce + 4 * i, 4))
        y0, x0 = divmod(off, 160)
        x0 = x0 // 8 * 16
        for y in range(rows + 1):
            row = r(a, 12)
            a += 12
            for half in range(2):
                p = [struct.unpack('>H', row[half * 6 + 2 * q:half * 6 + 2 * q + 2])[0] for q in range(3)]
                for x in range(16):
                    img[(y0 + y) * w + x0 + half * 16 + x] = bits(p[0], x) | bits(p[1], x) << 1 | bits(p[2], x) << 2
    return [img[y * w:(y + 1) * w] for y in range(h)]

# A 16 x 16 block, 4 planes, 8 bytes a row (F_1ECF8)
def block(a):
    out = []
    for y in range(16):
        p = struct.unpack('>4H', r(a + 8 * y, 8))
        out.append([sum(bits(p[q], x) << q for q in range(4)) for x in range(16)])
    return out

# A 32 x 32 piece as F_B22A draws it (16 bytes a row: planes 0-3 of pixels 0-15, then of 16-31; masked by the OR
# of the four planes)
def piece(a):
    out = []
    for y in range(32):
        p = struct.unpack('>8H', r(a + 16 * y, 16))
        out.append([sum(bits(p[(x // 16) * 4 + q], x % 16) << q for q in range(4)) for x in range(32)])
    return out

# The monitor (F_1CD12): 9 rows of the strip at $1CEA2 (16 x 32, a row of 4 plane words), from row (counter & 31),
# wrapping, at (128, 116) over the desk drawn just before. Its mask is not the OR of all four planes: planes 0 and
# 2 are cleared where the strip has plane 0 or 2 set, planes 1 and 3 where it has 1 or 3, then the strip's planes
# are ORed in. Worked through here on the desk's own pixels (the desk at (96, 103), so the monitor covers its
# piece 1, columns 0-15, rows 13-21; under the desk the view is clear).
desk = [piece(0x1d062 + 0x200 * n) for n in range(4)]
deskRows = [[desk[x // 32][y][x % 32] for x in range(128)] for y in range(32)]
strip = [struct.unpack('>4H', r(0x1cea2 + 8 * y, 8)) for y in range(32)]
def monitor(start):
    out = []
    for i in range(9):
        p = strip[(start + i) & 31]
        row = []
        for x in range(16):
            m = [bits(p[q], x) for q in range(4)]
            bg = deskRows[13 + i][32 + x]
            under = [bg >> q & 1 for q in range(4)]
            even = m[0] | m[2]
            odd = m[1] | m[3]
            planes = [(under[0] & (1 - even)) | m[0], (under[1] & (1 - odd)) | m[1],
                      (under[2] & (1 - even)) | m[2], (under[3] & (1 - odd)) | m[3]]
            row.append(sum(planes[q] << q for q in range(4)))
        out.append(row)
    return out

# The sheet
W, H = 512, 162
sheet = bytearray(W * H * 4)
def put(x0, y0, rows, palette, clear):
    for y, row in enumerate(rows):
        for x, c in enumerate(row):
            o = ((y0 + y) * W + x0 + x) * 4
            sheet[o:o + 4] = bytes(rgb(palette[c])) + bytes([0 if clear and c == 0 else 255])
    return {'x': x0, 'y': y0, 'width': len(rows[0]), 'height': len(rows)}

where = {}
where['portraits'] = [put(96 * k, 0, portrait(k), LETTER, False) for k in range(3)]
where['seal'] = put(288, 0, piece(0x1fb02), LETTER, True)
where['wings'] = [put(320, 0, block(0x1fd68), LETTER, False), put(336, 0, block(0x1fde8), LETTER, False)]
where['emblems'] = [put(352 + 16 * n, 0, block(0x1fe68 + 0x80 * n), LETTER, False) for n in range(8)]
where['desk'] = put(288, 32, deskRows, PLAY_A, True)
where['monitor'] = [put(16 * s, 121, monitor(s), PLAY_A, False) for s in range(32)]
png(os.path.join(OUT, 'terminals.png'), W, H, sheet, rgba=True)

def layout(entries):
    return [{'text': e['text'], 'colour': e['colour'], 'x': e['x'], 'y': e['line']} for e in entries]

out = {
    'palette': hexes(PLAY_A),
    'letterPalette': hexes(LETTER),
    'sheet': where,
    'terminal': {
        # The view cleared (F_6528), the quit icon (icon 0 of data/screens-icons.png, list $C13C), its hotspot
        'view': {'x': 32, 'y': 7, 'width': 256, 'height': 128},
        'icon': {'icon': 0, 'x': 272, 'y': 7, 'hotspot': [268, 8, 288, 24]},
        # F_1DB9C with the list $1EB5C, in screen coordinates
        'lines': [{'vertical': l['vertical'], 'x': l['x'], 'y': l['y'], 'length': l['length'], 'colour': l['colour']} for l in DATA['terminalLines']],
        'desk': {'x': 96, 'y': 103},
        'monitor': {'x': 128, 'y': 116},
        # The layout $26E3E: 7 entries, 9 while the self-destruct countdown runs
        'layout': layout(DATA['terminalLayout']),
        'normal': 7,
        'countdown': 9,
        # F_1E8AA: the status text at (40, 72), colour 12
        'status': {'x': 40, 'y': 72, 'colour': 12},
        # $1EA58: per zone 0-33 the parameter and the routine (table $1E8DA)
        'zones': [[z['param'], z['routine']] for z in DATA['zoneStatus']],
    },
    'letter': {
        # The layout $26DBE (large font), text 104 in the small font, the portrait, the seal and the badge
        'layout': layout(DATA['letterLayout']),
        # F_12F68 starts at the byte after its offset's ($5699, x 184): the first glyph is at x 192
        'small': {'text': 104, 'colour': 15, 'x': 192, 'y': 138},
        'portrait': {'x': 0, 'y': 16},
        'seal': {'x': 272, 'y': 122},
        'badge': {'y': 136, 'wings': [64, 96], 'emblem': 80},
    },
    'consoles': [{k: c[k] for k in ('zone', 'x0', 'x1', 'y0', 'y1', 'type')} for c in DATA['consoles']],
}
json.dump(out, open(os.path.join(OUT, 'terminals.json'), 'w'), indent=1)
print('terminals.png, terminals.json')
