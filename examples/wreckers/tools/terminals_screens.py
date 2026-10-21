# Every data terminal text: from the open cryogenics terminal (build/terminals/cryo-open.state, made by
# tools/terminals_walk.py), set the zone the screen reports ($8E18) and the station values each status routine
# reads (the status routine follows the officer's zone $25F54, the location line $8E18), let the game draw, and take a screenshot. Also checks which text F_1E8AA picks (trap on F_12B18).
#   python -I tools/terminals_screens.py -> build/shots/terminals-<name>.png, build/terminals/screens.log
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume

log = open('build/terminals/screens.log', 'w')
def run(name, zone, pokes=(), frames=12, shot=True):
    m = resume('build/terminals/cryo-open.state')
    got = []
    m.trap(0x12b18, lambda mm: got.append(mm.reg('d0') & 0xffff))
    def hold(mm):   # the officer's zone is worked out again every tick: set it (and the pokes) before each draw
        mm.write(0x25f54, bytes([0, zone]))
        for a, v in pokes:
            mm.write(a, bytes(v))
    m.trap(0x1e89c, hold)
    for a, v in pokes:
        m.write(a, bytes(v))
    m.write(0x8e18, bytes([0, zone]))
    for a, v in pokes:   # again after a tick, in case the game moved a level
        m.write(a, bytes(v))
    m.run_frames(frames)
    for a, v in pokes:
        m.write(a, bytes(v))
    m.run_frames(6)
    texts = sorted(set(got))
    log.write('%-22s zone %2d pokes %s -> text %s\n' % (name, zone, ' '.join('$%X=%s' % (a, bytes(v).hex()) for a, v in pokes), texts))
    log.flush()
    if shot:
        m.screenshot('build/shots/terminals-%s.png' % name)
    return m

G, A, V = 0x1018c, 0x1018d, 0x1018e
INF = lambda z, n: (0x5d05a + z, [n])
run('z02-battlepod0', 2)
run('z02-battlepod0-lowpower', 2, [(G, [0x18])])
run('z04-atmo', 4)
run('z04-atmo-stress', 4, [(A, [0x60])])
run('z06-cryo-two', 6)
run('z06-cryo-vacant', 6, [(0x1f730, [0xff, 0xff, 0xff])])
run('z06-cryo-one', 6, [(0x1f730, [0xff, 0x01, 0xff])])
run('z06-cryo-infested', 6, [INF(6, 0x11)])
run('z09-grav', 9)
run('z09-grav-failing', 9, [(V, [0x40])])
run('z09-grav-failing-low', 9, [(V, [0x10])])
run('z11-battlepod1', 11)
run('z13-bulb1', 13)
run('z13-bulb1-unstable', 13, [(0x1d86a, [1, 8])])
run('z13-bulb1-cooling', 13, [(0x1d86a, [0, 7])])
run('z15-recharge', 15)
run('z15-recharge-low', 15, [(G, [0x60])])
run('z17-bulb2', 17)
run('z19-stores', 19)
run('z19-stores-infested', 19, [INF(19, 3)])
run('z21-factory', 21)
run('z21-factory-building', 21, [(0x101a5, [0x01, 0x82, 0x83, 0xff])])
run('z21-factory-building1', 21, [(0x101a5, [0x01, 0x82, 0x03, 0xff])])
run('z21-factory-nopower', 21, [(G, [0x30])])
run('z21-factory-malfunction', 21, [INF(21, 0x10)])
run('z23-battlepod2', 23)
run('z26-generator', 26)
run('z26-generator-70', 26, [(G, [0x70])])
run('z26-generator-7f', 26, [(G, [0x7f])])
run('z26-generator-80', 26, [(G, [0x80])])
run('z26-generator-60', 26, [(G, [0x60])])
run('z28-stores', 28)
run('z30-bulb3', 30)
run('z06-countdown', 6, [(0x10194, [1]), (0x1019b, [0x2a]), (0x1019c, [0x31])])
for z in (0, 1, 3, 33):
    run('z%02d-other' % z, z, shot=False)
