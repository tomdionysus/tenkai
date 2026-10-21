"""Checks the remake's MapGenerator against the original's landscape generator, run in the kit's machine, for
every scenario's seed (or the seeds given).

    mapcheck.py [seed ...]

The original routine is called on its own: the program image loaded at its address, buffer 9 laid out as the
game lays it out (the 64x64 map of 6-byte tiles at +$180, the unit pool after it, cleared), ICON.MAP loaded, and
the scratch buffer 8 given. Each map's 4096 ground tiles are compared with common/MapGenerator.js (run in
Node) and the first difference reported.
"""
import glob, json, os, struct, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, os.path.join(ROOT, '..', '..', 'tools', 'amiga', 'tools'))
import kitpath  # noqa: F401,E402
from amiga import Amiga  # noqa: E402

GENERATE = 0xc6bc        # the landscape generator (seed on the stack)
MAP_POINTER = 0x3fe94    # pointer to the map's first tile
ICONMAP_POINTER = 0x3fe98
BUFFERS = 0x45638        # table of pointers to buffer pointers
SMALL_DATA = 0x449a8     # a4
BUFFER9 = 0x70000        # where this check puts buffer 9 (map at +$180)
BUFFER8 = 0x58000        # and buffer 8 (scratch, cleared by the generator)
ICONMAP = 0x56000
STOP = 0x7ff00           # return address: a trap ends the call


class ScenarioSeeds:
    """The MAP section's Seed (section 1, key 'S') of the tokenised scenario files."""

    def __init__(self, folder):
        self.folder = folder

    def all(self):
        out = {}
        for path in sorted(glob.glob(os.path.join(self.folder, 'SCEN*.INI'))):
            seed = self.seed(open(path, 'rb').read())
            if seed is not None:
                out[os.path.basename(path)] = seed
        return out

    @staticmethod
    def seed(data):
        p = 0
        while p + 2 <= len(data):
            key = struct.unpack('>H', data[p:p + 2])[0]
            p += 2
            if key == 0xffff:
                return None
            section, k = key >> 8, key & 0xff
            if section == 0 and k in (0, 1, 2):
                n = struct.unpack('>H', data[p:p + 2])[0]
                p += 2 + n
            elif section == 1 and k in (0x46, 0x42):
                n = struct.unpack('>H', data[p:p + 2])[0]
                p += 2 + 2 * n
            elif section == 1 and k == 0x53:
                return struct.unpack('>H', data[p:p + 2])[0]
            elif section == 8:
                p += 12
            elif section == 9:
                p += 10
            else:
                p += 2
        return None


class OriginalMaps:
    def __init__(self, image, base, iconmap):
        self.image, self.base, self.iconmap = image, base, iconmap

    def generate(self, seed):
        m = Amiga()
        m.write(self.base, self.image)
        m.write(BUFFER9, bytes(0x6180 + 0x36fc))
        m.write(BUFFER8, bytes(0x6300))
        m.write(ICONMAP, self.iconmap)
        m.write(MAP_POINTER, struct.pack('>I', BUFFER9 + 0x180))
        m.write(ICONMAP_POINTER, struct.pack('>I', ICONMAP))
        # Buffer n: BUFFERS[n] points at a longword holding the buffer's address
        m.write(BUFFERS + 8 * 4, struct.pack('>I', BUFFERS - 0x40))
        m.write(BUFFERS - 0x40, struct.pack('>I', BUFFER8))
        done = []
        m.trap(STOP, lambda mm: done.append(True) or False)
        m.start(GENERATE, sp=0x7fe00, a4=SMALL_DATA)
        m.push(seed)
        m.push(STOP)
        for _ in range(400):
            if done:
                break
            m.run_frames(1)
        assert done, 'the generator did not return'
        tiles = m.read(BUFFER9 + 0x180, 0x6000)
        return [struct.unpack('>I', tiles[i * 6:i * 6 + 4])[0] >> 23 for i in range(4096)]


def main():
    image = open(os.path.join(ROOT, 'build', 'exe', 'hunks.bin'), 'rb').read()
    iconmap = open(os.path.join(ROOT, 'build', 'disks', '3', 'ICON.MAP'), 'rb').read()
    seeds = {('seed %d' % int(a)): int(a) for a in sys.argv[1:]} or ScenarioSeeds(os.path.join(ROOT, 'build', 'disks', '4')).all()
    unique = sorted(set(seeds.values()))
    js = subprocess.run([os.path.join(HERE, '../../../../node_modules/.bin/tsx'), os.path.join(HERE, 'mapgen.ts')] + [str(s) for s in unique], capture_output=True, text=True, check=True)
    remake = json.loads(js.stdout)
    original = OriginalMaps(image, 0x1088, iconmap)
    bad = 0
    for name, seed in seeds.items():
        a = original.generate(seed)
        b = remake[str(seed)]
        diff = next((i for i in range(4096) if a[i] != b[i]), None)
        if diff is None:
            print('%s (seed %d): identical' % (name, seed))
        else:
            bad += 1
            print('%s (seed %d): first difference at tile %d (x %d, y %d): original $%x, remake $%x' % (name, seed, diff, diff % 64, diff // 64, a[diff], b[diff]))
    print('%d of %d identical' % (len(seeds) - bad, len(seeds)))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
