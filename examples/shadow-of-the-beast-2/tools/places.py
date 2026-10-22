"""Shadow of the Beast II's places: every place's foreground, ground, landscape and screen, and how they connect.

The game keeps one world frame for every place: a map of 32 rows stored by columns at $4D800, the tiles at $515DC,
the ground heights at $5125C, playfield 2's picture at $6DE1C. A place is what the game's set-up routine for it
leaves there: it loads files over what the place before it left (often only some of the tiles, or only some of the
map's columns) and sets the camera, the colours and the scroll. This tool replays those loads in order, from the
new game on, to get each place's memory as the game has it, and writes from it (notes/places.md has the places,
notes/flow.md the game's flow).

    (data/places/karamoon/ is tools/export.py's; this tool writes the other places' folders and places.json.)
    data/places/<place>/tiles.png   the tiles at $515DC, 32 x 32, 16 to a row, tile n at column n % 16, colour
                                    numbers 0 to 7 (as tools/export.py writes them)
    data/places/<place>/map.json    { columns, rows, tiles }: the map at $4D800, tile numbers column by column, 32 to
                                    a column (320 columns, the whole of the world frame; the columns the place owns
                                    are in places.json)
    data/places/<place>/ground.json { first, heights }: for tiles $90 to $C7, the ground's height in each of their 16
                                    two-pixel columns (32: none), as the game works it out ($5458) and changes it
    data/places/<place>/landscape.png  playfield 2's picture (336 x 192, 9 the sky, 0 the land), when the place has one
    data/places/<place>/screen.json tools/export.py's screen() on the place's state (rows, foreground,
                                    heroBehind, heroRows, landscape, as export makes them): the 32
                                    colours the copper sets from each listed screen row down; the foreground's colour
                                    sets (split: the world line where `below` takes over from `above`; `bands`: every
                                    set with the world line it starts at, for places with more than two); the rows
                                    where the foreground is in front of the hero; the landscape's speed (0.25 or
                                    0.5 of the foreground's, 0 when there is none), `vertical` when it also scrolls
                                    up and down, and its phase against the screen's left edge
    data/places.json                { frame, places, start }:
        frame       { screenLeft, screenTop, hero }: how the original's camera (x, y) gives world pixels: the screen's
                    left edge is camera x - screenLeft, its top camera y - screenTop (world pixel 0 is the map's
                    column 0, row 0), the hero's feet are hero[0], hero[1] into the screen
        places      [{ name, number, folder, setup, screenLeft, screenTop, columns, start, facing, landscape, mode, colourTable, gradient,
                      ground, picture, limits, exits }]:
            number      the place's number in the game ($2C9)
            folder      data/places/<folder> (places that differ only in their people share the same pictures)
            screenLeft, screenTop  as the frame's, for this place's camera (the keep's differ)
            setup       the set-up routine's address, as "$xxxx"
            columns     [first, last]: the map's columns the place owns (its own map file's; the hall's from its limits;
                        null for the tower, not known)
            start       the camera [x, y] the set-up puts the hero at, or null when he arrives where he was
            facing      "right", "left" or null (kept)
            landscape   the file of playfield 2's picture, or null
            mode        $2C8: 0 landscape at a quarter speed, 1 at half speed and moving vertically, -1 none
            colourTable the address of the place's foreground colour table ($402), gradient the sky's ($76AC)
            ground      the ground changes made after the heights are worked out (routine addresses)
            picture     { file, palette } shown while the place loads, or null
            limits      { left, right }: the invisible walls ($3B8 to $3C2): camera x where the hero stops, and the
                        camera y range it holds for, or null
            exits       [{ to, kind, at, arrive, code }]: kind "walk" (the camera reaches x, within the y range),
                        "up" (up held there), "teleport" (the camera jumps within the place, arrive { dx, dy }),
                        "event"; arrive "continuous" (same camera) or a camera [x, y]
        start       the place the game starts in

The screens' colours come from states of the game in each place (build/states/place-<name>.state, written by
build/enter.py), since the copper list is built in memory; everything else comes from the files and the program
(file 62's tables, unpacked by tools/runonce.py; the play program on disk 1 at $73B80, which runs at $256).

    ../../tools/amiga/.venv/bin/python -I tools/places.py [--check]

--check compares each place's replayed memory (map, tiles, ground) with the state's.
"""
import json
import os
import pickle
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools', 'gfx'))
import background  # noqa: E402
import export  # noqa: E402
import files  # noqa: E402
import pic  # noqa: E402

DATA = os.path.join(GAME, 'data')
STATES = os.path.join(GAME, 'build', 'states')

# The play program: on disk 1 at $73B80, $9A64 bytes, copied to $256
PROGRAM = (0x73b80, 0x9a64, 0x256)
MAP, HEIGHTS, TILES, LANDSCAPE = 0x4d800, 0x5125c, 0x515dc, 0x6de1c
COLUMNS, ROWS, TILE_COUNT = 320, 32, 200
GROUND_FIRST, GROUND_TILES = 0x90, 56
TABLES = (62, 0x4324c)              # file 62 is at $4324C in play
# Camera to world pixels: the screen's left edge is camera x - $2CF0, its top camera y - $3F00; the hero's feet are
# at x 144, line 128 of the screen (notes/program.md)
SCREEN_LEFT, SCREEN_TOP, HERO_ON_SCREEN = 0x2cf0, 0x3f00, (144, 128)
FLAT_SKY = 0x122                    # the sky's colour where a place writes one colour to all 50 slots ($72E6)
OWNED_BY_EXPORT = ('karamoon',)     # tools/export.py writes that folder; this tool lists the place in places.json


# ---- the ground's changes, as the program makes them (addresses of the heights table, 16 bytes a tile) ----

def program_bytes(at, n):
    disk = open(files.DISKS[0], 'rb').read()
    base = PROGRAM[0] - PROGRAM[2]
    return disk[base + at:base + at + n]


def ground_549e(mem):
    """$549E (the outside of Karamoon): tile $90 and $9D columns 6-8 at 6, $9E columns 6-8 at 3, $91 and $92 flat."""
    mem[0x51262:0x51265] = b'\x06' * 3
    mem[0x51332:0x51335] = b'\x06' * 3
    mem[0x51342:0x51345] = b'\x03' * 3
    mem[0x5126c:0x5128c] = bytes(32)


def ground_54d8(mem):
    """$54D8: tiles $99 and $9A take $AD's and $AE's heights; $9B to $9D flat."""
    mem[0x512ec:0x5130c] = mem[0x5142c:0x5144c]
    mem[0x5130c:0x5133c] = bytes(48)


def ground_54fe(mem):
    """$54FE: heights from the table at $5544 for tiles $9D to $9F, $A5, $B7, $90, $A6, $A7, $AE, $AF; $A3 flat."""
    t = program_bytes(0x5544, 160)
    for at, lo, hi in ((0x5132c, 0, 48), (0x513ac, 48, 64), (0x514cc, 64, 80), (0x5125c, 80, 96), (0x513bc, 96, 128),
                       (0x5143c, 128, 160)):
        mem[at:at + hi - lo] = t[lo:hi]
    mem[0x5139c:0x513ac] = bytes(16)


def ground_55e4(mem):
    """$55E4: slopes from the table at $5600 for tiles $9E (rising) and $A6."""
    t = program_bytes(0x5600, 64)
    mem[0x5133c:0x5134c] = t[0:16]
    mem[0x513bc:0x513cc] = t[32:48]


def ground_5640(mem):
    """$5640: slopes from the table at $5600 for tiles $9C, $9E, $A3 and $A6."""
    t = program_bytes(0x5600, 64)
    mem[0x5131c:0x5132c] = t[16:32]
    mem[0x5133c:0x5134c] = t[0:16]
    mem[0x5139c:0x513ac] = t[48:64]
    mem[0x513bc:0x513cc] = t[32:48]


def ground_7052(mem):
    """$7052 (entering the plains from Karamoon): tile $92 flat while $B99 is clear."""
    mem[0x5127c:0x5128c] = bytes(16)


GROUND = {'$549E': ground_549e, '$54D8': ground_54d8, '$54FE': ground_54fe, '$55E4': ground_55e4,
          '$5640': ground_5640, '$7052': ground_7052}


def heights(mem):
    """$5458: for each of tiles $90 to $C7 and each of its 16 two-pixel columns, the first line from the top with a
    pixel in the column's right-hand pixel in any of the three planes, 32 when there is none."""
    out = bytearray()
    for t in range(GROUND_TILES):
        tile = TILES + (GROUND_FIRST + t) * 0x180
        for bit in range(30, -1, -2):
            h = 0
            while h < 32:
                a = tile + h * 12
                if any((struct.unpack('>I', mem[a + 4 * p:a + 4 * p + 4])[0] >> bit) & 1 for p in range(3)):
                    break
                h += 1
            out.append(h)
    mem[HEIGHTS:HEIGHTS + len(out)] = out


# ---- the places ----
#
# Each: its number ($2C9), its set-up routine, the place it is entered from (its memory is the base), and what the
# set-up does in order: ('load', file, address) for a file read there (unpacked), ('heights',) for $5458, a ground
# routine's name, ('landscape',) for $5418 (playfield 2 copied from $6DE1C), ('clear',) for playfield 2 cleared.

PLACES = [
    dict(name='karamoon', pointer=0xebe6, number=1, setup=0x246e, base=None, folder='karamoon', columns=(0, 319),
         steps=[('load', 18, TILES), ('load', 19, MAP), ('load', 20, 0x2afbe), ('load', 21, 0xac00),
                ('load', 23, 0x29654), ('load', 22, LANDSCAPE), ('heights',), ('$549E',), ('landscape',)],
         start=(0x40e0, 0x3fc0), facing='right', mode=0, colours=0x4422e, gradient=0x44e90, picture=None,
         state='karamoon', exits=[
             dict(to='crags', kind='walk', at={'x': 0x3b50}, arrive='continuous', code='$6F38 -> $707E'),
             dict(to='plains', kind='walk', at={'x': 0x5020}, arrive='continuous', code='$6F42 -> $6F5E'),
             dict(to='goblins', kind='walk', at={'x': 0x4884, 'y': [0x40b0, 0x7fff]}, arrive=(0x4840, 0x4160),
                  code='$6F4A -> $714A'),
             dict(to='lake', kind='water', at={'x': 0x51aa, 'y': [0x41c0, 0x7fff]}, arrive=(0x40e0, 0x3fc0),
                  code='$9050 -> $73B6')]),
    dict(name='crags', number=3, setup=0x707e, base='karamoon', folder='crags', columns=(0, 115),
         steps=[('load', 24, TILES), ('load', 25, 0x5a5dc), ('heights',), ('$54FE',), ('load', 26, 0x2d2e0),
                ('load', 27, 0xaa00)],
         start=None, facing=None, mode=None, colours=None, gradient=None, picture=None, state='caves', exits=[
             dict(to='karamoon', kind='walk', at={'x': 0x3b90}, arrive='continuous', code='$7810 -> $784A'),
             dict(to='barloom', kind='walk', at={'x': 0x348e, 'y': [0, 0x40cf]}, arrive='continuous',
                  code='$7818 -> $78F4'),
             dict(to='hall', kind='walk', at={'x': 0x3a10, 'y': [0x41e1, 0x7fff]}, arrive=(0x3b60, 0x4240),
                  code='$7FAE -> $7FFC'),
             dict(to='keep', kind='up', at={'x': [0x2fe0, 0x2ff8], 'y': 0x4180}, arrive=(0x4000, 0x4000),
                  code='$7F78 -> $87E2')]),
    dict(name='hall', pointer=0xe67a, number=3, setup=0x7ffc, base='crags', folder='hall', columns=(118, 138),
         steps=[('load', 33, 0x5a5dc), ('load', 34, 0x5e1dc), ('load', 35, 0x61ddc), ('load', 32, LANDSCAPE),
                ('landscape',), ('heights',)],
         start=(0x3b60, 0x4240), facing=None, mode=1, colours=0x44408, gradient=0x44ecc, picture=None,
         limits={'left': (0x3bc0, 0x4080, 0x41e6), 'right': (0x3d2a, 0x40e0, 0x4180)}, state='pm', exits=[
             dict(to='crags', kind='walk', at={'x': 0x3b30, 'y': [0x41e1, 0x7fff]}, arrive=(0x39c0, 0x4240),
                  code='$7FBA -> $8114 (tiles 96 on from file 25 again, the landscape file 22, colours $443C6)')]),
    dict(name='barloom', number=4, setup=0x78f4, base='crags', folder='crags', columns=(0, 115),
         steps=[('load', 28, 0x32a4c), ('load', 29, 0x2ab3c), ('load', 30, 0xa300), ('load', 23, 0x291d2)],
         start=None, facing=None, mode=None, colours=None, gradient=None, picture=None, state=None, exits=[
             dict(to='crags', kind='walk', at={'x': 0x367e, 'y': [0x3680, 0x40cf]}, arrive='continuous',
                  code='$782C -> $79B4'),
             dict(to='tower', kind='walk', at={'x': [0x34b0, 0x34c0], 'y': [0, 0x3e60]}, arrive=(0x3f80, 0x4220),
                  code='$822C (the hero walks in 8 steps)')]),
    dict(name='tower', pointer=0xea99, number=4, setup=0x822c, base='barloom', folder='tower', columns=None,
         steps=[('load', 31, 0x5a5dc), ('load', 32, LANDSCAPE), ('landscape',)],
         start=(0x3f80, 0x4220), facing=None, mode=1, colours=0x4445e, gradient=0x44ecc, picture=None,
         state=None, screen_like='pm', exits=[
             dict(to='barloom', kind='walk', at={'x': [0x3f8c, 0x3f96], 'y': 0x4222}, arrive=(0x34a0, 0x3e80),
                  code='$8380 (tiles 96 on from file 25, landscape 22, colours $4444A; the hero walks 12 steps)')]),
    dict(name='goblins', pointer=0xf353, number=2, setup=0x714a, base='karamoon', folder='goblins', columns=(120, 239),
         steps=[('load', 2, TILES), ('load', 3, 0x4e700), ('load', 4, LANDSCAPE), ('load', 5, 0x2e248),
                ('load', 0, 0xa800), ('heights',), ('$54D8',), ('landscape',)],
         start=(0x4840, 0x4160), facing=None, mode=1, colours=0x442e6, gradient=FLAT_SKY,
         picture={'file': 1, 'palette': 0x44efe}, state='p2', exits=[
             dict(to='karamoon', kind='walk', at={'x': 0x489e}, arrive=(0x48a0, 0x4120),
                  code='$7B22 (picture 1 again; colours $7D44: the lower set everywhere)')]),
    dict(name='plains', number=6, setup=0x6f5e, base='karamoon', folder='plains', columns=(0, 149),
         steps=[('load', 47, 0x55ddc), ('load', 46, MAP), ('load', 44, 0x2e6ec), ('load', 45, 0xac00),
                ('heights',), ('$7052',)],
         start=None, facing=None, mode=None, colours=None, gradient=None, picture=None, state='p6', exits=[
             dict(to='karamoon', kind='walk', at={'x': 0x4fe0}, arrive='continuous', code='$76CC -> $76EA'),
             dict(to='plains-east', kind='teleport', at={'x': 0x3e60}, arrive={'dx': 0x1a0, 'dy': 0},
                  code='$76D4 -> $77A0 (tiles 80 on from file 52)'),
             dict(to='plains', kind='teleport', at={'x': 0x5360}, arrive={'dx': 0x2d20 - 0x5360, 'dy': -0x120},
                  code='$856C -> $85E2'),
             dict(to='plains', kind='teleport', at={'x': 0x2d00}, arrive={'dx': 0x5340 - 0x2d00, 'dy': 0x120},
                  code='$8572 -> $85FC'),
             dict(to='pit', kind='walk', at={'x': 0x409a}, arrive=(0x4220, 0x40c0), code='$85D2 -> $86F8'),
             dict(to='lake', kind='water', at={'x': 0x51aa, 'y': [0x41c0, 0x7fff]}, arrive=(0x40e0, 0x3fc0),
                  code='$9050 -> $73B6'),
             dict(to='plains', kind='event', at={'talk': 'file 45, $D880'}, arrive=(0x2dc0, 0x3fc0),
                  code='$C02 -> $7510 (picture 40, colours $44478)'),
             dict(to='ending', kind='event', at={'flag': '$458'}, arrive=None, code='$8560 -> $84A4')]),
    dict(name='plains-east', number=6, setup=0x77a0, base='plains', folder='plains-east', columns=(150, 249),
         steps=[('load', 52, 0x58ddc)],
         start=None, facing=None, mode=None, colours=None, gradient=None, picture=None, state='p6e', exits=[
             dict(to='plains', kind='teleport', at={'x': 0x3fd0}, arrive={'dx': -0x1a0, 'dy': 0},
                  code='$76DE -> $77D4 (tiles 48 on from file 47)')]),
    dict(name='pit', pointer=0xed2e, number=6, setup=0x86f8, base='plains-east', folder='pit', columns=(166, 249),
         steps=[('heights',), ('$5640',), ('clear',)],
         start=(0x4220, 0x40c0), facing=None, mode=-1, colours=0x445b4, gradient=None, picture=None,
         limits={'left': (0x41dc, 0, 0x7fff), 'right': None}, state='pq', exits=[]),
    dict(name='lake', pointer=0xebe6, number=7, setup=0x73b6, base='plains', folder='lake', columns=(130, 229),
         steps=[('load', 41, 0x5955c), ('load', 42, 0x4e840), ('load', 43, LANDSCAPE), ('heights',), ('landscape',)],
         start=(0x40e0, 0x3fc0), facing=None, mode=None, colours=0x445ce, gradient=0x44eae,
         picture={'file': 40, 'palette': 0x44f56}, state='p7', exits=[]),
    dict(name='keep', pointer=0xe45a, number=10, setup=0x87e2, base='crags', folder='keep', columns=(70, 119),
         steps=[('load', 37, TILES), ('load', 38, 0x5f9dc), ('load', 39, 0x4e0c0), ('heights',), ('$55E4',),
                ('clear',)],
         start=(0x4000, 0x4000), facing=None, mode=-1, colours=0x443ac, gradient=None,
         picture={'file': 36, 'palette': 0x44f18}, state='p10', exits=[
             dict(to='crags', kind='up', at={'x': [0x3ff4, 0x400e], 'y': 0x4000}, arrive=(0x2fe0, 0x4180),
                  code='$87C0 -> $8954 (picture 36; files 24, 25, 19, 26, 22 again; facing right)')]),
]


def simulate():
    """Each place's memory after its set-up: {name: (memory, landscape file or None)}."""
    out = {}
    for place in PLACES:
        if place['base']:
            mem, at_landscape, shown = out[place['base']]
            mem = bytearray(mem)
        else:
            mem, at_landscape, shown = bytearray(0x80000), None, None
        for step in place['steps']:
            if step[0] == 'load':
                _, n, at = step
                data = files.unpacked(n)
                mem[at:at + len(data)] = data
                if at == LANDSCAPE:
                    at_landscape = n
            elif step[0] == 'heights':
                heights(mem)
            elif step[0] == 'landscape':
                shown = at_landscape
            elif step[0] == 'clear':
                shown = None
            else:
                GROUND[step[0]](mem)
        out[place['name']] = (mem, at_landscape, shown)
    return out


def table_word(at):
    """A word of the play's tables: file 62's block at $4324C, or the program."""
    block = files.unpacked(TABLES[0])
    if TABLES[1] <= at < TABLES[1] + len(block):
        return struct.unpack('>H', block[at - TABLES[1]:at - TABLES[1] + 2])[0]
    return struct.unpack('>H', program_bytes(at, 2))[0]


def colour_table(at):
    """A place's foreground colour table ($402, read by $8FE8): the top set (7 colours), then twice a world line
    (camera y, $7FFF none), a kind (0: colours 1 to 7; else colours 10 to 15) and the set that starts there:
    [(camera y or None, kind, colours)]."""
    long = lambda a: (table_word(a) << 16) | table_word(a + 2)
    bands = [(None, 0, [table_word(long(at) + 2 * i) for i in range(7)])]
    a = at + 4
    for _ in range(2):
        line, kind, sets = table_word(a), table_word(a + 2), long(a + 4)
        a += 8
        if line == 0x7fff or not sets:
            break
        bands.append((line, kind, [table_word(sets + 2 * i) for i in range(6 if kind else 7)]))
    return bands


def gradient(at):
    """The sky's 25 colours ($76AC copies them into the copper)."""
    return [table_word(at + 2 * i) for i in range(25)]


def state_memory(name):
    path = os.path.join(STATES, 'place-%s.state' % name)
    if name == 'karamoon':
        path = os.path.join(STATES, 'go600.state')
    if not os.path.exists(path):
        return None
    return pickle.load(open(path, 'rb'))['mem']


def screen(mem, bands, mode):
    """screen.json from a state's memory: tools/export.py's screen() on it (whatever shape that has), with this
    place's own foreground colour table and landscape speed, plus `foreground.bands` and `landscape.vertical`."""
    dump = os.path.join(GAME, 'build', 'placedumps', 'screen.bin')
    os.makedirs(os.path.dirname(dump), exist_ok=True)
    open(dump, 'wb').write(bytes(mem))
    out = export.screen({'dump': dump, 'map_at': MAP})
    word = lambda a: struct.unpack('>H', mem[a:a + 2])[0]
    column = (struct.unpack('>I', mem[0x2c2:0x2c6])[0] - MAP) // ROWS
    fine = word(0x2be) & 31
    left = (column + (4 if fine > 16 else 5)) * 32 + fine - export.GROUND_X_ON_SCREEN
    shown = (8 * word(export.LANDSCAPE_OFFSET) + 16 - word(export.LANDSCAPE_DELAY)) % export.LANDSCAPE_W
    world = lambda y: y - export.CAMERA_Y_ROW8 + 8 * 32
    pf1 = [b for b in bands if b[1] == 0]
    speed = {0: 0.25, 1: 0.5}.get(mode, 0)
    out['foreground'].update({
        'split': world(pf1[1][0]) if len(pf1) > 1 else COLUMNS * 32, 'above': pf1[0][2],
        'below': pf1[1][2] if len(pf1) > 1 else pf1[0][2],
        'bands': [{'from': None if y is None else world(y), 'colours': c, 'first': 10 if kind else 1}
                  for y, kind, c in bands]})
    out['landscape'].update({'speed': speed, 'vertical': mode == 1,
                             'phase': (shown - int(left * speed)) % export.LANDSCAPE_W if speed else 0})
    return out

def frame(place):
    """The place's screenLeft and screenTop: the screen's left edge is camera x - screenLeft, its top camera y -
    screenTop. Most set-ups put the map pointer ($2C2) where the camera puts it in the first place's frame; the
    keep's ($87E2) puts it 54 columns left and 18 rows down of that."""
    by_name = {p['name']: p for p in PLACES}
    while place.get('pointer') is None and place['base']:
        place = by_name[place['base']]
    x, y = place['start']
    index = 0x40000 + place['pointer'] - MAP
    column, row = divmod(index, ROWS)
    columns, rows = column - ((x - 0x4000) >> 5) - 152, row - ((y - 0x4000) >> 5) - 8
    return SCREEN_LEFT - columns * 32, SCREEN_TOP - rows * 32


def hexes(v):
    return '$%04X' % v


def resolved(place, key):
    """A set-up's value, or the one it keeps from the place it is entered from."""
    by_name = {p['name']: p for p in PLACES}
    while place[key] is None and place['base']:
        place = by_name[place['base']]
    return place[key]


def check(place, mem, state):
    """The replayed memory against the state's: (map, tiles, heights) bytes that differ."""
    regions = ((MAP, COLUMNS * ROWS), (TILES, TILE_COUNT * 0x180), (HEIGHTS, GROUND_TILES * 16))
    return [sum(1 for i in range(n) if mem[at + i] != state[at + i]) for at, n in regions]


def main(argv):
    memories = simulate()
    written = {}
    out = []
    for place in PLACES:
        mem, _, shown = memories[place['name']]
        mode = resolved(place, 'mode')
        table = resolved(place, 'colours')
        folder = os.path.join(DATA, 'places', place['folder'])
        state_name = place['state'] or next((p['state'] for p in PLACES if p['folder'] == place['folder']
                                             and p['state']), None)
        state = state_memory(state_name) if state_name else None
        if '--check' in argv and place['state'] and state is not None:
            print('%s: map, tiles, ground bytes differing from the state: %s' % (place['name'], check(place, mem, state)))
        if place['folder'] in OWNED_BY_EXPORT:
            written[place['folder']] = True
        if place['folder'] not in written:
            os.makedirs(folder, exist_ok=True)
            tiles = bytes(mem[TILES:TILES + TILE_COUNT * 0x180])
            w, h, pixels, count = export.tiles_sheet(tiles)
            bands = colour_table(table)
            pic.png_indexed(os.path.join(folder, 'tiles.png'), w, h, pixels, [0] + bands[0][2])
            json.dump({'columns': COLUMNS, 'rows': ROWS, 'tiles': list(mem[MAP:MAP + COLUMNS * ROWS])},
                      open(os.path.join(folder, 'map.json'), 'w'), separators=(',', ':'))
            ground = mem[HEIGHTS:HEIGHTS + GROUND_TILES * 16]
            json.dump({'first': GROUND_FIRST, 'heights': [list(ground[t * 16:t * 16 + 16]) for t in range(GROUND_TILES)]},
                      open(os.path.join(folder, 'ground.json'), 'w'), separators=(',', ':'))
            landscape = os.path.join(folder, 'landscape.png')
            if shown is not None and mode != -1:
                pic.png_indexed(landscape, export.LANDSCAPE_W, export.LANDSCAPE_H,
                                export.landscape(files.unpacked(shown)), [0] * export.SKY + [0xfff])
            elif os.path.exists(landscape):
                os.remove(landscape)
            like = place['state'] is None and place.get('screen_like')
            if like:
                # No state of the game in this place: the screen of one with the same landscape, sky and mode,
                # its foreground colours replaced by this place's (its table has no split)
                state = state_memory(like)
            if state is not None:
                out_screen = screen(state, bands, mode)
                if like:
                    for row in out_screen['rows']:
                        row[1][1:8] = bands[0][2]
                json.dump(out_screen, open(os.path.join(folder, 'screen.json'), 'w'), separators=(',', ':'))
            written[place['folder']] = True
            print('%s: %d tiles, map %d x %d, landscape %s, screen from %s' % (
                place['folder'], count, COLUMNS, ROWS, shown if mode != -1 else None, state_name))
        limits = place.get('limits')
        grad = resolved(place, 'gradient') if mode != -1 else None
        left, top = frame(place)
        out.append({
            'name': place['name'], 'number': place['number'], 'folder': place['folder'], 'setup': hexes(place['setup']),
            'screenLeft': left, 'screenTop': top,
            'columns': list(place['columns']) if place['columns'] else None,
            'start': list(place['start']) if place['start'] else None, 'facing': place['facing'],
            'landscape': shown if mode != -1 else None, 'mode': mode,
            'colourTable': hexes(table), 'gradient': None if grad is None else
            ({'flat': FLAT_SKY} if grad == FLAT_SKY else {'table': hexes(grad), 'colours': gradient(grad)}),
            'ground': [s[0] for s in place['steps'] if s[0].startswith('$')],
            'picture': None if not place['picture'] else {'file': place['picture']['file'],
                                                          'palette': hexes(place['picture']['palette'])},
            'limits': None if not limits else {
                side: None if not v else {'x': v[0], 'y': [v[1], v[2]]} for side, v in limits.items()},
            'exits': [dict(e, arrive=list(e['arrive']) if isinstance(e['arrive'], tuple) else e['arrive'])
                      for e in place['exits']],
        })
    doc = {'frame': {'screenLeft': SCREEN_LEFT, 'screenTop': SCREEN_TOP, 'hero': list(HERO_ON_SCREEN)},
           'places': out, 'start': 'karamoon'}
    json.dump(doc, open(os.path.join(DATA, 'places.json'), 'w'), separators=(',', ':'))
    print('places.json: %d places' % len(out))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
