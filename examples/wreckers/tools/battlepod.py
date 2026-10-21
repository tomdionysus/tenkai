# Battlepod capture: from build/states/control.state put the officer at the bay door of Battlepod 0 (zone 2),
# walk in, fly the pod with a scripted joystick (optionally with a forced spore wave on side 0), dock and walk
# out. Logs every logic tick (trap at F_1D72) and each Battlepod update (trap at F_1A9C4).
#   python -I tools/battlepod.py <name> [wave]
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume

name = sys.argv[1]
wave = len(sys.argv) > 2 and sys.argv[2] == 'wave'
OUT = 'build/battlepod/'


def joy(d):
    r, l, dn, u = 'right' in d, 'left' in d, 'down' in d, 'up' in d
    return (r << 1) | (l << 9) | ((dn ^ r) << 0) | ((u ^ l) << 8)


m = resume('build/states/control.state')
def w(a): return struct.unpack('>h', m.read(a, 2))[0]
def b(a): return m.read(a, 1)[0]
p = 0x25f30
m.write(p + 0xa, struct.pack('>hhh', 1332, 744, 896)); m.write(p + 0x24, struct.pack('>h', 2))
m.write(0x1018c, bytes([0xd0]))
log = open(OUT + name + '.log', 'w')
tick = [0]; pod = [0]; last = [None]
events = []

def on_tick(m):
    tick[0] += 1
    sp = m.read(0xd786, 256)
    side0 = [(sp[i+1], sp[i+2], sp[i+3]) for i in range(0, 256, 4) if sp[i] == b(0x1b27d)]
    row = (b(0x1b27e), b(p+1), b(p+7), b(p+8), w(p+0xa), w(p+0xc), b(0x1d6a), m.read(0x6262, 8).hex(),
           m.read(0x8e16, 4).hex(), m.read(0x4ed8, 4).hex(), b(0x169a), b(0x1697),
           w(0x1b1e0), w(0x1b1e2), w(0x1b1e4), w(0x1b1ea), b(0x1b284), b(0x1b286), b(0x1b287),
           m.read(0x10281, 3).hex(), w(0xd71c), w(0xd720), m.read(0x1c64, 4).hex(), b(0x4c1f6), b(0xb5e8))
    log.write('t%4d pod%4d bp %02x st %02x cmd %02x an %d XY %d %d d6a %d door %s pool0 %s scr %s | joy %02x fire %d | '
              'pod %d,%d f%d/%d fire %02x lock %d up %d | score %s wave %d left %d | snd %s %02x mode %02x | side %d %s\n'
              % ((tick[0], pod[0]) + row + (len(side0), ' '.join('%02x:%d,%d' % s for s in side0[:6]))))
    log.flush()

def on_pod(m):
    pod[0] += 1

def on_catch(m):
    events.append((tick[0], pod[0], 'catch', m.read(m.reg('a0'), 4).hex()))
    log.write('   CATCH spore %s at tick %d\n' % (m.read(m.reg('a0'), 4).hex(), tick[0]))

def on_dock(m):
    log.write('   DOCK (F_1AAFE) at tick %d\n' % tick[0])

m.trap(0x1d72, on_tick)
m.trap(0x1a9c4, on_pod)
m.trap(0x1af76, on_catch)
m.trap(0x1aafe, on_dock)

# phase 1: walk in (push -Y) until the pod runs
m.joy = joy('left')
while not b(0x1b27e) and tick[0] < 80:
    m.run_frames(1)
t0 = tick[0]
log.write('   POD STARTS at tick %d\n' % t0)
m.joy = joy('')
if wave:
    # force a wave from side 0 (the side this bay sees) with many spores left
    m.write(0xd71c, struct.pack('>h', 0)); m.write(0xd720, struct.pack('>h', 400))
m.save_state(OUT + name + '-in.state')

def run_until(t):
    while tick[0] < t:
        m.run_frames(1)

shots = []
script = [  # (ticks after start, joystick, fire)
    (10, '', 0), (30, 'down', 0), (40, 'down left', 0), (55, 'right', 0), (70, 'down right', 0),
    (90, 'down', 1), (130, '', 1), (160, 'left', 1), (190, 'right', 1), (220, '', 0), (240, 'up', 0),
]
for n, (dt, d, f) in enumerate(script):
    run_until(t0 + dt)
    m.screenshot('build/shots/battlepod-%s-%03d.png' % (name, dt))
    m.joy = joy(d); m.fire = bool(f)
# hold up until docked and walked out
while b(0x1b27e) and tick[0] < t0 + 600:
    m.run_frames(1)
    if (tick[0] - t0) % 40 == 0: m.screenshot('build/shots/battlepod-%s-%03d.png' % (name, tick[0] - t0))
log.write('   POD ENDS at tick %d\n' % tick[0])
m.joy = joy('')
run_until(tick[0] + 40)
m.screenshot('build/shots/battlepod-%s-out.png' % name)
m.save_state(OUT + name + '-out.state')
print('pod start', t0, 'end tick', tick[0], 'pod updates', pod[0], 'catches', len(events))
