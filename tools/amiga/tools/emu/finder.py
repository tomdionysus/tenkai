"""Find a game's variables by watching memory change: a cheat finder for reverse engineering.

Hold an input (a joystick direction, fire) and record memory every frame; a position moves steadily in one
direction, a counter counts. This lists words and bytes that changed in at least --moves of the sampled frames,
always the same way (never back), by small steps. Run it twice with opposite directions and intersect, or follow
up a candidate with watch.py to find the code that writes it.

Command line:
    finder.py --game=<profile.py> [--from=<state>] [--hold=right] [--frames=40] [--every=2] [--lo=0]
              [--hi=80000] [--moves=4] [--step=64] [--show=40]
        --hold: an input action held for the whole run (see inputscript.py; 'still' for none);
        --lo/--hi: the address range searched (hex); --every: sample every n frames
"""
import os
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402


def steady(snaps, size, lo, moves=4, step=64):
    """[(address, values)] for each word (size 2) or byte (size 1) that moves the same way in at least
    `moves` samples, by at most `step` each time."""
    fmt = {1: 'B', 2: 'H'}[size]
    series = [struct.unpack('>%d%s' % (len(s) // size, fmt), s[:len(s) // size * size]) for s in snaps]
    out = []
    for i in range(len(series[0])):
        vals = [s[i] for s in series]
        d = [vals[k + 1] - vals[k] for k in range(len(vals) - 1)]
        moved = sum(1 for x in d if x)
        if moved >= moves and (all(x >= 0 for x in d) or all(x <= 0 for x in d)) and max(abs(x) for x in d) < step:
            out.append((lo + i * size, vals))
    return out


def main(argv):
    args, opts = options(argv)
    if 'game' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    InputScript().act(m, opts.get('hold', 'right'))
    lo, hi = int(opts.get('lo', '0'), 16), int(opts.get('hi', '80000'), 16)
    frames, every = int(opts.get('frames', 40)), int(opts.get('every', 2))
    snaps = []
    for f in range(frames):
        m.run_frames(1)
        if f % every == 0:
            snaps.append(m.read(lo, hi - lo))
    show = int(opts.get('show', 40))
    for size, label in ((2, 'word'), (1, 'byte')):
        hits = steady(snaps, size, lo, int(opts.get('moves', 4)), int(opts.get('step', 64)))
        for a, vals in hits[:show]:
            print('%s $%05x  %s' % (label, a, ' '.join('%d' % v for v in vals)))
        print('%d steady %ss' % (len(hits), label))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
