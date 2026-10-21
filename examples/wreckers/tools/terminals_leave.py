# Leaving the data terminal (mode 7) by Space, Q and the quit icon, from build/terminals/cryo-open.state, and
# opening it again: logs the mode, sounds, tunes and the curtune byte $1C62 per tick.
#   python -I tools/terminals_leave.py -> build/terminals/leave.log, build/shots/terminals-left-*.png
import sys, struct
sys.path.insert(0, 'tools'); sys.path.insert(0, 'build/ui')
from wreckers import resume
from play import joydat
import drive

log = open('build/terminals/leave.log', 'w')
def session(name, leave):
    m = resume('build/terminals/cryo-open.state')
    T = {'t': 0}
    def ev(s): log.write('    %s t%d f%d %s\n' % (name, T['t'], m.frame, s)); log.flush()
    def tick(mm):
        T['t'] += 1
        r = mm.read(0x25f30, 40)
        log.write('%s t%d f%d mode %02x curtune %02x cmd %02x anim %d XY %d %d push %d\n' % (
            name, T['t'], mm.frame, mm.read(0xb5e8, 1)[0], mm.read(0x1c62, 1)[0], r[7], r[8],
            *struct.unpack('>hh', r[10:14]), mm.word(0x27ac)))
    m.trap(0x1d72, tick)
    m.trap(0x1c68, lambda mm: ev('sound %02x ch%d' % (mm.reg('d0') & 0xff, mm.reg('d1') & 0xff)))
    m.trap(0x4c12a, lambda mm: ev('tune %d' % (mm.reg('d0') & 0xff)))
    m.trap(0x4c146, lambda mm: ev('driver: stop all'))
    m.trap(0x1e822, lambda mm: ev('F_1E822'))
    m.trap(0xb9ac, lambda mm: ev('F_B9AC quit'))
    m.run_frames(20)
    ev('leave by %s' % name)
    leave(m)
    m.run_frames(20)
    m.screenshot('build/shots/terminals-left-%s.png' % name)
    # step back one tick and push again
    m.joy = joydat('left'); m.run_frames(12)
    m.joy = joydat('right')
    n = 0
    while m.read(0xb5e8, 1)[0] != 7 and n < 300:
        m.run_frames(1); n += 1
    ev('reopened: mode %02x after %d frames' % (m.read(0xb5e8, 1)[0], n))
    m.joy = joydat('still')
    m.run_frames(30)
    ev('driver playing flag $4C18C %02x' % m.read(0x4c18c, 1)[0])

session('space', lambda m: drive.key(m, 'SPACE', 1))
session('q', lambda m: drive.key(m, 'Q', 1))
session('icon', lambda m: drive.click(m, 276, 14, 1))
