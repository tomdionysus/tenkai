# The end of a game in the emulator: the end sequence, game over, the high score table and its name entry, and
# what follows (the commander screen of a new game).
#   python tools/frontend_end.py <trigger> [score] [name]
# trigger: 'selfdestruct' (self-destruct minutes $1019C made negative), 'bulb' (bulb 0 unstable at $48 hot),
#          'dead' (all three officers dead, then Space as the player would press it), 'new' (game control menu:
#          G, the NEW button, Y).
# score: six BCD digits put in $10281-$10283 first (default 012345, which qualifies); name: typed at the entry
# (default TOM). Starts from build/states/control.state. Log build/frontend/end-<trigger>.log, screenshots
# build/shots/frontend-<trigger>-*.png.
import sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume   # noqa: E402

trigger = sys.argv[1] if len(sys.argv) > 1 else 'dead'
score = sys.argv[2] if len(sys.argv) > 2 else '012345'
name = sys.argv[3] if len(sys.argv) > 3 else 'TOM'
os.makedirs('build/frontend', exist_ok=True)
logf = open('build/frontend/end-%s.log' % trigger, 'w')
SCAN = {c: i for i, c in enumerate('..1234567890')}
SCAN.update({c: 0x10 + i for i, c in enumerate('QWERTYUIOP')})
SCAN.update({c: 0x1e + i for i, c in enumerate('ASDFGHJKL')})
SCAN.update({c: 0x2c + i for i, c in enumerate('ZXCVBNM')})
SCAN.update({' ': 0x39, '\n': 0x1c, '\b': 0x0e})


def log(s):
    line = '[%5d] %s' % (m.frame, s)
    print(line, flush=True)
    logf.write(line + '\n')
    logf.flush()


m = resume('build/states/control.state', log=lambda s: log('kit: ' + s))
f0 = m.frame
mode = lambda: m.read(0xb5e8, 1)[0]   # noqa: E731
shot_n = [0]


def shot(tag):
    p = 'build/shots/frontend-%s-%s.png' % (trigger, tag)
    m.screenshot(p)
    log('shot %s (mode %02X)' % (p, mode()))


EVENTS = {0x1765e: 'end sequence L_1765E', 0x12dd0: None, 0x23a34: 'game over / high score L_23A34',
          0x2417c: 'F_2417C score -> table', 0x23b4c: None, 0x25474: 'F_25474 restore the power-on snapshot',
          0x878: '$878 new game', 0x1f438: None, 0x1f2f2: 'F_1F2F2 leave the officer',
          0x1f770: 'F_1F770 game control menu', 0x1f8ba: 'F_1F8BA menu button', 0x1f9c2: 'F_1F9C2 Y confirmed',
          0x1fac2: 'F_1FAC2 NEW: score cleared', 0x2453a: 'F_2453A reload tiles', 0x24500: 'F_24500 load end picture'}
counts = {}


def ev(a, s):
    def fn(mm):
        counts[a] = counts.get(a, 0) + 1
        if s:
            log('%s (pass %d)' % (s, counts[a]))
        return False
    return fn


for a, s in EVENTS.items():
    m.trap(a, ev(a, s))

# 1C68 effects and 4C12A tunes
m.trap(0x1c68, lambda mm: (log('sound $%02X ch %d (curtune $%02X)' % (mm.reg('d0') & 0xff, mm.reg('d1') & 3,
                                                                        mm.read(0x1c62, 1)[0])), False)[1])
m.trap(0x4c12a, lambda mm: (log('tune %d started' % (mm.reg('d0') & 0xff)), False)[1])

pending = []   # scan codes to feed to F_15B4 (the keyboard interrupt's name entry), one per loop pass


def feed(mm):
    counts[0x23b4c] = counts.get(0x23b4c, 0) + 1
    if pending and mm.read(0x1fd64, 1)[0] and not mm.read(0x16a9, 1)[0] and counts[0x23b4c] % 4 == 0:
        code = pending.pop(0)
        mm.write(0x1698, bytes([code]))
        log('type scan code $%02X (pos $1652 = %d)' % (code, mm.word(0x1652)))
        mm.push(0x23b4c)
        mm.push(0x15b4)
        mm.trap(0x23b4c, lambda m2: (m2.trap(0x23b4c, feed), False)[1])   # skip the trap once on return
        return True
    return False


m.trap(0x23b4c, feed)

# The score
m.write(0x10281, bytes.fromhex(score))
log('score set to %s, trigger %s' % (score, trigger))


def call(addr, at=0x8a2, **regs):
    st = {'done': False}

    def fn(mm):
        if st['done']:
            return False
        st['done'] = True
        for r, v in regs.items():
            mm.reg(r, v)
        mm.push(at)
        mm.push(addr)
        return True
    m.trap(at, fn)


def key(code, frames=10):
    m.write(0x1698, bytes([code]))
    m.run_frames(frames)


if trigger == 'selfdestruct':
    m.write(0x10194, b'\xff')
    m.write(0x1019c, b'\xff')
elif trigger == 'bulb':
    # bulb 0 unstable: its frequency word $1D872 differs from the control's $1D87A (F_FAF2 recomputes the
    # flag $1D868 from these every tick); temperature $1D869 at $48 explodes at the next 64-tick step
    v = m.word(0x1d87a) ^ 0x10
    m.write(0x1d872, bytes([v >> 8, v & 255]))
    m.write(0x1d869, b'\x48')
elif trigger == 'dead':
    m.write(0x1f726, bytes(6))       # all three dead
    m.run_frames(2)
    key(0x39, 4)                     # Space: F_0ADA -> F_1F2F2 (the current officer is dead)
elif trigger == 'new':
    key(0x22, 30)                    # G: the game control menu
    shot('menu')
    # the NEW button (hotspot 19, x 216-232, y 27-43)
    m.write(0x169c, bytes([0, 224, 0, 35]))
    m.write(0x1582, bytes([0, 224, 0, 35]))
    m.run_frames(2)
    m.mouse_button = True            # the left button through CIA-A, as F_12A0 reads it; held 12 frames,
    m.run_frames(12)                 # since a pass of the main loop in mode 6 takes several frames
    m.mouse_button = False
    m.run_frames(30)
    shot('menu-new-confirm')
    key(0x15, 4)                     # Y

state = {'phase': 'run', 'typed': False, 'left': False, 'hs_frame': None}
t0 = time.time()
last_mode = None
while m.frame - f0 < 6000:
    m.run_frames(1)
    f = m.frame - f0
    md = mode()
    if md != last_mode:
        log('mode %02X' % md)
        last_mode = md
    if counts.get(0x1765e) and not counts.get(0x23a34) and f % 25 == 0:
        shot('seq-%04d' % f)
        log('end sequence: frame index $17792 = %d, text line $23868 = %d, char $12DCE = %d, ticks $3807C = %d'
            % (m.word(0x17792), m.word(0x23868), m.word(0x12dce), m.word(0x3807c)))
    if counts.get(0x23a34) and state['hs_frame'] is None and counts.get(0x23b4c):
        state['hs_frame'] = f
        log('high score loop running; qualified $243E2 = %02X entering $243E3 = %02X row $243EE = %d' %
            (m.read(0x243e2, 1)[0], m.read(0x243e3, 1)[0], m.word(0x243ee)))
    hs = state['hs_frame']
    if hs is not None and not state['left']:
        g = f - hs
        if g in (1, 20, 60, 120, 200):
            shot('hiscore-%03d' % g)
            log('table: ' + ' | '.join(m.read(0x242e6 + 20 * i, 19).decode('latin-1') for i in range(10)))
            log('background pos $23C1E = %d, %d, waypoint %d' % (m.word(0x23c1e), m.word(0x23c20), m.word(0x23bf8)))
        if g == 60 and m.read(0x243e3, 1)[0] and not state['typed']:
            state['typed'] = True
            pending.extend(SCAN[c] for c in name)
        if state['typed'] and not pending and m.read(0x243e3, 1)[0] and not state.get('entered'):
            state['entered'] = f
            shot('hiscore-name')
            pending.append(0x1c)
            log('Return')
        if g == 300:
            shot('hiscore-300')
            log('table: ' + ' | '.join(m.read(0x242e6 + 20 * i, 19).decode('latin-1') for i in range(10)))
            log('press Space')
            m.write(0x1698, b'\x39')
            state['left'] = f
    if state['left'] and f - state['left'] in (40, 80, 160):
        shot('after-%d' % (f - state['left']))
    if state['left'] and md == 8 and f - state['left'] > 170:
        shot('commander')
        break
log('done in %.0f s; counts %s' % (time.time() - t0, {('%X' % k): v for k, v in counts.items()}))
m.save_state('build/frontend/end-%s.state' % trigger)
