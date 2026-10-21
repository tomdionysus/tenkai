# Droids and the elevator (car 0): set up a scenario from build/states/control.state, run it, and log every
# logic tick: the queue $A4A4, car 0, the player's lift flags, each tracked droid's entity and record, which
# elevator routines ran for it, and every random draw (F_D704) with its caller.
#
# usage: droidlift.py <scenario> <ticks>
# Logs to build/droidlift/<scenario>.log, screenshots to build/droidlift/<scenario>-<tick>.png.
import sys, struct, os
sys.path.insert(0, 'tools')
from wreckers import resume
from play import joydat

SCEN = {
    # officer far away (zone 6, as saved): droid 1 off screen in zone 4, ordered to zone 21 (lower deck)
    'off1': dict(officer=None, droids={1: ((1000, 760, 896), 4, 21)}),
    # officer in the upper lobby (corridor 4) watching: droid 1 comes along the corridor, ordered to zone 21
    'on1': dict(officer=((760, 776, 896), 8), droids={1: ((900, 776, 896), 8, 21)}),
    # officer in the lower lobby (corridor 13): droid 1 starts off screen upper, arrives on screen lower
    'onlow': dict(officer=((760, 776, 0), 25), droids={1: ((900, 776, 896), 8, 21)}),
    # two droids at once, officer far away
    'off2': dict(officer=None, droids={1: ((900, 776, 896), 8, 21), 2: ((930, 776, 896), 8, 26)}),
    # two droids at once, officer watching the upper lobby
    'on2': dict(officer=((760, 776, 896), 8), droids={1: ((900, 776, 896), 8, 21), 2: ((930, 776, 896), 8, 26)}),
}

name, ticks = sys.argv[1], int(sys.argv[2])
sc = SCEN[name]
os.makedirs('build/droidlift', exist_ok=True)
m = resume('build/states/control.state')
w = lambda a: struct.unpack('>h', m.read(a, 2))[0]
b = lambda a: m.read(a, 1)[0]


def mappos(x, y, z):
    return 2 * (0x400 + y - x), 0xc00 - x - y - z


if sc['officer']:
    (x, y, z), zone = sc['officer']
    m.write(0x25f30 + 0xa, struct.pack('>hhh', x, y, z))
    m.write(0x25f30 + 0x24, struct.pack('>h', zone))
for i, ((x, y, z), zone, dest) in sc['droids'].items():
    e = 0x8e16 + 16 * i
    mx, my = mappos(x, y, z)
    # as the order F_BC3E gives it: state 0, F = its own zone, E = the destination
    m.write(e + 1, bytes([0]))
    m.write(e + 2, struct.pack('>hhhhhh', zone, x, y, z, mx, my))
    m.write(e + 14, bytes([dest, zone]))

events = []
DROIDS = sorted(sc['droids'])


def ev(tag):
    def f(m):
        a0 = m.reg('a0')
        events.append('%s(%d st%02x)' % (tag, b(a0), b(a0 + 1)))
        return False
    return f


for addr, tag in ((0x7d70, 'F_7D70'), (0x8a5e, 'F_8A5E'), (0x2a78, 'F_2A78'), (0x2a92, 'F_2A92'),
                  (0x8b44, 'F_8B44'), (0x8884, 'F_8884'), (0x796e, 'F_796E'), (0x7e4a, 'F_7E4A'),
                  (0x9fa2, 'F_9FA2')):
    m.trap(addr, ev(tag))


def arrival(m):
    events.append('F_1C1C8(car fl %02x)' % b(m.reg('a0') + 1))
    return False


m.trap(0x1c1c8, arrival)


def rnd(m):
    sp = m.reg('a7')
    events.append('RND<-%06x' % m.long(sp))
    return False


m.trap(0xd704, rnd)

out = open('build/droidlift/%s.log' % name, 'w')
n = [0]


def snap():
    q = m.read(0xa4a4, 12).hex()
    car = 'car %02x %d %d %d' % (b(0x1c401), w(0x1c404), w(0x1c406), w(0x1c408))
    pl = 'pl st%02x 5ca00/01 %s' % (b(0x25f31), m.read(0x5ca00, 2).hex())
    parts = []
    for i in DROIDS:
        e = 0x8e16 + 16 * i
        s = 'd%d E[st%02x z%d %d,%d,%d E%d F%02x]' % (i, b(e + 1), w(e + 2), w(e + 4), w(e + 6), w(e + 8),
                                                   b(e + 14), b(e + 15))
        for r in range(1, 11):
            a = 0x25f30 + 40 * r
            if b(a) == i and b(a + 1) != 0xff:
                s += ' R%d[st%02x +2=%d +3=%02x +5=%d +6=%02x cmd%02x an%d %d,%d,%d z%d fr%d]' % (
                    r, b(a + 1), b(a + 2), b(a + 3), b(a + 5), b(a + 6), b(a + 7), b(a + 8), w(a + 10), w(a + 12),
                    w(a + 14), w(a + 0x24), w(a + 0x20))
        parts.append(s)
    return 'q %s | %s | %s view %d,%d | %s' % (q, car, pl, w(0x4ed8), w(0x4eda), ' | '.join(parts))


def tick(m):
    # at the top of the main loop: the state left by the previous tick, and what ran in it
    n[0] += 1
    out.write('t%4d %5d %s || %s\n' % (n[0], w(0x3807c), snap(), ' '.join(events)))
    out.flush()
    events.clear()
    return False


m.trap(0x0896, tick)
m.joy = joydat('still')
shots = sc['officer'] is not None
last = 0
while n[0] < ticks:
    t = n[0]
    m.run_frames(1)
    if shots and n[0] != t and n[0] % 8 == 0:
        m.screenshot('build/droidlift/%s-%04d.png' % (name, n[0]))
m.save_state('build/droidlift/%s.state' % name)
