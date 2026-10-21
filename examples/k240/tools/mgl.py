"""Unpacks the original's .mgl files with the game's own unpacker, run in the kit's 68000 machine: the routine at
$C097FE in playk240 (code offset $E56) reads code bytes at a0 and writes at a1 until code 0, when it returns. It is
self-contained (its branch table is PC-relative), so the code hunk is placed in chip memory as it is and the routine
called on each file. Every .mgl on the disks is unpacked into build/mgl/<path>, and its length is checked against
the length the game's file tables give where they name it.

    ../../tools/amiga/.venv/bin/python -I tools/mgl.py [file.mgl ...]
"""
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../../tools/amiga/tools'))
import kitpath  # noqa: E402,F401
from hunk import parse  # noqa: E402
import amiga  # noqa: E402

UNPACK = 0xE56          # offset of the unpacker in the code hunk
CODE = 0x1000           # where the code hunk is placed
RETURN = 0x400          # a loop the routine returns into
DEST = 0x20000
SOURCE = 0x70000
DISKS = 'build/disks'


class Unpacker:
    def __init__(self, program=os.path.join(DISKS, '2/playk240')):
        self.machine = amiga.Amiga()
        code = parse(open(program, 'rb').read())[0]['data']
        self.machine.load_image(CODE, code)
        self.machine.load_image(RETURN, b'\x60\xfe')    # bra.s *

    def unpack(self, packed):
        m = self.machine
        m.load_image(SOURCE, packed)
        m.start(CODE + UNPACK, sr=0x2700, sp=0x1000 - 4)
        m.write(0x1000 - 4, RETURN.to_bytes(4, 'big'))
        m.reg('a0', SOURCE)
        m.reg('a1', DEST)
        for _ in range(10000):
            amiga._lib.m68k_execute(200000)
            if m.reg('pc') == RETURN:
                end = m.reg('a1')
                return bytes(m.read(DEST, end - DEST))
        raise RuntimeError('the unpacker did not return')


def sizes(files):
    """The unpacked lengths the game's file tables give (long unpacked, long packed, then the name), found by
    the name with the file's packed length just before it."""
    slow = open('build/image/slow.bin', 'rb').read()
    out = {}
    for path in files:
        name = os.path.basename(path).lower().encode()
        packed = os.path.getsize(path)
        for m in re.finditer(re.escape(name), slow.lower()):
            for start in range(max(8, m.start() - 24), m.start() + 1):
                if int.from_bytes(slow[start - 4:start], 'big') == packed:
                    out[path] = int.from_bytes(slow[start - 8:start - 4], 'big')
    return out


def main():
    files = sys.argv[1:] or sorted(os.path.join(r, f) for r, _, fs in os.walk(DISKS) for f in fs
                                   if f.lower().endswith('.mgl'))
    unpacker = Unpacker()
    known = sizes(files)
    bad = 0
    for path in files:
        data = unpacker.unpack(open(path, 'rb').read())
        rel = os.path.relpath(path, DISKS)
        out = os.path.join('build/mgl', rel)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        open(out, 'wb').write(data)
        want = known.get(path)
        mark = '' if want is None else ('ok' if want == len(data) else 'MISMATCH want %d' % want)
        bad += mark.startswith('MISMATCH')
        print('%-28s %6d -> %6d %-6s %s' % (rel, os.path.getsize(path), len(data), data[:4].hex(), mark))
    sys.exit(1 if bad else 0)


main()
