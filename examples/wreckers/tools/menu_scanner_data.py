# The game control menu (mode 6) and the battlepod long range scanner (mode 3): the data the remake draws them
# from, straight from the program (build/game.bin, the values the emulator shows at run time):
#
#   python3 -I tools/menu_scanner_data.py     # writes remake/data/menu.json and remake/data/scanner.json
#
# The pictures they use are already in remake/data: the icons $C1A4 (screens-icons.png, tools/screens.py), the desk
# and the monitor (terminals.png, tools/terminals_assets.py), the fonts (font-large.png, font-small.png) and the HUD
# corner without the score box (screens-corner.png). notes/menu.md describes both screens.
import json, os, struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
B = open(os.path.join(ROOT, 'build', 'game.bin'), 'rb').read()
BASE = 0x7dc


def b(a): return B[a - BASE]
def sb(a): return struct.unpack('b', B[a - BASE:a - BASE + 1])[0]
def uw(a): return struct.unpack('>H', B[a - BASE:a - BASE + 2])[0]


def xy(off):
    """A back buffer offset (160 bytes a line, 8 bytes per 16 pixels, the odd byte the right 8) to screen (x, y)."""
    v = off % 160
    return (v >> 3) * 16 + (v & 1) * 8, off // 160


def lines(a):
    """A line list (F_1DB9C, F_DFD8): count - 1, then (n, x, y, colour byte, direction byte) in view coordinates.
    Horizontal (direction >= 0, x_line F_DF78): n + 1 whole 16-pixel groups from x & $1F0, all four planes written.
    Vertical (direction < 0, y_line F_DEF4): n + 1 pixels down at x, the other pixels left alone."""
    out = []
    for i in range(uw(a) + 1):
        r = a + 2 + 8 * i
        n, x, y, c, d = uw(r), uw(r + 2), uw(r + 4), b(r + 6), b(r + 7)
        if d >= 0x80:
            out.append({'vertical': True, 'x': 32 + x, 'y': 7 + y, 'length': n + 1, 'colour': c & 15, 'at': '$%X' % r})
        else:
            out.append({'vertical': False, 'x': 32 + (x & 0x1f0), 'y': 7 + y, 'length': 16 * (n + 1), 'colour': c & 15, 'at': '$%X' % r})
    return out


def hotspot(n):
    a = 0xbd2e + 12 * n
    return {'n': n, 'parameter': b(a), 'group': b(a + 1), 'x0': uw(a + 2), 'x1': uw(a + 4), 'y0': uw(a + 6), 'y1': uw(a + 8)}


palette = ['#%02x%02x%02x' % tuple(((c >> s) & 15) * 17 for s in (8, 4, 0)) for c in
           [0x000, 0x000, 0xccc, 0x600, 0x00a, 0xaaa, 0x888, 0x666, 0x00e, 0x080, 0x0a0, 0x820, 0xc42, 0xc80, 0xee0, 0xeee]]

# ---- the menu

# The text list $26E12 (F_12C62 -> F_12D72): count - 1 (5, or 6 with CONFIRM), then (text, colour, offset); entry
# 0 the title, 1-4 the row labels, 5 the message panel, 6 CONFIRM over HISCORE's place
texts = []
for i in range(7):
    r = 0x26e14 + 6 * i
    x, y = xy(uw(r + 4))
    texts.append({'text': uw(r), 'colour': uw(r + 2), 'offset': '$%X' % uw(r + 4), 'x': x, 'y': y})

# The icon list $C172 (mode 6, table $C0E2): quit, '?', NEW, RS, RL, S, L, F, HS, HL, then the end ($FFFF) or,
# while a confirmation waits, N and Y
icons = []
for i in range(12):
    a = 0xc172 + 4 * i
    x, y = xy(uw(a + 2))
    icons.append({'icon': uw(a), 'offset': '$%X' % uw(a + 2), 'x': x, 'y': y})
names = ['quit', '?', 'NEW', 'RS', 'RL', 'S', 'L', 'F', 'HS', 'HL', 'N', 'Y']
for n, e in zip(names, icons):
    e['name'] = n
# F_1FA22 (every opening and reset) sets the looks: '?' 1, NEW-L $B-$F, F $20, HS $21, HL $22 (game.bin has $1F,
# the pressed F, for F); $C19A is $FFFF (the end) until a confirmation puts N ($10) there
for e, i in zip(icons[1:], [1, 0xb, 0xc, 0xd, 0xe, 0xf, 0x20, 0x21, 0x22, 0x10, 0x11]):
    e['icon'] = i

menu = {
    'palette': palette,
    'view': {'x': 32, 'y': 7, 'width': 256, 'height': 128},
    # F_1F804: the frame ($1FD02 through F_1DB9C), after the back buffer's planes 2 and 3 at +$2A60 are set for
    # the 4 pixels from (256, 67)
    'lines': lines(0x1fd02),
    'mark': {'x': 256, 'y': 67, 'width': 4, 'planes': 12},
    'texts': texts,
    'icons': icons,
    # F_1F8BA: the routine table $1FA9E by parameter, and the hotspots (19-27 the buttons, 28 N, 29 Y, 13 quit)
    'routines': ['F_1FAC2 new', 'F_254A4 ram save', 'F_254BE ram load', 'F_25308 disk save', 'F_25272 disk load',
                 'F_246EC format', 'F_25212 save hiscore', 'F_251B6 load hiscore', 'F_1FAD2 directory'],
    'hotspots': [hotspot(n) for n in [13] + list(range(19, 30))],
    'labelColour': 13, 'highlight': 14, 'panelText': 0x37, 'errorBase': 0x7c,
    'pressed': 0x1a, 'directoryPressed': 3,
    'desk': {'x': 96, 'y': 103}, 'monitor': {'x': 128, 'y': 116}
}

# ---- the scanner

entries = lines(0xe0c2)
labels = []
a = 0x12eee
for side in range(2):
    for k in range(5):
        g, off = uw(a), uw(a + 2)
        x, y = xy(off)
        labels.append({'digit': g & 0xff, 'offset': '$%X' % off, 'x': x, 'y': y, 'right': side == 1})
        a += 4
scanner = {
    'palette': palette,
    # F_DFD8: the view cleared (F_6528), then 64 lines from back buffer +$1890 of 8 groups in colour 4
    'grid': {'x': 96, 'y': 39, 'width': 128, 'height': 64, 'colour': 4},
    # the line list $E0C2: 10 grid lines (colour 7), then the two cross lines (colour 12): entry 10 horizontal at
    # y $E118, entry 11 vertical at x $E11E
    'lines': entries,
    'cross': {'y': uw(0xe118), 'x': uw(0xe11e), 'yAt': '$E118', 'xAt': '$E11E'},
    # rad_plas F_DD22: the spores' trail colours, oldest (4 steps back) first, and the direction table $D776
    'trail': [6, 6, 5, 2, 15],
    'directions': [[sb(0xd776 + 2 * i), sb(0xd777 + 2 * i)] for i in range(8)],
    'beep': {'id': 0x1e, 'channel': 0},
    # radtxt F_12E2E: the range labels, small font (glyphs 36 36 36 d 0 0 0 left, 36 d 0 0 0 right), then planes
    # 0 and 1 cleared in x 64-95 and 224-255, lines 37-106 (the labels turn colour 12)
    'labels': labels,
    'labelClear': {'y': 37, 'height': 70, 'columns': [[64, 32], [224, 32]]},
    # the pod's name: word $12EEA[pod] (2, 11, 23, 32: "BATTLEPOD 0".."3"), large font colour 14 at $4639
    'podWords': [b(0x12eea + i) for i in range(4)],
    'name': {'offset': '$4639', 'x': xy(0x4639)[0], 'y': xy(0x4639)[1], 'colour': 14},
    # the icon list $C13C: the quit icon only
    'icon': {'icon': uw(0xc13c), 'offset': '$%X' % uw(0xc13e), 'x': xy(uw(0xc13e))[0], 'y': xy(uw(0xc13e))[1]},
    'hotspots': [hotspot(10), hotspot(13)]
}

for name, data in (('menu', menu), ('scanner', scanner)):
    path = os.path.join(ROOT, 'remake', 'data', name + '.json')
    json.dump(data, open(path, 'w'), indent=1)
    print('wrote', path)
print(json.dumps(menu['lines']))
print(json.dumps(texts))
print(json.dumps(icons))
print(json.dumps(scanner['lines']))
print(json.dumps(labels), scanner['podWords'], scanner['icon'], scanner['directions'], scanner['cross'])
