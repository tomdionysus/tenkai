"""Copper lists: decode one from memory or a file.

The copper is the display co-processor: a list of 32-bit instructions in chip memory, run each frame from COP1LC.
    MOVE   first word even:  register offset ($DFF000 + offset) in bits 1-8, second word the value
    WAIT   first word odd, second word bit 0 = 0: wait for the beam to reach (vertical, horizontal) under masks
    SKIP   first word odd, second word bit 0 = 1: skip the next instruction if the beam is past that position
The end of a list is conventionally WAIT $FFFF,$FFFE (never reached). A game's copper list tells the display
set-up (bitplane pointers, BPLCON0 planes and mode, modulos, display window and fetch), the palette and any
palette splits down the screen, and sprite pointers.

    from copper import decode, colours
    for addr, kind, text, fields in decode(mem, base=0, start=0x37eec): ...
    colours(decode(...))       # {line or None: {colour number: value}} from the MOVEs to COLOR00-31

Command line:
    copper.py <file> <list address hex> [--base=hex] [--max=1000]
        --base: the address the file's first byte is at (default 0, as for a dump of chip memory)
"""
import struct
import sys

NAMES = {
    0x020: 'DSKPTH', 0x022: 'DSKPTL', 0x024: 'DSKLEN', 0x02e: 'COPCON', 0x040: 'BLTCON0', 0x042: 'BLTCON1',
    0x044: 'BLTAFWM', 0x046: 'BLTALWM', 0x058: 'BLTSIZE', 0x064: 'BLTAMOD', 0x066: 'BLTDMOD',
    0x080: 'COP1LCH', 0x082: 'COP1LCL', 0x084: 'COP2LCH', 0x086: 'COP2LCL', 0x088: 'COPJMP1', 0x08a: 'COPJMP2',
    0x08e: 'DIWSTRT', 0x090: 'DIWSTOP', 0x092: 'DDFSTRT', 0x094: 'DDFSTOP', 0x096: 'DMACON', 0x09a: 'INTENA',
    0x09c: 'INTREQ', 0x09e: 'ADKCON', 0x100: 'BPLCON0', 0x102: 'BPLCON1', 0x104: 'BPLCON2', 0x106: 'BPLCON3',
    0x108: 'BPL1MOD', 0x10a: 'BPL2MOD', 0x1fc: 'FMODE',
}
for _i in range(8):
    NAMES[0xe0 + 4 * _i] = 'BPL%dPTH' % (_i + 1)
    NAMES[0xe2 + 4 * _i] = 'BPL%dPTL' % (_i + 1)
    NAMES[0x120 + 4 * _i] = 'SPR%dPTH' % _i
    NAMES[0x122 + 4 * _i] = 'SPR%dPTL' % _i
for _i in range(4):
    for _k, _n in enumerate(('LCH', 'LCL', 'LEN', 'PER', 'VOL')):
        NAMES[0xa0 + 16 * _i + 2 * _k] = 'AUD%d%s' % (_i, _n)
for _i in range(32):
    NAMES[0x180 + 2 * _i] = 'COLOR%02d' % _i


def decode(data, start, base=0, limit=1000):
    """[(address, kind, text, fields)] from the list at `start` (an address; data[0] is at `base`), up to the
    end marker $FFFF,$FFFE or `limit` instructions."""
    out = []
    a = start
    for _ in range(limit):
        o = a - base
        if o < 0 or o + 4 > len(data):
            break
        w1, w2 = struct.unpack('>HH', data[o:o + 4])
        if not w1 & 1:
            reg = w1 & 0x1fe
            name = NAMES.get(reg, '$%03X' % reg)
            out.append((a, 'move', 'MOVE  %-8s = $%04X' % (name, w2), {'reg': reg, 'value': w2}))
        else:
            v, h = w1 >> 8, w1 & 0xfe
            vm, hm = 0x80 | ((w2 >> 8) & 0x7f), w2 & 0xfe
            kind = 'skip' if w2 & 1 else 'wait'
            if w1 == 0xffff and w2 == 0xfffe:
                out.append((a, 'end', 'END   (WAIT $FFFF,$FFFE)', {}))
                break
            out.append((a, kind, '%-5s v=$%02X h=$%02X  masks v=$%02X h=$%02X%s' % (
                kind.upper(), v, h, vm, hm, '' if w2 & 0x8000 else '  (also waits for the blitter)'),
                {'v': v, 'h': h, 'vmask': vm, 'hmask': hm}))
        a += 4
    return out


def colours(insns):
    """{line: {colour: value}}: the colour MOVEs, keyed by the vertical position of the WAIT before them
    (None for those before any WAIT)."""
    out = {}
    line = None
    for _, kind, _, f in insns:
        if kind == 'wait':
            line = f['v']
        elif kind == 'move' and 0x180 <= f['reg'] < 0x1c0:
            out.setdefault(line, {})[(f['reg'] - 0x180) >> 1] = f['value'] & 0xfff
    return out


def bitplane_pointers(insns):
    """{plane: address} from the BPLxPTH/BPLxPTL MOVEs (the last value of each)."""
    hi, lo = {}, {}
    for _, kind, _, f in insns:
        if kind == 'move' and 0xe0 <= f['reg'] < 0x100:
            p = (f['reg'] - 0xe0) >> 2
            (hi if not f['reg'] & 2 else lo)[p] = f['value']
    return {p: (hi.get(p, 0) << 16) | lo.get(p, 0) for p in sorted(set(hi) | set(lo))}


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 2:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    insns = decode(data, int(args[1], 16), int(opts.get('base', '0'), 16), int(opts.get('max', 1000)))
    for a, _, text, _ in insns:
        print('%06x  %s' % (a, text))
    ptrs = bitplane_pointers(insns)
    if ptrs:
        print('bitplanes: ' + ', '.join('%d at $%x' % (p + 1, v) for p, v in ptrs.items()))
    for line, cols in colours(insns).items():
        print('colours %s: %s' % ('at start' if line is None else 'from line $%02X' % line,
                                  ' '.join('%d=$%03X' % kv for kv in sorted(cols.items()))))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
