"""Shadow of the Beast II's data for the remake, written into data/ from the game's own files (tools/files.py).

Pictures are palette PNGs whose pixels are the colour numbers of the Amiga's 32-colour display (the remake shows them
through the copper's palettes): the foreground's tiles 0 to 7 (playfield 1), the hero 17 to 19 (sprite pair 0) with
0 clear.

    data/places/<place>/tiles.png   the place's foreground tiles, 32 x 32, 16 to a row, tile n at column n % 16
    data/places/<place>/map.json    { columns, rows, tiles }: the tile numbers column by column, 32 to a column
    data/places/<place>/ground.json { first, heights }: for each ground tile from `first` on, the height of the
                                    ground in each of its 16 two-pixel columns, from the tile's top (32: none)
    data/places/<place>/landscape.png  playfield 2's distant landscape: 9 the sky, 0 the land
    data/places/<place>/screen.json { rows, foreground, heroBehind, landscape }: the 32 colours the copper sets from
                                    each listed screen row down (the sky, the sprites', the text strip's); the
                                    foreground's two colour sets (1 to 7) and the world line they change at; the
                                    screen rows where the foreground is in front of the hero; the rows his colours
                                    (17 to 19) are his own in; the landscape's speed and where it starts
    data/hero.png                   the hero's frames, 32 x 51, 8 to a row, in the order of the game's file
    data/death.png                  his dying frames ($4E00), each its own height, all ending on his feet's line,
                                    drawn here at the bottom of 32 x 51 cells, side by side (facing right)
    data/panel/flask.png            the flask of energy, full then empty, 32 x 41 each (sprite colours 1 to 3)
    data/panel/items.png            the items' icons, 16 x 20, in a row (sprite colours 1 to 3)
    data/panel/arrow.png            the arrow under the chosen item, 16 x 6 (sprite colours 1 to 3)
    data/panel/panel.json           { flask, slots, arrow, text }: where each is on the screen, and the text's colours
    data/font.json                  { first, height, glyphs }: the text strip's font, each glyph its rows of bits
    data/mace.png, data/mace.json   the hero's mace (file 59): the spiked ball and three links of its chain facing
                                    right, then left, 16 wide, side by side; { frames: [{ x, y, w, h }], right, left }

The screen's colours come from the game's memory in play in the place (`dump`, a chip memory dump written by the
kit), since the tables the place copies into the copper are in files that unpack themselves when run.

    ../../tools/amiga/.venv/bin/python -I tools/export.py
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools', 'gfx'))
import background  # noqa: E402
import files  # noqa: E402
import pic  # noqa: E402
from planar import decode, decode_sprite, side_by_side  # noqa: E402

DATA = os.path.join(GAME, 'data')

# Each place: its tileset and map files, the foreground's colours the copper gives it at the top of the screen (used
# only to preview the pictures; the remake takes its palettes from the place's copper), and the changes the game
# makes by hand to the ground heights it works out from the tiles: (tile, first column, heights), heights None for a
# tile whose 16 heights are all 0 (ground at its top).
PLACES = {
    'karamoon': {
        'tiles': 18, 'map': 19, 'colours': [0x000, 0x344, 0x233, 0x122, 0x011, 0x221, 0x432, 0x544],
        'ground': [(0x90, 6, [6, 6, 6]), (0x9d, 6, [6, 6, 6]), (0x9e, 6, [3, 3, 3]), (0x91, 0, None), (0x92, 0, None)],
        'landscape': 22, 'dump': os.path.join(GAME, 'build', 'go600.bin'), 'map_at': 0x4d800,
    },
}
# In memory in play: the copper list, the foreground's two colour sets, the world line they change at, the camera
# (x, y) and the map pointer
COPPER, FOREGROUND_SETS, FOREGROUND_SPLIT = 0xc22, 0x44d36, 0x2e8
CAMERA_X, MAP_POINTER = 0x2be, 0x2c2
# The camera's y at the top of the map's row 8; the screen's left edge is this far left of the ground's point
CAMERA_Y_ROW8 = 0x4000
GROUND_X_ON_SCREEN = 144
# Playfield 2's scroll in memory: its byte offset and fine delay
LANDSCAPE_OFFSET, LANDSCAPE_DELAY = 0x2ce, 0x2da
LANDSCAPE_W, LANDSCAPE_H = 336, 192
SKY = 9
SCREEN_ROWS = 208
# The panel: the flask (file 56: the full flask's two sprites, then the empty's), the icons (file 60), the item
# slots' and the arrow's sprites (the tail of file 55, from $4D694 where it is loaded at $46FB4), the font (file 58)
FLASK, ICONS, HERO_AT, SLOTS_AT, FONT = 56, 60, 0x46fb4, 0x4d694, 58
FLASK_H, ICON_W, ICON_H, SLOT_BYTES = 41, 16, 20, 0x54
# The mace (file 59, loaded at $42000): the ball (18 lines) and three links (4 lines), sprite blocks with their
# control words, facing right from $42000 and left from $42088
MACE, MACE_AT = 59, 0x42000
MACE_PIECES = {'right': [(0x42000, 18), (0x4204c, 4), (0x42060, 4), (0x42074, 4)],
              'left': [(0x42088, 18), (0x420d4, 4), (0x420e8, 4), (0x420fc, 4)]}
# The text strip: its colours by line ($2DA4: seven at a time from an offset that slides along it to fade)
TEXT_COLOURS, TEXT_COLOURS_N = 0x2da4, 14
# The tiles that are ground (the game works out heights for these 56)
GROUND_FIRST, GROUND_TILES = 0x90, 56
HERO = {'file': 55, 'frames': 64, 'width': 32, 'height': 51, 'colours': [0x000, 0x840, 0x520, 0x300]}
# His dying frames: ten entries of the table at $4E00 (in memory), each a word (the sprite's address less $40000) and
# the two sprites' control words; the second sprite $D0 on
DEATH, DEATH_N, SPRITE_BYTES = 0x4e00, 10, 0xd0

TILE = 32
TILE_BYTES = 0x180
MAP_ROWS = 32
SHEET_COLUMNS = 16


def unpacked(n):
    """A file of the game, unpacked."""
    disks = [open(p, 'rb').read() for p in files.DISKS]
    for number, disk, offset, size, run in files.table():
        if number == n:
            data = disks[disk][offset:offset + size]
            return files.unpack_any(data) or data
    raise KeyError(n)


def tiles_sheet(data):
    """The tileset as one picture of colour numbers: (width, height, indices)."""
    count = len(data) // TILE_BYTES
    rows = (count + SHEET_COLUMNS - 1) // SHEET_COLUMNS
    w, h = SHEET_COLUMNS * TILE, rows * TILE
    out = bytearray(w * h)
    for t in range(count):
        pixels = decode(data, TILE, TILE, 3, 'lines', t * TILE_BYTES)
        ox, oy = (t % SHEET_COLUMNS) * TILE, (t // SHEET_COLUMNS) * TILE
        for y in range(TILE):
            out[(oy + y) * w + ox:(oy + y) * w + ox + TILE] = bytes(pixels[y])
    return w, h, bytes(out), count


def ground(data, changes):
    """The ground's heights, as the game works them out ($5458): for each ground tile and each of its 16 two-pixel
    columns, the first line from the top with a pixel set in any plane in its right-hand pixel (32 when the column is empty); then the
    place's own changes ($549E for the first place)."""
    heights = []
    for t in range(GROUND_FIRST, GROUND_FIRST + GROUND_TILES):
        pixels = decode(data, TILE, TILE, 3, 'lines', t * TILE_BYTES)
        row = []
        for column in range(16):
            x = column * 2 + 1
            h = next((y for y in range(TILE) if pixels[y][x]), TILE)
            row.append(h)
        heights.append(row)
    for tile, first, values in changes:
        row = heights[tile - GROUND_FIRST]
        if values is None:
            row[:] = [0] * 16
        else:
            row[first:first + len(values)] = values
    return heights


def screen(place):
    """The place's screen: its colours, the sky's by row, the foreground's sets and where they change, the rows the
    hero is behind the foreground, and the landscape's phase against the camera."""
    mem = open(place['dump'], 'rb').read()
    word = lambda a: struct.unpack('>H', mem[a:a + 2])[0]
    rows = background.by_row(background.copper(mem, COPPER))
    by_row = []
    for r in range(SCREEN_ROWS):
        if not by_row or by_row[-1][1] != rows[r][0]:
            by_row.append([r, list(rows[r][0])])
    behind = [r for r in range(SCREEN_ROWS) if rows[r][1] & 7 == 0 and r < 192]
    own = [r for r in range(SCREEN_ROWS) if rows[r][0][17:20] == HERO['colours'][1:]]
    sets = [word(FOREGROUND_SETS + i * 2) for i in range(14)]
    # The screen's left edge in the world, from the map pointer and the camera
    column = (struct.unpack('>I', mem[MAP_POINTER:MAP_POINTER + 4])[0] - place['map_at']) // MAP_ROWS
    fine = word(CAMERA_X) & 31
    left = (column + (4 if fine > 16 else 5)) * TILE + fine - GROUND_X_ON_SCREEN
    split = word(FOREGROUND_SPLIT) - CAMERA_Y_ROW8 + 8 * TILE
    shown = (8 * word(LANDSCAPE_OFFSET) + 16 - word(LANDSCAPE_DELAY)) % LANDSCAPE_W
    return {
        'rows': by_row,
        'foreground': {'split': split, 'above': sets[:7], 'below': sets[7:]},
        'heroBehind': [behind[0], behind[-1] + 1] if behind else [0, 0],
        'heroRows': [own[0], own[-1] + 1],
        'landscape': {'width': LANDSCAPE_W, 'speed': 0.25, 'phase': (shown - left // 4) % LANDSCAPE_W}
    }


def landscape(data):
    """Playfield 2's picture, one plane: the sky (colour 9) where a bit is set, the land (0) where not."""
    pixels = decode(data, LANDSCAPE_W, LANDSCAPE_H, 1, 'planes', row_bytes=LANDSCAPE_W // 8)
    return bytes(SKY if v else 0 for line in pixels for v in line)


def panel(mem):
    """The panel's pictures, places and the text's colours: (flask, icons, arrow rows, panel.json)."""
    word = lambda a: struct.unpack('>H', mem[a:a + 2])[0]
    flask_file = unpacked(FLASK)
    halves = [decode_sprite(flask_file, FLASK_H, i * FLASK_H * 4, header=False) for i in range(4)]
    flask = side_by_side([side_by_side(halves[0:2]), side_by_side(halves[2:4])])
    icons_file = unpacked(ICONS)
    icons = side_by_side([decode_sprite(icons_file, ICON_H, i * ICON_H * 4, header=False)
                          for i in range(len(icons_file) // (ICON_H * 4))])
    tail = unpacked(HERO['file'])[SLOTS_AT - HERO_AT:]
    slots = [background.sprite_at(tail, i * SLOT_BYTES)[0] for i in range(4)]
    arrow_place, arrow = background.sprite_at(tail, 4 * SLOT_BYTES)
    layout = {
        'flask': {'x': 5, 'y': 150},
        'slots': [{'x': p['x'], 'y': p['row']} for p in sorted(slots, key=lambda p: p['x'])],
        'arrow': {'x': arrow_place['x'], 'y': arrow_place['row']},
        'text': {'rows': [193, 201], 'columns': 36, 'left': -8,
                 'colours': [word(TEXT_COLOURS + i * 2) for i in range(TEXT_COLOURS_N)]}
    }
    return flask, icons, arrow, layout


def mace():
    """The mace's pieces side by side, and their atlas: (rows, { frames, right, left })."""
    data = unpacked(MACE)
    pieces, frames, ways = [], [], {}
    for way, blocks in MACE_PIECES.items():
        ways[way] = []
        for at, h in blocks:
            ways[way].append(len(frames))
            frames.append({'x': len(frames) * 16, 'y': 0, 'w': 16, 'h': h})
            pieces.append(decode_sprite(data, h, at - MACE_AT))
    return side_by_side(pieces), dict(frames=frames, **ways)


def font():
    """The text strip's font: characters from $20 on, 8 x 7, each glyph its rows of bits."""
    data = unpacked(FONT)
    return {'first': 0x20, 'height': 7, 'glyphs': [list(data[g * 7:g * 7 + 7]) for g in range(len(data) // 7)]}


def death(mem):
    """His dying frames as the game shows them, each at the bottom of a 32 x 51 cell, side by side."""
    heads = [struct.unpack('>HII', mem[DEATH + i * 10:DEATH + i * 10 + 10]) for i in range(DEATH_N)]
    hero_file = unpacked(HERO['file'])
    cells = []
    for at, ctl0, ctl1 in heads:
        start, stop = ctl0 >> 24, (ctl0 >> 8) & 0xff
        h = stop - start
        address = 0x40000 + at
        halves = [decode_sprite(hero_file, h, address + k * SPRITE_BYTES - HERO_AT) for k in range(2)]
        picture = side_by_side(halves)
        cells.append([[0] * HERO['width'] for _ in range(HERO['height'] - h)] + [[16 + v if v else 0 for v in r] for r in picture])
    return side_by_side(cells)


def write_rows(path, rows, palette, transparent=0):
    pic.png_indexed(path, len(rows[0]), len(rows), bytes(v for r in rows for v in r), palette, transparent=transparent)


def hero_sheet(data, spec):
    """The hero's frames, each two sprites side by side (control words, then per line two data words), as one
    picture of colour numbers 17 to 19, 0 where nothing is drawn."""
    fw, fh, n = spec['width'], spec['height'], spec['frames']
    half = 4 + fh * 4
    per_row = 8
    w, h = per_row * fw, ((n + per_row - 1) // per_row) * fh
    out = bytearray(w * h)
    for f in range(n):
        base = f * half * 2
        ox, oy = (f % per_row) * fw, (f // per_row) * fh
        for s in range(2):
            a = base + s * half + 4
            for y in range(fh):
                da = (data[a + y * 4] << 8) | data[a + y * 4 + 1]
                db = (data[a + y * 4 + 2] << 8) | data[a + y * 4 + 3]
                for x in range(16):
                    v = ((da >> (15 - x)) & 1) | (((db >> (15 - x)) & 1) << 1)
                    out[(oy + y) * w + ox + s * 16 + x] = 16 + v if v else 0
    return w, h, bytes(out)


def main():
    for name, place in PLACES.items():
        folder = os.path.join(DATA, 'places', name)
        os.makedirs(folder, exist_ok=True)
        tileset = unpacked(place['tiles'])
        w, h, pixels, count = tiles_sheet(tileset)
        json.dump({'first': GROUND_FIRST, 'heights': ground(tileset, place['ground'])},
                  open(os.path.join(folder, 'ground.json'), 'w'), separators=(',', ':'))
        pic.png_indexed(os.path.join(folder, 'tiles.png'), w, h, pixels, place['colours'])
        tiles = list(unpacked(place['map']))
        columns = len(tiles) // MAP_ROWS
        json.dump({'columns': columns, 'rows': MAP_ROWS, 'tiles': tiles}, open(os.path.join(folder, 'map.json'), 'w'),
                  separators=(',', ':'))
        pic.png_indexed(os.path.join(folder, 'landscape.png'), LANDSCAPE_W, LANDSCAPE_H,
                        landscape(unpacked(place['landscape'])), [0] * SKY + [0xfff])
        json.dump(screen(place), open(os.path.join(folder, 'screen.json'), 'w'), separators=(',', ':'))
        print('%s: %d tiles, map %d x %d' % (name, count, columns, MAP_ROWS))
    folder = os.path.join(DATA, 'panel')
    os.makedirs(folder, exist_ok=True)
    flask, icons, arrow, layout = panel(open(PLACES['karamoon']['dump'], 'rb').read())
    sprite_colours = [0x000, 0xa99, 0x820, 0x500]
    write_rows(os.path.join(folder, 'flask.png'), flask, sprite_colours)
    write_rows(os.path.join(folder, 'items.png'), icons, sprite_colours)
    write_rows(os.path.join(folder, 'arrow.png'), arrow, sprite_colours)
    json.dump(layout, open(os.path.join(folder, 'panel.json'), 'w'), separators=(',', ':'))
    json.dump(font(), open(os.path.join(DATA, 'font.json'), 'w'), separators=(',', ':'))
    rows, atlas = mace()
    write_rows(os.path.join(DATA, 'mace.png'), rows, [0x000, 0x221, 0x333, 0x555])
    json.dump(atlas, open(os.path.join(DATA, 'mace.json'), 'w'), separators=(',', ':'))
    print('panel: %d icons; font: %d glyphs' % (len(icons[0]) // ICON_W, len(font()['glyphs'])))
    rows = death(open(PLACES['karamoon']['dump'], 'rb').read())
    write_rows(os.path.join(DATA, 'death.png'), rows, [0] * 16 + HERO['colours'])
    w, h, pixels = hero_sheet(unpacked(HERO['file']), HERO)
    palette = [0] * 16 + HERO['colours']
    pic.png_indexed(os.path.join(DATA, 'hero.png'), w, h, pixels, palette, transparent=0)
    print('hero: %d frames' % HERO['frames'])


if __name__ == '__main__':
    main()
