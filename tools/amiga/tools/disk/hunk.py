"""AmigaDOS executables (hunk format): list the hunks, and load and relocate them into one image for rd.py.

Not used by Wreckers (a trackloaded game with no executables), but most games on an AmigaDOS disk start from one.
The format: HUNK_HEADER ($3F3) with the table of hunk sizes, then per hunk a HUNK_CODE ($3E9), HUNK_DATA ($3EA)
or HUNK_BSS ($3EB) block, optionally HUNK_RELOC32 ($3EC) / HUNK_RELOC32SHORT ($3FC) / HUNK_DREL32 ($3F7) lists
of offsets to patch with another hunk's address, HUNK_SYMBOL ($3F0), HUNK_DEBUG ($3F1), ended by HUNK_END ($3F2).
Sizes are in longwords; the top two bits of a size choose the memory type (chip, fast).

    from hunk import parse, load
    hunks = parse(data)                       # [{'type', 'size', 'data', 'relocs': {hunk: [offsets]}, 'symbols'}]
    image, addrs = load(hunks, base=0x10000)  # hunks placed one after another (8-byte aligned) and relocated

Command line:
    hunk.py <executable> [--load=<base hex> --out=<image.bin>] [--names=<names.txt>]
        lists the hunks; with --load writes the relocated image (then: rd.py image.bin <base> <entry>);
        --names writes the HUNK_SYMBOL names as rd.py name lines (<address> <name>)
"""
import struct
import sys

HUNK_UNIT, HUNK_NAME, HUNK_CODE, HUNK_DATA, HUNK_BSS = 0x3e7, 0x3e8, 0x3e9, 0x3ea, 0x3eb
HUNK_RELOC32, HUNK_RELOC16, HUNK_RELOC8, HUNK_EXT, HUNK_SYMBOL = 0x3ec, 0x3ed, 0x3ee, 0x3ef, 0x3f0
HUNK_DEBUG, HUNK_END, HUNK_HEADER, HUNK_OVERLAY, HUNK_BREAK = 0x3f1, 0x3f2, 0x3f3, 0x3f5, 0x3f6
HUNK_DREL32, HUNK_RELOC32SHORT = 0x3f7, 0x3fc
TYPES = {HUNK_CODE: 'code', HUNK_DATA: 'data', HUNK_BSS: 'bss'}


class Reader:
    def __init__(self, data):
        self.data, self.pos = data, 0

    def long(self):
        v = struct.unpack('>I', self.data[self.pos:self.pos + 4])[0]
        self.pos += 4
        return v

    def word(self):
        v = struct.unpack('>H', self.data[self.pos:self.pos + 2])[0]
        self.pos += 2
        return v

    def take(self, n):
        v = self.data[self.pos:self.pos + n]
        self.pos += n
        return v

    def string(self, longs):
        return self.take(4 * longs).rstrip(b'\x00').decode('latin-1')

    def done(self):
        return self.pos + 4 > len(self.data)


def parse(data):
    r = Reader(data)
    if r.long() != HUNK_HEADER:
        raise ValueError('not an AmigaDOS executable (no HUNK_HEADER)')
    while True:                       # resident library names (none in executables)
        n = r.long()
        if not n:
            break
        r.take(4 * n)
    count, first, last = r.long(), r.long(), r.long()
    sizes = [r.long() for _ in range(last - first + 1)]
    hunks = [{'type': None, 'size': (s & 0x3fffffff) * 4, 'memory': ('any', 'chip', 'fast', 'other')[s >> 30],
              'data': b'', 'relocs': {}, 'symbols': []} for s in sizes]
    k = 0
    while not r.done() and k < len(hunks):
        t = r.long() & 0x3fffffff
        h = hunks[k]
        if t in (HUNK_CODE, HUNK_DATA):
            n = r.long() & 0x3fffffff
            h['type'], h['data'] = TYPES[t], r.take(4 * n)
        elif t == HUNK_BSS:
            r.long()
            h['type'] = 'bss'
        elif t == HUNK_RELOC32:
            while True:
                n = r.long()
                if not n:
                    break
                target = r.long()
                h['relocs'].setdefault(target, []).extend(r.long() for _ in range(n))
        elif t in (HUNK_RELOC32SHORT, HUNK_DREL32):
            while True:
                n = r.word()
                if not n:
                    break
                target = r.word()
                h['relocs'].setdefault(target, []).extend(r.word() for _ in range(n))
            if r.pos & 2:
                r.word()
        elif t == HUNK_SYMBOL:
            while True:
                n = r.long()
                if not n:
                    break
                name = r.string(n & 0xffffff)
                h['symbols'].append((name, r.long()))
        elif t in (HUNK_DEBUG, HUNK_NAME):
            r.take(4 * r.long())
        elif t == HUNK_END:
            k += 1
        elif t == HUNK_UNIT:
            r.take(4 * r.long())
        else:
            raise ValueError('hunk type $%x at offset %d not handled' % (t, r.pos - 4))
    return hunks


def load(hunks, base, align=8):
    """(image bytes, [hunk addresses]): hunks placed from `base`, BSS as zeros, every RELOC32 applied."""
    addrs, a = [], base
    for h in hunks:
        addrs.append(a)
        a += (h['size'] + align - 1) // align * align
    image = bytearray(a - base)
    for h, at in zip(hunks, addrs):
        image[at - base:at - base + len(h['data'])] = h['data']
    for h, at in zip(hunks, addrs):
        for target, offs in h['relocs'].items():
            for o in offs:
                p = at - base + o
                v = struct.unpack('>I', image[p:p + 4])[0]
                image[p:p + 4] = struct.pack('>I', (v + addrs[target]) & 0xffffffff)
    return bytes(image), addrs


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 1:
        print(__doc__)
        return 2
    hunks = parse(open(args[0], 'rb').read())
    base = int(opts.get('load', '0'), 16)
    image, addrs = load(hunks, base)
    for k, (h, at) in enumerate(zip(hunks, addrs)):
        nrel = sum(len(v) for v in h['relocs'].values())
        print('hunk %d: %-4s %7d bytes (%s memory), %d relocations, %d symbols%s' % (
            k, h['type'], h['size'], h['memory'], nrel, len(h['symbols']), ', at $%x' % at if 'load' in opts else ''))
    if 'out' in opts:
        open(opts['out'], 'wb').write(image)
        print('image: %d bytes from $%x; entry (first code hunk) $%x' % (
            len(image), base, next(at for h, at in zip(hunks, addrs) if h['type'] == 'code')))
    if 'names' in opts:
        with open(opts['names'], 'w') as f:
            for h, at in zip(hunks, addrs):
                for name, off in h['symbols']:
                    f.write('%x %s\n' % (at + off, name))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
