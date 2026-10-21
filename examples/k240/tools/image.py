"""playk240 relocated to where the emulator loads it (the A500 with the trapdoor, Kickstart 1.3, booted by
tools/checks/original-commands.sh): the code at $C089A8, the data at $C23390, the chip data at $14C20, so the
listing's addresses are the ones traces and probes see. Writes build/image/slow.bin (the code and data, from
$C089A8) and build/image/chip.bin (the chip data, from $14C20).

    ../../tools/amiga/.venv/bin/python -I tools/image.py [build/disks/2/playk240]
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../../tools/amiga/tools'))
import kitpath  # noqa: E402,F401
from hunk import parse  # noqa: E402

BASES = [0xC089A8, 0xC23390, 0x14C20]


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else 'build/disks/2/playk240'
    hunks = parse(open(path, 'rb').read())
    images = [bytearray(h['size']) for h in hunks]
    for i, h in enumerate(hunks):
        images[i][:len(h['data'])] = h['data']
    for i, h in enumerate(hunks):
        for target, offsets in h['relocs'].items():
            for o in offsets:
                v = int.from_bytes(images[i][o:o + 4], 'big') + BASES[target]
                images[i][o:o + 4] = (v & 0xffffffff).to_bytes(4, 'big')
    os.makedirs('build/image', exist_ok=True)
    slow = bytearray(BASES[1] + hunks[1]['size'] - BASES[0])
    slow[0:hunks[0]['size']] = images[0]
    slow[BASES[1] - BASES[0]:] = images[1]
    open('build/image/slow.bin', 'wb').write(slow)
    open('build/image/chip.bin', 'wb').write(images[2])
    print('slow.bin from %x, %x bytes; chip.bin from %x, %x bytes' % (BASES[0], len(slow), BASES[2], len(images[2])))


main()
