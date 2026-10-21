# The front end's data for the remake (remake/src/title.js, remake/src/ending.js; notes/frontend.md), from the
# disk image, build/game.bin and the remake's own tiles; no emulation:
#   python3 -I tools/frontend_data.py
# Writes into remake/data/:
#   frontend.json         palettes, the credits pages, the scroller track, the logo order, the end sequence's
#                         steps and texts, the high score table (as the remake starts it), its line colours and
#                         background waypoints, the two fonts as glyph bytes, the name entry's key table
#   frontend-title.png    title file 0, the title picture                    320 x 200
#   frontend-station.png  title file 1, the station picture (the credits)    320 x 200
#   frontend-logo.png     the four WRECKERS images at $4952, side by side    128 x 200
#   frontend-scroller.png the credits strip at $1292, 219 lines, and the remake's own block after it
#   frontend-end.png      game file 2: the end picture                       320 x 200
#   frontend-end-frames.png  its animation frames, one under another (rectangles in frontend.json)
#   frontend-tiles.png    remake/data/tiles.png as indices (the table's background)
# The pictures are palette indices, not colours, because the original fades and flashes its palettes and ORs
# bitplanes together: each PNG is 8-bit grey with grey = index x 17 (0 black ... 15 white), so a viewer shows
# it and the remake reads the index back as grey / 17 (remake/src/indexed.js).
import json
import os
import struct
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(ROOT, '..', 'amiga-tools', 'tools'))
import packers   # noqa: E402

OUT = os.path.join(ROOT, 'remake', 'data')
disk = open(os.path.join(ROOT, 'original', 'wreckers.adf'), 'rb').read()
game = open(os.path.join(ROOT, 'build', 'game.bin'), 'rb').read()

# The title program as it runs (copied by the boot block to $440)
title = disk[0x3ec00:0x3ec00 + 0x8c00][0x40:0x40 + 0x8158]


def T(a, n):
    return title[a - 0x440:a - 0x440 + n]


def G(a, n):
    return game[a - 0x7dc:a - 0x7dc + n]


def w16(get, a):
    return struct.unpack('>H', get(a, 2))[0]


def s16(get, a):
    return struct.unpack('>h', get(a, 2))[0]


def l32(get, a):
    return struct.unpack('>I', get(a, 4))[0]


def palette(get, a):
    return ['%03X' % w16(get, a + 2 * i) for i in range(16)]


def indices(data, w, h, planes=4):
    """A word-interleaved bitmap (for each 16 pixels, one word of each plane in turn) as one index per pixel."""
    out = bytearray(w * h)
    words = w // 16
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * planes * 2
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(planes)]
            for b in range(16):
                out[y * w + wx * 16 + b] = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(planes))
    return out


def write_png(name, w, h, pixels):
    """8-bit grey PNG, grey = index x 17."""
    raw = b''.join(b'\x00' + bytes(v * 17 for v in pixels[y * w:(y + 1) * w]) for y in range(h))

    def chunk(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(os.path.join(OUT, name), 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 0, 0, 0, 0)) +
                                               chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def read_png(path):
    """8-bit RGB or RGBA PNG pixels (no interlace): (width, height, channels, bytes)."""
    d = open(path, 'rb').read()
    p, idat = 8, b''
    while p < len(d):
        n = struct.unpack('>I', d[p:p + 4])[0]
        t, c = d[p + 4:p + 8], d[p + 8:p + 8 + n]
        p += 12 + n
        if t == b'IHDR':
            w, h, depth, ctype = struct.unpack('>IIBB', c[:10])
        elif t == b'IDAT':
            idat += c
    bpp = {2: 3, 6: 4}[ctype]
    raw, stride = zlib.decompress(idat), w * bpp
    out, prev, i = bytearray(), bytearray(stride), 0
    for y in range(h):
        f = raw[i]
        line = bytearray(raw[i + 1:i + 1 + stride])
        i += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1:
                line[x] = (line[x] + a) & 255
            elif f == 2:
                line[x] = (line[x] + b) & 255
            elif f == 3:
                line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                q = a + b - c
                pa, pb, pc = abs(q - a), abs(q - b), abs(q - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out += line
        prev = line
    return w, h, bpp, bytes(out)


data = {}

# ---- the title program ----
files = [struct.unpack('>HHI', T(0x6f6 + 8 * i, 8)) for i in range(6)]      # sector, count, load address
first, count, _ = files[0]
write_png('frontend-title.png', 320, 200, indices(packers.decrunch(disk[first * 512:(first + count) * 512], 0x5e08), 320, 200))
first, count, _ = files[1]
write_png('frontend-station.png', 320, 200, indices(packers.decrunch(disk[first * 512:(first + count) * 512], 0x29e0), 320, 200))

# The logo (F_09A6): four 32 x 200 images of $C80 bytes at $4952; the table $996 gives each one's offset
logo = bytearray(128 * 200)
for f in range(4):
    img = indices(T(0x4952 + 0xc80 * f, 0xc80), 32, 200)
    for y in range(200):
        logo[y * 128 + f * 32:y * 128 + f * 32 + 32] = img[y * 32:(y + 1) * 32]
write_png('frontend-logo.png', 128, 200, logo)

# The scroller (F_0A74): the ranges at $C26 (17 of first line, last line, unused word) place the strip's lines
# on the track
ranges = [list(struct.unpack('>HH', T(0xc26 + 6 * i, 4))) for i in range(17)]
lines = sum(b - a + 1 for a, b in ranges)
strip = indices(T(0x1292, lines * 64), 128, lines)
# The credits font at $7B52 (8 bytes a glyph, codes 0-9, A-Z, 36 space, 37 '.')
credit_font = [list(T(0x7b52 + 8 * g, 8)) for g in range((0x7ca4 - 0x7b52) // 8)]

# ---- THE REMAKE'S ADDITION, not the original's: one more block at the end of the credits strip ----
# The strip's smaller lines are the credits font itself: each glyph a line lower, with a 1-pixel outline in
# colour 1 around it (left, right, above, below); names green (glyph rows 0-2 colour 9, 3-7 colour 8), the
# small headings ("THEME BY", "MUSIC. EFFECTS") white to violet, one colour for each two characters (15 15 7
# 7 5 5 4 4). Drawn that way, "BY" comes out identical to the strip's and "SOFTWARE 1991" and "THEME BY" too
# (but for the outline row a neighbouring line shares), so the block is drawn from the font, at 7 pixels a
# character for the lines too long for the 128-pixel column at 8. '(' and ')' are not in the font: drawn here in
# its style.
EXTRA = {
    '(': [0x18, 0x30, 0x60, 0x60, 0x60, 0x30, 0x18, 0x00],
    ')': [0x30, 0x18, 0x0c, 0x0c, 0x0c, 0x18, 0x30, 0x00],
}
CODES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .'


def credit_lines(texts, colour, pitch):
    """Lines of the credits font, 8 lines apart, sharing outline rows: 9 + 8 (n - 1) lines of 128 pixels."""
    h = 9 + 8 * (len(texts) - 1)
    out = [[0] * 128 for _ in range(h)]
    for k, text in enumerate(texts):
        for i, ch in enumerate(text):
            g = EXTRA[ch] if ch in EXTRA else credit_font[CODES.index(ch)]
            for r in range(8):
                for b in range(8):
                    if g[r] & (0x80 >> b):
                        out[8 * k + r + 1][i * pitch + b] = colour(i, r)
    lined = [row[:] for row in out]
    for y in range(h):
        for x in range(128):
            if not out[y][x] and any(0 <= y + dy < h and 0 <= x + dx < 128 and out[y + dy][x + dx]
                                     for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0))):
                lined[y][x] = 1
    return [v for row in lined for v in row]


heading = credit_lines(['TENKAI MULTIPLAYER', '(2026)'], lambda i, r: [15, 15, 7, 7, 5, 5][i // 2 * 2] if i < 6 else 4, 7)
names = credit_lines(['TOM CULLY'], lambda i, r: 9 if r < 3 else 8, 7)
# Placed as the blocks before it are: 120 lines after the last (1244), the names 14 lines below the heading's
# last line (as THEME BY / WARREN CANN); the counter's wrap ($4FF) moved on as far, so the column stays empty 35
# lines after the block as after the original's last
first = ranges[-1][1] + 120
heading_lines = len(heading) // 128
names_at = first + heading_lines - 9 + 14
added = [[first, first + heading_lines - 1], [names_at, names_at + len(names) // 128 - 1]]
ranges += added
strip += bytes(heading) + bytes(names)
lines += (len(heading) + len(names)) // 128
wrap = added[-1][1] + 35
write_png('frontend-scroller.png', 128, lines, strip)

# The credits pages (pointers at $DD2): glyph codes 0-37, $24 space, $48 new line, $FF end; five are shown
pages = []
for i in range(6):
    a, out = l32(T, 0xdd2 + 4 * i), []
    while T(a, 1)[0] < 0x80:
        out.append(T(a, 1)[0])
        a += 1
    pages.append(out)

data['title'] = {
    'palettes': {'black': palette(T, 0x7ca4), 'title': palette(T, 0x7cc4), 'station': palette(T, 0x7ce4)},
    'logoOrder': [w16(T, 0x996 + 2 * i) // 0xc80 for i in range(8)],
    'scrollerRanges': ranges,
    'scrollerLines': lines,
    # The counter's wrap: $4FF in the original; later for the remake's own block (the last two ranges)
    'scrollerWrap': wrap,
    'remakeRanges': added,
    'creditPages': pages[:5],
    # $7B52: 8 bytes a glyph, codes as the pages use them
    'creditFont': credit_font,
    # $ED8: for glyph rows 0-3 and 4-7, which of the four planes get the glyph (the others are cleared)
    'creditPlanes': [list(T(0xed8, 4)), list(T(0xee8, 4))],
}

# ---- the end sequence (game file 2, F_24500) ----
gfiles = [struct.unpack('>HHI', G(0x244d8 + 8 * i, 8)) for i in range(5)]
first, count, _ = gfiles[2]
end = packers.decrunch(disk[first * 512:(first + count) * 512], 0x4ebc)
write_png('frontend-end.png', 320, 200, indices(end[:32000], 320, 200))
recs = [[s16(G, 0x17986 + 10 * i + 2 * k) for k in range(5)] for i in range(0x25)]
# F_17794: each step's frame pointer, from $3FD8A on: a step with word0 >= 0 is (w / 2) x h bytes, then the
# next step's word0 more
ptrs, p = [0x3fd8a], 0x3fd8a
for i in range(1, 0x25):
    prev = recs[i - 1]
    if prev[0] >= 0:
        p += (prev[3] // 2) * prev[4] + (recs[i][0] if recs[i][0] >= 0 else 0)
    ptrs.append(p)
frames, sheet_rows, top = {}, [], 0
for i, r in enumerate(recs):
    if r[0] < 0:
        continue
    w, h = (r[3] >> 4) * 16, r[4]          # drawn (w >> 4) words wide (step 14 says 33: 2 words)
    off = ptrs[i] - 0x3808a
    img = indices(end[off:off + (r[3] // 2) * h], w, h)
    frames[i] = {'y': top, 'w': w, 'h': h}
    sheet_rows.append((img, w, h))
    top += h
sheet_w = max(w for _, w, _ in sheet_rows)
sheet = bytearray(sheet_w * top)
y0 = 0
for img, w, h in sheet_rows:
    for y in range(h):
        sheet[(y0 + y) * sheet_w:(y0 + y) * sheet_w + w] = img[y * w:(y + 1) * w]
    y0 += h
write_png('frontend-end-frames.png', sheet_w, top, sheet)


def text_at(a):
    out = []
    while G(a, 1)[0] != 0xff:
        out.append(G(a, 1)[0])
        a += 1
    return out


def word(n):
    """Word n of the list at $26C48 ($80 + n in a text), as ASCII."""
    return bytes(c for c in text_at(l32(G, 0x26c48 + 4 * n)) if c < 0x80).decode('latin-1')


def end_lines(a):
    out = []
    for k in range(3):
        b = text_at(l32(G, a + 4 * k))
        out.append(''.join('<n>' if c == 0xa5 else chr(c) for c in b))
    return out


data['end'] = {
    'palette': palette(G, 0x17b50),
    # $17986: 37 steps of word0, x, y, w, h (word0 -1: palette, x the colour; -2: frame x again)
    'steps': recs,
    'frames': {str(k): v for k, v in frames.items()},
    # $2386A points at one of these lists (L_FC02 the bulb's, F_F2B2 the countdown's); the bulb's first line
    # has the word $A5 + bulb, patched at $2388B
    'texts': {'bulb': end_lines(0x2386e), 'destruct': end_lines(0x2387a)},
    'bulbWords': [word(0x25 + n) for n in range(4)],
}

# ---- the high score table (L_23A34) ----
rows = [bytes(G(0x242e6 + 20 * i, 19)).decode('latin-1') for i in range(10)]
data['hiscore'] = {
    'palette': palette(G, 0x1cdc),
    'header': rows[0],
    'enterName': rows[9],
    # The disk's entries are a crack's message in rows 0-3 (lost from this copy); the remake keeps the disk's own
    # four (GARY, MIKE, BEL, TONY) on top and four empty ones under them, so the table stays in order, as the
    # original's scan from the bottom needs, and the first games fill the empty places
    'disk': rows[1:9],
    'entries': rows[5:9] + ['        000  000000'] * 4,
    # $24470: a colour per line of the table, header row first (F_23FE8 sets the entries' to 12/11)
    'lineColours': list(G(0x24470, 100)),
    # $23BF8: the waypoint index, the 9 waypoints at $23BFA and the position at $23C1E (the 10th waypoint)
    'waypoints': [[w16(G, 0x23bfa + 4 * i), w16(G, 0x23bfc + 4 * i)] for i in range(10)],
    'waypoint': w16(G, 0x23bf8),
    # $1656: PC-style scan code (0-$3F) -> ASCII for the name, 0 = ignored
    'keys': list(G(0x1656, 64)),
}

# ---- the large font ($13564, 8 bytes a glyph) and its ASCII map ($13404) ----
data['font'] = {
    'glyphs': [list(G(0x13564 + 8 * g, 8)) for g in range(42)],
    'ascii': list(G(0x13404, 96)),
}

# ---- the table's background: the remake's tiles as indices of the play palette ----
pal = json.load(open(os.path.join(OUT, 'palette.json')))
lookup = {}
for i, c in enumerate(pal):
    rgb = bytes(int(c[k:k + 2], 16) for k in (1, 3, 5))
    lookup.setdefault(rgb, i)
w, h, bpp, px = read_png(os.path.join(OUT, 'tiles.png'))
write_png('frontend-tiles.png', w, h, bytes(lookup[px[i * bpp:i * bpp + 3]] for i in range(w * h)))

json.dump(data, open(os.path.join(OUT, 'frontend.json'), 'w'), separators=(',', ':'))
print('frontend.json, 7 pictures; end frames', sorted(frames), 'bulb words', data['end']['bulbWords'])
print('texts', data['end']['texts'])
