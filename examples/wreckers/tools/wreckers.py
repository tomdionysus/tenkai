# Wreckers on the Amiga kit (local/amiga-tools): how the game starts, where its loaders and unpackers are.
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
KIT = os.path.join(ROOT, '..', 'amiga-tools', 'tools')
sys.path.insert(0, KIT)
from amiga import Amiga            # noqa: E402
from packers import decrunch_lz2   # noqa: E402

DISK = os.path.join(ROOT, 'original', 'wreckers.adf')


def machine(log=None, fast_unpack=True, chip_block=0x7c000):
    """The game started as its bootblock starts it: the 0x8c00-byte program block from disk offset 0x3ec00
    copies 0x8158 bytes of itself to $440 and runs there, with d0 = the chip memory the bootblock allocated
    (below $80000 is a 512 KB machine, which loads data from disk as needed)."""
    m = Amiga(DISK, log)
    block = m.disk[0x3ec00:0x3ec00 + 0x8c00]
    m.load_image(0x440, block[0x40:0x40 + 0x8158])
    m.start(0x440, d0=chip_block)
    m.serve_sector_loader(0x7d16)       # the title program's sector loader
    m.serve_sector_loader(0x24798)      # the game's own copy, once the game is unpacked
    if fast_unpack:
        # The main program's unpacker writes a colour register per byte, slow in the harness; same result
        def unpack(m):
            end, dest = m.reg('a0'), m.reg('a1')
            out = decrunch_lz2(m.read(0, end), end)
            m.write(dest, out)
            m.log('unpacked the main program: %d bytes to $%x' % (len(out), dest))
        m.replace(0x4f480, unpack)
    return m


def resume(state, log=None):
    """A machine restored from a saved state (build/states/*.state)."""
    m = machine(log)
    m.load_state(state)
    return m
