# The officer dossier's data for the remake (remake/src/Dossier.js), from tools/dossier.py's capture and
# build/game.bin:
#   (palettes A and B from build/dossier/palettes.json, read in mode 9)
#   remake/data/dossier.json   the text layouts per officer, the frame lines (F_1EAA0's list $1EB96 as lines in
#                              screen pixels), each officer's frame colour ($1EA9C), palettes A and B as the
#                              dossier shows them, and the three portraits as palette numbers, placed at buffer
#                              offset $461 (x 8, y 7); the large font's glyphs ($13564, 8 bytes each, in the
#                              order of $13404) and mode 9's two icons ($C1A4: 16 by 16, 4 planes) as palette
#                              numbers
#   python -I tools/dossier_assets.py
import base64, json, os, struct
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
B = open(os.path.join(ROOT, 'build/game.bin'), 'rb').read()
CAP = json.load(open(os.path.join(ROOT, 'build/dossier/data.json')))
PALETTES = json.load(open(os.path.join(ROOT, 'build/dossier/palettes.json')))


def r(a, n): return B[a - 0x7dc:a - 0x7dc + n]
def bits(word, x): return (word >> (15 - x)) & 1
def css(c): return '#%02x%02x%02x' % ((c >> 8 & 15) * 17, (c >> 4 & 15) * 17, (c & 15) * 17)


def portrait(k):
    """$20268 + $1200 * officer: six strips (table $1F6CE: buffer offset, rows - 1) of 32 x 64, 3 planes (12 bytes
    a row); the second row of strips starts 57 lines down and overwrites the first row's last 7 lines (F_1F520)."""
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
    return {'x': 8, 'y': 7, 'width': w, 'height': h, 'pixels': img}


def glyphs():
    """The large font: 42 glyphs (digits, letters, space, '.', the block, apostrophe, underscore, '?')."""
    return [list(r(0x13564 + 8 * g, 8)) for g in range(42)]


def icon(n):
    """Icon n of $C1A4: 16 lines of the plane 0-3 words, as palette numbers."""
    a = struct.unpack('>I', r(0xc1a4 + 4 * n, 4))[0]
    data = r(a, 128)
    out = []
    for y in range(16):
        w = [struct.unpack('>H', data[8 * y + 2 * q:8 * y + 2 * q + 2])[0] for q in range(4)]
        out += [bits(w[0], x) | bits(w[1], x) << 1 | bits(w[2], x) << 2 | bits(w[3], x) << 3 for x in range(16)]
    return out


def line(l):
    """F_DF6C (kind >= 0): a horizontal of d0 + 1 words from (d1, d2); F_DEEA (negative): a vertical of d0 + 1
    lines from (d1, d2)."""
    if l['kind'] & 0x80:
        return {'vertical': True, 'x': l['d1'], 'y': l['d2'], 'length': l['d0'] + 1, 'colour': l['colour']}
    return {'vertical': False, 'x': l['d1'], 'y': l['d2'], 'length': (l['d0'] + 1) * 16, 'colour': l['colour']}


a, b = PALETTES['palettes']
out = {
    'layouts': [[{k: e[k] for k in ('text', 'colour', 'x', 'y')} for e in lay] for lay in CAP['layouts']],
    'lines': [line(l) for l in CAP['lines']],
    'colours': CAP['colours'],
    'palette': [css(c) for c in a],
    'paletteB': [css(c) for c in b],
    'portraits': [portrait(k) for k in range(3)],
    'glyphs': glyphs(),
    'icons': [{'icon': n, 'x': x, 'y': 176, 'pixels': icon(n)} for n, x in ((20, 240), (21, 272))],
}
json.dump(out, open(os.path.join(ROOT, 'remake/data/dossier.json'), 'w'))
print('lines', out['lines'])
print('palette A', out['palette'])
print('palette B', out['paletteB'])
