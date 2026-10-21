# Walk the officer from build/states/control.state to the cryogenics data terminal (zone 6, type 17 rectangle
# X 1036-1056, Y 396-408) and log, per logic tick (F_1D72), his place, facing, the push counter $27AC, the mode,
# and every call of the console handlers F_276C / F_2770 and of F_1E822.
#   python -I tools/terminals_walk.py [out.state]  -> build/terminals/walk.log, build/shots/terminals-*.png
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume
from play import joydat

m = resume('build/states/control.state')
log = open('build/terminals/walk.log', 'w')
T = {'t': 0, 'frame0': None}
def W(a): return struct.unpack('>h', m.read(a, 2))[0]
def ev(s): log.write('    t%d f%d %s\n' % (T['t'], m.frame, s)); log.flush()
def tick(mm):
    T['t'] += 1
    r = m.read(0x25f30, 40)
    log.write('t%3d f%d mode %02x XYZ %d %d %d anim %d cmd %02x fr %d zone %d push %d joy %s\n' % (
        T['t'], m.frame, m.read(0xb5e8, 1)[0], *struct.unpack('>hhh', r[10:16]), r[8], r[7],
        struct.unpack('>h', r[0x20:0x22])[0], struct.unpack('>h', r[0x24:0x26])[0], W(0x27ac),
        m.read(0x1696, 6).hex()))
m.trap(0x1d72, tick)
m.trap(0x276c, lambda mm: ev('F_276C type 17 a0=$%x anim %d push %d' % (mm.reg('a0'), mm.read(mm.reg('a0') + 8, 1)[0], W(0x27ac))))
m.trap(0x2770, lambda mm: ev('F_2770 type 18 a0=$%x anim %d push %d' % (mm.reg('a0'), mm.read(mm.reg('a0') + 8, 1)[0], W(0x27ac))))
m.trap(0x1e822, lambda mm: ev('F_1E822 open terminal'))
m.trap(0x1e882, lambda mm: None)
m.trap(0x1c68, lambda mm: ev('sound %02x ch%d' % (mm.reg('d0') & 0xff, mm.reg('d1') & 0xff)))
m.trap(0x4c12a, lambda mm: ev('tune %d' % (mm.reg('d0') & 0xff)))

def until(cond, joy, limit=400):
    m.joy = joydat(joy)
    n = 0
    while not cond() and n < limit:
        m.run_frames(1); n += 1
    return n
X = lambda: W(0x25f3a); Y = lambda: W(0x25f3c)
until(lambda: X() >= 1044, 'up')
ev('reached X %d' % X())
until(lambda: m.read(0xb5e8, 1)[0] == 7, 'right')
ev('terminal open')
m.joy = joydat('still')
m.run_frames(4)
m.screenshot('build/shots/terminals-cryo.png')
m.run_frames(100)
m.screenshot('build/shots/terminals-cryo-later.png')
if len(sys.argv) > 1:
    m.save_state(sys.argv[1])
