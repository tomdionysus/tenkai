"""Compare two traces tick by tick and report the first tick where they differ.

A trace is a JSON list of per-tick objects, or an object holding one under "trace" (as tracer.py writes). One is
usually the original's (from the emulator), the other the remake's run of the same commands. Stopping at the
first difference is the useful report: everything after it follows from it.

Command line:
    tracediff.py <a.json> <b.json> [--keys=x,y,anim] [--offset=0] [--context=2]
        --keys: compare only these fields; --offset: b's entry t+offset is compared with a's entry t (when
        one side records the state before the tick and the other after); exits 1 at a difference, 0 if equal
"""
import json
import sys


def load(path):
    d = json.load(open(path))
    return d['trace'] if isinstance(d, dict) and 'trace' in d else d


def first_difference(a, b, keys=None, offset=0):
    """(tick, {key: (a value, b value)}) of the first difference, or None if the common length agrees."""
    n = min(len(a), len(b) - offset)
    for t in range(max(0, -offset), n):
        x, y = a[t], b[t + offset]
        ks = keys or sorted(set(x) | set(y))
        diff = {k: (x.get(k), y.get(k)) for k in ks if x.get(k) != y.get(k)}
        if diff:
            return t, diff
    return None


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 2:
        print(__doc__)
        return 2
    a, b = load(args[0]), load(args[1])
    keys = opts['keys'].split(',') if 'keys' in opts else None
    offset = int(opts.get('offset', 0))
    found = first_difference(a, b, keys, offset)
    if found is None:
        print('identical for %d ticks (lengths %d and %d)' % (min(len(a), len(b) - offset), len(a), len(b)))
        return 0
    t, diff = found
    print('first difference at tick %d:' % t)
    for k, (x, y) in diff.items():
        print('  %s: %s  vs  %s' % (k, json.dumps(x), json.dumps(y)))
    ctx = int(opts.get('context', 2))
    for u in range(max(0, t - ctx), t):
        print('  tick %d agreed: %s' % (u, json.dumps({k: a[u].get(k) for k in (keys or sorted(a[u]))})))
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
