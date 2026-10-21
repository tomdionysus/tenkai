# The HUD's droid slots 1-3 under their faces (remake/src/slots.js): remake/data/hud.png was captured with the
# three starting droids' faces in slots 1-3, but the original draws a face through its mask (colour 0 shows the
# screen beneath), so the remake needs the pod as it is under a face. Where a face's pixel is colour 0 the
# original's screen (build/shots/ui-play.png, a frame of play with droids 1-3 of models 1-3) shows that pod;
# where the face covers it, it is taken as black, the pod's middle. Writes those 16 by 16 squares into hud.png.
#
#   python3 tools/slot_base.py
import subprocess
import sys

sys.path.insert(0, 'tools')
from hud_palette import read_png, write_png  # noqa: E402

SLOTS = {1: (8, 136), 2: (8, 160), 3: (24, 176)}
FACES = 0x10334  # 16 by 16, four planes of words a line, $80 bytes each, model 1 first
LOAD = 0x7dc     # where build/game.bin is loaded

game = open('build/game.bin', 'rb').read()


def face_mask(model):
    base = FACES - LOAD + (model - 1) * 0x80
    rows = []
    for y in range(16):
        planes = [int.from_bytes(game[base + y * 8 + 2 * i:base + y * 8 + 2 * i + 2], 'big') for i in range(4)]
        word = planes[0] | planes[1] | planes[2] | planes[3]
        rows.append([(word >> (15 - x)) & 1 for x in range(16)])
    return rows


# The original's screen as RGB, the play screen's 200 lines from line 25
raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', 'build/shots/ui-play.png', '-vf', 'crop=320:200:0:25',
                      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
width, height, rows = read_png('remake/data/hud.png')
for model, (sx, sy) in SLOTS.items():
    mask = face_mask(model)
    for y in range(16):
        for x in range(16):
            o = ((sy + y) * 320 + sx + x) * 3
            rgb = b'\x00\x00\x00' if mask[y][x] else raw[o:o + 3]
            rows[sy + y][(sx + x) * 4:(sx + x) * 4 + 4] = rgb + b'\xff'
write_png('remake/data/hud.png', width, height, rows)
print('remake/data/hud.png: slots 1-3 as under a face')
