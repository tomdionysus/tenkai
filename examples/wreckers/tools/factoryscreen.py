# Capture the droid factory desk (game mode 4) for the remake without its changing parts: the texts (F_12814),
# the pictures (F_1CC28) and the progress bar (F_1CB42) are switched off; the remake draws them. Also exports
# the eight models' 32 by 32 faces ($10834 + $200 (model - 1)).
#
#   python tools/factoryscreen.py
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'build', 'ui'))
from wreckers import resume
from pic import png
import drive

OUT = os.path.join(os.path.dirname(__file__), '..', 'remake', 'data')
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'build', 'shots')
# The play display is lines 25-224 of the emulator's frame; the desk covers the top 160 of it
FIRST, TOP = 25, 160

def capture(vacant):
    m = resume('build/states/control.state')
    for routine in (0x12814, 0x1cc28, 0x1cb42):
        m.replace(routine, lambda mm: None)
    # A vacant port (port 1's class $FF) shows the arrows and OK (hotspot group 4)
    if vacant:
        m.write(0x101a5, b'\xff')
    drive.call(m, 0x1c9fa)
    m.run_frames(6)
    assert drive.mode(m) == 4, drive.mode(m)
    m.screenshot(os.path.join(SHOTS, 'factory-bare-%d.png' % vacant))
    return m

# Stacked: the desk with a droid at the port, then with the port vacant
img = bytearray()
for vacant in (0, 1):
    m = capture(vacant)
    for y in range(FIRST, FIRST + TOP):
        row = m.last_screen[y]
        for x in range(320):
            img += row[x * 3:x * 3 + 3] + b'\xff'
png(os.path.join(OUT, 'factory.png'), 320, TOP * 2, img, rgba=True)

# The pictures (F_1CC28: the model's face and a frame of its sprite), as the game draws them: for each model,
# the desk with pictures on less the bare desk, as one patch
bare = [bytes(r) for r in capture(1).last_screen]
patches, layout = [], None
for model in range(1, 9):
    m = resume('build/states/control.state')
    for routine in (0x12814, 0x1cb42):
        m.replace(routine, lambda mm: None)
    m.write(0x101a5, bytes([model]))
    drive.call(m, 0x1c9fa)
    m.run_frames(6)
    shot = [bytes(r) for r in m.last_screen]
    # Only the picture column, left of the desk's frame (the rest of the screen animates on its own)
    diff = [(x, y) for y in range(FIRST + 7, FIRST + 120) for x in range(32, 72) if shot[y][x * 3:x * 3 + 3] != bare[y][x * 3:x * 3 + 3]]
    box = (min(p[0] for p in diff), min(p[1] for p in diff), max(p[0] for p in diff) + 1, max(p[1] for p in diff) + 1)
    layout = box if layout is None else (min(layout[0], box[0]), min(layout[1], box[1]), max(layout[2], box[2]), max(layout[3], box[3]))
    patches.append(shot)
x0, y0, x1, y1 = layout
pic = bytearray()
for y in range(y0, y1):
    for shot in patches:
        for x in range(x0, x1):
            pic += shot[y][x * 3:x * 3 + 3] + b'\xff'
png(os.path.join(OUT, 'factory-pictures.png'), (x1 - x0) * 8, y1 - y0, pic, rgba=True)
json.dump({'height': TOP, 'pictures': {'x': x0, 'y': y0 - FIRST, 'width': x1 - x0, 'height': y1 - y0}}, open(os.path.join(OUT, 'factory.json'), 'w'))
print('exported factory.png, factory-pictures.png', layout)
