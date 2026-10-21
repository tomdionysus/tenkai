# The map screen (mode 1, F_649C / overlay F_AEC4) and the droid information screen (mode 2, F_6528 / overlay
# F_B148): exports everything the remake needs to draw them as the original does (notes/screens.md).
#
#   python tools/screens.py            # exports into build/screens/export, reference shots into build/screens
#
# Data straight from memory (icons $C1A4, marker images $B26C, faces $10834 / $11E24, hotspots $BD2E, room
# rectangles $DC9A, text layouts $26D70 / $26D8A, bar colours $10208), and two captured backgrounds with every
# moving part switched off (mode 1: the overlay F_AEC4 and the alien recolouring F_D5FE; mode 2: the overlay F_B148).
import sys, os, json, struct
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'build', 'ui'))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'amiga-tools', 'tools'))
from wreckers import resume
import drive
from pic import png

ROOT = os.path.join(HERE, '..')
OUT = os.path.join(ROOT, 'build', 'screens')
EXP = os.path.join(OUT, 'export')
STATE = os.path.join(ROOT, 'build', 'states', 'control.state')
os.makedirs(EXP, exist_ok=True)


def rgb(c):
    return (((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17)


def hexc(c):
    return '#%02x%02x%02x' % rgb(c)


def palettes(m):
    """Palette A (screen lines 0-134, $1A46) and B (lines 135-199, $1A86) as the interrupt loads them."""
    return ([m.word(0x1a46 + 2 * i) for i in range(16)], [m.word(0x1a86 + 2 * i) for i in range(16)])


def indices(m, base=0x70000):
    """The 320 by 200 screen as palette indices, from its four planes (8,000 bytes apart, 40 bytes a line)."""
    planes = [m.read(base + 8000 * p, 8000) for p in range(4)]
    out = []
    for y in range(200):
        row = []
        for x in range(320):
            o, bit = y * 40 + (x >> 3), 7 - (x & 7)
            row.append(sum(((planes[p][o] >> bit) & 1) << p for p in range(4)))
        out.append(row)
    return out


def crop(idx, x, y, w, h):
    return [row[x:x + w] for row in idx[y:y + h]]


class Img:
    """A small RGBA picture: paste index grids into it, save it as PNG."""
    def __init__(self, w, h, fill=(0, 0, 0, 0)):
        self.w, self.h = w, h
        self.px = bytearray(bytes(fill) * (w * h))

    def put(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[(y * self.w + x) * 4:(y * self.w + x) * 4 + 4] = bytes(c)

    def paste(self, idx, x0, y0, pals, sy=0, transparent=None):
        """Index grid at (x0, y0); sy = its top line on the screen (palette A above line 135, B below)."""
        for y, row in enumerate(idx):
            pal = pals[0] if sy + y < 135 else pals[1]
            for x, c in enumerate(row):
                if transparent is None or c != transparent:
                    self.put(x0 + x, y0 + y, rgb(pal[c]) + (255,))

    def save(self, path):
        png(path, self.w, self.h, self.px, rgba=True)


def planar16(data, rows, groups=1, stride=None):
    """Rows of word-interleaved planes (plane 0-3 words for each 16 pixels) to index rows."""
    stride = stride or groups * 8
    out = []
    for y in range(rows):
        row = []
        for g in range(groups):
            pw = [struct.unpack('>H', data[y * stride + g * 8 + p * 2:y * stride + g * 8 + p * 2 + 2])[0] for p in range(4)]
            row += [sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4)) for b in range(16)]
        out.append(row)
    return out


def buffer_xy(off):
    """A back buffer offset (160 bytes a line, 8 bytes per 16 pixels, the odd byte the right 8) to screen (x, y)."""
    b = off % 160
    return ((b >> 3) * 16 + (b & 1) * 8, off // 160)


# ---- the game's pictures, from memory ----

def icon(m, n):
    """Icon n of the table $C1A4: 16 by 16, 8 bytes a line (plane 0-3 words), drawn opaque by F_BCB6."""
    return planar16(m.read(m.long(0xc1a4 + 4 * n), 128), 16)


def marker(m, n):
    """Map marker n ($B26C + 32 n: 8 rows of one byte per plane): 0 the officer in his spacesuit, 1 the officer,
    2-9 droid models 1-8, 10 the plasmozombs (class 9 and up)."""
    d = m.read(0xb26c + 32 * n, 32)
    return [[sum(((d[y * 4 + p] >> (7 - b)) & 1) << p for p in range(4)) for b in range(8)] for y in range(8)]


def face(m, addr):
    """A 32 by 32 face drawn by F_B22A: 16 bytes a line (planes 0-3 words for two 16-pixel groups), colour 0
    transparent (the mask is the OR of the planes per 16-pixel group)."""
    return planar16(m.read(addr, 512), 32, groups=2)


# ---- capture helpers ----

def open_map(slot=1, frames=30, setup=None):
    """control.state, then F<slot>: the map screen (mode 1) with that slot selected."""
    m = resume(STATE)
    if setup:
        setup(m)
    drive.key(m, 'F%d' % slot, frames)
    return m


def hotspots(m):
    """The hotspot list $BD2C as the game holds it now: (number, parameter, group, x0, x1, y0, y1, action)."""
    n = m.word(0xbd2c) + 1
    out = []
    for i in range(79):
        a = 0xbd2e + 12 * i
        p, g = m.read(a, 2)
        x0, x1, y0, y1, act = (m.word(a + 2 + 2 * k) for k in range(5))
        out.append({'n': i, 'parameter': p, 'group': g, 'x0': x0, 'x1': x1, 'y0': y0, 'y1': y1,
                    'action': '$%X' % m.long(0xb8b8 + 4 * act)})
    return out


def text_layout(m, a):
    """A text layout list (F_12D72): count - 1, then (text number, colour, buffer offset) words."""
    n = m.word(a) + 1
    out = []
    for i in range(n):
        t, c, off = (m.word(a + 2 + 6 * i + 2 * k) for k in range(3))
        x, y = buffer_xy(off)
        out.append({'text': t, 'colour': c, 'offset': '$%X' % off, 'x': x, 'y': y})
    return out


def export_data(m):
    """Everything taken from memory: icons, markers, faces, hotspots, rooms, layouts, bar colours."""
    pals = palettes(m)
    # Icons: the whole table $C1A4 (35), one row of 16 by 16 cells, in palette A
    s = Img(35 * 16, 16)
    for i in range(35):
        s.paste(icon(m, i), i * 16, 0, pals)
    s.save(os.path.join(EXP, 'icons.png'))
    # Markers: 11 images of 8 by 8, colour 0 transparent
    s = Img(11 * 8, 8)
    for i in range(11):
        s.paste(marker(m, i), i * 8, 0, pals, transparent=0)
    s.save(os.path.join(EXP, 'markers.png'))
    # The selected marker: its silhouette (every non-zero pixel) in colour 11, 12, 13, 12 by ($3807C >> 1) & 3
    s = Img(11 * 8 * 3, 8)
    for k, c in enumerate((11, 12, 13)):
        for i in range(11):
            s.paste([[c if v else 0 for v in row] for row in marker(m, i)], (k * 11 + i) * 8, 0, pals, transparent=0)
    s.save(os.path.join(EXP, 'markers-selected.png'))
    # Faces: droid models 1-8 ($10834 + $200 (model - 1)), officers 0-2 ($11E24 + $200 officer)
    s = Img(11 * 32, 32)
    for i in range(8):
        s.paste(face(m, 0x10834 + 0x200 * i), i * 32, 0, pals, transparent=0)
    for i in range(3):
        s.paste(face(m, 0x11e24 + 0x200 * i), (8 + i) * 32, 0, pals, transparent=0)
    s.save(os.path.join(EXP, 'faces.png'))
    hs = hotspots(m)
    rooms = [{'zone': h['parameter'], 'x0': h['x0'], 'x1': h['x1'], 'y0': h['y0'], 'y1': h['y1']} for h in hs[45:79]]
    zones = []
    for z in range(34):
        b0, b1, b2, b3 = m.read(0xdc9a + z * 4, 4)
        zones.append({'zone': z, 'x': 32 + b0 * 8, 'y': 7 + b2, 'width': (b1 + 1) * 8, 'height': b3 + 1})
    bars = []
    for k in range(3):
        d7, d6, d5, d4 = (m.long(0x10208 + 16 * k + 4 * j) for j in range(4))
        top = sum(1 << p for p, v in enumerate(((d7 >> 16) & 1, d7 & 1, (d6 >> 16) & 1, d6 & 1)) if v)
        low = sum(1 << p for p, v in enumerate(((d5 >> 16) & 1, d5 & 1, (d4 >> 16) & 1, d4 & 1)) if v)
        bars.append({'top': top, 'lower': low})
    data = {
        'palette': {'A': [hexc(c) for c in pals[0]], 'B': [hexc(c) for c in pals[1]]},
        'icons': {
            'sheet': 'icons.png (16 by 16 cells, index = icon number of the table $C1A4)',
            'modes012': [{'icon': m.word(0xc130 + 4 * i), 'offset': '$%X' % m.word(0xc132 + 4 * i),
                          'x': buffer_xy(m.word(0xc132 + 4 * i))[0], 'y': buffer_xy(m.word(0xc132 + 4 * i))[1]} for i in range(4)],
            'looks': {'?': {'normal': 1, 'on': 3}, '>': {'normal': 2, 'picking': 4},
                      'M (officer in place of >)': {'normal': 22, 'picking': 23},
                      'V': {'normal': 24, 'on': 25}, 'Q': {'normal': 0}},
        },
        'markers': {'sheet': 'markers.png: 0 officer in spacesuit, 1 officer, 2-9 droid models 1-8, 10 plasmozomb',
                    'selected': 'markers-selected.png: the same in colour 11, 12, 13',
                    'selectedCycle': [11, 12, 13, 12], 'size': [8, 8], 'offset': [-4, -8]},
        'faces': {'sheet': 'faces.png: droid models 1-8, then officers 0-2', 'mode1': [32, 102], 'mode2': [32, 32]},
        'rooms': rooms,
        'zones': zones,
        'hotspots': [h for h in hs[:33] if h['n'] in (13, 30, 31, 32)],
        'texts': {'labels': text_layout(m, 0x26d8a), 'values': text_layout(m, 0x26d70)},
        'bars': {'colours': bars, 'x': 112, 'y': [104, 114, 124], 'height': 9, 'topRows': 3,
                 'shown': 'value / 2 pixels; the shown length ($1027C) moves towards it each tick by 4 while more than 8 away, by 1 when 1 away, else by 2'},
    }
    return data


# ---- redrawing the screens from the game's state, as the original does (to check the reading) ----

class Recorder:
    """Keeps, for the picture last copied to the screen (F_16B0), the state its overlay drew from: the tick, the
    entity table, the selection, and every text call (F_12F68 small font, F_13038 large font) with its arguments."""
    def __init__(self, m):
        self.cur, self.shown = None, None
        m.trap(0xa4b0, self.overlay)
        m.trap(0x12f68, lambda mm: self.text(mm, 'small', 0x13244))
        m.trap(0x13038, lambda mm: self.text(mm, 'large', mm.reg('a1')))
        # F_16B0 waits (F_0FC0) before it copies: the picture is on the screen at its rts ($181C, or $18CA)
        self.pending, self.busy = None, False
        m.trap(0x16b0, self.copy)
        m.trap(0x181c, self.commit)
        m.trap(0x18ca, self.commit)

    def overlay(self, mm):
        self.cur = {'tick': mm.word(0x3807c), 'mode': mm.read(0xb5e8, 1)[0], 'group': mm.read(0xb5ea, 1)[0],
                    'slot': mm.read(0xb5eb, 1)[0], 'room': mm.read(0xb5ec, 1)[0], 'view': mm.read(0xb5ed, 1)[0],
                    'entities': mm.read(0x8e16, 16 * 256), 'classes': mm.read(0x101a4, 16),
                    'suit': mm.read(0x5c9f6, 1)[0], 'officer': mm.word(0x1f738), 'counts': mm.read(0x5d05a, 34),
                    'texts': []}
        return False

    def text(self, mm, kind, a1):
        if self.cur is not None:
            sx = lambda r: mm.reg(r) & 0xffff
            self.cur['texts'].append({'kind': kind, 'count': sx('d0'), 'colour': sx('d1') & 15, 'offset': sx('d2'),
                                      'glyphs': mm.read(a1, 256), 'cursor': mm.read(0x13465, 1)[0] != 0})
        return False

    def copy(self, mm):
        self.busy = True
        if self.cur is not None:
            self.cur['bars'] = mm.read(0x1027c, 3)
        self.pending, self.cur = self.cur, None
        return False

    def commit(self, mm):
        if self.busy:
            self.busy = False
            if self.pending is not None:
                self.shown = self.pending
        return False

    def settle(self, m):
        """Run frame by frame until no copy to the screen is under way."""
        while self.busy:
            m.run_frames(1)


def draw_small(view, t, tick):
    """F_12F68 / F_12F84 / F_12FD6: glyphs 4 pixels apart, two to a byte, each a 4 by 6 cell drawn opaque: ink in
    colour 15, the rest of the cell colour 0. A $48 starts a new line 7 lines down; $FF ends (the cursor block,
    glyph 38, after it while bit 2 of the tick is set); the count running out ends too (the cursor always)."""
    font = t['font']
    a6 = a2 = t['offset']
    d7, flag, count, i = 7, 1, t['count'], 0

    def glyph(g):
        nonlocal a2, d7, flag
        old, flag = flag, flag ^ 1
        right = not old
        if old:
            a2 += d7
            d7 ^= 6
        x0, y0 = buffer_xy(a2)
        for r in range(6):
            bits = font[g * 6 + r]
            nib = (bits & 15) if right else (bits >> 4)
            for k in range(4):
                view[(x0 + (4 if right else 0) + k, y0 + r)] = 15 if (nib >> (3 - k)) & 1 else 0
    while True:
        c = t['glyphs'][i]
        i += 1
        if c == 0xff:
            if tick & 4 and t['cursor']:
                glyph(38)
            return
        if c == 0x48:
            a6 += 0x460
            a2, d7, flag = a6, 7, 1
            continue
        glyph(c)
        count -= 1
        if count == -1:
            if t['cursor']:
                glyph(38)
            return


def draw_large(view, t, tick):
    """F_13038 / F_130B0: 8 by 8 cells 8 pixels apart, only the ink drawn (in the colour given); $48 = a new line
    10 lines down; a byte of $80 or more ends (cursor block after it while bit 2 of the tick is set); the count
    running out ends (cursor always). The cursor only when $13465 is set (speech)."""
    font = t['font']
    a6 = a2 = t['offset']
    d7 = 7 if a2 & 1 else 1
    count, i = t['count'], 0

    def glyph(g):
        x0, y0 = buffer_xy(a2)
        for r in range(8):
            bits = font[g * 8 + r]
            for k in range(8):
                if (bits >> (7 - k)) & 1:
                    view[(x0 + k, y0 + r)] = t['colour']
    while True:
        c = t['glyphs'][i]
        i += 1
        if c >= 0x80:
            if tick & 4 and t['cursor']:
                glyph(38)
            return
        if c == 0x48:
            a6 += 0x640
            a2 = a6
            d7 = 7 if a2 & 1 else 1
            continue
        glyph(c)
        a2 += d7
        d7 ^= 6
        count -= 1
        if count == -1:
            if t['cursor']:
                glyph(38)
            return


def ws(b, o):
    return struct.unpack('>h', b[o:o + 2])[0]


def compose(m, bg, s):
    """The top 135 lines as the original draws them in mode 1 (View Droid off) or mode 2, from a background (the
    capture with the overlay switched off) and the recorded state s. Returns an index grid."""
    view = {}
    small, large = m.read(0x13468, 6 * 48), m.read(0x13564, 8 * 48)
    ents, tick = s['entities'], s['tick']
    if s['mode'] == 1:
        # F_D5FE: zones holding aliens; F_B758: the room under the pointer while picking (F_D634 on $DC9A)
        def recolour(z, d2):
            b0, b1, b2, b3 = m.read(0xdc9a + 4 * z, 4)
            for y in range(7 + b2, 7 + b2 + b3 + 1):
                for x in range(32 + b0 * 8, 32 + (b0 + b1 + 1) * 8):
                    c = view.get((x, y), bg[y][x])
                    if c & 8:
                        view[(x, y)] = 8 | (~d2 & 7)
        for z in range(34):
            n = s['counts'][z]
            if n:
                recolour(z, 1 if n <= 16 else 5 if n <= 32 else 6)
        if s['group'] == 2 and s['room'] != 0xff:
            recolour(s['room'], tick & 7)
        # F_AEC4: markers of entities 0-13
        for e in range(14):
            st = ents[16 * e + 1]
            if st in (7, 0xff):
                continue
            mx, my = max(0, ws(ents, 16 * e + 10)) >> 4, max(0, ws(ents, 16 * e + 12)) >> 4
            x, y = min(248, max(0, mx - 4)), min(120, max(0, my - 8))
            if e == 0 and s['suit']:
                img = marker(m, 0)
            else:
                c = struct.unpack('b', s['classes'][e:e + 1])[0]
                img = marker(m, 1 + min(c, 9))
            if e == s['slot']:
                k = (tick >> 1) & 3
                col = 11 if k == 0 else 13 if k == 2 else 12
                img = [[col if v else 0 for v in row] for row in img]
            for r in range(8):
                for b in range(8):
                    if img[r][b]:
                        view[(32 + x + b, 7 + y + r)] = img[r][b]
        # F_B0B0: aliens in state 1 as 2 by 2 dots in colour 10 (planes 1 and 3 set, 0 and 2 cleared)
        for e in range(15, 256):
            if ents[16 * e + 1] != 1:
                continue
            x, y = min(248, max(0, ws(ents, 16 * e + 10)) >> 4), min(120, max(0, ws(ents, 16 * e + 12)) >> 4)
            x0 = x - 1 if x & 15 == 15 else x
            for dy in range(2):
                for dx in range(2):
                    view[(32 + x0 + dx, 7 + y + dy)] = 10
        face_at = (32, 102)
    else:
        face_at = (32, 32)
    # Face (F_B1F6): officer $11E24 + $200 officer, droid $10834 + $200 (model - 1); none for a negative model
    c = struct.unpack('b', s['classes'][s['slot']:s['slot'] + 1])[0]
    if not (s['mode'] == 2 and ents[16 * s['slot'] + 1] == 0xff) and c >= 0:
        img = face(m, 0x11e24 + 0x200 * s['officer'] if c == 0 else 0x10834 + 0x200 * (c - 1))
        for r in range(32):
            for b in range(32):
                if img[r][b]:
                    view[(face_at[0] + b, face_at[1] + r)] = img[r][b]
    # Texts, in the order drawn
    for t in s['texts']:
        t = dict(t, font=small if t['kind'] == 'small' else large)
        (draw_small if t['kind'] == 'small' else draw_large)(view, t, tick)
    # Bars (F_FF8A, F_10000): 9 lines (rows 0-8; line 9 is left alone), the shown value ($1027C) in pixels from
    # x 112, the top 3 lines one colour, the other 6 another
    if s['mode'] == 2 and ents[16 * s['slot'] + 1] != 0xff:
        for k, y0 in enumerate((104, 114, 124)):
            top, low = [(m.long(0x10208 + 16 * k + 8 * h), m.long(0x10208 + 16 * k + 8 * h + 4)) for h in (0, 1)]
            cols = [sum(1 << p for p, v in enumerate(((a >> 16) & 1, a & 1, (b >> 16) & 1, b & 1)) if v) for a, b in (top, low)]
            for x in range(112, 112 + s['bars'][k]):
                for r in range(9):
                    view[(x, y0 + r)] = cols[0] if r < 3 else cols[1]
    # Icons (F_BCB6, list $C130 for modes 0-2): opaque 16 by 16
    for i in range(4):
        n, off = m.word(0xc130 + 4 * i), m.word(0xc132 + 4 * i)
        x0, y0 = buffer_xy(off)
        for r, row in enumerate(icon(m, n)):
            for b, v in enumerate(row):
                view[(x0 + b, y0 + r)] = v
    out = [row[:] for row in bg[:135]]
    for (x, y), v in view.items():
        if 0 <= x < 320 and 0 <= y < 135:
            out[y][x] = v
    return out


def compare(a, b, x0=0, y0=0, x1=320, y1=135):
    d = [(x, y) for y in range(y0, y1) for x in range(x0, x1) if a[y][x] != b[y][x]]
    return len(d), (d[:12] if d else None)


# ---- captures ----

def capture_backgrounds():
    """Mode 1 with the overlay (F_AEC4) and the alien recolouring (F_D5FE) off: the frame and the plan, nothing
    else. Mode 2 with its overlay (F_B148) off: the frame and the cleared view. Index grids of the whole screen."""
    def off1(m):
        m.replace(0xaec4, lambda mm: None)
        m.replace(0xd5fe, lambda mm: None)
    m = open_map(1, 40, off1)
    assert drive.mode(m) == 1
    bg1, pals = indices(m), palettes(m)
    m = open_map(1, 30, lambda mm: mm.replace(0xb148, lambda m2: None))
    drive.click(m, 232, 16, 20)
    assert drive.mode(m) == 2
    bg2 = indices(m)
    return bg1, bg2, pals


def reference(slot, steps, name, bg, pals, check=True):
    """A screen as the game draws it, saved as build/screens/<name>.png, and checked against compose()."""
    m = resume(STATE)
    rec = Recorder(m)
    drive.key(m, 'F%d' % slot, 30)
    for step in steps:
        step(m)
    rec.settle(m)
    idx = indices(m)
    im = Img(320, 200)
    im.paste(idx, 0, 0, pals)
    im.save(os.path.join(OUT, name + '.png'))
    s = rec.shown
    result = None
    if check:
        result = compare(idx, compose(m, bg, s))[0]
    print('%-22s mode %d group %d slot %d view %d tick %d: %s' % (name, s['mode'], s['group'], s['slot'], s['view'],
          s['tick'], 'not checked' if result is None else '%d pixels differ from the redraw' % result))
    return result


if __name__ == '__main__':
    m = resume(STATE)
    data = export_data(m)
    bg1, bg2, pals = capture_backgrounds()
    # The top 135 lines (palette A): the frame with the score box hidden, and the plan (mode 1) or black (mode 2)
    for name, bg in (('map-screen-top', bg1), ('info-screen-top', bg2)):
        im = Img(320, 135)
        im.paste(bg[:135], 0, 0, pals)
        im.save(os.path.join(EXP, name + '.png'))
    # The corner F_6342 redraws (96 by 48 at (0, 0)) without the score box, the view's part left transparent
    im = Img(96, 48)
    for y in range(48):
        for x in range(96):
            if not (32 <= x < 288 and 7 <= y < 135):
                im.put(x, y, rgb(pals[0][bg1[y][x]]) + (255,))
    im.save(os.path.join(EXP, 'corner-no-scorebox.png'))
    data['backgrounds'] = {
        'map-screen-top.png': 'mode 1, lines 0-134: frame without the score box, the plan in the view (32, 7)',
        'info-screen-top.png': 'mode 2, lines 0-134: frame without the score box, the view cleared to colour 0',
        'corner-no-scorebox.png': 'the 96 by 48 top left corner (F_6342 from $6DAA) outside the view, in modes 1-8 and 12',
    }
    json.dump(data, open(os.path.join(EXP, 'screens.json'), 'w'), indent=1)
    # Reference shots, each redrawn from the game state by compose() and compared
    click = lambda x, y, f=20: (lambda mm: drive.click(mm, x, y, f))
    hover = lambda zone: (lambda mm: drive.point(mm, (data['rooms'][zone]['x0'] + data['rooms'][zone]['x1']) // 2,
                                                 (data['rooms'][zone]['y0'] + data['rooms'][zone]['y1']) // 2, 4))
    reference(1, [], 'mode1-droid1', bg1, pals)
    reference(1, [click(256, 16, 10), hover(8)], 'mode1-orders-room8', bg1, pals)
    reference(1, [click(256, 16, 10), hover(6)], 'mode1-orders-room6', bg1, pals)
    reference(5, [], 'mode1-vacant-is-officer', bg1, pals)
    reference(1, [click(232, 16)], 'mode2-droid1', bg2, pals)
    reference(5, [click(232, 16)], 'mode2-officer', bg2, pals)
    reference(1, [click(232, 16), lambda mm: drive.key(mm, 'F5', 20)], 'mode2-vacant-noise', bg2, pals, check=False)
    reference(1, [lambda mm: drive.key(mm, 'V', 40)], 'mode1-view-droid', bg1, pals, check=False)
    print('exported', sorted(os.listdir(EXP)))
