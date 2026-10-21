# Long check of tools/screens.py compose(): the map screen (mode 1) and the info screen (mode 2) redrawn from the
# game's state at every picture for many ticks (speech typed, held with the blinking cursor, taken back, the next
# line; blinking markers), each compared with the emulator's screen, lines 0-134.
#
#   python tools/screens_check.py [ticks]
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from screens import *

N = int(sys.argv[1]) if len(sys.argv) > 1 else 150
bg1, bg2, pals = capture_backgrounds()
for mode, bg in ((1, bg1), (2, bg2)):
    m = resume(STATE)
    rec = Recorder(m)
    drive.key(m, 'F1', 30)
    if mode == 2:
        drive.click(m, 232, 16, 20)
    bad, seen, lines = 0, set(), set()
    for i in range(N):
        m.run_frames(1)
        rec.settle(m)
        s = rec.shown
        if s is None or s['tick'] in seen:
            continue
        seen.add(s['tick'])
        n = compare(indices(m), compose(m, bg, s))[0]
        speech = [t for t in s['texts'] if t['offset'] in (0x4b19, 0x16a1)]
        if speech:
            lines.add(bytes(speech[0]['glyphs'][:speech[0]['glyphs'].index(0xff)]).hex())
        if n:
            bad += 1
            print('mode', mode, 'tick', s['tick'], n, 'pixels differ')
    print('mode %d: %d pictures checked, %d differ; %d speech lines seen' % (mode, len(seen), bad, len(lines)))
