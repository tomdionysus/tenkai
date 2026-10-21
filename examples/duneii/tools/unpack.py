"""Unpacks the DuneII executable by running its own decruncher (an Imploder-style stub, hunk 0, which calls the
explode code in hunk 10 to unpack hunk 11 into hunks 1-9) in the kit's machine.

The hunks are laid out as AmigaDOS loads them: each one a segment of [size][next BPTR][data], chained. ExecBase is
a block of rts stubs (FreeMem and CacheClearU only need to return), with no CLI and an old version number. The run
stops when the stub returns into hunk 1, the program's real start.

    unpack.py <DuneII> <out dir> [--base=<hex>]

Writes hunks.bin (the unpacked hunks 1-8 from their load address on, ready for rd.py) and hunks.json (each hunk's
address, size and memory type).
"""
import json, os, struct, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', '..', 'tools', 'amiga', 'tools'))
import kitpath  # noqa: F401
from amiga import Amiga

HUNK_HEADER, HUNK_CODE, HUNK_DATA, HUNK_BSS, HUNK_RELOC32, HUNK_SYMBOL, HUNK_END = 0x3f3, 0x3e9, 0x3ea, 0x3eb, 0x3ec, 0x3f0, 0x3f2


class Executable:
    """The hunks of an AmigaDOS executable: [(type, memory flags, bytes or bss size, relocations)]."""

    def __init__(self, data):
        self.hunks = []
        p = 0
        long = lambda: struct.unpack('>I', data[p:p + 4])[0]
        assert long() == HUNK_HEADER
        p = 8
        count, first, last = struct.unpack('>III', data[p:p + 12])
        p += 12
        sizes = []
        for _ in range(count):
            v = long(); p += 4
            sizes.append(((v & 0x3fffffff) * 4, v >> 30))
        k = 0
        while p < len(data) and k < count:
            t = long() & 0x3fffffff; p += 4
            if t in (HUNK_CODE, HUNK_DATA):
                n = long() * 4; p += 4
                self.hunks.append({'type': 'code' if t == HUNK_CODE else 'data', 'mem': sizes[k][1], 'size': sizes[k][0], 'bytes': data[p:p + n], 'relocs': {}})
                p += n
            elif t == HUNK_BSS:
                p += 4
                self.hunks.append({'type': 'bss', 'mem': sizes[k][1], 'size': sizes[k][0], 'bytes': b'', 'relocs': {}})
            elif t == HUNK_RELOC32:
                while True:
                    n = long(); p += 4
                    if not n:
                        break
                    target = long(); p += 4
                    self.hunks[-1]['relocs'][target] = struct.unpack('>%dI' % n, data[p:p + 4 * n]); p += 4 * n
            elif t == HUNK_SYMBOL:
                while True:
                    n = long(); p += 4
                    if not n:
                        break
                    p += n * 4 + 4
            elif t == HUNK_END:
                k += 1
            else:
                raise ValueError('hunk type $%x at %d' % (t, p - 4))


class Unpacker:
    """Runs the executable's stub in the machine and reads back the unpacked hunks."""

    EXEC = 0x400       # ExecBase; its negative offsets hold rts stubs
    TASK = 0x600       # ThisTask, a process with no CLI

    def __init__(self, exe, base):
        self.exe = exe
        self.base = base

    def run(self):
        m = Amiga()
        addrs = []
        at = self.base
        for h in self.exe.hunks:
            addrs.append(at + 8)
            at = (at + 8 + h['size'] + 7) & ~7
        assert at < 0x7f000, 'program does not fit below the stack: $%x' % at
        for i, h in enumerate(self.exe.hunks):
            seg = addrs[i] - 8
            nxt = ((addrs[i + 1] - 4) >> 2) if i + 1 < len(addrs) else 0
            m.write(seg, struct.pack('>II', h['size'] + 8, nxt))
            m.write(addrs[i], h['bytes'] + bytes(h['size'] - len(h['bytes'])))
        for i, h in enumerate(self.exe.hunks):
            for target, offsets in h['relocs'].items():
                for o in offsets:
                    a = addrs[i] + o
                    m.write(a, struct.pack('>I', (m.long(a) + addrs[target]) & 0xffffffff))
        m.write(4, struct.pack('>I', self.EXEC))
        m.write(self.EXEC - 0x300, b'\x4e\x75' * 0x180)             # every library vector returns
        m.write(self.EXEC + 0x14, struct.pack('>H', 33))             # an old exec: no CacheClearU
        m.write(self.EXEC + 0x114, struct.pack('>I', self.TASK))
        m.write(self.TASK + 0xac, struct.pack('>I', 0))              # pr_CLI: none
        done = []
        m.trap(addrs[1], lambda mm: done.append(True) or False)
        m.start(addrs[0], sp=0x7fff0)
        for _ in range(2000):
            if done:
                break
            m.run_frames(1)
        assert done, 'the stub never reached hunk 1'
        return m, addrs


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    base = int(opts.get('base', '1000'), 16)
    exe = Executable(open(args[0], 'rb').read())
    m, addrs = Unpacker(exe, base).run()
    os.makedirs(args[1], exist_ok=True)
    # The program is hunks 1-8; 9-11 are the packer's, freed by the stub; 12 is the unpacked program's last bss
    keep = [1, 2, 3, 4, 5, 6, 7, 8, 12]
    lo = addrs[1]
    hi = addrs[12] + exe.hunks[12]['size']
    open(os.path.join(args[1], 'hunks.bin'), 'wb').write(m.read(lo, hi - lo))
    info = {'base': lo, 'entry': addrs[1], 'hunks': [{'hunk': k, 'address': addrs[k], 'size': exe.hunks[k]['size'],
            'chip': exe.hunks[k]['mem'] == 2} for k in keep]}
    json.dump(info, open(os.path.join(args[1], 'hunks.json'), 'w'), indent=1)
    print('unpacked: $%x-$%x, entry $%x' % (lo, hi, addrs[1]))


if __name__ == '__main__':
    main()
