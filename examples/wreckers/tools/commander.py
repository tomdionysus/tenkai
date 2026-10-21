# The commander selection screen (mode 8, F_1F438) for the remake: the screen as the game starts, and for each
# officer the patch that shows him DECEASED (his name word at $26DDA + 6k set to text $61 + k, as F_1F438 does
# when his alive word is 0), found by redrawing with that officer dead and comparing.
#
#   python tools/commander.py
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'build', 'ui'))
from wreckers import resume
from pic import png
import drive

OUT = os.path.join(os.path.dirname(__file__), '..', 'remake', 'data')

def screen(dead=None):
    m = resume('build/states/commander.state')
    if dead is not None:
        m.write(0x1f726 + 2 * dead, b'\x00\x00')
    # The state was saved while F_1F438 waits in F_6414 (the fade); it reads the alive words after that
    m.run_frames(60)
    assert drive.mode(m) == 8, drive.mode(m)
    return [bytes(r) for r in m.last_screen]

# The display's lines 25-224 are the remake's 200
FIRST, H = 25, 200
base = screen()
img = bytearray()
for y in range(FIRST, FIRST + H):
    for x in range(320):
        img += base[y][x * 3:x * 3 + 3] + b'\xff'
png(os.path.join(OUT, 'commander.png'), 320, H, img, rgba=True)
patches = []
for k in range(3):
    s = screen(k)
    diff = [(x, y) for y in range(FIRST, FIRST + H) for x in range(320) if s[y][x * 3:x * 3 + 3] != base[y][x * 3:x * 3 + 3]]
    x0, x1 = min(p[0] for p in diff), max(p[0] for p in diff) + 1
    y0, y1 = min(p[1] for p in diff), max(p[1] for p in diff) + 1
    patch = bytearray()
    for y in range(y0, y1):
        for x in range(x0, x1):
            patch += s[y][x * 3:x * 3 + 3] + b'\xff'
    png(os.path.join(OUT, 'deceased-%d.png' % k), x1 - x0, y1 - y0, patch, rgba=True)
    patches.append({'x': x0, 'y': y0 - FIRST, 'width': x1 - x0, 'height': y1 - y0})
json.dump({'height': H, 'deceased': patches}, open(os.path.join(OUT, 'commander.json'), 'w'))
print('screen', H, 'lines; deceased patches', patches)
