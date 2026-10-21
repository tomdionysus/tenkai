"""The screens, windows and controls, exported by name from the original's program image:

  remake/data/screens.json   the main view's controls, the pop-up menus, the 28 windows (their frames, title, text
                             blocks, buttons and hit boxes), the icon buttons and what each does, the text menus of
                             the full screens (setup, Sci-Tek, the alien choice), and the fixed text positions of the
                             screens drawn by code.

Everything in pixels on the original's 320 x 200 screen. Text numbers are english.mgl's (texts.json's keys). What is
read from the program's own tables (window descriptors, frame tile strings, text blocks, button lists, hit
rectangles) is decoded here; what is an immediate in the code (the screens drawn by code, the main view's message and
status lines, the list rows windows hit by the pointer) is listed by hand below with the instruction it comes from,
and each of those is checked against the image, so a different image fails loudly. Where everything is and what it
does: notes/screens.md. Provenance (addresses) stays here and in notes/, never in remake/.

    ../amiga-tools/.venv/bin/python -I tools/export/screens.py      (after tools/image.py)
"""
import json
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
SLOW_BASE = 0xC089A8
OUT = os.path.join(ROOT, 'remake/data/screens.json')


class Image:
    """The program's code and data hunks as tools/image.py relocated them (build/image/slow.bin)."""

    def __init__(self):
        self.slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()

    def u8(self, a):
        return self.slow[a - SLOW_BASE]

    def u16(self, a):
        return struct.unpack('>H', self.slow[a - SLOW_BASE:a - SLOW_BASE + 2])[0]

    def s16(self, a):
        return struct.unpack('>h', self.slow[a - SLOW_BASE:a - SLOW_BASE + 2])[0]

    def u32(self, a):
        return struct.unpack('>I', self.slow[a - SLOW_BASE:a - SLOW_BASE + 4])[0]

    def immediate(self, addr):
        """The value an immediate load at addr puts in a register: moveq (7xxx), move.w #imm (3x3C), move.w #imm to
        an address (33FC) or addi/subi/cmpi.w #imm (0x4x / 0Cxx). Fails on anything else."""
        op = self.u16(addr)
        if op & 0xF100 == 0x7000:
            v = op & 0xFF
            return v - 256 if v > 127 else v
        if op & 0xF1FF == 0x303C or op & 0xFFF8 in (0x0640, 0x0440, 0x0C40) or op in (0x0C79, 0x33FC):
            return self.s16(addr + 2)
        raise ValueError('no immediate load at %x (%04x)' % (addr, op))


IMAGE = Image()


def at(addr, expected):
    """A coordinate read from the instruction at addr, checked to be what the notes say."""
    v = IMAGE.immediate(addr)
    if v != expected:
        raise ValueError('immediate at %x is %d, expected %d' % (addr, v, expected))
    return v


# ---- the icon buttons: one id is both the picture (32 x 15 below 52, 64 x 30 from 52) and what the button does.
# Inside the windows the ids are reused with the meaning the window gives them (EXIT, PREV, NEXT, OK...).

ICONS = {
    1: ('setup', 'the setup screen (LOAD SAVE ALIEN FX SPEECH DOS END)'),
    2: ('rename', 'colony summary: rename the asteroid (press again to finish)'),
    3: ('militaryMenu', 'pop-up menu military: ship selection, fleets, missile control'),
    4: ('viewMenu', 'pop-up menu view: rotate, tactical map, belt map, overlay; in windows: pick a target on the map'),
    5: ('fleets', 'the fleets window'),
    6: ('engineering', 'the engineering section (building chooser); in the colony summary: building counts'),
    7: ('demolishMode', 'toggle demolish mode (a click on a building then asks to demolish it); key D'),
    8: ('reportsMenu', 'pop-up menu reports: spy, colony analysis, survey, Sci-Tek, blueprints'),
    9: ('buildingSlot', 'the selected building slot (0-9): a click steps to the next slot'),
    10: ('exit', 'close the menu or window'),
    11: ('optionB7', 'belt map option (toggle)'),
    12: ('asteroidNames', 'belt map: show the asteroid names (toggle)'),
    13: ('order9', 'ship orders: start new colony'),
    14: ('blueprints', 'the blueprints window'),
    15: ('fleetOrder15', 'fleets window button'),
    16: ('sciTek', 'the Sci-Tek shop'),
    17: ('missileControl', 'missile control; in missile control: launch'),
    18: ('asteroidEngines', 'the asteroid engines window'),
    19: ('buildOne', 'weaponeering: build one more warhead'),
    20: ('shipSelection', 'toggle ship selection mode (key S); in windows: launch / transport locations'),
    21: ('mapSpyAction', 'spy map menu button'),
    22: ('asteroidView', 'back to the asteroid view'),
    23: ('order8', 'ship orders: explore space'),
    24: ('toggle', 'in windows: toggle / page'),
    25: ('cycle', 'ship yard: next ship count'),
    26: ('options', 'pop-up menu options (asteroid names, tracker)'),
    27: ('quickSelection', 'the quick selection window (function keys)'),
    28: ('geologicalSurvey', 'the geological survey; ship orders: geological survey'),
    29: ('colonyAnalysis', 'the colony analysis (financial fund status)'),
    30: ('spyReport', 'pick a spy satellite on the map, then the intelligence reports; ship orders: spy mission'),
    31: ('order5', 'ship orders: go to'),
    32: ('pause', 'pause the game'),
    33: ('oreTransport', 'ship orders: the transporter\'s ore transport'),
    34: ('order4', 'ship orders: join fleet / go to sector'),
    35: ('next', 'rotate the view right (cursor right); in windows: next'),
    36: ('previous', 'rotate the view left (cursor left); in windows: previous'),
    37: ('overlay', 'toggle the asteroid view\'s overlay mode (space bar)'),
    38: ('overlayOn', 'the overlay toggle in its other state (space bar)'),
    39: ('beltMap', 'the belt (sector) map'),
    40: ('order1', 'ship orders: patrol asteroid'),
    41: ('ok', 'in windows: clear / abort / accept, as the window says'),
    42: ('order2', 'ship orders: land on surface'),
    43: ('tacticalMap', 'the tactical map (again: back to the asteroid view)'),
    44: ('optionB0', 'belt map option (toggle)'),
    45: ('target', 'missile control: pick the target asteroid on the map'),
    46: ('colonySummary', 'the colony summary'),
    47: ('order3', 'ship orders: land in hanger'),
    48: ('market', 'command centre: the ore market'),
    49: ('buildSatellite', 'satellite construction: build one more'),
    50: ('launchSatellite', 'satellite construction: launch one'),
    52: ('fleetMove', 'fleets: deploy on a non-hostile basis'),
    53: ('fleetAttack', 'fleets: deploy and attack an enemy asteroid'),
    54: ('fleetIntercept', 'fleets: intercept an enemy fleet'),
    55: ('fleetGuard', 'fleets: guard an asteroid'),
}

# The main view's pop-up menus: (name, address of the descriptor: w x/8, w y/8, l frame tiles, then the buttons)
POPUPS = [
    ('main', 0xC27A6A, 'right button on the asteroid view (and the tactical map)'),
    ('reports', 0xC27B3A, 'main menu, icon 8'),
    ('military', 0xC27AAA, 'main menu, icon 3'),
    ('view', 0xC27ACC, 'main menu, icon 4'),
    ('beltMap', 0xC27AFA, 'right button on the belt map'),
    ('spyMap', 0xC27BA0, 'right button on the spy map'),
    ('options', 0xC27B68, 'belt map menu, icon 26 (without the tracker)'),
    ('optionsTracker', 0xC27B7E, 'belt map menu, icon 26 (with the asteroid tracker bought)'),
]

# The windows: (name, descriptor address, opened by, text blocks drawn into it)
WINDOWS = [
    ('engineering', 0xC37080, 'main menu icon 6', ['engineering']),
    ('satelliteConstruction', 0xC370A6, 'click on a satellite silo', ['satelliteConstruction']),
    ('weaponeering', 0xC370CC, 'click on a missile silo', ['weaponeering']),
    ('missileControl', 0xC370F2, 'military menu icon 17 (needs a CPU and a missile silo)',
     ['missileControl', 'missileControlGuided']),
    ('geologicalSurvey', 0xC37118, 'reports menu icon 28', ['geologicalSurvey', 'surveyNone', 'surveyDestroyed']),
    ('scoutSpyReport', 0xC3713E, 'a scout\'s spy mission report', ['scoutSpyReport']),
    ('storage', 0xC37164, 'click on a storage facility or tower', ['storage']),
    ('commandCentre', 0xC3718A, 'click on the command centre', ['market']),
    ('demolish', 0xC371B0, 'click on a building in demolish mode', ['demolish']),
    ('gravityNullifier', 0xC371D6, 'click on the gravity nullifier', ['gravityNullifier']),
    ('asteroidEngines', 0xC371FC, 'click on the asteroid engines, belt map icon 18', ['asteroidEngines']),
    ('shipYard', 0xC37222, 'click on the construction yard', ['shipYard']),
    ('shipYardQueue', 0xC37248, 'the tactical map, a yard', ['shipYardQueue']),
    ('colonyAnalysis', 0xC3726E, 'reports menu icon 29', ['colonyAnalysis']),
    ('powerFailures', 0xC37294, 'click on a power building', ['powerFailures']),
    ('blueprints', 0xC372BA, 'reports menu icon 14', ['blueprints']),
    ('buildingCounts', 0xC372E0, 'colony summary icon 6', ['buildingCounts', 'buildingCountsFooter']),
    ('shipOrders', 0xC37306, 'a ship picked in ship selection mode, or launched from the inventory', ['shipStatus']),
    ('shipStatus', 0xC3732C, 'a ship picked in ship selection mode (no orders)', ['shipStatus']),
    ('quickSelection', 0xC37352, 'belt map menu icon 27', ['quickSelection']),
    ('information', 0xC37378, 'an event (the message queue)', ['information']),
    ('diskOperation', 0xC3739E, 'a file needs a disk', ['diskOperation']),
    ('securityReport', 0xC373C4, 'a security event',
     ['securityTheft', 'securityBlueprint', 'securityIncident', 'securityMissiles', 'securityShip']),
    ('shipInventory', 0xC373EA, 'click on a landing pad', ['shipInventory']),
    ('oreTransportation', 0xC37410, 'ship orders icon 33 (a transporter)', ['oreTransportation']),
    ('oreTeleporter', 0xC37436, 'click on an ore teleporter', ['oreTeleporter']),
    ('colonySummary', 0xC3745C, 'click on living quarters, life support, CPU or a resiblock; belt map icon 46',
     ['colonySummary', 'rename']),
    ('fleets', 0xC37482, 'military menu icon 5 (needs a command centre)', ['fleets']),
]

TEXT_BLOCKS = {
    'engineering': 0xC38DFC, 'weaponeering': 0xC38E3C, 'missileControl': 0xC38EF6, 'missileControlGuided': 0xC38E84,
    'geologicalSurvey': 0xC38F64, 'surveyNone': 0xC39028, 'surveyDestroyed': 0xC39050, 'storage': 0xC39072,
    'market': 0xC3914A, 'gravityNullifier': 0xC3921C, 'asteroidEngines': 0xC39246, 'shipYard': 0xC39270,
    'shipYardQueue': 0xC39356,
    'colonyAnalysis': 0xC39410, 'information': 0xC3953A, 'diskOperation': 0xC39572, 'quickSelection': 0xC39588,
    'colonySummary': 0xC395AA, 'rename': 0xC396B2, 'powerFailures': 0xC396E4, 'fleets': 0xC396FC,
    'oreTransportation': 0xC3975A, 'oreTeleporter': 0xC398EE, 'shipInventory': 0xC39470, 'shipStatus': 0xC394C6,
    'blueprints': 0xC39B36, 'demolish': 0xC39B6E, 'buildingCounts': 0xC39B92, 'buildingCountsFooter': 0xC39BD6,
    'satelliteConstruction': 0xC39C74, 'scoutSpyReport': 0xC39C22, 'sciTekItem': 0xC39AF2,
    'alienChoice': 0xC39BF2, 'intelligenceMenu': 0xC39CA8, 'authorisation': 0xC39F18,
    'reportPopulation': 0xC39D98, 'reportMissiles': 0xC39DD4, 'reportBuildings': 0xC39E10,
    'reportKnown': 0xC39E4C, 'reportFleet': 0xC39EF0, 'reportNoFleet': 0xC39EAC, 'reportNoStrike': 0xC39EDC,
    'reportEnemyAsteroids': 0xC39DB6, 'reportFleetDestination': 0xC39E90, 'reportStrike': 0xC39EC0,
    # The security report's incidents (F_c1d4xx hands one to the window, param1 the asteroid's name)
    'securityTheft': 0xC39A10, 'securityBlueprint': 0xC39A40, 'securityIncident': 0xC39A6E,
    'securityMissiles': 0xC39A96, 'securityShip': 0xC39AC4,
}

# The values text blocks print: the game's own variables by name; the six parameter slots every window fills before
# drawing (param1..param6, a text number, a string or a number as the window says: notes/screens.md); the row lists.
VALUES = {
    0xC3681C: 'money', 0xC36820: 'fund.construction', 0xC36824: 'fund.vehicles', 0xC36828: 'fund.intelligence',
    0xC3682C: 'fund.missiles', 0xC25F18: 'typedText', 0xC36A10: 'slotList', 0xC36A0C: 'transportDays', 0xC36A42: 'targetAccuracy',
    0xC2527E: 'param1', 0xC25282: 'param2', 0xC25286: 'param3', 0xC2528A: 'param4', 0xC2528E: 'param5',
    0xC25292: 'param6',
    # The ship yard's numbers, named by what the ship yard shows; its queue reuses them (F_c132xx): days the total
    # time, the ores' amounts times the count, equipment the cost of each, total the cost of all, nextShip its own
    0xC26158: 'yard.length', 0xC2615A: 'yard.armour', 0xC2615C: 'yard.shielded', 0xC2615E: 'yard.speed',
    0xC26160: 'yard.days', 0xC26162: 'yard.nextShip', 0xC26164: 'yard.name', 0xC26166: 'yard.oreAText',
    0xC26168: 'yard.oreA', 0xC2616A: 'yard.oreBText', 0xC2616C: 'yard.oreB', 0xC2616E: 'yard.cost',
    0xC26172: 'yard.equipment', 0xC26176: 'yard.total', 0xC2617A: 'yard.hardpoints', 0xC2617C: 'yard.count',
}
for i in range(12):
    VALUES[0xC25EA8 + 2 * i] = 'rows[%d]' % i          # the ten ore (or ship) rows' first column, words
for i in range(10):
    VALUES[0xC25F02 + 2 * i] = 'second[%d]' % i        # the second column (a ship's cargo, the selection)
    VALUES[0xC29490 + 16 * i] = 'prices[%d]' % i       # the ore market's prices
for i in range(6):
    VALUES[0xC2618A + 2 * i] = 'hardpoints[%d]' % i    # a ship's six weapon slots (text numbers)
for i in range(8):
    VALUES[0xC23BFC + 2 * i] = 'reportCosts[%d]' % i   # the intelligence reports' prices
LONG_ROWS = {0xC3914A}                                  # blocks whose rows[] are longs (4 bytes apart)

ORE_ROW_UNITS = 0xC260E4    # words: how many units one bar step of each ore is (and how many a click moves)


def frame(a):
    """A frame tile string: tile numbers (16 x 8 tiles, 1-8 the border pieces, 25 the inside), 0 transparent, $FD n
    a run of n inside tiles, $FE the next row, $FF the end. Returned as rows of tile numbers."""
    rows = [[]]
    while True:
        c = IMAGE.u8(a)
        a += 1
        if c == 0xFF:
            return rows
        if c == 0xFE:
            rows.append([])
        elif c == 0xFD:
            rows[-1] += [25] * IMAGE.u8(a)
            a += 1
        else:
            rows[-1].append(c)


FRAME_NAMES = {}


def placed(a, x, y):
    """Where a frame lands: its tile rows decide its size (the descriptor's own width and height only bound the area
    the window clears and saves)."""
    rows = frame(a)
    return {'frame': frame_name(a), 'frameX': x, 'frameY': y, 'frameWidth': 16 * len(rows[0]),
            'frameHeight': 8 * len(rows)}


def frame_name(a):
    if a not in FRAME_NAMES:
        rows = frame(a)
        FRAME_NAMES[a] = 'frame%dby%d' % (len(rows[0]), len(rows))
        if list(FRAME_NAMES.values()).count(FRAME_NAMES[a]) > 1:
            FRAME_NAMES[a] += '_%d' % len(FRAME_NAMES)
    return FRAME_NAMES[a]


def buttons(a):
    """A button list: (w icon, w x, w y) until a negative icon. Small icons are hit over 33 x 16 pixels from (x, y)
    (the test is inclusive at both ends), large ones (52 and up) over 65 x 31."""
    out = []
    while IMAGE.s16(a) >= 0:
        icon, x, y = IMAGE.s16(a), IMAGE.s16(a + 2), IMAGE.s16(a + 4)
        big = icon >= 51
        out.append({'icon': icon, 'x': x, 'y': y, 'w': 64 if big else 32, 'h': 30 if big else 15})
        a += 6
    return out


def text_block(a):
    """A text block: w x, w y (its origin), w width, w height (for centring and wrapping), then items: a plain string
    (drawn at the current position) or a command word $Cxyy (xx the pixel offset added to x) with a position word
    (column, row: x = origin + column * 8 + offset, y = origin + row * 10) and its operands."""
    ox, oy, width, height = IMAGE.s16(a), IMAGE.s16(a + 2), IMAGE.s16(a + 4), IMAGE.s16(a + 6)
    items = []
    starts = []  # each item's address, for the skips' counts
    skips = []  # (item index, the address the skip lands at)
    long_rows = a in LONG_ROWS
    a += 8

    def pos(lo, p):
        return {'x': ox + ((p >> 8) & 0xFF) * 8 + lo, 'y': oy + (p & 0xFF) * 10}

    def value(addr):
        if long_rows and 0xC25EA8 <= addr < 0xC25ED0:
            return 'rows[%d]' % ((addr - 0xC25EA8) // 4)
        return VALUES[addr]

    for _ in range(400):
        c = IMAGE.u8(a)
        if c < 0x80:
            # Drawn where the last 'at' left the pen; an empty one (a pad byte before the next command) draws nothing
            end = IMAGE.slow.index(0, a - SLOW_BASE) + SLOW_BASE
            if end > a:
                starts.append(a)
                items.append({'op': 'string', 'string': IMAGE.slow[a - SLOW_BASE:end - SLOW_BASE].decode('latin-1')})
            a = end + 1
            continue
        op = IMAGE.u16(a)
        starts.append(a)
        a += 2
        kind, lo = op & 0xFF00, op & 0xFF
        if kind == 0x8000:
            starts.pop()
            break
        if kind == 0xF300:
            items.append({'op': 'stopIfFlag'})
        elif kind == 0xFA00:
            items.append({'op': 'colour', 'colour': IMAGE.u16(a)})
            a += 2
        elif kind == 0xFB00:
            items.append({'op': 'centre', 'on': bool(lo)})
        elif kind == 0xF700:
            items.append({'op': 'wrap', 'on': bool(lo)})
        elif kind == 0xF200:
            # Skips so many bytes after its operand: counted as the items they hold once all are read
            skips.append((len(items), a + 2 + IMAGE.u16(a)))
            items.append({'op': 'skipIfFlag', 'items': 1})
            a += 2
        elif kind == 0xF600:
            items.append(dict(op='at', **pos(lo, IMAGE.u16(a))))
            a += 2
        elif kind == 0xF900:
            items.append(dict(op='text', text=IMAGE.u16(a + 2), **pos(lo, IMAGE.u16(a))))
            a += 4
        elif kind in (0xF800, 0xF500):
            items.append(dict(op='string', of=value(IMAGE.u32(a + 2)), **pos(lo, IMAGE.u16(a))))
            a += 6
        elif kind == 0xF400:
            items.append(dict(op='text', of=value(IMAGE.u32(a + 2)), **pos(lo, IMAGE.u16(a))))
            a += 6
        elif kind in (0xFE00, 0xFD00, 0xED00, 0xFC00):
            # The operand n picks the highest divisor, 10^n, so the number takes n + 1 places (at most 7)
            items.append(dict(op='number', digits=min(IMAGE.u16(a + 2) + 1, 7), of=value(IMAGE.u32(a + 4)),
                              signed=kind == 0xED00, **pos(lo, IMAGE.u16(a))))
            a += 8
        else:
            raise ValueError('text block op %04x at %x' % (op, a - 2))
    for index, landing in skips:
        items[index]['items'] = sum(1 for j in range(index + 1, len(items)) if starts[j] < landing)
    return {'x': ox, 'y': oy, 'width': width, 'height': height, 'items': items}


def window(a):
    """A window descriptor ($26 bytes): the title bar (x, y in 8-pixel units, the text number, the width in 8-pixel
    units, its frame; x < 0: no title), the body (x, y, w, h in 8-pixel units, its frame), the button bar (x, y, w;
    y < 0: none; 40 pixels high) with its frame and button list. The title text is drawn in colour 11 at the title's
    x + its centring, y + 7."""
    s = IMAGE.s16
    out = {}
    if s(a) >= 0:
        out['title'] = dict({'x': s(a) * 8, 'y': s(a + 2) * 8, 'text': s(a + 4), 'width': s(a + 6) * 8,
                             'height': 24, 'textY': s(a + 2) * 8 + 7},
                            **placed(IMAGE.u32(a + 8), s(a) * 8, s(a + 2) * 8))
    out['body'] = dict({'x': s(a + 12) * 8, 'y': s(a + 14) * 8, 'width': s(a + 16) * 8, 'height': s(a + 18) * 8},
                       **placed(IMAGE.u32(a + 20), s(a + 12) * 8, s(a + 14) * 8))
    if s(a + 24) >= 0:
        out['bar'] = dict({'x': s(a + 24) * 8, 'y': s(a + 26) * 8, 'width': s(a + 28) * 8, 'height': 40},
                          **placed(IMAGE.u32(a + 30), s(a + 24) * 8, s(a + 26) * 8))
        out['buttons'] = buttons(IMAGE.u32(a + 34))
    return out


def popup(a):
    return dict({'x': IMAGE.s16(a) * 8, 'y': IMAGE.s16(a + 2) * 8, 'buttons': buttons(a + 8)},
                **placed(IMAGE.u32(a + 4), IMAGE.s16(a) * 8, IMAGE.s16(a + 2) * 8))


def rects(a):
    """A hit rectangle list for a text menu: x0, x1, y0, y1 (inclusive) until a negative x0; the index is the choice."""
    out = []
    while IMAGE.s16(a) >= 0:
        out.append({'x0': IMAGE.s16(a), 'x1': IMAGE.s16(a + 2), 'y0': IMAGE.s16(a + 4), 'y1': IMAGE.s16(a + 6)})
        a += 8
    return out


def text_menus():
    setup = rects(0xC23BC2)
    scitek = rects(0xC23B98)
    alien = rects(0xC23B7E)
    for r, n in zip(setup, ['load', 'save', 'alien', 'fx', 'speech', 'dos', 'end']):
        r['choice'] = n
    for r, n in zip(scitek, ['previous', 'next', 'purchase', 'clear', 'end']):
        r['choice'] = n
    for r, n in zip(alien, ['next', 'play', 'end']):
        r['choice'] = n
    return {
        'setup': {'text': 593, 'x': at(0xC0B976, 16), 'y': at(0xC0B978, 182), 'choices': setup},
        'sciTek': {'text': 592, 'x': at(0xC0C528, 40), 'y': at(0xC0C52A, 182), 'choices': scitek},
        'alienChoice': {'text': 591, 'x': at(0xC0D2EE, 16), 'y': at(0xC0D2F0, 172), 'choices': alien},
    }


def main_view():
    slots = buttons(0xC29544)
    return {
        'pointer': {'xMax': at(0xC090B8, 315), 'yMax': at(0xC090D6, 195)},
        'surface': {
            'about': 'the tile under the pointer: X = x/16, Y = y/8 (fractions kept); a = X+Y-6, b = X-Y+6; '
                     'column = (a+b)/2 (0..16), row = a-b (0..32); tile = row*17 + column',
            'yMin': at(0xC0F146, 43), 'yEnd': at(0xC0F14E, 179), 'xEnd': at(0xC0F156, 288),
            'columns': 17, 'rows': 33},
        'slots': {'about': 'the fixed building-slot button, then 14 empty places for buttons extracted from the '
                           'pop-up menus (hold a menu button a second)', 'buttons': slots},
        'messageLine': {'x': 0, 'y': at(0xC10220, 190), 'chars': at(0xC10224, 40), 'clearHeight': 10},
        'statusLine': {'moneyText': 561, 'moneyX': at(0xC10282, 252), 'dateX': at(0xC1028E, 268),
                       'y': at(0xC10298, 190), 'colour': 12},
        'stasis': {'text': 106, 'x': at(0xC102F0, 200), 'y': at(0xC102F4, 4), 'colour': 11},
        'paused': {'text': 557, 'x': at(0xC0AFAC, 16), 'y': at(0xC0AFAE, 190), 'dimAfterFrames': 7200},
        'buildTime': {'texts': [560, 559], 'x': at(0xC0F0A8, 254), 'y': at(0xC0F0AC, 190)},
        'selectedBuilding': {'x': at(0xC0F0C4, 296), 'y': at(0xC0F0C8, 106), 'about': 'the selected (or held) '
                             'building\'s picture, bottom right, above the slot button'},
        'version': {'x': 16, 'y': 16, 'key': 'V'},
    }


def code_screens():
    """The full screens and the texts the code draws at fixed places: (text, x, y) each read from its instructions."""
    def t(text, xa, x, ya, y):
        return {'text': text, 'x': at(xa, x), 'y': at(ya, y)}
    return {
        'setup': {'picture': 'tetra', 'colour': 30, 'typewriterFrames': 1, 'texts': [
            t(562, 0xC0BA4E, 16, 0xC0BA50, 16), t(69, 0xC0BA6A, 16, 0xC0BA6C, 32),
            t(566, 0xC0BAFA, 16, 0xC0BAFC, 16), t(576, 0xC0BB7C, 16, 0xC0BB7E, 16),
            t(563, 0xC0BC10, 16, 0xC0BC12, 16)],
            'advert': {'texts': list(range(358, 366)), 'x': 16, 'y': 40, 'everyFrames': 400}},
        'saveGame': {'texts': [t(568, 0xC0BC6E, 16, 0xC0BC70, 10), t(569, 0xC0BC9A, 16, 0xC0BC9C, 10),
                               t(577, 0xC0BD54, 24, 0xC0BD56, 16), t(578, 0xC0BD8A, 16, 0xC0BD8C, 16),
                               t(579, 0xC0BEFA, 16, 0xC0BEFC, 36)]},
        'diskError': {'texts': [t(570, 0xC0BF82, 16, 0xC0BF84, 10), t(571, 0xC0BFAE, 16, 0xC0BFB0, 66)]},
        'directory': {'texts': [t(572, 0xC0BFD0, 16, 0xC0BFD2, 22), t(573, 0xC0C072, 24, 0xC0C074, 16),
                                t(575, 0xC0C0B4, 24, 0xC0C0B6, 86)], 'namesX': 100, 'namesY': 36},
        'loadGame': {'texts': [t(580, 0xC0C0D8, 16, 0xC0C0DA, 10), t(581, 0xC0C212, 24, 0xC0C214, 16),
                               t(582, 0xC0C268, 24, 0xC0C26A, 16), t(583, 0xC0C29E, 16, 0xC0C2A0, 10),
                               t(584, 0xC0C396, 16, 0xC0C398, 10)]},
        'saveName': {'texts': [t(605, 0xC0C876, 40, 0xC0C874, 16)], 'nameX': 40, 'nameY': 40},
        'sciTek': {'picture': 'scitek', 'colour': 28, 'texts': [t(585, 0xC0C4DE, 24, 0xC0C4E0, 16),
                                                                  t(586, 0xC0C692, 40, 0xC0C694, 20),
                                                                  t(587, 0xC0C754, 24, 0xC0C756, 16)]},
        'missionStart': {'texts': [t(597, 0xC0CBB2, 16, 0xC0CBB4, 32), t(601, 0xC0CBEE, 16, 0xC0CBF0, 32),
                                   t(598, 0xC0CC2A, 16, 0xC0CC2C, 32), t(600, 0xC0CC42, 16, 0xC0CC44, 32)]},
        'lastMinuteIntelligence': {'texts': [t(547, 0xC0CC82, 16, 0xC0CC84, 16), {'text': 'hint 541-546', 'x': 16,
                                   'y': 42}, t(223, 0xC0CCC4, 16, 0xC0CCC6, 92), t(599, 0xC0CD48, 16, 0xC0CD4A, 180)]},
        'encodedMessage': {'texts': [t(318, 0xC0B8C4, 16, 0xC0B8C6, 16), {'text': 'the message', 'x': 16,
                                                                            'y': 56}]},
        'authorisation': {'answerX': 80, 'answerY': 90},
        'intelligence': {'texts': [{'text': 'report', 'x': 16, 'y': 140}]},
        'diskPrompt': {'texts': [t(356, 0xC0977A, 24, 0xC0977C, 56)]},
        # V on the asteroid views: the version, its lines ($FF between them) in the program after the key's code,
        # drawn over the view until a mouse button
        'version': {'lines': version_lines(0xC0E9BE), 'x': at(0xC0E988, 16), 'y': at(0xC0E98A, 16)},
    }


def space_picture(entry):
    """The name graphics.py gave a picture of the space table ($C262AA) in pictures.json."""
    with open(os.path.join(ROOT, 'remake/data/pictures.json')) as f:
        pictures = json.load(f)['pictures']
    return next(name for name, p in pictures.items() if p.get('sheet') == 'space' and p.get('entry') == entry)


def version_lines(a):
    """The version text's lines: a string ended by 0, $FF starting the next line."""
    start = a - SLOW_BASE
    end = bytes(IMAGE.slow).index(b'\x00', start)
    return IMAGE.slow[start:end].decode('latin-1').split('\xff')


def main():
    icons = {str(k): {'name': v[0], 'does': v[1], 'size': [64, 30] if k >= 51 else [32, 15]}
             for k, v in sorted(ICONS.items())}
    popups = {name: dict(popup(a), openedBy=by) for name, a, by in POPUPS}
    windows = {}
    for name, a, by, blocks in WINDOWS:
        w = window(a)
        w['openedBy'] = by
        w['textBlocks'] = blocks
        windows[name] = w
    # BUILDING COUNTS: the building types of its four pages, ten each, in the window's order ($C25FC6)
    windows['buildingCounts']['pages'] = [[IMAGE.s16(0xC25FC6 + 2 * (p * 10 + i)) for i in range(10)]
                                          for p in range(4)]
    # ASTEROID ENGINES: the dial's 24 directions, points (dx, dy) from its centre ($C260F8), the centre read from the
    # instructions that add it
    windows['asteroidEngines']['dial'] = {
        'centre': [at(0xC12196, 166), at(0xC1219A, 87)],
        'points': [[IMAGE.s16(0xC260F8 + 4 * i), IMAGE.s16(0xC260F8 + 4 * i + 2)] for i in range(24)]}
    # ... and the asteroid drawn over the dial (space picture 40 of $C262AA, its top left from the instructions; the
    # picture's name is the graphics exporter's)
    windows['asteroidEngines']['picture'] = {'name': space_picture(40), 'x': at(0xC12228, 150),
                                             'y': at(0xC1222C, 80)}
    blocks = {name: text_block(a) for name, a in TEXT_BLOCKS.items()}
    # Two blocks' callers set the text drawer's centring shift (added to a centred line's x) and wrap indent (taken
    # off the wrap width) before drawing them; the block's end clears both ($C254A8, $C254AA)
    for name, shift, indent in [('engineering', (0xC10714, 16), (0xC1071C, 36)),
                                ('weaponeering', (0xC108F2, 16), (0xC108FA, 36)),
                                ('gravityNullifier', None, (0xC120A2, 36))]:
        if shift:
            blocks[name]['centreShift'] = at(*shift)
        blocks[name]['wrapIndent'] = at(*indent)
    frames = {name: frame(a) for a, name in FRAME_NAMES.items()}
    for name, a in [('fleetsPanel', 0xC38BE1), ('fleetsBar', 0xC38C88), ('yardStrip', 0xC38D49),
                    ('statusStrip', 0xC38DCC), ('engineeringPicture', 0xC38CD8), ('fleetsPicture', 0xC38C24)]:
        frames[name] = frame(a)
    data = {
        'about': 'K240\'s screens, windows and controls: pixels on the 320 x 200 screen; text numbers are '
                 'texts.json\'s; frames are rows of 16 x 8 tiles (1 top left, 2 top right, 3 top, 4 bottom, '
                 '5 bottom left, 6 bottom right, 7 left, 8 right, 25 inside, 0 nothing); a text row is 10 pixels, '
                 'a glyph 9 high, proportional; text colour n is palette entry 16 + n. Exported by '
                 'tools/export/screens.py; explained in notes/screens.md.',
        'screen': {'width': 320, 'height': 200, 'textRow': 10, 'glyphHeight': 9, 'tile': [16, 8]},
        'icons': icons,
        'mainView': main_view(),
        'popups': popups,
        'windows': windows,
        'textBlocks': blocks,
        'frames': frames,
        'textMenus': text_menus(),
        'codeScreens': code_screens(),
        'bars': {'about': 'the bar gauges (fund status, missiles, ores): a step is 4 pixels wide and 7 high, at '
                          'most 20 steps; ores step by their unit', 'step': [4, 7], 'maxSteps': 20,
                 'oreUnits': [IMAGE.u16(ORE_ROW_UNITS + 2 * i) for i in range(10)]},
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(data, f, indent=1)
        f.write('\n')
    print('wrote %s: %d windows, %d pop-ups, %d text blocks, %d frames' % (OUT, len(windows), len(popups),
                                                                           len(blocks), len(frames)))


main()
