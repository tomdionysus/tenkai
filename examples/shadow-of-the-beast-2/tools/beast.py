"""Shadow of the Beast II's game profile for the Amiga kit's emulator (tools/amiga, tools/emu/game.py).

The bootblock reads $28200 bytes from disk 1 at offset $2C00 (sector 22 on), copies them to $2B0, takes over the
machine and jumps there with the stack at $256. The game's own loader is at $2E4: d0 the byte offset on the disk,
d1 the length, a0 where to (it works in tracks of $1600 bytes). It is answered from the disk image.

    ../../tools/amiga/.venv/bin/python -I ../../tools/amiga/tools/emu/play.py --game=tools/beast.py 1000 --every=100
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools'))
from amiga import Amiga  # noqa: E402

DISKS = [os.path.join(GAME, 'original', 'disk%d.adf' % n) for n in (1, 2)]
STAGE1 = (0x2c00, 0x28200, 0x2b0)     # where on disk 1, how long, where it runs
LOADER = 0x2e4
EMPTY_COPPER = 0x1238


def machine(log=None):
    m = Amiga(DISKS[0], log)
    m.disks = [open(p, 'rb').read() for p in DISKS]
    m.drive = 0
    at, length, run = STAGE1
    m.load_image(run, m.disks[0][at:at + length])
    # Kickstart's copper list is still running when the game takes over; the copper is started on an empty list
    # (the game's own, at $1238) so it does not run from address 0 and write rubbish to the custom chips
    m.custom[0x80 >> 1], m.custom[0x82 >> 1] = 0, EMPTY_COPPER
    m._copper_restart(0, EMPTY_COPPER)
    m.start(run, sr=0x2700, sp=0x256)
    serve_loader(m, LOADER)
    return m


def serve_loader(m, addr):
    """Answer the game's byte loader at addr from the disk in the drive: d0 offset, d1 length, a0 destination."""
    def load(mm):
        offset, length, to = mm.reg('d0'), mm.reg('d1'), mm.reg('a0')
        mm.write(to, mm.disks[mm.drive][offset:offset + length])
        mm.loads.append((mm.frame, mm.drive, offset, length, to))
        mm.log('disk %d: $%x bytes at $%x to $%x' % (mm.drive + 1, length, offset, to))
        mm.reg('d0', 0)
        return True
    m.trap(addr, load)
