# The main program's front-end assets, from the disk image and build/game.bin (no emulation):
#   python tools/frontend_game.py
# Writes build/frontend/: end-picture.png (the end sequence's background, game file 2 = sectors 142-181),
# end-frame-NN.png (its animation frames), end-sequence.json (the 37 steps), hiscore.json (the table as in the
# program, its layout and colours, the palettes).
import os, sys, json, struct
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'amiga-tools', 'tools'))
import packers   # noqa: E402
from pic import png   # noqa: E402

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'build', 'frontend')
os.makedirs(OUT, exist_ok=True)
disk = open(os.path.join(ROOT, 'original', 'wreckers.adf'), 'rb').read()
game = open(os.path.join(ROOT, 'build', 'game.bin'), 'rb').read()
G = lambda a, n: game[a - 0x7dc:a - 0x7dc + n]                     # noqa: E731
w16 = lambda a: struct.unpack('>H', G(a, 2))[0]                     # noqa: E731
s16 = lambda a: struct.unpack('>h', G(a, 2))[0]                     # noqa: E731
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))   # noqa: E731
pal = lambda a: [w16(a + 2 * i) for i in range(16)]                # noqa: E731


def rgba(data, palette, w, h, transparent0=True):
    out = bytearray(w * h * 4)
    words = w // 16
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * 8
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                o = (y * w + wx * 16 + b) * 4
                out[o:o + 4] = rgb(palette[ci]) + (b'\x00' if transparent0 and ci == 0 else b'\xff')
    return out


# Game file table $244D8: start sector, count, load address
gfiles = [struct.unpack('>HHI', G(0x244d8 + 8 * i, 8)) for i in range(5)]

# ---- the end sequence: picture + frames (F_24500 unpacks $4EBC bytes to $3808A) ----
END_PAL = pal(0x17b50)
first, count, _ = gfiles[2]
end = packers.decrunch(disk[first * 512:(first + count) * 512], 0x4ebc)
png(os.path.join(OUT, 'end-picture.png'), 320, 200, rgba(end[:32000], END_PAL, 320, 200, False), rgba=True)
# Frame pointers as F_17794 builds them ($5D292): 37 records of 10 bytes at $17986: word0, x, y, w, h
recs = [[s16(0x17986 + 10 * i + 2 * k) for k in range(5)] for i in range(0x25)]
ptrs = [0x3fd8a]
p = 0x3fd8a
for i in range(1, 0x25):
    prev = recs[i - 1]
    if prev[0] >= 0:
        p += (prev[3] // 2) * prev[4] + (recs[i][0] if recs[i][0] >= 0 else 0)
    ptrs.append(p)
steps = []
for i, r in enumerate(recs):
    if r[0] >= 0 or r[0] == -2:
        src = i if r[0] >= 0 else r[1]
        rr = recs[src]
        x, y, w, h = rr[1] & 0x1f0, rr[2], rr[3], rr[4]
        x = (rr[1] & 0x1f0) + 16          # buffer byte offset (x & $1F0) / 2 + 8: 16 pixels further right
        if i == src:
            off = ptrs[i] - 0x3808a
            img = rgba(end[off:off + (w // 2) * h], END_PAL, w, h)
            png(os.path.join(OUT, 'end-frame-%02d.png' % i), w, h, img, rgba=True)
        steps.append({'step': i, 'frame': src, 'x': x, 'y': y, 'w': w, 'h': h,
                      'sound': 'effect $0E channel 0' if i == 15 else None})
    else:
        c = r[1]
        steps.append({'step': i, 'palette': 'restore $17B50' if c == 0 else 'all 16 colours %03X' % c,
                      'sound': 'effect $0E on channels 0-3' if c == 0x884 else None})
json.dump({'palette_17B50': ['%03X' % c for c in END_PAL], 'records_17986': recs,
           'frame_pointers': ['$%X' % q for q in ptrs], 'steps': steps,
           'texts_2386A': {'bulb': ['BULB <n> HAS EXPLODED.', 'NEOPLASMIC CHAIN REACTION PROCEEDING',
                                    'TRANSMISSION TERMINATED'],
                           'selfdestruct': ['AUTO STERILISATION PROCEEDING', 'BEACON 04532N DESTRUCT ENABLED',
                                            'STERILIZATION COMPLETE']}},
          open(os.path.join(OUT, 'end-sequence.json'), 'w'), indent=1)

# ---- the high score table ----
rows = [G(0x242e6 + 20 * i, 19).decode('latin-1') for i in range(10)]
line_colours = list(G(0x24470, 10)) + [None] * 80 + list(G(0x244ca, 10))
entries = []
for i in range(8):
    r = G(0x242fa + 20 * i, 20)
    entries.append({'row': i, 'text': r[:19].decode('latin-1'), 'name': r[0:6].decode('latin-1'),
                    'ranks': r[8:11].decode('latin-1'), 'score': r[13:19].decode('latin-1')})
json.dump({'rows_242E6': rows, 'entries_242FA': entries,
           'line_colours_24470': {'header': list(G(0x24470, 10)), 'entry_file': list(G(0x2447a, 10)),
                                  'entry_set_by_F_23FE8': [12, 12, 12, 12, 11, 11, 11, 11, 0, 0],
                                  'entry_new': [14, 14, 14, 14, 13, 13, 13, 13, 0, 0],
                                  'enter_name_row': list(G(0x244ca, 10))},
           'palette_1CDC': ['%03X' % c for c in pal(0x1cdc)],
           'black_1F706': ['%03X' % c for c in pal(0x1f706)],
           'background_waypoints_23BFA': [[w16(0x23bfa + 4 * i), w16(0x23bfc + 4 * i)] for i in range(9)],
           'game_files_244D8': [{'sector': a, 'count': b, 'to': '$%X' % c} for a, b, c in gfiles]},
          open(os.path.join(OUT, 'hiscore.json'), 'w'), indent=1)
print('end file %d bytes; frames %s' % (len(end), [s.get('frame') for s in steps]))
for r in rows:
    print(repr(r))
