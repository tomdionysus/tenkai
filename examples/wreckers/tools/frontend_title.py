# The title program's assets, taken straight from the disk image (no emulation):
#   python tools/frontend_title.py
# Writes build/frontend/: the two pictures (title-picture.png, station-picture.png), the 32 x 200 animated
# strip (title-anim-0..3.png and a sheet), the 128-pixel scroller strip (title-scroller.png, with its
# placement table), the credits font (credits-font.png), the credits pages (credits.json) and title.json
# (palettes, timings, tables). Addresses are in the title program as it runs (copied to $440).
import os, sys, json, struct
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'amiga-tools', 'tools'))
import packers   # noqa: E402
from pic import png   # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'build', 'frontend')
os.makedirs(OUT, exist_ok=True)
disk = open(os.path.join(ROOT, 'original', 'wreckers.adf'), 'rb').read()
block = disk[0x3ec00:0x3ec00 + 0x8c00][0x40:0x40 + 0x8158]       # the title program, run at $440
T = lambda a, n: block[a - 0x440:a - 0x440 + n]                 # noqa: E731
w16 = lambda a: struct.unpack('>H', T(a, 2))[0]                  # noqa: E731
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))   # noqa: E731
pal = lambda a: [w16(a + 2 * i) for i in range(16)]             # noqa: E731

PAL_BLACK, PAL_TITLE, PAL_STATION = pal(0x7ca4), pal(0x7cc4), pal(0x7ce4)

# File table $6F6: start sector, count, load address
files = [struct.unpack('>HHI', T(0x6f6 + 8 * i, 8)) for i in range(6)]


def interleaved(data, palette, w=320, h=200, planes=4):
    """Word-interleaved bitmap (planes 0..3 for each 16 pixels) to RGB rows."""
    out = bytearray(w * h * 3)
    words = w // 16
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * planes * 2
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(planes)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(planes))
                o = (y * w + wx * 16 + b) * 3
                out[o:o + 3] = rgb(palette[ci])
    return out


def rgba(data, palette, w, h, planes=4, transparent0=True):
    out = bytearray(w * h * 4)
    words = w // 16
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * planes * 2
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(planes)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(planes))
                o = (y * w + wx * 16 + b) * 4
                out[o:o + 4] = rgb(palette[ci]) + (b'\x00' if transparent0 and ci == 0 else b'\xff')
    return out


# Picture 0 (title file 0): F_0726 unpacks $5E08 packed bytes at $AFB2 to $70000
first, count, _ = files[0]
pic0 = packers.decrunch(disk[first * 512:(first + count) * 512], 0x5e08)
png(os.path.join(OUT, 'title-picture.png'), 320, 200, interleaved(pic0, PAL_TITLE))
# Picture 1 (title file 1): F_0918 keeps $29E0 packed bytes, F_1032 unpacks them
first, count, _ = files[1]
pic1 = packers.decrunch(disk[first * 512:(first + count) * 512], 0x29e0)
png(os.path.join(OUT, 'station-picture.png'), 320, 200, interleaved(pic1, PAL_STATION))

# The animated 32 x 200 column (F_09A6): 4 images of 3,200 bytes at $4952, shown in the order of $996
anim_order = [w16(0x996 + 2 * i) // 0xc80 for i in range(8)]
sheet = bytearray(32 * 4 * 200 * 4)
for f in range(4):
    img = rgba(T(0x4952 + 0xc80 * f, 0xc80), PAL_TITLE, 32, 200)
    png(os.path.join(OUT, 'title-anim-%d.png' % f), 32, 200, img, rgba=True)
    for y in range(200):
        sheet[(y * 128 + f * 32) * 4:(y * 128 + f * 32 + 32) * 4] = img[y * 128:(y + 1) * 128]
png(os.path.join(OUT, 'title-anim-sheet.png'), 128, 200, sheet, rgba=True)

# The scroller strip (F_0A74): 219 lines of 128 pixels at $1292, placed on a 1,536-line track by the
# ranges at $C26 (17 records of 6 bytes: first line, last line, unused word)
ranges = [struct.unpack('>HHH', T(0xc26 + 6 * i, 6)) for i in range(17)]
lines = sum(b - a + 1 for a, b, _ in ranges)
strip = T(0x1292, lines * 64)
png(os.path.join(OUT, 'title-scroller.png'), 128, lines, rgba(strip, PAL_TITLE, 128, lines), rgba=True)
# The whole track as it scrolls past (1,536 lines; blank where no strip line is placed)
track_h = 0x4ff + 200
track = bytearray(128 * track_h * 4)
src = 0
for y in range(track_h):
    if any(a <= y <= b for a, b, _ in ranges):
        row = rgba(strip[src * 64:(src + 1) * 64], PAL_TITLE, 128, 1)
        track[y * 512:(y + 1) * 512] = row
        src += 1
png(os.path.join(OUT, 'title-scroller-track.png'), 128, track_h, track, rgba=True)

# The credits font: glyphs of 8 bytes at $7B52 (glyph codes as the game's: 0-9, A-Z = 10-35, 36 space, 37 '.')
NG = (0x7ca4 - 0x7b52) // 8
font = bytearray(NG * 8 * 8 * 4)
for g in range(NG):
    for r in range(8):
        bits = T(0x7b52 + 8 * g + r, 1)[0]
        for b in range(8):
            if bits >> (7 - b) & 1:
                # rows 0-3 colour 14, rows 4-7 colour 13 (the plane table at $ED8)
                c = PAL_STATION[14 if r < 4 else 13]
                o = (r * NG * 8 + g * 8 + b) * 4
                font[o:o + 4] = rgb(c) + b'\xff'
png(os.path.join(OUT, 'credits-font.png'), NG * 8, 8, font, rgba=True)

# The credits pages: pointers at $DD2 (6 longs; 5 pages are shown, the loop ends when the index reaches 5)
GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ .'
pages = []
for i in range(6):
    a = struct.unpack('>I', T(0xdd2 + 4 * i, 4))[0]
    text, k = '', a
    while True:
        c = T(k, 1)[0]
        k += 1
        if c & 0x80:
            break
        text += '#' if c == 0x48 else (GLYPHS[c] if c < len(GLYPHS) else '?')
    pages.append({'address': '$%X' % a, 'text': text, 'lines': text.split('#'), 'shown': i < 5})
json.dump(pages, open(os.path.join(OUT, 'credits.json'), 'w'), indent=1)

info = {
    'files': [{'file': i, 'first_sector': f[0], 'sectors': f[1], 'load': '$%X' % f[2]} for i, f in enumerate(files)],
    'palettes': {'black_7CA4': ['%03X' % c for c in PAL_BLACK], 'title_7CC4': ['%03X' % c for c in PAL_TITLE],
                 'station_7CE4': ['%03X' % c for c in PAL_STATION]},
    'anim_order_996': anim_order,
    'scroller_ranges_C26': [[a, b] for a, b, _ in ranges],
    'scroller_lines': lines,
    'credit_glyphs': NG,
}
json.dump(info, open(os.path.join(OUT, 'title.json'), 'w'), indent=1)
print(json.dumps(info, indent=1))
for p in pages:
    print(p['address'], p['shown'], p['lines'])
