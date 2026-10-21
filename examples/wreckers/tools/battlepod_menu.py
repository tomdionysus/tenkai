# Open a screen (M, the message archive, mode 12) while the Battlepod is up, then return with Space:
# does the pod freeze, and where does the scroll $4ED8 go (F_0C46 on the way back)?
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume
m = resume('build/battlepod/run1-in.state')
def w(a): return struct.unpack('>h', m.read(a, 2))[0]
def b(a): return m.read(a, 1)[0]
log = open('build/battlepod/probe-menu.log', 'w')
tick = [0]
def on_tick(m):
    tick[0] += 1
    live = [(i, m.read(0x25f30 + 40 * i, 2).hex(), w(0x25f30 + 40 * i + 10), w(0x25f30 + 40 * i + 12)) for i in range(19) if b(0x25f31 + 40 * i) != 0xff]
    log.write('t%3d mode %02x bp %02x scr %s pod %d,%d up %d snd %s %02x | live %s\n' % (tick[0], b(0xb5e8), b(0x1b27e),
              m.read(0x4ed8, 4).hex(), w(0x1b1e0), w(0x1b1e2), b(0x1b287), m.read(0x1c64, 4).hex(), b(0x4c1f6), live))
m.trap(0x1d72, on_tick)
def run(n):
    t = tick[0] + n
    while tick[0] < t: m.run_frames(1)
run(5); m.write(0x1698, bytes([0x32])); run(12); m.screenshot('build/shots/battlepod-menu-archive.png')
m.write(0x1698, bytes([0x39])); run(25); m.screenshot('build/shots/battlepod-menu-back.png')
