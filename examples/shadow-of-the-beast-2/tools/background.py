"""Shadow of the Beast II's first place: what is drawn behind and around the playfield, extracted as PNGs and a JSON
description of the layers (notes/background.md).

Reads the game's files (build/files, written by tools/files.py) and a chip memory dump taken in play in the first
place (default build/go600.bin), for what exists only in memory: the copper list (colours by line, sprite
priorities), the palette tables the place copies into it, and the scroll variables.

- Playfield 2 is file 22: a one-plane picture of 336 x 192 (42 bytes a row), the distant landscape as a silhouette.
  The game copies it twice side by side into plane 2 of each of its two display buffers (rows of 84 bytes, at
  $74300 and $7C100) so that a 42-byte window scrolls round it. Bits set are the sky, coloured by COLOR09, which the
  copper changes down the screen (25 colours from the table at $44E90); bits clear show colour 0 ($000), so the
  landscape is black. Planes 4 and 6 (rows of 84 bytes: plane 4's 42 bytes, then plane 6's) are cleared and only
  carry creatures drawn into playfield 2 (colours 10 to 15).
- The panel's graphics: the flask of energy is sprites 0 and 1 (file 56: the full flask's two halves, the empty
  flask's two halves, then a byte-reversal table); the four item slots at the top left are sprites 0 to 3 (their
  headers in the tail of file 55, the icons copied in from file 60: 20 icons of 16 x 20); the arrow under the
  chosen slot is sprite 0 again (file 55's last segment); the text strip at the bottom is one plane (two rows of 36
  characters of 8 x 7, the font file 58, characters $20 to $5A).

    ../../tools/amiga/.venv/bin/python -I tools/background.py [build/go600.bin] [--list=c22] [--out=build/extract/first-place]

Writes, in the output folder: pf2-landscape.png (the silhouette, palette PNG: 0 the landscape, 1 the sky),
pf2-coloured.png (with the sky's colours by line), pf2-view.png (the 288 x 192 window as in the dump), gradient.png,
palette-by-line.png, hud-flask.png, hud-items.png, hud-arrow.png, font.png, other-pf2-files.png (the other places'
one-plane backgrounds) and background.json.
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools', 'gfx'))
from pic import png, png_indexed  # noqa: E402
from planar import decode, decode_sprite, rgb12, side_by_side  # noqa: E402

FILES = os.path.join(GAME, 'build', 'files')
TOP = 0x2C                      # the first display line (DIWSTRT $2C91)
PLAY_ROWS = 192                 # lines $2C to $EB: the playfields; $EC to $FB: the text strip
SCREEN_ROWS = 208
LEFT = 0x91                     # the display window's left edge in lores pixels (DIWSTRT $2C91, DIWSTOP $FCB1)
WIDTH = 288
PF2_W, PF2_H = 336, 192
GRADIENT = (0x44E90, 25)        # the sky's colours, copied into both copper lists by $76AC
PF1_SETS = 0x44D36              # playfield 1's colour sets (7 words each)
REGS = dict([(0x180 + 2 * i, 'COLOR%02d' % i) for i in range(32)] + [(0x104, 'BPLCON2'), (0x102, 'BPLCON1')])


def file(n):
    path = os.path.join(FILES, '%02d.unpacked.bin' % n)
    if not os.path.exists(path):
        path = os.path.join(FILES, '%02d.bin' % n)
    return open(path, 'rb').read()


def copper(mem, pc):
    """The moves of a copper list in the order the copper makes them, following its COP2LC/COPJMP2 detours:
    (line, horizontal position, register, value). A jump to 0 or the end WAIT stops it."""
    loc2, v, h, out = 0, 0, 0, []
    for _ in range(4000):
        a, b = struct.unpack('>HH', mem[pc:pc + 4])
        pc += 4
        if a & 1 == 0:
            reg = a & 0x1FE
            if reg == 0x84:
                loc2 = (loc2 & 0xFFFF) | (b << 16)
            elif reg == 0x86:
                loc2 = (loc2 & 0xFFFF0000) | b
            elif reg == 0x8A:
                pc = loc2 & 0x7FFFE
                if pc == 0:
                    break
            else:
                out.append((v, h, reg, b))
        elif b & 1 == 0:
            if a == 0xFFFF and b == 0xFFFE:
                break
            v, h = a >> 8, a & 0xFE
    return out


def effective_row(v, h):
    """The screen row from which a move counts for the whole line: a WAIT at a horizontal position inside the
    display window (from colour clock $40) lands during line v, so whole lines have it from v + 1."""
    return v - TOP + (1 if h >= 0x40 else 0)


def by_row(moves):
    """Each screen row's 32 colours and BPLCON2, from the copper's moves."""
    colours, con2 = [0] * 32, 0
    rows = []
    ordered = sorted(enumerate(moves), key=lambda e: (effective_row(e[1][0], e[1][1]), e[0]))
    i = 0
    for row in range(SCREEN_ROWS):
        while i < len(ordered) and effective_row(ordered[i][1][0], ordered[i][1][1]) <= row:
            _, (v, h, reg, value) = ordered[i]
            if 0x180 <= reg < 0x1C0:
                colours[(reg - 0x180) >> 1] = value & 0xFFF
            elif reg == 0x104:
                con2 = value
            i += 1
        rows.append((list(colours), con2))
    return rows


def bands(rows):
    """Runs of rows with the same colours and BPLCON2: (first, last, colours, BPLCON2)."""
    out = []
    for r, (cols, con2) in enumerate(rows):
        if out and out[-1][2] == cols and out[-1][3] == con2:
            out[-1][1] = r
        else:
            out.append([r, r, cols, con2])
    return out


def hexes(cols):
    return ['%03X' % c for c in cols]


def write_rgb(path, rows):
    """rows of 12-bit colours (None: clear) to a PNG."""
    h, w = len(rows), len(rows[0])
    alpha = any(c is None for r in rows for c in r)
    px = bytearray()
    for r in rows:
        for c in r:
            px += bytes(rgb12(c or 0)) + (bytes([0 if c is None else 255]) if alpha else b'')
    png(path, w, h, px, rgba=alpha)


def write_indexed(path, rows, palette, transparent=None, zoom=1):
    rows = [[c for c in r for _ in range(zoom)] for r in rows for _ in range(zoom)]
    png_indexed(path, len(rows[0]), len(rows), bytes(c for r in rows for c in r), palette, transparent)


def sprite_at(mem, at):
    """A sprite segment's position and rows from its control words at `at`."""
    pos, ctl = struct.unpack('>HH', mem[at:at + 4])
    vstart = ((ctl & 4) << 6) | (pos >> 8)
    vstop = ((ctl & 2) << 7) | (ctl >> 8)
    h = ((pos & 0xFF) << 1) | (ctl & 1)
    return {'x': h - LEFT, 'row': vstart - TOP, 'height': vstop - vstart}, decode_sprite(mem, vstop - vstart, at)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    dump = args[0] if args else os.path.join(GAME, 'build', 'go600.bin')
    out = opts.get('out', os.path.join(GAME, 'build', 'extract', 'first-place'))
    start = int(opts.get('list', 'c22'), 16)
    os.makedirs(out, exist_ok=True)
    mem = open(dump, 'rb').read()
    word = lambda a: struct.unpack('>H', mem[a:a + 2])[0]

    moves = copper(mem, start)
    rows = by_row(moves)
    sky = [rows[r][0][9] for r in range(PLAY_ROWS)]

    # Playfield 2: file 22, and how it sits in the dump's display buffer
    pf2 = file(22)
    land = decode(pf2, PF2_W, PF2_H, 1, 'planes', row_bytes=42)
    in_buffer = all(mem[0x7C100 + y * 84 + half * 42:0x7C100 + y * 84 + half * 42 + 42] == pf2[y * 42:y * 42 + 42]
                    for y in range(PF2_H) for half in (0, 1))
    write_indexed(os.path.join(out, 'pf2-landscape.png'), land, [0x000, 0xFFF])
    coloured = [[sky[y] if land[y][x] else 0x000 for x in range(PF2_W)] for y in range(PF2_H)]
    write_rgb(os.path.join(out, 'pf2-coloured.png'), coloured)
    offset, delay = word(0x2CE), word(0x2DA)
    x0 = (8 * offset + 16 - delay) % PF2_W
    write_rgb(os.path.join(out, 'pf2-view.png'), [[r[(x0 + x) % PF2_W] for x in range(WIDTH)] for r in coloured])
    write_rgb(os.path.join(out, 'gradient.png'), [[c] * 16 for c in sky])
    swatch = [[c for c in cols for _ in range(8)] for cols, _ in rows]
    write_rgb(os.path.join(out, 'palette-by-line.png'), [r for r in swatch for _ in range(2)])

    # The panel: the flask (file 56), the item icons (file 60), the arrow (file 55's last segment), the font (file 58)
    flask_file = file(56)
    halves = [decode_sprite(flask_file, 41, i * 0xA4, header=False) for i in range(4)]
    flask_pal = [rows[150][0][16 + i] for i in range(4)]
    write_indexed(os.path.join(out, 'hud-flask.png'),
                  side_by_side([side_by_side(halves[0:2]), side_by_side(halves[2:4])], gap=8), flask_pal, 0)
    icons = file(60)
    items = [decode_sprite(icons, 20, i * 80, header=False) for i in range(len(icons) // 80)]
    item_pal = [rows[1][0][16 + i] for i in range(4)]
    write_indexed(os.path.join(out, 'hud-items.png'), side_by_side(items, gap=0), item_pal, 0)
    hero_file = file(55)
    slots_at = 0x4D694                               # file 55's tail in memory (it is loaded to $46FB4)
    base55 = 0x46FB4
    tail = hero_file[slots_at - base55:]
    slots = sorted((dict(sprite=3 - i, **sprite_at(tail, i * 0x54)[0]) for i in range(4)), key=lambda s: s['x'])
    arrow_pos, arrow = sprite_at(tail, 4 * 0x54)
    arrow_pal = [rows[arrow_pos['row']][0][16 + i] for i in range(4)]
    write_indexed(os.path.join(out, 'hud-arrow.png'), arrow, arrow_pal, 0)
    font = file(58)
    glyphs = [[[(font[g * 7 + y] >> (7 - x)) & 1 for x in range(8)] for y in range(7)] for g in range(len(font) // 7)]
    sheet = side_by_side(glyphs, gap=1)
    write_indexed(os.path.join(out, 'font.png'), sheet, [0x000, 0xFFF])
    text_colours = [word(0x2DA4 + 2 * i) for i in range(10)]

    # The other places' one-plane backgrounds (same size as file 22)
    others = [n for n in range(63) if os.path.exists(os.path.join(FILES, '%02d.unpacked.bin' % n))
              and n != 22 and len(file(n)) == len(pf2)]
    strips = []
    for n in others:
        strips += decode(file(n), PF2_W, PF2_H, 1, 'planes', row_bytes=42) + [[0] * PF2_W] * 4
    if strips:
        write_indexed(os.path.join(out, 'other-pf2-files.png'), strips, [0x000, 0xFFF])

    # Where the flask and the panel sprites are in this dump (the copper's sprite pointers by line)
    segments = []
    ptrs = {}
    for v, h, reg, value in moves:
        if 0x120 <= reg < 0x140:
            ptrs[reg] = value
            if reg & 2:
                at = ((ptrs.get(reg - 2, 0) << 16) | value) & 0x7FFFE
                if mem[at:at + 4] != b'\0\0\0\0':
                    pos, _ = sprite_at(mem, at)
                    segments.append(dict(sprite=(reg - 0x120) >> 2, set_at_line=v, address='$%05X' % at, **pos))

    desc = {
        'source': {'dump': os.path.relpath(dump, GAME), 'copper_list': '$%X' % start},
        'screen': {'width': WIDTH, 'rows': SCREEN_ROWS, 'play_rows': [0, PLAY_ROWS - 1],
                   'text_rows': [PLAY_ROWS + 1, SCREEN_ROWS - 1], 'first_line': TOP, 'left': LEFT,
                   'dual_playfield': True, 'playfield_1_in_front_of_2': True},
        'backdrop': {'colour': '%03X' % rows[0][0][0], 'what': 'colour 0, shown where neither playfield has a pixel'},
        'layers': [
            {'name': 'pf2-landscape', 'image': 'pf2-landscape.png', 'file': 22, 'size': [PF2_W, PF2_H],
             'rows': [0, PF2_H - 1], 'repeat_x': PF2_W, 'scroll_x': 0.25, 'scroll_y': 0,
             'in_dump_buffer': in_buffer, 'view_x_in_dump': x0,
             'colours': {'1': 'COLOR09 by row (gradient)', '0': 'colour 0 (the backdrop: black)'},
             'behind': 'playfield 1 and every sprite'},
            {'name': 'pf2-creatures', 'what': 'planes 4 and 6 of playfield 2, cleared, creatures drawn into them',
             'colours': hexes(rows[0][0][10:16]), 'colour_numbers': [10, 15]},
            {'name': 'pf1-foreground', 'what': 'the tiled playfield (notes/screen.md)',
             'colour_sets': {'top': hexes([word(PF1_SETS + 2 * i) for i in range(7)]),
                             'below_world_y': {'y': word(0x2E8),
                                               'colours': hexes([word(PF1_SETS + 14 + 2 * i) for i in range(7)])},
                             'second_band_world_y': word(0x2EA)}},
        ],
        'gradient': {'colour': 9, 'table': '$%05X' % GRADIENT[0],
                     'by_row': [{'from_row': r, 'colour': '%03X' % c} for r, c in enumerate(sky)
                                if r == 0 or c != sky[r - 1]]},
        'scroll': {'camera_x': '$%04X' % word(0x2BE), 'camera_y': '$%04X' % word(0x2C0),
                   'pf2_byte_offset': offset, 'pf2_delay': delay, 'mode_2c8': mem[0x2C8],
                   'rule': 'each 2-pixel step of the camera moves playfield 2 by 1 pixel every other step (a quarter '
                           'of the foreground speed); with $2C8 positive, every step (half), and playfield 2 also '
                           'moves vertically; with $2C8 negative it stands still'},
        'hud': {
            'flask': {'image': 'hud-flask.png', 'file': 56, 'sprites': [0, 1], 'x': 5, 'row': 150, 'size': [32, 41],
                      'palette': hexes(flask_pal),
                      'energy': 'the full flask (left pair) has its top rows replaced by the empty flask (right pair), '
                                'one row for each 2 points of energy lost (energy 80 = full)'},
            'items': {'image': 'hud-items.png', 'file': 60, 'icon_size': [16, 20], 'sprites': [0, 1, 2, 3],
                      'slots': slots, 'palette': hexes(item_pal)},
            'arrow': {'image': 'hud-arrow.png', 'file': 55, 'sprite': 0, **arrow_pos, 'palette': hexes(arrow_pal)},
            'text': {'image': 'font.png', 'file': 58, 'glyph': [8, 7], 'first_char': 0x20, 'rows': [193, 201],
                     'columns': 36, 'x_of_column_0': -8, 'colour_by_line': hexes(text_colours[:7]),
                     'fade': hexes(text_colours)},
        },
        'sprites_in_dump': segments,
        'palette_bands': [{'rows': [a, b], 'colours': hexes(c), 'bplcon2': '%04X' % con2}
                          for a, b, c, con2 in bands(rows)],
        'copper_moves': [{'line': v, 'h': h, 'register': REGS.get(reg, '$%03X' % reg), 'value': '%04X' % value}
                         for v, h, reg, value in moves if reg in REGS],
    }
    json.dump(desc, open(os.path.join(out, 'background.json'), 'w'), indent=1)
    print('%s: playfield 2 = file 22 (%s in the buffer), view x %d; %d palette bands; %d other one-plane backgrounds'
          % (out, 'found' if in_buffer else 'not found', x0, len(desc['palette_bands']), len(others)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
