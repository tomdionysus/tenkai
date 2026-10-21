# The console push counter $27AC survives walking away: from build/states/control.state push the cryogenics
# console for 3 ticks, walk off, come back; logs the counter per tick.
#   python -I tools/terminals_counter.py -> build/terminals/counter.log
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume
from play import joydat
m = resume('build/states/control.state')
log = open('build/terminals/counter.log', 'w')
T = {'t': 0}
def tick(mm):
    T['t'] += 1
    r = mm.read(0x25f30, 40)
    log.write('t%d mode %02x joy %s XY %d %d anim %d push %d\n' % (T['t'], mm.read(0xb5e8, 1)[0], J['j'],
              *struct.unpack('>hh', r[10:14]), r[8], mm.word(0x27ac)))
J = {'j': 'up'}
m.trap(0x1d72, tick)
m.trap(0x1e822, lambda mm: log.write('    F_1E822 at t%d\n' % T['t']) and None)   # a true result would skip the routine
def hold(j, cond, limit=600):
    J['j'] = j; m.joy = joydat(j); n = 0
    while not cond() and n < limit: m.run_frames(1); n += 1
X = lambda: struct.unpack('>h', m.read(0x25f3a, 2))[0]
hold('up', lambda: X() >= 1044)
hold('right', lambda: m.word(0x27ac) >= 3)
t = T['t']; hold('left', lambda: T['t'] >= t + 6)
t = T['t']; hold('still', lambda: T['t'] >= t + 10)
hold('right', lambda: m.read(0xb5e8, 1)[0] == 7)
m.run_frames(10)
