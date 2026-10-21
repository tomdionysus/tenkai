"""Where a game spends its time: instructions executed per routine, using the routine labels of an rd.py listing.

The machine counts executions per instruction address in C (almost free); this adds them up per routine (each
instruction belongs to the nearest routine header above it in the listing, `; ---- <name>`) and prints the top
routines. Useful to find the main loop, the renderer, the logic tick (a routine called a steady number of times
per frame), and what a scene spends its frames on.

Command line:
    hotspots.py --game=<profile.py> [--from=<state>] [--script="..."] <frames> --listing=<rd.py listing>
                [--top=40]
"""
import bisect
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402

HEADER = re.compile(r'; ---- (\S+)')
INSN = re.compile(r'^  ([0-9a-f]{6})  ')


def routines(listing):
    """Sorted ([start addresses], [names]) from an rd.py listing (a file, or a folder of --split parts)."""
    paths = [listing] if os.path.isfile(listing) else sorted(
        os.path.join(listing, f) for f in os.listdir(listing) if f.endswith('.asm'))
    starts, names = [], []
    for path in paths:
        label = None
        for line in open(path):
            h = HEADER.match(line)
            if h:
                label = h.group(1)
                continue
            i = INSN.match(line)
            if i and label:
                starts.append(int(i.group(1), 16))
                names.append(label)
                label = None
    order = sorted(range(len(starts)), key=lambda k: starts[k])
    return [starts[k] for k in order], [names[k] for k in order]


def per_routine(counts, starts, names):
    total = {}
    for a, n in counts.items():
        i = bisect.bisect_right(starts, a) - 1
        k = names[i] if i >= 0 else '?'
        total[k] = total.get(k, 0) + n
    return total


def main(argv):
    args, opts = options(argv)
    if len(args) != 1 or 'game' not in opts or 'listing' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    script = InputScript(opts.get('script', '')).shifted(m.frame)
    end = m.frame + int(args[0])
    m.clear_coverage()
    while m.frame < end:
        script.apply(m, m.frame)
        m.run_frames(1)
    starts, names = routines(opts['listing'])
    total = per_routine(m.counts(), starts, names)
    all_n = sum(total.values()) or 1
    print('%d instructions over %s frames' % (all_n, args[0]))
    for k, n in sorted(total.items(), key=lambda kv: -kv[1])[:int(opts.get('top', 40))]:
        print('%6.2f%%  %10d  %s' % (100.0 * n / all_n, n, k))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
