"""Read SCUMM v5 data files (Monkey Island 2): the XOR-encoded index (.000) and resources (.001).

A SCUMM v5 file is a tree of blocks: a four-letter tag, a big-endian uint32 size that includes the eight
header bytes, then the contents, which are either data or more blocks.
"""
import struct
import sys

XOR = 0x69
CONTAINERS = {b'LECF', b'LFLF', b'ROOM', b'RMIM', b'OBIM', b'OBCD', b'SOUN', b'IM00', b'IM01', b'IM02'}


def decode(path):
    return bytes(b ^ XOR for b in open(path, 'rb').read())


def blocks(data, start=0, end=None):
    """Yield (tag, offset of contents, size of contents) for the blocks between start and end."""
    end = len(data) if end is None else end
    at = start
    while at + 8 <= end:
        tag = data[at:at + 4]
        size = struct.unpack('>I', data[at + 4:at + 8])[0]
        if size < 8 or at + size > end:
            break
        yield tag, at + 8, size - 8
        at += size


def tree(data, start=0, end=None, depth=0, counts=None):
    for tag, at, size in blocks(data, start, end):
        if counts is not None:
            counts[tag] = counts.get(tag, 0) + 1
        if depth < 2:
            print('  ' * depth + '%s %d' % (tag.decode('latin-1'), size))
        if tag in CONTAINERS:
            tree(data, at, at + size, depth + 1, counts)


if __name__ == '__main__':
    data = decode(sys.argv[1])
    counts = {}
    tree(data, counts=counts) if len(sys.argv) < 3 else None
    print({k.decode('latin-1'): v for k, v in sorted(counts.items())})
