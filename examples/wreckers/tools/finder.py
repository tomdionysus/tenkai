# Find variables that change steadily while the joystick is held one way: words that move in the same
# direction every few frames. A cheat-finder, for locating positions.
#   python tools/finder.py <state> <direction> [frames]
import sys, os, struct
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
from play import joydat
m = resume(sys.argv[1])
m.joy = joydat(sys.argv[2])
frames = int(sys.argv[3]) if len(sys.argv) > 3 else 40
snaps = []
for f in range(frames):
    m.run_frames(1)
    snaps.append(m.read(0, 0x70000))
m.screenshot('build/shots/finder-%s.png' % sys.argv[2])
def scan(fmt, size):
    series = [struct.unpack('>%d%s' % (len(sn) // size, fmt), sn) for sn in snaps[::2]]
    out = []
    for i in range(len(series[0])):
        vals = [sr[i] for sr in series]
        d = [vals[k + 1] - vals[k] for k in range(len(vals) - 1)]
        moved = sum(1 for x in d if x)
        if moved >= 4 and (all(x >= 0 for x in d) or all(x <= 0 for x in d)) and max(abs(x) for x in d) < 64:
            out.append((i * size, vals))
    return out

for fmt, size, label in (('H', 2, 'word'), ('B', 1, 'byte')):
    hits = scan(fmt, size)
    for a, vals in hits[:40]:
        print('%s $%05x  %s' % (label, a, ' '.join('%d' % v for v in vals)))
    print(len(hits), 'steady', label + 's')
