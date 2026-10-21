# The title sequence in the emulator, from boot to the main program, with frame-stamped events and screenshots.
#   python tools/frontend_boot.py [anim_frames] [press]
# anim_frames: how long to leave the animated title picture before pressing fire (default 1500 frames).
# press: 'fire' (joystick fire), 'mouse' (left button) or 'key' (a key code into $674, as the title's keyboard
# interrupt would store it). Also presses fire once during the second credits page (with 'skip' as argv[3]) to
# see the skip. Log: build/frontend/boot.log; screenshots build/shots/frontend-boot-*.png.
import sys, os, time
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import machine   # noqa: E402

anim_frames = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
press = sys.argv[2] if len(sys.argv) > 2 else 'fire'
skip = len(sys.argv) > 3 and sys.argv[3] == 'skip'
tag = '-'.join(['boot'] + sys.argv[1:])
os.makedirs('build/frontend', exist_ok=True)
logf = open('build/frontend/%s.log' % tag, 'w')


def log(s):
    line = '[%5d] %s' % (m.frame, s)
    print(line)
    logf.write(line + '\n')


m = machine(log=lambda s: log('kit: ' + s))
EVENTS = {0x726: 'F_0726 load + unpack picture 0, fade in', 0x7a0: 'F_07A0 load music (file 3)',
          0x140b2: 'title tune start ($140B2)', 0x918: 'F_0918 load picture 1 (packed copy)',
          0x810: 'F_0810 load main program (file 2)', 0x938: 'F_0938 animated title picture',
          0xd10: 'F_0D10 credits', 0x14106: 'tune fade ($14106)', 0x140ce: 'tune stop ($140CE)',
          0x676: 'L_0676 unpack main program', 0x800: 'main program entry $800',
          0x1032: 'F_1032 unpack picture 1', 0xffe: 'F_0FFE show picture 1 + fade in',
          0x8bc: 'after the fade: wait 201 frames'}
for a, s in EVENTS.items():
    m.trap(a, (lambda s: lambda mm: (log(s), False)[1])(s))


def fade(mm):
    pal = [mm.word(mm.reg('a0') + 2 * i) for i in range(16)]
    log('F_fade ($11EA) to the palette at $%X: %s' % (mm.reg('a0'), ' '.join('%03X' % c for c in pal)))
    return False


m.trap(0x11ea, fade)
state = {'phase': 'load'}
m.trap(0x938, lambda mm: (state.update(phase='anim', anim_start=mm.frame), log(EVENTS[0x938]), False)[2])
m.trap(0xd10, lambda mm: (state.update(phase='credits', cred_start=mm.frame), log(EVENTS[0xd10]), False)[2])
m.trap(0x800, lambda mm: (state.update(phase='main'), log(EVENTS[0x800]), False)[2])

t0 = time.time()
shots = set()


def shot(name):
    p = 'build/shots/frontend-%s.png' % name
    m.screenshot(p)
    log('shot %s' % p)


last_iter = None
last_page = None
last_chars = None
iters = []
while state['phase'] != 'main' and m.frame < 20000:
    m.run_frames(1)
    ph = state['phase']
    if state.get('release') == m.frame:
        m.fire = m.mouse_button = False
        m.write(0x674, b'\x00')
    if ph == 'load' and m.frame in (20, 60, 100, 200):
        shot('boot-load-%d' % m.frame)
    if ph == 'anim':
        f = m.frame - state['anim_start']
        it = m.word(0x7d04)
        iters.append(it)
        if f in (1, 30, 64, 100, 300, 600, 900, 1200, 1500, 1800, 2100, 2400, 2700, 3000):
            shot('boot-anim-%d' % f)
            log('anim: iterations $7D04 = %d, scroller counter $C8C = %d, mask $990 = %08X' %
                (it, m.word(0xc8c), m.long(0x990)))
        if f == anim_frames:
            log('press %s' % press)
            if press == 'fire':
                m.fire = True
            elif press == 'mouse':
                m.mouse_button = True
            else:
                m.write(0x674, b'\x40')
            state['release'] = m.frame + 3
    if ph == 'credits':
        page, chars, hold, erase = m.word(0xdd0) // 4, m.word(0xdcc), m.read(0xdeb, 1)[0], m.read(0xdce, 1)[0]
        if (page, chars) != (last_page, last_chars) and (chars == 0 or hold == 0x3c or page != last_page):
            log('credits: page %d chars %d hold %d erasing %d' % (page, chars, hold, erase))
        if hold == 0x3b and erase == 0:
            if ('page', page) not in shots:
                shots.add(('page', page))
                shot('boot-credits-%d' % page)
        if skip and page == 1 and chars == 10 and 'skipped' not in state:
            state['skipped'] = True
            log('press fire during page 1')
            m.fire = True
            state['release'] = m.frame + 3
        last_page, last_chars = page, chars
log('done in %.0f s' % (time.time() - t0))
if iters:
    # animation loop rate: iterations per frame
    n = len(iters)
    log('anim loop: %d iterations in %d frames (%.3f per frame)' % (iters[-1] - iters[0], n - 1,
                                                                  (iters[-1] - iters[0]) / max(1, n - 1)))
m.save_state('build/frontend/%s-main.state' % tag)
