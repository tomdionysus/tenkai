"""The belt and the scenarios, exported by name from the original's program image and its scenario files:

  remake/data/belt.json       the sector (its 40 sectors, the 40 spawn regions, the 24 directions and the speeds),
                              the 24 asteroid kinds (radius), the ores and their deposits, the 24 asteroid surfaces
                              (tile, edge and interior of each of the 17 x 33 cells), the sensor ranges, the start of
                              a game, the clock, the random events.
  remake/data/scenarios.json  the six alien races by name: their texts, difficulty, the last-minute intelligence, the
                              equipment given, the pictures on the choice screen, the alien start (layouts, units,
                              money, the first event) and their scenario file (a<n>data4.bin) decoded.
  remake/data/races/<race>-portrait.png, <race>-planet.png
                              the choice screen's pictures as palette numbers (255 where the mask is clear); the
                              planet is a sheet of its 16 turning frames side by side.

Where things are in the original is in notes/belt.md; this file keeps the provenance (addresses) as comments.

    ../amiga-tools/.venv/bin/python -I tools/export/belt.py      (after tools/mgl.py and tools/image.py)
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pngio import write_indexed, amiga_rgb  # noqa: E402

ROOT = os.path.join(HERE, '../..')
SLOW_BASE = 0xC089A8
CHIP_BASE = 0x14C20


class Image:
    """The program's memory as tools/image.py relocated it."""

    def __init__(self):
        self.slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()
        self.chip = open(os.path.join(ROOT, 'build/image/chip.bin'), 'rb').read()

    def read(self, addr, n):
        if addr >= SLOW_BASE:
            return self.slow[addr - SLOW_BASE:addr - SLOW_BASE + n]
        return self.chip[addr - CHIP_BASE:addr - CHIP_BASE + n]

    def u8(self, a):
        return self.read(a, 1)[0]

    def s8(self, a):
        return struct.unpack('>b', self.read(a, 1))[0]

    def u16(self, a):
        return struct.unpack('>H', self.read(a, 2))[0]

    def s16(self, a):
        return struct.unpack('>h', self.read(a, 2))[0]

    def u32(self, a):
        return struct.unpack('>I', self.read(a, 4))[0]


class Texts:
    """english.mgl: a table of 16-bit offsets, texts numbered from 1, $FF a line break."""

    def __init__(self):
        d = open(os.path.join(ROOT, 'build/mgl/2/english.mgl'), 'rb').read()
        n = struct.unpack('>H', d[:2])[0] // 2
        self.t = {}
        for i in range(n):
            o = struct.unpack('>H', d[2 * i:2 * i + 2])[0]
            s = d[o:d.index(b'\0', o)].decode('latin1')
            self.t[i + 1] = '\n'.join(part.strip() for part in s.split('\xff'))

    def __getitem__(self, n):
        return self.t[n]


def bits(row_bytes):
    return ''.join('1' if b & (0x80 >> k) else '0' for b in row_bytes for k in range(8))


# ---------------------------------------------------------------------------------------------------------------
# The belt


def directions(img):
    """$C2807A: 24 (dx, dy) in 1/256 pixel a step, by direction number. Direction 24 is past the table's end (the
    speed table's first four bytes, read as two words): the spawn table's corruption at load gives region 1 that
    direction, so it is kept."""
    out = [[img.s16(0xC2807A + 4 * i), img.s16(0xC2807C + 4 * i)] for i in range(25)]
    return out


def spawn_regions(img):
    """$C27DFA: 40 records of 16 bytes: the corner of a 40 x 40 box that must be empty (x, y), the point an asteroid
    appears at (x, y), 8 direction numbers to choose from. At load (F_c0ab72) the asteroid-kind table at $C27D0A
    (24 records of 10 bytes) is filled from a group of 28 graphics records, so the last 4 writes land in this table:
    the regions are given here as the game uses them, patched the same way."""
    raw = bytearray(img.read(0xC27DFA, 40 * 16))
    kinds = 0xC27D0A
    graphics = 0xC262AA + 32 * 10           # the fourth group of graphics records (F_c0ab72: 44, 35, 32, then 28)
    for i in range(24, 28):
        addr = kinds + 10 * i + 8 - 0xC27DFA
        raw[addr:addr + 2] = img.read(graphics + 10 * i + 8, 2)
    out = []
    for i in range(40):
        r = raw[16 * i:16 * i + 16]
        x, y, px, py = struct.unpack('>hhhh', r[:8])
        out.append({'number': i, 'box': [x, y, 40, 40], 'point': [px, py], 'directions': list(r[8:16])})
    return out


def asteroid_kinds(img):
    """$C27D0A: 24 records of 10 bytes by asteroid number: the number, 16, the radius, the radius squared (the
    collision test), and a word filled at load from the graphics records (the picture's height in the sector view)."""
    graphics = 0xC262AA + 32 * 10
    out = []
    for i in range(24):
        a = 0xC27D0A + 10 * i
        out.append({'number': img.u16(a), 'radius': img.u16(a + 4), 'radiusSquared': img.u16(a + 6),
                    'pictureHeight': img.u16(graphics + 10 * i + 8)})
    return out


def sectors(img):
    """$C27C1A: the 40 sectors' centres (a sector is the 40 x 40 square around it), numbered from 1."""
    return [{'number': i + 1, 'centre': [img.s16(0xC27C1A + 4 * i), img.s16(0xC27C1C + 4 * i)], 'size': 40}
            for i in range(40)]


def ores(img, texts):
    """$C27CBA: per ore (texts 107-116) the chance in 100 of a deposit, then a low and a high word: the deposit is
    low + random(high - low + 1) with the game's signed division, so where high < low the result is low plus a
    remainder of division by (low - high - 1) (see tools/reference/belt.mjs)."""
    out = []
    for i in range(10):
        a = 0xC27CBA + 6 * i
        out.append({'name': texts[107 + i], 'depositChance': img.u16(a), 'depositLow': img.u16(a + 2),
                    'depositHigh': img.u16(a + 4)})
    return out


def surfaces(img):
    """$C295A0: 24 surfaces of 17 x 33 cells of 4 bytes, one per asteroid slot. The first word: its low four bits the
    edge piece (0 inside), bit 8 'far from the edge' (a landing pad needs it), bits 4-5 a building's damage picture,
    bit 7 a screen generator's cover. The second word: the tile, 0 space, 45-47 bare ground (rebuilt at random at the
    start of a game), 48-60 rocks and craters (obstructed); with bit 15 a building stands there (bit 14 being built,
    the low bits its number in the asteroid's building list)."""
    out = []
    for k in range(24):
        base = 0xC295A0 + k * 0x8C4
        tiles, edges, inner = [], [], []
        for r in range(33):
            tr, er, ir = [], [], ''
            for c in range(17):
                a = base + (r * 17 + c) * 4
                w0, w1 = img.u16(a), img.u16(a + 2)
                tile = w1 & 0x0FFF
                if w1 & 0x8000 or tile >= 0x3D:
                    tile = -1       # rebuilt at random as bare ground (45-47) by the start of a game
                tr.append(tile)
                er.append(w0 & 15)
                ir += '1' if w0 & 0x100 else '0'
            tiles.append(tr)
            edges.append(er)
            inner.append(ir)
        out.append({'slot': k, 'tiles': tiles, 'edges': edges, 'interior': inner})
    return out


def sensor_ranges(img):
    """The two shapes a colony's sensors cover in the 320 x 200 sector (F_c1ab82): without a sensor array (or with
    its colony too broken: see notes) the small one, else the large one, placed with the offset from the asteroid."""
    def shape(addr, words, rows, offset):
        return {'width': words * 16, 'height': rows, 'offset': offset,
                'rows': [bits(img.read(addr + r * words * 2, words * 2)) for r in range(rows)]}
    return {'small': shape(0x153A4, 4, 0x2B, [-0x20, -0x16]), 'large': shape(0x154FC, 6, 0x57, [-0x30, -0x2C])}


def alien_home_regions(img):
    """$C280EA: 17 rows of 8 spawn-region numbers; the player's first asteroid takes region 22 + row, the alien's
    home a random one of the row's 8 (scenario 6's two outposts the next two entries after it)."""
    return [[img.u16(0xC280EA + 16 * r + 2 * c) for c in range(8)] for r in range(17)]


EVENTS = [
    # (name, text, what happens): the table at $C1DECE, chosen by random(24) (F_c1de40)
    ('nothing', None, 'Nothing happens.'),
    ('magneticStorm', 293, 'Deep-space ships stop navigating for (random(80) + 20) * 2 quarter-days.'),
    ('scoutLost', 294, 'The first scout ship in the fleet list is destroyed (none: nothing).'),
    ('radiationLeak', 295, 'A random colony: radiation + 1.'),
    ('solarFlare', 296, 'Every asteroid slot: radiation + 1.'),
    ('alienAsteroidFound', 297, 'The last alien asteroid not yet known becomes known; bonus 10000.'),
    ('moreOre', 298, 'A random colony: the first 8 ores each + random(oreFound[i]).'),
    ('lessOre', 299, 'With 2 or more colonies, a random colony: the first 8 ores each - random(oreFound[i] / 2), '
                     'not below 0.'),
    ('powerplantBurnout', 300, 'A random powerplant of the player\'s is destroyed; that asteroid radiation + 1.'),
    ('engineAnomaly', 301, 'A random asteroid engines building of the player\'s is destroyed; radiation + 1.'),
    ('airLoss', 302, 'A random colony: its air store emptied.'),
    ('waterLoss', 303, 'A random colony: its water store emptied.'),
    ('powerLoss', 304, 'A random colony: its power store emptied.'),
    ('gravitationalVortex', 305, 'Every asteroid slot: a new random direction, its velocity, and a random speed '
                                 '(stationary ones too).'),
    ('virusOutbreak', 306, 'A random colony with more people than its medical centres serve ((people + 50) / 100 > '
                           'medical centres): a virus outbreak.'),
    ('bribe', 309, 'A bonus of (random(10) + 1) * 10000.'),
    ('comet', 558, 'A comet crosses the sector, if none is crossing.'),
    ('reinforcements', 331, 'A random colony: random(6) + 5 ships arrive, each a random one of 5 kinds.'),
    ('meteorShower', 332, 'A random colony: a meteor shower falls in 7 days.'),
    ('pricesFixed', 335, 'random(4) + 3 times a random ore\'s price is held for random(4) + 2 years.'),
    ('newTransporter', 287, 'A random colony: a new transporter arrives.'),
    ('moreOre', 298, 'As moreOre.'),
    ('comet', 558, 'As comet.'),
    ('reinforcements', 331, 'As reinforcements.'),
]


def belt(img, texts):
    events = []
    for n, (name, text, what) in enumerate(EVENTS):
        events.append({'number': n, 'name': name, 'message': texts[text] if text else None, 'does': what,
                       'chance': '1/24'})
    return {
        'sector': {'width': 320, 'height': 200, 'leftEdge': 0, 'rightEdge': 312, 'topEdge': 0, 'bottomEdge': 200,
                   'maxAsteroids': 24},
        'sectors': sectors(img),
        'directions': directions(img),
        'speeds': [img.u8(0xC280DA + i) for i in range(16)],     # $C280DA: steps a move = value + 1
        'spawnRegions': spawn_regions(img),
        'alienHomeRegions': alien_home_regions(img),
        'asteroidKinds': asteroid_kinds(img),
        'ores': ores(img, texts),
        'oreFound': [img.u16(0xC289C8 + 2 * i) for i in range(8)],   # $C289C8: the survey events' amounts
        'playerStartDeposits': [img.u16(0xC27CF6 + 2 * i) for i in range(10)],   # $C27CF6
        'surfaces': surfaces(img),
        'surfaceSize': {'columns': 17, 'rows': 33},
        'tiles': {'space': 0, 'bareGround': [45, 46, 47], 'obstructed': list(range(48, 61))},
        'sensorRanges': sensor_ranges(img),
        'start': {
            'money': 250000,                    # F_c0cda2: $3D090
            'date': {'era': 'E2', 'year': 380, 'day': 1},
            'playerRegionBase': 22, 'playerRegionRows': 17,
            'randomAsteroidTries': 16, 'randomRegionBase': 18, 'randomRegionCount': 22,
            'arrivingRegionCount': 22,
            'startNullifierDays': 254,          # $C36E09
            'imperialTransporterDays': 150,     # $C36A0C
            'firstEventDays': 1,
            'homeStartValue': 500,              # the start asteroid's unnamed field (notes/belt.md: +$2B4)
        },
        'clock': {'framesPerSecond': 50, 'framesPerDay': 100, 'quarterDayFrames': 25, 'daysPerYear': 99,
                  'eventDays': {'low': 60, 'range': 140}, 'protectionCheckDays': {'low': 10, 'range': 30},
                  'collisionWarningDays': 21, 'collisionWarningDistance': 26, 'stasisReleaseDays': 32,
                  'stasisReleaseChance': 30, 'discoveryQuarterDays': 32, 'nullifierRange': 45,
                  'discoveryBonus': 5000, 'alienDiscoveryBonus': 10000, 'scoutBonusEach': 5000},
        'comet': {'startX': -32, 'yLow': 8, 'yRange': 180, 'headOffset': 32, 'hitHalfHeight': 8, 'stepsPerDay': 2},
        'randomEvents': events,
    }


# ---------------------------------------------------------------------------------------------------------------
# The scenarios

# The choice screen's order is the scenario number (1-6). Pictures: $C23A9A (portrait records) and $C23A0A (planet
# records) by scenario; file names $C2372E (alienp) and $C2363E (planet). Texts $C23B4E: name, home, description,
# difficulty. Equipment $C23E54 (4 bytes a scenario, indices into the Sci-Tek catalogue $C23C32). Intelligence
# text 540 + scenario. Alien start: F_c200c6 and its table $C20128 (transcribed below).
ALIEN_START = {
    1: {'layouts': [1, 3, 7], 'units': [0x3F, 0x42], 'firstEvent': 17, 'firstEventDays': 60, 'money': 400000},
    2: {'layouts': [1, 0], 'units': [0x42, 0x3F] + [0x3D] * 6 + [0x3E] * 4, 'firstEvent': 17, 'firstEventDays': 60,
        'money': 300000},
    3: {'layouts': [1, 4, 2], 'units': [0x3F, 0x42, 0x42, 0x43] + [0x3D] * 5},
    4: {'layouts': [1, 2], 'units': [0x3F, 0x42, 0x40, 0x41]},
    5: {'layouts': [1, 2, 5], 'units': [0x42]},
    6: {'layouts': [0, 1, 2], 'units': [0x41] + [0x3C] * 5,
        'outposts': [{'layouts': [0, 1], 'units': [0x3C] * 4, 'cloakUnit': 0x4B}] * 2},
}


def race_key(name):
    plain = name.split('\n')[0].replace("'S", '').replace("'", ' ')
    words = ''.join(ch if ch.isalnum() or ch == ' ' else ' ' for ch in plain).split()
    if words[0] == 'THE':
        words = words[1:]
    return words[0].lower() + ''.join(w.capitalize() for w in words[1:])


def portrait(data, rec):
    off, h, wwords = rec['maskOffset'], rec['height'], rec['widthWords']
    w = wwords * 16
    plane = h * wwords * 2
    px = bytearray(w * h)
    for y in range(h):
        for x in range(w):
            byte, bit = y * wwords * 2 + x // 8, 0x80 >> (x % 8)
            if not data[off + byte] & bit:
                px[y * w + x] = 255
                continue
            px[y * w + x] = sum(1 << p for p in range(3) if data[p * plane + byte] & bit)
    return w, h, px


def planet(data, rec):
    off, h, stride = rec['maskOffset'], rec['height'], rec['frameBytes']
    w = 64
    plane = h * 8
    px = bytearray(16 * w * h)
    for f in range(16):
        base = f * stride
        for y in range(h):
            for x in range(w):
                byte, bit = base + y * 8 + x // 8, 0x80 >> (x % 8)
                v = 255
                if data[off + byte] & bit:
                    v = sum(1 << p for p in range(2) if data[p * plane + byte] & bit)
                px[y * 16 * w + f * w + x] = v
    return 16 * w, h, px


def scenario_file(n, texts):
    """aliens/a<n>data4.bin, loaded whole and relocated (its first long a pointer into itself)."""
    d = open(os.path.join(ROOT, 'build/disks/2/aliens/a%ddata4.bin' % n), 'rb').read()
    w = lambda o: struct.unpack('>H', d[o:o + 2])[0]    # noqa: E731
    buildings = []
    for i in range(40):
        r = d[0x22 + 10 * i:0x22 + 10 * i + 10]
        name = struct.unpack('>H', r[:2])[0]
        # A record with no name is still a building to the race's plans (most 0, past it by the race's chance)
        buildings.append({'type': 80 + i, 'name': texts[name] if name else None, 'second': struct.unpack('>H', r[2:4])[0],
                          'cells': r[4], 'most': r[5] & 0x7F, 'onlyMost': bool(r[5] & 0x80), 'armour': r[6],
                          'buildTime': r[7], 'damagePictures': r[8], 'last': r[9]})
    layouts = [[w(0x1B2 + 8 * g + 2 * k) for k in range(4)] for g in range(8)]
    return {
        'scenario': w(4),
        'homePowerUse': w(0xA), 'homePowerStore': w(0xC), 'homeAirMade': w(0xE),
        'extraBuildingChance': w(0x10),
        'flags': d[0x21],
        'headerWords': [w(o) for o in range(6, 0x20, 2)],
        'buildings': buildings,
        'layouts': layouts,
        'tables': {'afterLayouts': list(d[0x1F2:0x234]), 'aiWords': [w(0x234 + 2 * i) for i in range(96)],
                   'pictureRecords': d[0x2F4:0x768].hex(), 'tail': list(d[0x768:])},
        'size': len(d),
    }


def scenarios(img, texts):
    out = {}
    pic_dir = os.path.join(ROOT, 'remake/data/races')
    os.makedirs(pic_dir, exist_ok=True)
    for n in range(1, 7):
        name, home, desc, diff = (img.u16(0xC23B4E + 8 * (n - 1) + 2 * k) for k in range(4))
        key = race_key(texts[name])
        pa = img.u32(0xC23A9A + 4 * (n - 1))
        pl = img.u32(0xC23A0A + 4 * (n - 1))
        prec = {'maskOffset': img.u32(pa), 'height': img.u32(pa + 4), 'widthWords': img.u32(pa + 8),
                'x': img.u16(pa + 12), 'y': img.u16(pa + 14),
                'colours': {str(3 + i): '#%02x%02x%02x' % amiga_rgb(img.u16(pa + 16 + 2 * i)) for i in range(5)}}
        lrec = {'maskOffset': img.u32(pl), 'height': img.u32(pl + 4), 'frameBytes': img.u32(pl + 8),
                'x': img.u16(pl + 12), 'y': img.u16(pl + 14),
                'colours': {str(1 + i): '#%02x%02x%02x' % amiga_rgb(img.u16(pl + 16 + 2 * i)) for i in range(2)}}
        fa = img.read(img.u32(0xC2372E + 4 * (n - 1)) + 8, 40).split(b'\0')[0].decode()
        fp = img.read(img.u32(0xC2363E + 4 * (n - 1)) + 8, 40).split(b'\0')[0].decode()
        adata = open(os.path.join(ROOT, 'build/mgl/2', fa.split(':')[1]), 'rb').read()
        pdata = open(os.path.join(ROOT, 'build/mgl/2', fp.split(':')[1]), 'rb').read()
        w, h, px = portrait(adata, prec)
        write_indexed(os.path.join(pic_dir, key + '-portrait.png'), w, h, px, transparent=255)
        prec['width'] = w
        w, h, px = planet(pdata, lrec)
        write_indexed(os.path.join(pic_dir, key + '-planet.png'), w, h, px, transparent=255)
        lrec['frames'] = 16
        lrec['width'] = 64
        equipment = []
        for b in img.read(0xC23E54 + 4 * (n - 1), 4):
            if b == 0:
                break
            equipment.append(texts[img.u16(0xC23C32 + 10 * b)])
        start = dict(ALIEN_START[n])
        out[key] = {
            'scenario': n,
            'name': texts[name], 'home': texts[home], 'description': texts[desc], 'difficulty': texts[diff],
            'intelligence': texts[540 + n],
            'equipment': equipment,
            'files': {'portrait': fa.split(':')[1], 'planet': fp.split(':')[1],
                      'data': ['aliens/a%ddata%d%s' % (n, k, '.bin' if k == 4 else '') for k in range(1, 5)]},
            'portrait': prec, 'planet': lrec,
            'alienStart': start,
            'data': scenario_file(n, texts),
        }
    return out


def main():
    img = Image()
    texts = Texts()
    data = os.path.join(ROOT, 'remake/data')
    with open(os.path.join(data, 'belt.json'), 'w') as f:
        json.dump(belt(img, texts), f, indent=1)
        f.write('\n')
    sc = scenarios(img, texts)
    with open(os.path.join(data, 'scenarios.json'), 'w') as f:
        json.dump(sc, f, indent=1)
        f.write('\n')
    for k, v in sc.items():
        print('%d %-28s %s' % (v['scenario'], k, v['difficulty']))


main()
