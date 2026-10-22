"""Shadow of the Beast II's data for the remake, written into data/ from the game's own files (tools/files.py).

Pictures are palette PNGs whose pixels are the colour numbers of the Amiga's 32-colour display (the remake shows them
through the copper's palettes): the foreground's tiles 0 to 7 (playfield 1), the hero 17 to 19 (sprite pair 0) with
0 clear.

    data/places/<place>/tiles.png   the place's foreground tiles, 32 x 32, 16 to a row, tile n at column n % 16
    data/places/<place>/map.json    { columns, rows, tiles }: the tile numbers column by column, 32 to a column
    data/places/<place>/ground.json { first, heights }: for each ground tile from `first` on, the height of the
                                    ground in each of its 16 two-pixel columns, from the tile's top (32: none)
    data/hero.png                   the hero's frames, 32 x 51, 8 to a row, in the order of the game's file

    ../../tools/amiga/.venv/bin/python -I tools/export.py
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools', 'gfx'))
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
    },
}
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
        print('%s: %d tiles, map %d x %d' % (name, count, columns, MAP_ROWS))
    w, h, pixels = hero_sheet(unpacked(HERO['file']), HERO)
    palette = [0] * 16 + HERO['colours']
    pic.png_indexed(os.path.join(DATA, 'hero.png'), w, h, pixels, palette, transparent=0)
    print('hero: %d frames' % HERO['frames'])


if __name__ == '__main__':
    main()
