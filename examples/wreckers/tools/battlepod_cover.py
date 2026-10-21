# Which code runs while the Battlepod is up: coverage over 100 frames from build/battlepod/run1-in.state,
# reported as routine entry points (labels in build/game.s) with execution counts, and frames vs ticks.
import sys, re, struct
sys.path.insert(0, 'tools')
from wreckers import resume
m = resume('build/battlepod/run1-in.state')
ticks = [0]; pods = [0]; frames = 100
m.trap(0x1d72, lambda m: ticks.__setitem__(0, ticks[0] + 1))
m.trap(0x1a9c4, lambda m: pods.__setitem__(0, pods[0] + 1))
m.clear_coverage()
m.run_frames(frames)
c = m.counts()
labels = {}
for line in open('build/game.s'):
    g = re.match(r'^F_([0-9a-f]+):', line)
    if g: labels[int(g.group(1), 16)] = 1
hit = sorted(a for a in labels if c.get(a))
print('frames', frames, 'ticks', ticks[0], 'pod updates', pods[0], 'main loops', c.get(0x896))
for a in hit:
    print('%06x %d' % (a, c[a]))
