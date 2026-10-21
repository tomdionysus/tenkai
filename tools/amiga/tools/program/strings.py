"""Text in a program: printable runs, and tables of pointers to strings.

Game text is rarely C strings: Wreckers ends its strings with $FF, packs common words as token bytes $80-$FE
(an index into a word table) and marks line breaks with '#'. A first pass finds the plain runs (with any
terminator); then a pointer table shows as consecutive longwords that each point at the start of a run, which
is how the game reaches its messages (and the table's address leads to the printing code).

Command line:
    strings.py <file> [--base=hex] [--min=4] [--term=00,ff] [--tables] [--extra=#]
        prints each run of at least --min printable characters (ASCII 32-126, plus the characters in --extra)
        ending at a terminator byte (any byte if --term is not given), at its address (--base is the address of
        the file's first byte); --tables also lists runs of longwords pointing at those strings
"""
import struct
import sys


def runs(data, minimum=4, terms=None, extra=''):
    """[(offset, text)] of printable runs; with terms, only runs followed by one of those bytes."""
    ok = set(range(32, 127)) | set(ord(c) for c in extra)
    out = []
    start = None
    for i, b in enumerate(data + b'\x00'):
        if i < len(data) and b in ok:
            if start is None:
                start = i
            continue
        if start is not None and i - start >= minimum and (terms is None or (i < len(data) and b in terms)):
            out.append((start, data[start:i].decode('latin-1')))
        start = None
    return out


def tables(data, base, starts, minimum=3):
    """[(table address, [string addresses])]: runs of longwords (at even offsets) each equal to a string's
    address."""
    found = []
    o = 0
    while o + 4 <= len(data):
        n = 0
        while o + 4 * (n + 1) <= len(data) and struct.unpack('>I', data[o + 4 * n:o + 4 * n + 4])[0] in starts:
            n += 1
        if n >= minimum:
            found.append((base + o, [struct.unpack('>I', data[o + 4 * k:o + 4 * k + 4])[0] for k in range(n)]))
            o += 4 * n
        else:
            o += 2
    return found


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 1:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    base = int(opts.get('base', '0'), 16)
    terms = set(int(t, 16) for t in opts['term'].split(',')) if 'term' in opts else None
    found = runs(data, int(opts.get('min', 4)), terms, opts.get('extra', ''))
    for o, text in found:
        print('$%06x  %r' % (base + o, text))
    print('%d strings' % len(found))
    if '--tables' in argv:
        starts = set(base + o for o, _ in found)
        for t, ptrs in tables(data, base, starts):
            print('table $%06x: %d pointers, first -> $%x' % (t, len(ptrs), ptrs[0]))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
