"""Find an assembler's symbol table left inside a program, and write it as names for rd.py.

Games assembled with an assembler that wrote its symbol table after the code, and shipped without stripping it,
still carry their own routine and variable names. Wreckers had one (477 records of 14 bytes after its copper
list: an 8-byte name, a type word and a long value; types $A200 label, $A100 equate, $E000 absolute), which named
routines such as `seqproc` (the logic tick) and `place_ef` (start a sound effect). Such a table shows in a hex
dump as short identifiers at a fixed pitch; this tool finds runs of records that fit a given layout.

Command line:
    symtab.py <file> [--base=hex] [--name=8] [--type=2] [--value=4] [--order=name,type,value] [--min=8]
              [--out=names.txt]
        --name/--type/--value: field sizes in bytes (type 0 for none); --order: the order of the fields;
        --base: the address of the file's first byte. Prints each run found; --out writes `<value hex> <name>
        [type]` lines (rd.py --names format) for the longest run.
"""
import string
import sys

FIRST = set(string.ascii_letters + '_.@')
REST = set(string.ascii_letters + string.digits + '_.@$')


class Layout:
    def __init__(self, name=8, type_=2, value=4, order=('name', 'type', 'value')):
        self.sizes = {'name': name, 'type': type_, 'value': value}
        self.order = order
        self.size = name + type_ + value

    def read(self, data, o):
        """(name or None, type, value) of the record at o; name is None if it is not an identifier."""
        out, p = {}, o
        for f in self.order:
            n = self.sizes[f]
            out[f] = data[p:p + n]
            p += n
        raw = out['name'].rstrip(b'\x00 ')
        try:
            name = raw.decode('ascii')
        except UnicodeDecodeError:
            return None, 0, 0
        if not name or name[0] not in FIRST or any(c not in REST for c in name) or b'\x00' in raw:
            return None, 0, 0
        return name, int.from_bytes(out['type'], 'big') if out['type'] else 0, int.from_bytes(out['value'], 'big')


def scan(data, layout, minimum=8):
    """[(offset, [(name, type, value)])] of runs of at least `minimum` consecutive records."""
    runs = []
    o = 0
    while o + layout.size <= len(data):
        recs = []
        p = o
        while p + layout.size <= len(data):
            r = layout.read(data, p)
            if r[0] is None:
                break
            recs.append(r)
            p += layout.size
        if len(recs) >= minimum:
            runs.append((o, recs))
            o = p
        else:
            o += 2
    return runs


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 1:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    base = int(opts.get('base', '0'), 16)
    layout = Layout(int(opts.get('name', 8)), int(opts.get('type', 2)), int(opts.get('value', 4)),
                    tuple(opts.get('order', 'name,type,value').split(',')))
    runs = scan(data, layout, int(opts.get('min', 8)))
    for o, recs in runs:
        types = sorted(set(t for _, t, _ in recs))
        print('$%06x: %d records (types %s), first %s' % (base + o, len(recs), ' '.join('$%04X' % t for t in types),
                                                         ', '.join('%s=$%X' % (n, v) for n, _, v in recs[:4])))
    if 'out' in opts and runs:
        o, recs = max(runs, key=lambda r: len(r[1]))
        with open(opts['out'], 'w') as f:
            for name, t, v in sorted(recs, key=lambda r: r[2]):
                f.write('%x %s%s\n' % (v, name, ' type $%04X' % t if layout.sizes['type'] else ''))
        print('wrote %d names from $%06x to %s' % (len(recs), base + o, opts['out']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
