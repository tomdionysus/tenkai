"""Save a running game's whole machine for inspection without rerunning: chip memory, registers, custom chip
registers and a screenshot.

The memory dump (mem.bin, 512 KB from address 0) can be given to the other tools as an image with base 0:
copper.py to read the copper list, planar.py to draw graphics, frametables.py to find sprite tables,
strings.py and symtab.py. state.json holds the CPU registers, DMACON, INTENA, INTREQ, the palette and every
custom register written (by offset), and the frame number.

Command line:
    snapshot.py --game=<profile.py> [--from=<state>] [--script="..."] [--frames=0] [--out=build/snapshot]
"""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from amiga import CHIP, REGS  # noqa: E402
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402


def save(m, out):
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, 'mem.bin'), 'wb').write(m.read(0, CHIP))
    state = {
        'frame': m.frame, 'dmacon': m.dmacon, 'intena': m.intena, 'intreq': m.intreq,
        'palette': ['%03x' % c for c in m.palette],
        'custom': {'%03x' % (i * 2): v for i, v in enumerate(m.custom) if v},
        'regs': {r: m.reg(r) for r in REGS + ['pc', 'sr', 'usp', 'isp']},
    }
    json.dump(state, open(os.path.join(out, 'state.json'), 'w'), indent=1)
    m.screenshot(os.path.join(out, 'screen.png'))
    return state


def main(argv):
    args, opts = options(argv)
    if 'game' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    script = InputScript(opts.get('script', '')).shifted(m.frame)
    end = m.frame + int(opts.get('frames', 0))
    while m.frame < end:
        script.apply(m, m.frame)
        m.run_frames(1)
    out = opts.get('out', 'build/snapshot')
    s = save(m, out)
    print('saved frame %d to %s (pc $%x)' % (s['frame'], out, s['regs']['pc']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
