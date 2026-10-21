"""Who reads and writes an address: run a game with a watchpoint and list the instructions that touched it.

Once a variable is found (finder.py, or a guess from the listing), this shows every instruction that read or
wrote it while the game ran, with how often and the instruction itself, which leads straight to the routines
that own it.

Command line:
    watch.py --game=<profile.py> [--from=<state>] [--script="..."] <lo hex> <hi hex> <frames> [--writes]
        lists accesses to [lo, hi) grouped by instruction address (pc), reads and writes; --writes: writes only
"""
import collections
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402


def gather(m, script, lo, hi, frames):
    m.watch(lo, hi)
    m.accesses()
    seen = collections.Counter()
    first = {}
    end = m.frame + frames
    while m.frame < end:
        script.apply(m, m.frame)
        m.run_frames(1)
        for pc, addr, size, write in m.accesses():
            key = (pc, write)
            seen[key] += 1
            first.setdefault(key, (m.frame, addr, size))
    m.watch(0, 0)
    return seen, first


def main(argv):
    args, opts = options(argv)
    if len(args) != 3 or 'game' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    script = InputScript(opts.get('script', '')).shifted(m.frame)
    lo, hi = int(args[0], 16), int(args[1], 16)
    seen, first = gather(m, script, lo, hi, int(args[2]))
    for (pc, write), n in sorted(seen.items()):
        if 'writes' in opts and not write:
            continue
        frame, addr, size = first[(pc, write)]
        _, text = m.disassemble(pc)
        print('%06x  %-5s x%-6d first frame %d at $%x (%d bytes)   %s' % (
            pc, 'write' if write else 'read', n, frame, addr, size, text))
    print('%d instructions touched $%x-$%x' % (len(set(pc for pc, _ in seen)), lo, hi))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
