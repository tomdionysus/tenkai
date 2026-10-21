# Walk into another bay: python -I tools/battlepod_bays.py <name> X Y Z zone <joy>; logs 45 ticks.
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume
from play import joydat
name, X, Y, Z, zone, joy = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6]
m = resume('build/states/control.state')
def w(a): return struct.unpack('>h', m.read(a, 2))[0]
def b(a): return m.read(a, 1)[0]
p = 0x25f30
m.write(p + 0xa, struct.pack('>hhh', X, Y, Z)); m.write(p + 0x24, struct.pack('>h', zone)); m.write(0x1018c, bytes([0xd0]))
log = open('build/battlepod/bay-%s.log' % name, 'w'); tick = [0]
def on_tick(m):
    tick[0] += 1
    log.write('t%3d bp %02x stop %d st %02x cmd %02x an %d XYZ %d %d %d zone %d | doors %s | pool0 %s\n' % (tick[0], b(0x1b27e), b(0x1b27d),
              b(p+1), b(p+7), b(p+8), w(p+0xa), w(p+0xc), w(p+0xe), w(p+0x24), ' '.join(m.read(0x6262 + 8 * k, 2).hex() for k in range(4)), m.read(0x8e16, 4).hex()))
m.trap(0x1d72, on_tick)
m.joy = joydat(joy)
while tick[0] < 45: m.run_frames(1)
m.screenshot('build/shots/battlepod-bay-%s.png' % name)
