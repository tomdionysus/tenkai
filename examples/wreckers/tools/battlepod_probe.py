# Short Battlepod probes, logging every tick (trap at F_1D72):
#   python -I tools/battlepod_probe.py dockfast   from run1-in.state hold up from the first tick until docked
#   python -I tools/battlepod_probe.py bounce     from run1-in.state hold down 40 ticks, then still 30
#   python -I tools/battlepod_probe.py stayout    from run1-out.state stand still 50 ticks (does he go back in?)
#   python -I tools/battlepod_probe.py escape-DIR from run1-in.state dock, then hold DIR (up, down, left, right,
#                                                 up-left...) from the tick he has control again (can he walk away?)
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume

def joy(d):
    r, l, dn, u = 'right' in d, 'left' in d, 'down' in d, 'up' in d
    return (r << 1) | (l << 9) | ((dn ^ r) << 0) | ((u ^ l) << 8)

what = sys.argv[1]
m = resume('build/battlepod/run1-out.state' if what == 'stayout' else 'build/battlepod/run1-in.state')
def w(a): return struct.unpack('>h', m.read(a, 2))[0]
def b(a): return m.read(a, 1)[0]
p = 0x25f30
log = open('build/battlepod/probe-%s.log' % what, 'w')
tick = [0]
def on_tick(m):
    tick[0] += 1
    log.write('t%3d bp %02x st %02x cmd %02x an %d XY %d %d d6a %d door %s | joy %02x | pod %d,%d f%d/%d lock %d up %d trail %s\n' % (
        tick[0], b(0x1b27e), b(p+1), b(p+7), b(p+8), w(p+0xa), w(p+0xc), b(0x1d6a), m.read(0x6262, 8).hex(), b(0x169a),
        w(0x1b1e0), w(0x1b1e2), w(0x1b1e4), w(0x1b1ea), b(0x1b286), b(0x1b287),
        ' '.join('%d,%d' % tuple(struct.unpack('>hh', m.read(0x1b1a4 + 6 * k, 4))) for k in range(12))))
m.trap(0x1d72, on_tick)
# (A trap on F_1AAFE itself stops the dock from happening: escape probes go without it)
if not what.startswith('escape-'): m.trap(0x1aafe, lambda m: log.write('   DOCK at tick %d\n' % tick[0]))
def run(n, d):
    m.joy = joy(d); t = tick[0] + n
    while tick[0] < t: m.run_frames(1)
if what == 'dockfast':
    m.joy = joy('up')
    while b(0x1b27e) and tick[0] < 120: m.run_frames(1)
    run(3, '')
elif what == 'bounce':
    run(40, 'down'); m.screenshot('build/shots/battlepod-bounce.png'); run(30, '')
elif what.startswith('escape-'):
    m.joy = joy('up')
    while b(0x1b27e) and tick[0] < 120: m.run_frames(1)
    log.write('   DOCKED by tick %d\n' % tick[0])
    m.joy = 0
    while b(0x1d6a) and tick[0] < 200: m.run_frames(1)
    log.write('   CONTROL at tick %d\n' % tick[0])
    run(40, what[7:].replace('-', ' '))
else:
    run(50, ''); m.screenshot('build/shots/battlepod-stayout.png')
