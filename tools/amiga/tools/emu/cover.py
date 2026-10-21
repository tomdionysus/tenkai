"""Collect code coverage while a game runs, adding to a coverage file (one hex address per line).

Recursive descent from the entry point finds most of a program's code, but not interrupt handlers installed
through the vector table, code reached through computed jumps (jmp (a0), jump tables built at run time), or
code copied elsewhere before it runs. Playing the game in the emulator and recording every instruction address
executed fills those gaps: pass the file to rd.py with --code=<file>. Run it over several sessions (title, menus,
each part of play); it accumulates.

Command line:
    cover.py --game=<profile.py> [--from=<state>] [--script="..."] <frames> [--out=build/coverage.txt]
             [--shot=<png>]
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402


def merge(path, addresses):
    """Add addresses to the coverage file; returns (new, total)."""
    seen = set(int(line, 16) for line in open(path) if line.strip()) if os.path.exists(path) else set()
    new = set(addresses) - seen
    folder = os.path.dirname(path)
    if folder:
        os.makedirs(folder, exist_ok=True)
    open(path, 'w').write(''.join('%x\n' % a for a in sorted(seen | new)))
    return len(new), len(seen | new)


def main(argv):
    args, opts = options(argv)
    if len(args) != 1 or 'game' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    script = InputScript(opts.get('script', '')).shifted(m.frame)
    end = m.frame + int(args[0])
    m.clear_coverage()
    while m.frame < end:
        script.apply(m, m.frame)
        m.run_frames(1)
    cov = m.coverage()
    new, total = merge(opts.get('out', 'build/coverage.txt'), cov)
    print('%d addresses covered, %d new, %d in total' % (len(cov), new, total))
    if 'shot' in opts:
        m.screenshot(opts['shot'])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
