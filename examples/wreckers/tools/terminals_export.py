# Export the graphics of the data terminal (mode 7) and the promotion letter (mode 10) from build/game.bin:
#   build/terminals/portrait-<n>.png    the three officers' letter portraits (96 x 121, 3 planes, letter palette)
#   build/terminals/badge-<rank>.png    the rank badge for ranks 0-7 (48 x 16: wing, rank emblem, wing)
#   build/terminals/badge-parts.png     the two wings and the eight emblems as stored (16 x 16 each)
#   build/terminals/seal.png            the Signals Division seal (32 x 32)
#   build/terminals/desk.png            the operator at the desk (128 x 32, four 32 x 32 masked pieces)
#   build/terminals/monitor.png         the scrolling monitor strip (16 x 32; 9 rows shown, 1 row a tick)
#   build/terminals/letter.txt          the letter's texts for each officer and rank
#   build/terminals/graphics.json       where each is drawn, palettes
# Colour 0 is transparent in the masked graphics (badge, seal, desk, monitor), opaque in the portraits.
#   python -I tools/terminals_export.py
import json, os, struct, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sys.path.insert(0, os.path.join(ROOT, '..', 'amiga-tools', 'tools'))
from pic import png
B = open(os.path.join(ROOT, 'build/game.bin'), 'rb').read()
def r(a, n): return B[a - 0x7dc:a - 0x7dc + n]
def pal(a): return [struct.unpack('>H', r(a + 2 * i, 2))[0] for i in range(16)]
def rgb(c): return ((c >> 8 & 15) * 17, (c >> 4 & 15) * 17, (c & 15) * 17)
OUT = os.path.join(ROOT, 'build/terminals')
LETTER = pal(0x1f6e6)          # faded in by L_1EBB8 (F_2392C), both halves of the screen
PLAY_A = pal(0x1cdc)           # palette A in play (mode 7 keeps it)

def save(name, w, h, idx, palette, transparent):
    px = bytearray()
    for i in idx:
        px += bytes(rgb(palette[i])) + bytes([0 if (transparent and i == 0) else 255])
    png(os.path.join(OUT, name), w, h, px, rgba=True)

def bits(word, x): return (word >> (15 - x)) & 1

# Portraits: $20268 + $1200 * officer, 6 strips (table $1F6CE: buffer offset, rows - 1): x 0/32/64 at y 0 and
# y 57, 64 rows each; a row is 12 bytes: pixels 0-15 planes 0-2 (words), pixels 16-31 planes 0-2; plane 3 is 0.
def portrait(k):
    w, h = 96, 121
    img = [0] * (w * h)
    a = 0x20268 + 0x1200 * k
    strips = [struct.unpack('>HH', r(0x1f6ce + 4 * i, 4)) for i in range(6)]
    for off, rows in strips:
        y0, x0 = divmod(off, 160)
        x0 = x0 // 8 * 16
        for y in range(rows + 1):
            row = r(a, 12); a += 12
            for half in range(2):
                p = [struct.unpack('>H', row[half * 6 + 2 * q:half * 6 + 2 * q + 2])[0] for q in range(3)]
                for x in range(16):
                    img[(y0 + y) * w + x0 + half * 16 + x] = bits(p[0], x) | bits(p[1], x) << 1 | bits(p[2], x) << 2
    return w, h, img

# 16 x 16 block, 4 planes, 8 bytes a row (plane words 0-3), as F_1ECF8 copies it
def block(a):
    out = []
    for y in range(16):
        p = struct.unpack('>4H', r(a + 8 * y, 8))
        out.append([sum(bits(p[q], x) << q for q in range(4)) for x in range(16)])
    return out

# 32 x 32 masked piece as F_B22A draws it: a row is 16 bytes, planes 0-3 words of pixels 0-15, then 16-31
def piece(a):
    out = []
    for y in range(32):
        p = struct.unpack('>8H', r(a + 16 * y, 16))
        out.append([sum(bits(p[(x // 16) * 4 + q], x % 16) << q for q in range(4)) for x in range(32)])
    return out

info = {'palettes': {'letter $1F6E6': ['%03X' % c for c in LETTER], 'play A $1CDC': ['%03X' % c for c in PLAY_A]}}
for k in range(3):
    w, h, img = portrait(k)
    save('portrait-%d.png' % k, w, h, img, LETTER, False)
wingL, wingR = block(0x1fd68), block(0x1fde8)
emblems = [block(0x1fe68 + 0x80 * n) for n in range(8)]
parts = [wingL, wingR] + emblems
save('badge-parts.png', 16 * len(parts), 16, [parts[i // 16][y][i % 16] for y in range(16) for i in range(16 * len(parts))], LETTER, True)
for n in range(8):
    row = [wingL, emblems[n], wingR]
    save('badge-%d.png' % n, 48, 16, [row[x // 16][y][x % 16] for y in range(16) for x in range(48)], LETTER, True)
seal = piece(0x1fb02)
save('seal.png', 32, 32, [seal[y][x] for y in range(32) for x in range(32)], LETTER, True)
desk = [piece(0x1d062 + 0x200 * n) for n in range(4)]
save('desk.png', 128, 32, [desk[x // 32][y][x % 32] for y in range(32) for x in range(128)], PLAY_A, True)
mon = []
for y in range(32):
    p = struct.unpack('>4H', r(0x1cea2 + 8 * y, 8))
    mon.append([sum(bits(p[q], x) << q for q in range(4)) for x in range(16)])
save('monitor.png', 16, 32, [mon[y][x] for y in range(32) for x in range(16)], PLAY_A, True)
info['draw'] = {
    'portrait': 'mode 10: x 0, y 16 (buffer +$A00), strips of 32 x 64 at (0|32|64, 16) then (0|32|64, 73): the second row overwrites the first row\'s last 7 lines',
    'badge': 'mode 10: wing at x 64, emblem (rank) at x 80, wing at x 96, y 136 (buffer +$5520)',
    'seal': 'mode 10: x 272, y 122 (F_B22A, buffer +$4CC8, masked)',
    'desk': 'mode 7 (and modes 4, 5, 6): four pieces at x 96, 128, 160, 192, y 103 (F_1CD12, buffer +$4090, masked)',
    'monitor': 'mode 7 (and 4, 5, 6): 9 rows of the 32-row strip at x 128, y 116 (buffer +$48C0), starting at row (counter $1CD98 & 31); the counter goes up 1 per call (each tick), masked',
}
json.dump(info, open(os.path.join(OUT, 'graphics.json'), 'w'), indent=1)

# The letter texts as each officer and rank would see them
msgs = json.load(open(os.path.join(ROOT, 'build/ui/messages.json')))
words = [e['text'] for e in msgs['words']['entries']]
texts = [e['text'] for e in msgs['text']['entries']]
with open(os.path.join(OUT, 'letter.txt'), 'w') as f:
    for k in range(3):
        for n in range(1, 8):
            f.write('== officer %d, promoted to rank %d (%s); score + %d\n' % (k, n, words[51 + n], 625 * (n + 1)))
            f.write(texts[101].replace('#', '\n') + '\n\n')
            f.write(texts[102].replace(words[51], words[48 + k], 1).replace('#', '\n') + '\n\n')
            f.write(texts[103].replace(words[51], words[51 + n], 1).replace('#', '\n') + '\n\n')
            f.write(texts[104].replace('#', '\n') + '\n\n')
print('done')
