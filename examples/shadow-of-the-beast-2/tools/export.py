"""Shadow of the Beast II's data for the remake, written into data/ from the game's own files (tools/files.py).

Pictures are palette PNGs whose pixels are the colour numbers of the Amiga's 32-colour display (the remake shows them
through the copper's palettes): the foreground's tiles 0 to 7 (playfield 1), the hero 17 to 19 (sprite pair 0) with
0 clear.

    data/places/<place>/tiles.png   the place's foreground tiles, 32 x 32, 16 to a row, tile n at column n % 16
    data/places/<place>/map.json    { columns, rows, tiles }: the tile numbers column by column, 32 to a column
    data/places/<place>/ground.json { first, heights }: for each ground tile from `first` on, the height of the
                                    ground in each of its 16 two-pixel columns, from the tile's top (32: none)
    data/places/<place>/landscape.png  playfield 2's distant landscape: 9 the sky, 0 the land
    data/places/<place>/screen.json { colours, sky, foreground, heroBehind, landscape }: the place's 32 colours at the
                                    screen's top; colour 9 (the sky) by screen row; the foreground's two colour sets
                                    (1 to 7) and the world line they change at; the screen rows where the foreground
                                    is in front of the hero; the landscape's speed and where it starts
    data/hero.png                   the hero's frames, 32 x 51, 8 to a row, in the order of the game's file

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
from planar import decode  # noqa: E402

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
PLAY_ROWS = 192
# The tiles that are ground (the game works out heights for these 56)
GROUND_FIRST, GROUND_TILES = 0x90, 56
HERO = {'file': 55, 'frames': 64, 'width': 32, 'height': 51, 'colours': [0x000, 0x840, 0x520, 0x300]}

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
    sky = []
    for r in range(PLAY_ROWS):
        c = rows[r][0][SKY]
        if not sky or sky[-1][1] != c:
            sky.append([r, c])
    behind = [r for r in range(PLAY_ROWS) if rows[r][1] & 7 == 0]
    sets = [word(FOREGROUND_SETS + i * 2) for i in range(14)]
    colours = list(rows[0][0])
    colours[1:8] = sets[:7]
    colours[17:20] = HERO['colours'][1:]
    # The screen's left edge in the world, from the map pointer and the camera
    column = (struct.unpack('>I', mem[MAP_POINTER:MAP_POINTER + 4])[0] - place['map_at']) // MAP_ROWS
    fine = word(CAMERA_X) & 31
    left = (column + (4 if fine > 16 else 5)) * TILE + fine - GROUND_X_ON_SCREEN
    split = word(FOREGROUND_SPLIT) - CAMERA_Y_ROW8 + 8 * TILE
    shown = (8 * word(LANDSCAPE_OFFSET) + 16 - word(LANDSCAPE_DELAY)) % LANDSCAPE_W
    return {
        'colours': colours,
        'sky': {'colour': SKY, 'rows': sky},
        'foreground': {'split': split, 'above': sets[:7], 'below': sets[7:]},
        'heroBehind': [behind[0], behind[-1] + 1] if behind else [0, 0],
        'landscape': {'width': LANDSCAPE_W, 'speed': 0.25, 'phase': (shown - left // 4) % LANDSCAPE_W}
    }


def landscape(data):
    """Playfield 2's picture, one plane: the sky (colour 9) where a bit is set, the land (0) where not."""
    pixels = decode(data, LANDSCAPE_W, LANDSCAPE_H, 1, 'planes', row_bytes=LANDSCAPE_W // 8)
    return bytes(SKY if v else 0 for line in pixels for v in line)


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
    w, h, pixels = hero_sheet(unpacked(HERO['file']), HERO)
    palette = [0] * 16 + HERO['colours']
    pic.png_indexed(os.path.join(DATA, 'hero.png'), w, h, pixels, palette, transparent=0)
    print('hero: %d frames' % HERO['frames'])


if __name__ == '__main__':
    main()
