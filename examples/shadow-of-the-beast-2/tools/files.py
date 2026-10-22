"""Shadow of the Beast II's files: cut out of the disk images by the game's own file table, and unpacked.

The table is on disk 1 at offset $74F48 (in the block loaded after the intro, which copies it to $161E): 63 entries of
8 bytes, a file's offset on its disk (the top byte $FF for code that is run once loaded) and its length. Entries 0 to
10 are on disk 1, the rest on disk 2.

Most packed files are ByteKiller ($1826): the first long is the packed length, its bit 0 set when the output is then
unpacked again by the run-length pass below; the last long is the file's own first long, put back before
unpacking; the rest is ByteKiller 1.3 as the kit's packers.decrunch reads it (the first bit-word, the checksum and the
unpacked length before that last long).

Others are only run-length packed, as the game's unpacker ($1958) reads them: the first long's top three bytes are the packed
length; the packed data is read backwards from its end: the unpacked length (three bytes, most significant first),
four escape bytes, then bytes written backwards from the end of the output until it is full. The escapes mean:
the first, a run (a byte, then a count, written count + 1 times); the second, a byte written three times; the
third, two zeros; the fourth, two $FF. Before unpacking, the game moves the last three bytes before the length to the
front (the first long's low byte and the two bytes after it, which the header had overwritten). It unpacks in
place, over the packed data, and so does unpack(): near the start the output can overwrite packed bytes not yet
read (file 47's first tile comes out partly blank, as in the game's memory).

The files run once loaded (21, 45, 49, 50, 62) unpack themselves with their own code: `tools/runonce.py`.

    ../../tools/amiga/.venv/bin/python -I tools/files.py build/files      (writes NN.bin, and NN.unpacked.bin for packed ones)
"""
import os
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from packers import BadChecksum, decrunch  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
DISKS = [os.path.join(GAME, 'original', 'disk%d.adf' % n) for n in (1, 2)]
TABLE = (0x74f48, 63)                     # the file table on disk 1: offset, entries
FIRST_ON_DISK2 = 11


def table():
    """The file table: (number, disk, offset, length, run) for each file."""
    disk1 = open(DISKS[0], 'rb').read()
    out = []
    for i in range(TABLE[1]):
        o = TABLE[0] + i * 8
        offset, size = struct.unpack('>II', disk1[o:o + 8])
        out.append((i, 0 if i < FIRST_ON_DISK2 else 1, offset & 0xffffff, size, offset >> 24 == 0xff))
    return out


def unpacked(n):
    """File n of the game as it is in memory once loaded: unpacked by whichever of the game's packers it is in, by
    its own code when it is run once loaded (tools/runonce.py), or as it is on the disk when it is not packed."""
    import runonce
    disks = [open(p, 'rb').read() for p in DISKS]
    number, disk, offset, size, run = table()[n]
    data = disks[disk][offset:offset + size]
    if run:
        return runonce.unpack(data)
    return unpack_any(data) or data


def unpack_any(data):
    """A file unpacked by whichever of the game's packers it is in, or None when it is not packed."""
    return bytekiller(data) or unpack(data)


def bytekiller(data):
    """Unpack a ByteKiller file as the game's $1826 does (and its run-length pass after, when flagged), or None."""
    if len(data) < 20:
        return None
    first = struct.unpack('>I', data[:4])[0]
    packed = first & ~1
    if packed < 20 or packed > len(data) or packed & 3:
        return None
    buf = bytearray(data[:packed])
    buf[0:4] = buf[packed - 4:packed]
    try:
        out = decrunch(bytes(buf), packed - 4)
    except BadChecksum:
        return None
    if first & 1:
        out = unpack(out)
    return out


def unpack(data):
    """Unpack a run-length packed file as the game's $1958 does, or return None when it is not one."""
    if len(data) < 12:
        return None
    packed = struct.unpack('>I', data[:4])[0] >> 8
    if packed < 8 or packed > len(data):
        return None
    src = bytearray(data)
    end = packed
    # The last three bytes before the trailer go back to the front
    src[0], src[1], src[2] = src[end - 1], src[end - 2], src[end - 3]
    end -= 3
    size = (src[end - 1] << 16) | (src[end - 2] << 8) | src[end - 3]
    end -= 3
    if size == 0 or size > 0x80000:
        return None
    run, three, zeros, ffs = src[end - 1], src[end - 2], src[end - 3], src[end - 4]
    end -= 4
    out = bytearray(max(size, len(src)))
    out[:len(src)] = src
    w = size
    r = end
    while w > 0:
        r -= 1
        if r < 0:
            return None
        b = out[r]
        if b == run:
            value, count = out[r - 1], out[r - 2]
            r -= 2
            for _ in range(count + 1):
                w -= 1
                out[w] = value
        elif b == three:
            r -= 1
            value = out[r]
            for _ in range(3):
                w -= 1
                out[w] = value
        elif b == zeros:
            w -= 2
            out[w], out[w + 1] = 0, 0
        elif b == ffs:
            w -= 2
            out[w], out[w + 1] = 0xff, 0xff
        else:
            w -= 1
            out[w] = b
    return bytes(out[:size])


def main(argv):
    if len(argv) != 1:
        print(__doc__)
        return 1
    folder = argv[0]
    os.makedirs(folder, exist_ok=True)
    import runonce
    disks = [open(p, 'rb').read() for p in DISKS]
    for n, disk, offset, size, run in table():
        data = disks[disk][offset:offset + size]
        open(os.path.join(folder, '%02d.bin' % n), 'wb').write(data)
        unpacked = runonce.unpack(data) if run else unpack_any(data)
        if unpacked:
            open(os.path.join(folder, '%02d.unpacked.bin' % n), 'wb').write(unpacked)
        print('%2d disk %d $%06x $%05x%s%s' % (n, disk + 1, offset, size, ' run' if run else '',
                                              ' unpacked to $%05x' % len(unpacked) if unpacked else ''))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
