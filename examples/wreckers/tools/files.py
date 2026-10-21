# Extract Wreckers' files from the disk image using the program's own file table at $6f6 (start sector,
# sector count, load address), writing build/files/NN.bin raw and NN.unpacked when it is a ByteKiller blob.
import struct, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import wreckers  # noqa: F401 (puts the kit on the path)
from packers import decrunch, find_end, BadChecksum

disk = open(os.path.join(os.path.dirname(__file__), '..', 'original', 'wreckers.adf'), 'rb').read()
main = open(os.path.join(os.path.dirname(__file__), '..', 'build', 'main.bin'), 'rb').read()
BASE = 0x440
out = os.path.join(os.path.dirname(__file__), '..', 'build', 'files')
os.makedirs(out, exist_ok=True)
table = main[0x6f6 - BASE:0x726 - BASE]
for n in range(len(table) // 8):
    sector, count, addr = struct.unpack('>HHI', table[n * 8:n * 8 + 8])
    raw = disk[sector * 512:(sector + count) * 512]
    open(os.path.join(out, '%02d.bin' % n), 'wb').write(raw)
    end, unpacked = find_end(raw)
    note = 'unpacked %d bytes from %d' % (len(unpacked), end) if unpacked else 'not a whole packed blob'
    if unpacked:
        open(os.path.join(out, '%02d.unpacked' % n), 'wb').write(unpacked)
    print('file %d: sectors %d-%d (%d bytes) -> $%x  %s' % (n, sector, sector + count - 1, len(raw), addr, note))
