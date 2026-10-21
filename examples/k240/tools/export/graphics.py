"""Exports the pictures K240 draws during play, from the program's own data, by name.

Reads build/image/slow.bin and chip.bin (playk240 relocated by tools/image.py), the alien files on disk 2
(aliens/aNdata1-4) and the unpacked wireplan and shop files (build/mgl/3, from tools/mgl.py). Writes:

    remake/data/pictures/*.png   8-bit indexed PNG sheets: each pixel's value is the game's colour number
                                 (0-31); 255 is "no pixel" (transparent in tRNS). The PLTE holds the sheet's
                                 palette for viewing only; the colour numbers are the data.
    remake/data/pictures.json    every picture by name: sheet, x, y, w, h, anchor, palette, and the groups
                                 (buildings by type, the surface grid, the sector objects by type...)
    remake/data/palettes.json    the palettes by name (colour cycling and the copper's changes baked as named
                                 palettes and a cycle list)
    remake/data/fonts.json       the two text fonts (+ fonts/*.png): each glyph's place and width, the line height

How the game draws all this is in notes/graphics.md; the program's addresses stay in the notes and in this file.

    ../amiga-tools/.venv/bin/python -I tools/export/graphics.py
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pngio  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '../..'))
OUT = os.path.join(ROOT, 'remake/data')
NONE = 255                      # "no pixel" in the sheets

SLOW_BASE = 0xC089A8            # build/image/slow.bin: code and data hunks
CHIP_BASE = 0x14C20             # build/image/chip.bin: the chip hunk

# The races by alien file number (aliens/aNdata*), keyed as remake/data/scenarios.json keys them.
RACES = {1: 'kllKpQua', 2: 'lakMajTraal', 3: 'axZilanth', 4: 'tylaranEmpire', 5: 'rigellianConfederation',
         6: 'swixarans'}


def camel(text):
    """A game text as a camelCase name: 'ANTI-MISSILE POD' -> 'antiMissilePod'."""
    words = ''.join(c if c.isalnum() else ' ' for c in text.replace("'", '')).lower().split()
    return words[0] + ''.join(w.capitalize() for w in words[1:]) if words else ''


class Image:
    """The program's memory: the chip hunk, the code and data hunks, and files loaded into it."""

    def __init__(self):
        self.slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()
        self.chip = bytearray(open(os.path.join(ROOT, 'build/image/chip.bin'), 'rb').read())

    def s(self, addr, n):
        o = addr - SLOW_BASE
        return self.slow[o:o + n]

    def sw(self, addr):
        return struct.unpack('>H', self.s(addr, 2))[0]

    def sl(self, addr):
        return struct.unpack('>I', self.s(addr, 4))[0]

    def c(self, addr, n):
        o = addr - CHIP_BASE
        return bytes(self.chip[o:o + n])

    def colours(self, addr, n):
        return [self.sw(addr + 2 * i) for i in range(n)]


def texts():
    d = open(os.path.join(ROOT, 'build/mgl/2/english.mgl'), 'rb').read()
    n = struct.unpack('>H', d[:2])[0] // 2
    offs = struct.unpack('>%dH' % n, d[:2 * n])
    out = {}
    for i, o in enumerate(offs):
        out[i + 1] = d[o:d.index(b'\0', o)].replace(b'\xff', b'\n').decode('latin1')
    return out


def planar(data, planes, w, h, row_bytes, plane_stride, mask=None, mask_row_bytes=None, mask_off=0, offs=0,
           flip=False):
    """Colour numbers of a w x h picture of separate bit planes (plane p at offs + p * plane_stride, rows of
    row_bytes), with an optional mask plane (at mask_off): pixels the mask leaves out are NONE. flip: the rows are
    stored bottom row first (the game blits them upwards)."""
    mrb = mask_row_bytes or row_bytes
    px = bytearray(w * h)
    for y in range(h):
        sy = h - 1 - y if flip else y
        for x in range(w):
            byte, bit = x >> 3, 7 - (x & 7)
            if mask is not None and not (mask[mask_off + sy * mrb + byte] >> bit) & 1:
                px[y * w + x] = NONE
                continue
            v = 0
            for p in range(planes):
                if (data[offs + p * plane_stride + sy * row_bytes + byte] >> bit) & 1:
                    v |= 1 << p
            px[y * w + x] = v
    return bytes(px)


class Bob:
    """One of the game's masked pictures: 4 planes of w words by h rows one after another, and a mask plane."""

    def __init__(self, mem, gfx, mask, h, words=None, flip=False, planes=4, plane_base=0):
        if words is None:
            words = max(1, (mask - gfx) // (8 * h)) if h else 1
        self.w, self.h = 16 * words, h
        rb = 2 * words
        self.pixels = planar(mem, planes, self.w, h, rb, rb * h, mask=mem, mask_off=mask, offs=gfx, flip=flip)
        if plane_base:
            self.pixels = bytes(v if v == NONE else v + plane_base for v in self.pixels)


class Sheet:
    """Pictures packed in rows into one indexed PNG."""

    def __init__(self, name, width=320, palette='game'):
        self.name, self.width, self.palette = name, width, palette
        self.items = []         # (name, w, h, pixels, anchor, extra)

    def add(self, name, w, h, pixels, anchor=(0, 0), **extra):
        self.items.append((name, w, h, pixels, anchor, extra))

    def write(self, pictures, palettes):
        x = y = row_h = 0
        placed = []
        for name, w, h, px, anchor, extra in self.items:
            if x and x + w > self.width:
                x, y, row_h = 0, y + row_h + 1, 0
            placed.append((name, x, y, w, h, px, anchor, extra))
            x += w + 1
            row_h = max(row_h, h)
        height = y + row_h
        img = bytearray([NONE]) * (self.width * height)
        for name, px0, py0, w, h, px, anchor, extra in placed:
            for r in range(h):
                img[(py0 + r) * self.width + px0:(py0 + r) * self.width + px0 + w] = px[r * w:(r + 1) * w]
            entry = {'sheet': self.name, 'x': px0, 'y': py0, 'w': w, 'h': h, 'anchor': list(anchor),
                     'palette': extra.pop('palette', self.palette)}
            entry.update(extra)
            pictures[name] = entry
        rgb = [pngio.amiga_rgb(c) for c in palettes[self.palette]['colours']]
        pngio.write_indexed(os.path.join(OUT, 'pictures', self.name + '.png'), self.width, height, img, rgb,
                            transparent=NONE)


class Exporter:
    def __init__(self):
        self.mem = Image()
        self.text = texts()
        self.pictures = {}
        self.groups = {}
        self.palettes = {}
        self.sheets = []

    # ---- palettes ---------------------------------------------------------------------------------------------

    def export_palettes(self):
        m = self.mem
        game = m.colours(0xC2394A, 32)
        dark = m.colours(0xC239CA, 16)
        black = [0] * 32
        sector = list(game)
        sector[14], sector[15] = game[2], game[1]
        sector[30], sector[31] = game[2], game[1]
        P = self.palettes
        P['game'] = {'colours': game, 'use': 'the asteroid view and everything drawn in 4 planes: colours 0-15 '
                     'the screen, 16-31 the pointer (a 15-colour sprite pair); 14 and 15 swap every 14 frames '
                     '(see cycles) while the view runs'}
        P['gameCycled'] = {'colours': game[:14] + [game[15], game[14]] + game[16:],
                           'use': 'game with 14 and 15 swapped: the other half of the 14-frame blink'}
        P['sector'] = {'colours': sector, 'use': 'the sector (space) map: game with 14 = colour 2 and 15 = '
                       'colour 1 (the game copies them in when the map opens and puts them back after)'}
        P['window'] = {'colours': dark + game[:16],
                       'use': 'a window open (5 planes, 32 colours): 0-15 the dimmed view behind it, 16-31 the '
                       'window, its text and its pictures (the game sets the 5th plane wherever it draws in a '
                       'window). The pointer keeps its own colours (sprites: game 16-31)'}
        P['windowSprites'] = {'colours': game[16:32] * 2, 'use': 'the pointer\'s colours while a window is open'}
        P['black'] = {'colours': black, 'use': 'all black: the screen between pictures (fades start here)'}
        d = open(os.path.join(ROOT, 'build/mgl/3/scitek.mgl'), 'rb').read()
        i = d.find(b'CMAP')
        cmap = d[i + 8:i + 8 + struct.unpack('>I', d[i + 4:i + 8])[0]]
        P['scitek'] = {'colours': [((cmap[j] >> 4) << 8) | ((cmap[j + 1] >> 4) << 4) | (cmap[j + 2] >> 4)
                                   for j in range(0, 96, 3)],
                       'use': 'the Sci-Tek screen: the colours of its picture (scitek.mgl), which the research '
                              'pictures (colours 0-3) are drawn over'}
        P['cycles'] = {'blink': {'palettes': ['game', 'gameCycled'], 'frames': 14,
                                 'when': 'the asteroid view (not while a fade or the map runs)'}}
        # The 16-colour viewing palettes of the sheets
        return P

    # ---- the asteroid surface ---------------------------------------------------------------------------------

    def strip_table(self, table, count, mem, base_delta=0):
        """Entries of the game's 10-byte strip tables (picture, mask, height) as Bobs."""
        out = []
        for i in range(count):
            raw = mem[table + 10 * i:table + 10 * i + 10]
            g, mk, h = struct.unpack('>IIH', raw)
            out.append((g + base_delta, mk + base_delta, h))
        return out

    def export_surface(self):
        m = self.mem
        chip = m.chip
        sheet = Sheet('surface', 320)
        # The player's table: 44 entries relative to one base, 35 to another (relocated by the game at start)
        entries = []
        for i in range(79):
            g, mk, h = struct.unpack('>IIH', m.c(0x165D6 + 10 * i, 10))
            base = 0x1AB54 if i < 44 else 0x1E1F0
            entries.append((g + base - CHIP_BASE, mk + base - CHIP_BASE, h))
        names = {}
        buildings = {}
        for t in range(1, 41):
            rec = m.s(0xC24D9C + 10 * (t - 1), 10)
            name_text, desc_text = struct.unpack('>HH', rec[:4])
            buildings[t] = {'name': self.text[name_text], 'picture': 'surface.' + camel(self.text[name_text]),
                            'text': name_text, 'description': desc_text}
            names[t] = 'surface.' + camel(self.text[name_text])
        for k in range(41, 45):
            names[k] = 'surface.scaffold%d' % (k - 40)
        for k in (45, 46, 47):
            names[k] = 'surface.ground%d' % (k - 44)
        for k in range(48, 61):
            names[k] = 'surface.rock%d' % (k - 47)
        for k in range(61, 67):
            names[k] = 'surface.flat%d' % (k - 60)
        for k in range(67, 80):
            names[k] = 'underside.rock%d' % (k - 66)
        for k in range(1, 80):
            g, mk, h = entries[k - 1]
            top_down = k >= 67
            b = Bob(chip, g, mk, h, flip=not top_down)
            anchor = (0, 0) if top_down else (0, h - 1)
            sheet.add(names[k], b.w, b.h, b.pixels, anchor, tile=k)
        # The map-mode diamonds (16 x 7, one mask shared)
        diamonds = [('plain', 0x1591E), ('ore', 0x15956), ('building', 0x159C6), ('buildingFlagged', 0x1598E),
                    ('buildingMarked', 0x15A6E), ('richOre', 0x159FE), ('special', 0x15A36)]
        for n, a in diamonds:
            px = planar(chip, 4, 16, 7, 2, 14, mask=chip, mask_off=0x15910 - CHIP_BASE, offs=a - CHIP_BASE,
                        flip=True)
            sheet.add('surfaceMap.' + n, 16, 7, px, (0, 6))
        self.sheets.append(sheet)
        # The rocks under each cell: 15 piles of up to 4 underside pieces
        piles = []
        for i in range(15):
            piles.append([names[t] for t in m.s(0xC25242 + 4 * i, 4) if t])
        self.groups['surface'] = {
            'grid': {'columns': 17, 'rows': 33,
                     'slot': 'cell slot (c, r) on screen: x = 16 c + 8 (r odd), y = 50 + 4 r',
                     'tileBottom': 'a surface picture\'s anchor (bottom-left pixel) goes to (x, y + 2)',
                     'drawOrder': 'rows top to bottom, columns left to right; in each cell: the surface '
                                  'picture, then the objects standing on it'},
            'buildings': buildings,
            'tiles': {str(k): names[k] for k in range(1, 80)},
            'scaffold': {'pictures': [names[k] for k in range(41, 45)],
                         'stage': 'cell word bits 4-5 (0-3) while the building is under construction'},
            'undersides': {'piles': {str(i + 1): p for i, p in enumerate(piles)},
                           'place': 'pile n (cell word bits 0-3) is drawn into the background under the cell: '
                                    'the first piece\'s top-left at (x, y - 4), each next piece 7 lines lower'},
            'mapDiamonds': ['surfaceMap.' + n for n, a in diamonds],
        }

    # ---- the aliens -------------------------------------------------------------------------------------------

    def export_aliens(self):
        m = self.mem
        offsets = 0x30904
        self.groups['aliens'] = {}
        for race in range(1, 7):
            key = RACES[race]
            d = os.path.join(ROOT, 'build/disks/2/aliens')
            data1 = open(os.path.join(d, 'a%ddata1' % race), 'rb').read()
            data2 = open(os.path.join(d, 'a%ddata2' % race), 'rb').read()
            data3 = open(os.path.join(d, 'a%ddata3' % race), 'rb').read()
            data4 = open(os.path.join(d, 'a%ddata4.bin' % race), 'rb').read()
            sheet = Sheet('alien-' + key, 320)
            # data3: their buildings' strips, the same form as the player's (loaded where the game keeps them)
            blds = {}
            for t in range(1, 41):
                g, mk, h = struct.unpack('>IIH', data3[10 * (t - 1):10 * t])
                g += 400
                mk += 400
                name_text = struct.unpack('>H', data4[34 + 10 * (t - 1):36 + 10 * (t - 1)])[0]
                tname = self.text.get(name_text) if 0 < name_text < 600 else None
                if h == 0 or g >= len(data3):
                    continue
                pname = 'alien.%s.%s' % (key, camel(tname) if tname else 'building%d' % t)
                if pname in self.pictures or any(pname == it[0] for it in sheet.items):
                    pname += str(t)
                b = Bob(data3, g, mk, h, flip=True)
                sheet.add(pname, b.w, b.h, b.pixels, (0, h - 1), tile=79 + t)
                blds[79 + t] = {'name': tname, 'picture': pname, 'text': name_text or None}
            # data1 + data2: their pictures for the space table (entries 188-248 and 270)
            group_off = struct.unpack('>6I', m.c(offsets + 24 * (race - 1), 24))
            bases = [group_off[0]]
            for k in range(1, 5):
                bases.append(bases[-1] + group_off[k])
            counts = [32, 16, 2, 11]
            idx = 0
            space = []
            for gi, cnt in enumerate(counts):
                for j in range(cnt):
                    g, mk, h = struct.unpack('>IIH', data1[10 * idx:10 * idx + 10])
                    b = Bob(data2, g + bases[gi], mk + bases[gi], h)
                    entry = 188 + idx
                    pname = 'alien.%s.space%d' % (key, entry)
                    sheet.add(pname, b.w, b.h, b.pixels, (b.w // 2, b.h - 8), entry=entry)
                    space.append(pname)
                    idx += 1
            g = bases[4]
            b = Bob(data2, g, g + 0xC90, 67, words=6)
            sheet.add('alien.%s.mothership' % key, b.w, b.h, b.pixels, (b.w // 2, b.h // 2), entry=270)
            self.sheets.append(sheet)
            self.groups['aliens'][key] = {'file': race, 'buildings': {str(k): v for k, v in blds.items()},
                                          'space': space, 'mothership': 'alien.%s.mothership' % key}

    # ---- the space objects (sector map and things on the surface) ---------------------------------------------

    SPACE_GROUPS = [  # (first entry, count, base address of the group in chip memory)
        (0, 32, 0x207AC), (32, 28, 0x215BC), (60, 11, 0x23E0C), (71, 45, 0x248B6), (116, 27, 0x25D88),
        (143, 6, 0x29DE8), (149, 8, 0x2ABB2), (157, 8, 0x2B472), (165, 2, 0x2C3AE), (167, 1, 0x1F136),
        (168, 16, 0x2D286), (184, 4, 0x2052C), (249, 20, 0x2EE06), (269, 1, 0x2FB08), (271, 8, 0x3033C),
        (279, 3, 0x3060C)]

    # What each object type is (by its pictures); the game keeps no names for them.
    SPACE_LABELS = {
        1: 'shipA', 2: 'shipB', 3: 'shipC', 4: 'shipD', 33: 'missile', 34: 'missileSmall', 36: 'mine',
        37: 'fireMarker', 38: 'flare', 39: 'explosionSmall', 40: 'explosion', 41: 'sparkle', 42: 'ionTrail',
        43: 'beacon', 44: 'beaconShip', 45: 'blastSmall', 46: 'blast', 47: 'lightning', 48: 'shipSmall',
        49: 'transporter', 50: 'shipLarge', 51: 'shipLargeB', 52: 'tower', 53: 'warship', 54: 'cruiser',
        55: 'imperialTransporter', 56: 'satelliteStation', 57: 'pyramid', 58: 'shipPart',
        59: 'spinner', 60: 'alienShipA', 61: 'alienShipB', 62: 'alienShipC', 63: 'alienShipD',
        64: 'alienShipE', 65: 'alienShipF', 66: 'alienBaseA', 67: 'alienBaseB', 68: 'alienSmall',
        69: 'cube', 70: 'comet', 71: 'debris', 72: 'flame', 73: 'growth', 74: 'tetracorpShip',
        75: 'mothership', 76: 'probe', 77: 'marker', 78: 'rotateButton'}

    def export_space(self):
        m = self.mem
        chip = m.chip
        table = 0xC262AA
        entries = {}
        for first, count, base in self.SPACE_GROUPS:
            for i in range(first, first + count):
                g, mk, h = struct.unpack('>IIH', m.s(table + 10 * i, 10))
                entries[i] = (g + base - CHIP_BASE, mk + base - CHIP_BASE, h)
        # Object types: first picture and width (in words) per type
        first = [m.sw(0xC26DBE + 2 * t) for t in range(80)]
        width = [m.sw(0xC26E5E + 2 * t) for t in range(80)]
        names = {}
        types = {}
        for t in range(1, 79):
            lo, hi = first[t], first[t + 1]
            if t == 2:
                lo, hi = 0, 8
            if t == 1:
                lo, hi = 8, 16
            if 5 <= t <= 32:
                label = 'asteroid%d' % (t - 4)
            else:
                label = self.SPACE_LABELS.get(t, 'type%d' % t)
            frames = []
            for k, e in enumerate(range(lo, hi)):
                n = 'space.%s' % label if hi - lo == 1 else 'space.%s%d' % (label, k + 1)
                if e in entries and e not in names:
                    names[e] = n
                if 188 <= e <= 248 or e == 270:
                    frames.append('alien.{race}.space%d' % e if e != 270 else 'alien.{race}.mothership')
                else:
                    frames.append(names.get(e, 'space.entry%d' % e))
            if hi > lo:
                types[str(t)] = {'label': label, 'frames': frames, 'widthWords': width[t]}
        for e in entries:
            names.setdefault(e, 'space.entry%d' % e)
        sheet = Sheet('space', 320)
        for e in sorted(entries):
            g, mk, h = entries[e]
            words = 7 if e == 167 else None
            b = Bob(chip, g, mk, h, words=words)
            sheet.add(names[e], b.w, b.h, b.pixels, (8, h - 8), entry=e)
        self.sheets.append(sheet)
        # The shipyard's equipment pictures (entries 168-183) placed on the wire plans
        self.groups['space'] = {
            'types': types,
            'facings': 'ships have 8 pictures, facing 0-7 clockwise from up; on the surface the view\'s '
                       'rotation r adds 2 r (mod 8)',
            'place': 'on the surface an object at cell slot (x, y) is drawn with its top-left at '
                     '(x - 8, y + 8 - h); on the sector map at its centre less (16, h - 12) for asteroids',
            'alienEntries': 'entries 188-248 and 270 are the alien race\'s own (alien.<race>.*)',
        }

    # ---- the drones (little vehicles on the surface) -----------------------------------------------------------

    def export_drones(self):
        m = self.mem
        chip = m.chip
        sheet = Sheet('drones', 160)
        base = 0x2EC12 - CHIP_BASE
        seen = {}
        for i in range(8):
            g, mk, h = struct.unpack('>IIHxxxxxx', m.s(0xC28FA8 + 16 * i, 16))
            b = Bob(chip, g + base, mk + base, h)
            sheet.add('drone.facing%d' % i, b.w, b.h, b.pixels, (8, h // 2))
            seen[(g, mk)] = 'drone.facing%d' % i
        # Composite drone layouts: 8 parts of (picture, offset) per facing, for the 4 kinds
        kinds = {}
        for kind in range(4):
            facings = []
            for r in range(8):
                a = 0xC275D2 + 128 * kind + 16 * r
                g, mk, h, dx, dy = struct.unpack('>IIHhh', m.s(a, 14))
                facings.append({'picture': seen.get((g - 0x2EC12, mk - 0x2EC12)), 'dx': dx, 'dy': dy})
            kinds[str(kind + 2)] = facings
        self.groups['drones'] = {'kinds': kinds,
                                 'note': 'drawn on the surface at the drone\'s cell slot plus (dx, dy)'}
        self.sheets.append(sheet)

    # ---- markers on the sector map ------------------------------------------------------------------------------

    def export_markers(self):
        chip = self.mem.chip
        sheet = Sheet('markers', 320, palette='sector')
        for k in range(5):
            a = 0x16456 + 64 * k - CHIP_BASE
            px = planar(chip, 4, 16, 8, 2, 16, mask=chip, mask_off=a + 32, offs=a)
            sheet.add('marker.fleet%d' % (k + 1), 16, 8, px, (0, 0))
        a = 0x16596 - CHIP_BASE
        sheet.add('marker.enemyFleet', 16, 8, planar(chip, 4, 16, 8, 2, 16, mask=chip, mask_off=a, offs=a), (0, 0))
        for n, a, w, h in (('marker.asteroidOurs', 0x1642E, 16, 5), ('marker.asteroidOther', 0x16406, 16, 5)):
            a -= CHIP_BASE
            sheet.add(n, w, h, planar(chip, 4, w, h, 2, 2 * h, mask=chip, mask_off=a, offs=a), (2, 2))
        # The two sensor range shapes (one plane: drawn into the map's overlay plane)
        for n, a, words, h, anchor in (('marker.sensorRangeSmall', 0x153A4, 4, 43, (32, 22)),
                                       ('marker.sensorRangeLarge', 0x154FC, 6, 87, (48, 44))):
            a -= CHIP_BASE
            px = planar(chip, 1, 16 * words, h, 2 * words, 0, mask=chip, mask_off=a, offs=a)
            sheet.add(n, 16 * words, h, px, anchor, note='one plane: 1 where the range covers')
        self.sheets.append(sheet)

    # ---- buttons, window frames, the pointer -------------------------------------------------------------------

    ICONS = ['save', 'astIndicator', 'layers', 'asteroid', 'fleetMove', 'missileLoad', 'research', 'info',
             'numberBox', 'return', 'fleetLaunch', 'pafwName', 'transfer', 'shipyard', 'scanner', 'scitek', 'laser',
             'missileBay', 'repair', 'shipDeploy', 'swap', 'asteroidMove', 'question', 'rotate', 'build',
             'computer', 'asteroidName', 'demolish', 'statistics', 'search', 'fleetToAsteroid', 'sleep',
             'droidCommand', 'fleetTransfer', 'arrowRight', 'arrowLeft', 'buildingInfo', 'trade', 'asteroids',
             'fleetIntercept', 'skull', 'swapDown', 'missileFire', 'tractor', 'radar', 'report', 'alienFleet',
             'alienRepair', 'satelliteRepair', 'satelliteAttack']

    def export_buttons(self):
        chip = self.mem.chip
        sheet = Sheet('buttons', 320, palette='game')
        for i in range(50):
            a = 0x30AC0 + 0xF0 * i - CHIP_BASE
            px = planar(chip, 4, 32, 15, 4, 0x3C, mask=chip, mask_off=0x30994 - CHIP_BASE, offs=a)
            sheet.add('button.%d' % (i + 1), 32, 15, px, (0, 0), id=i + 1, guess=self.ICONS[i])
        for i in range(4):
            a = 0x339A0 + 0x3C0 * i - CHIP_BASE
            px = planar(chip, 4, 64, 30, 8, 0xF0, mask=chip, mask_off=0x309D0 - CHIP_BASE, offs=a)
            sheet.add('button.%d' % (0x34 + i), 64, 30, px, (0, 0), id=0x34 + i,
                      guess=['fleetDeploy', 'fleetAttack', 'fleetIntercept', 'fleetGuard'][i])
        # The window frames: 16 x 8 tiles of 5 planes and a mask (the tile strings name them from 1)
        for k in range(29):
            a = 0x15AA6 + 0x60 * k - CHIP_BASE
            px = planar(chip, 5, 16, 8, 2, 16, mask=chip, mask_off=a + 0x50, offs=a)
            sheet.add('window.tile%d' % (k + 1), 16, 8, px, (0, 0), code=k + 1, palette='window')
        self.sheets.append(sheet)
        self.groups['buttons'] = {
            'place': 'a button list is entries of (id, x, y): ids 1-50 are 32 x 15 buttons, 52-55 64 x 30 ones, '
                     'drawn with their top-left at (x, y); x and y in pixels. Colours 0-15; in a window '
                     '(5 planes) the game adds 16 (the 5th plane set under the button\'s mask)',
            'pressed': 'a pressed button is redrawn inverted in place (see notes)'}
        self.groups['windows'] = {
            'tiles': 'a window is drawn from a string of tile codes: 1-29 a tile (16 x 8), 253 n tile 25 n '
                     'times, 254 the next row, 255 the end; a window\'s place and size are in 8-pixel units',
            'mode': 'windows open in 5 planes: the view behind is dimmed (palette window, 0-15) and what is '
                    'drawn in the window takes colours 16-31'}

    def export_pointers(self):
        chip = self.mem.chip
        sheet = Sheet('pointer', 64, palette='game')
        names = ['pointer.arrow', 'pointer.target', 'pointer.build']
        for k in range(3):
            a = 0x14D04 + 0x90 * k - CHIP_BASE
            px = bytearray(16 * 16)
            for y in range(16):
                w0, w1 = struct.unpack('>HH', chip[a + 4 + 4 * y:a + 8 + 4 * y])
                w2, w3 = struct.unpack('>HH', chip[a + 0x48 + 4 + 4 * y:a + 0x48 + 8 + 4 * y])
                for x in range(16):
                    b = 15 - x
                    v = ((w0 >> b) & 1) | (((w1 >> b) & 1) << 1) | (((w2 >> b) & 1) << 2) | (((w3 >> b) & 1) << 3)
                    px[y * 16 + x] = 16 + v if v else NONE
            sheet.add(names[k], 16, 16, bytes(px), (1, 0), sprite=k)
        self.sheets.append(sheet)
        self.groups['pointer'] = {'pictures': names,
                                  'which': 'the plain arrow, except in the build and target modes'}

    # ---- the wire plans and the Sci-Tek pictures (files on disk 3) ----------------------------------------------

    def export_files(self):
        sheet = Sheet('wireplans', 400, palette='window')
        d = open(os.path.join(ROOT, 'build/mgl/3/wireplan.mgl'), 'rb').read()
        for k in range(len(d) // 0xB40):
            o = k * 0xB40
            px = bytearray(96 * 120)
            for y in range(120):
                for x in range(96):
                    byte, bit = y * 12 + (x >> 3), 7 - (x & 7)
                    a = (d[o + byte] >> bit) & 1
                    b = (d[o + 0x5A0 + byte] >> bit) & 1
                    px[y * 96 + x] = (a | (b << 1) | 24) if (a | b) else NONE
            sheet.add('wireplan.%d' % (k + 1), 96, 120, bytes(px), (0, 0), place=[16, 8])
        self.sheets.append(sheet)
        sheet = Sheet('scitek', 600, palette='scitek')
        items = {}
        for i in range(1, 35):
            rec = self.mem.s(0xC23C32 + 10 * i, 10)
            name = struct.unpack('>H', rec[:2])[0]
            items[(rec[4], rec[5])] = self.text[name]
        for shop in range(1, 7):
            d = open(os.path.join(ROOT, 'build/mgl/3/shop%d.mgl' % shop), 'rb').read()
            for k in range(len(d) // 0xD80):
                px = planar(d, 2, 96, 96, 12, 0x480, mask=d, mask_off=k * 0xD80 + 0x900, offs=k * 0xD80)
                n = items.get((shop, k + 1))
                pname = 'scitek.' + (camel(n) if n else 'shop%dPicture%d' % (shop, k + 1))
                sheet.add(pname, 96, 96, px, (0, 0), place=[32, 36], item=n)
        self.sheets.append(sheet)

    # ---- the space background ----------------------------------------------------------------------------------

    def stars(self, seed):
        """The game's star field for one view rotation: its random generator seeded with the rotation's seed,
        200 dots, 16 small stars and 6 big ones written straight into the four planes."""
        state = [(seed >> 16) & 255, (seed >> 8) & 255, seed & 255]       # bytes 5, 6, 7 of the seed long

        def rnd(n):
            b5, b6, b7 = state
            d1, d2, d3 = b7, b6, b5
            d4 = ((d2 << 1) & 255) ^ d3
            x = (d2 >> 7) & 1
            for _ in range(2):
                nx = (d4 >> 7) & 1
                d4 = ((d4 << 1) | x) & 255
                x = nx
            for reg in range(3):
                v = (d1, d2, d3)[reg]
                nx = v & 1
                v = (v >> 1) | (x << 7)
                x = nx
                if reg == 0:
                    d1 = v
                elif reg == 1:
                    d2 = v
                else:
                    d3 = v
            state[0], state[2], state[1] = d1, d2, d3        # d1 -> byte 5, d2 -> byte 7, d3 -> byte 6
            word = (state[1] << 8) | state[2]
            q = word // n
            if q > 32767:
                return 0
            return word % n

        buf = bytearray(4 * 8000 + 8000)
        P = [0, 8000, 16000, 24000]
        for d7 in range(200, -1, -1):
            y = rnd(200)
            x = rnd(320)
            o = y * 40 + (x >> 3)
            bit = 1 << (x & 7)
            buf[P[0] + o] |= bit
            if d7 & 0x80:
                buf[P[2] + o] |= bit
                buf[P[3] + o] |= bit
        for _ in range(16):
            y = rnd(200)
            x = rnd(320)
            o = y * 40 + (x >> 3)
            buf[P[1] + o] = 2
            buf[P[1] + o + 40] = 5
            buf[P[1] + o + 80] = 2
            buf[P[2] + o + 40] = 2
            buf[P[3] + o + 40] = 2
        for _ in range(6):
            y = rnd(200)
            x = rnd(320)
            o = y * 40 + (x >> 3)
            buf[P[1] + o] = 4
            buf[P[1] + o + 40] = 10
            buf[P[1] + o + 80] = 0x11
            buf[P[1] + o + 120] = 10
            buf[P[0] + o + 40] = 4
            buf[P[0] + o + 80] = 10
            buf[P[0] + o + 120] = 4
            for p in (2, 3):
                buf[P[p] + o + 40] = 4
                buf[P[p] + o + 80] = 4
                buf[P[p] + o + 120] = 4
            buf[P[1] + o + 40 + 120] = 4
        return planar(bytes(buf), 4, 320, 200, 40, 8000)

    def export_background(self):
        seeds = [self.mem.sl(0xC24052 + 4 * r) for r in range(4)]
        for r, seed in enumerate(seeds):
            px = self.stars(seed)
            sheet = Sheet('stars%d' % r, 320)
            sheet.add('stars.rotation%d' % r, 320, 200, px, (0, 0))
            self.sheets.append(sheet)
        self.groups['stars'] = {'pictures': ['stars.rotation%d' % r for r in range(4)],
                                'note': 'the background behind the asteroid for each of the 4 view rotations '
                                        '(the game makes it with its random generator from a fixed seed per '
                                        'rotation; its own random state is put back after)'}

    # ---- fonts ------------------------------------------------------------------------------------------------

    def export_fonts(self):
        m = self.mem
        fonts = {}
        for key, widths, glyphs in (('game', 0xC254BE, 0xC256EA), ('window', 0xC2559A, 0xC25A38)):
            wt = m.s(widths, 0x61)
            idx = m.s(widths + 0x61, 0x61)
            cols = 32
            W, H = cols * 8, ((0x61 + cols - 1) // cols) * 9
            img = bytearray(W * H)
            chars = {}
            for code in range(0x61):
                g = idx[code]
                rows = m.s(glyphs + 9 * g, 9)
                gx, gy = (code % cols) * 8, (code // cols) * 9
                for y in range(9):
                    for x in range(8):
                        if (rows[y] >> (7 - x)) & 1:
                            img[(gy + y) * W + gx + x] = 1
                if wt[code]:
                    chars[str(code)] = {'char': chr(code) if code >= 32 else None, 'x': gx, 'y': gy,
                                        'w': wt[code], 'h': 9}
            pngio.write_indexed(os.path.join(OUT, 'fonts', key + '.png'), W, H, img, [(0, 0, 0), (255, 255, 255)])
            fonts[key] = {'sheet': 'fonts/%s.png' % key, 'glyphHeight': 9, 'lineHeight': 10, 'chars': chars,
                          'ink': 'pixel value 1 is ink: drawn in the text\'s colour (a colour number 0-15; '
                                 '+16 in a window), 0 leaves the screen as it was',
                          'advance': 'each character advances by its width; code 9 skips nothing, a byte '
                                     '>= 128 starts a new line 10 pixels lower at the line\'s first x'}
        # The program has these two fonts only; every text goes through one routine with one of them selected.
        fonts['game']['use'] = ('the default: all text in play (the message and status lines, the belt map), in '
                                'every window and pop-up, the mission start (last-minute intelligence), the '
                                'authorisation code, the version text')
        fonts['window']['use'] = ('the bold font, selected only by five full screens while they are shown: the '
                                  'setup screen (and its load/save prompts), Sci-Tek, the alien choice, the '
                                  'intelligence reports and the encoded message (outros)')
        with open(os.path.join(OUT, 'fonts.json'), 'w') as f:
            json.dump(fonts, f, indent=1)

    # ---- all --------------------------------------------------------------------------------------------------

    def run(self):
        os.makedirs(os.path.join(OUT, 'pictures'), exist_ok=True)
        os.makedirs(os.path.join(OUT, 'fonts'), exist_ok=True)
        self.export_palettes()
        self.export_surface()
        self.export_aliens()
        self.export_space()
        self.export_drones()
        self.export_markers()
        self.export_buttons()
        self.export_pointers()
        self.export_files()
        self.export_background()
        self.export_fonts()
        for sheet in self.sheets:
            sheet.write(self.pictures, self.palettes)
        doc = {'transparent': NONE,
               'sheets': {s.name: 'pictures/%s.png' % s.name for s in self.sheets},
               'pictures': self.pictures, 'groups': self.groups}
        with open(os.path.join(OUT, 'pictures.json'), 'w') as f:
            json.dump(doc, f, indent=1)
        with open(os.path.join(OUT, 'palettes.json'), 'w') as f:
            json.dump({k: ({'colours': ['#%03x' % c for c in v['colours']], 'use': v['use']}
                           if 'colours' in v else v) for k, v in self.palettes.items()}, f, indent=1)
        print('%d pictures on %d sheets' % (len(self.pictures), len(self.sheets)))


if __name__ == '__main__':
    Exporter().run()
