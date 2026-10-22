"""Shadow of the Beast II's game profile for the Amiga kit's emulator (tools/amiga, tools/emu/game.py).

The bootblock reads $28200 bytes from disk 1 at offset $2C00 (sector 22 on), copies them to $2B0, takes over the
machine and jumps there with the stack at $256. The game's loaders are at $2E4 (d0 the byte offset on the disk,
d1 the length, a0 where to) and at $19C8 (a descriptor in a1, the destination in a0); both work in tracks of $1600
bytes and both are answered from the disk image in the drive (`m.drive`, 0 or 1).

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
# The second loader ($19C8): a1 a descriptor (offset, its top byte $FF for data that is run once loaded; length), a0
# where to. Its tracks are read by TRACKS: d3 the track, d4 the offset in it, a0 to a5 the bytes to fill.
TRACKS = 0x1b28
EMPTY_COPPER = 0x1238


def machine(log=None):
    m = Amiga(DISKS[0], log)
    m.disks = [open(p, 'rb').read() for p in DISKS]
    m.drive = 0
    m.drive_ready = True      # the game steps the head and waits for the drive itself around its reads
    at, length, run = STAGE1
    m.load_image(run, m.disks[0][at:at + length])
    # Kickstart's copper list is still running when the game takes over; the copper is started on an empty list
    # (the game's own, at $1238) so it does not run from address 0 and write rubbish to the custom chips
    m.custom[0x80 >> 1], m.custom[0x82 >> 1] = 0, EMPTY_COPPER
    m._copper_restart(0, EMPTY_COPPER)
    m.start(run, sr=0x2700, sp=0x256)
    serve_loader(m, LOADER)
    serve_tracks(m, TRACKS)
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


def serve_tracks(m, addr):
    """Answer the second loader's track reading at addr from the disk in the drive: d3 the track, d4 the offset in
    it (the low words), a0 to a5 the bytes to fill (a0 is left at a5, as the routine leaves it)."""
    def read(mm):
        offset = (mm.reg('d3') & 0xffff) * 0x1600 + (mm.reg('d4') & 0xffff)
        to, end = mm.reg('a0'), mm.reg('a5')
        mm.write(to, mm.disks[mm.drive][offset:offset + end - to])
        mm.loads.append((mm.frame, mm.drive, offset, end - to, to))
        mm.log('disk %d: $%x bytes at $%x to $%x (second loader)' % (mm.drive + 1, end - to, offset, to))
        mm.reg('a0', end)
        mm.reg('d0', 0)
        return True
    m.trap(addr, read)


def resume(state, log=None):
    """A machine restored from a save state, with the disk of the last load in the drive."""
    m = machine(log)
    m.load_state(state)
    disks = [entry[1] for entry in m.loads if len(entry) == 5]
    m.drive = disks[-1] if disks else 0
    return m
