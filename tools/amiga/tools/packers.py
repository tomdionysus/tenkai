# Amiga packers, unpacked in Python, written from the games' own unpacking routines.
#
# decrunch(): ByteKiller 1.3 (also as patched by others, such as Tetragon's). A packed blob ends with three longwords: the first bit-word, the checksum and the unpacked length. The
# bitstream is read backwards a longword at a time; each refill shifts in a sentinel bit, so a word is spent
# when shifting leaves zero. Output is written backwards from the end.
import struct

class BadChecksum(Exception):
    pass

def decrunch(data, packed_len=None):
    """Unpack `data[:packed_len]` (default: all of it). Raises BadChecksum if the checksum does not come to 0."""
    if packed_len is None:
        packed_len = len(data)
    a0 = packed_len
    def long():
        nonlocal a0
        a0 -= 4
        return struct.unpack('>I', data[a0:a0 + 4])[0]
    size = long()
    d5 = long()
    d0 = long()
    d5 ^= d0
    if size > 0x200000 or a0 < 0:
        raise BadChecksum('implausible size %d' % size)
    out = bytearray(size)
    a2 = size

    def bit():
        nonlocal d0, d5
        c = d0 & 1
        d0 >>= 1
        if d0:
            return c
        d0 = long()
        d5 ^= d0
        c = d0 & 1
        d0 = (d0 >> 1) | 0x80000000
        return c

    def bits(n):
        v = 0
        for _ in range(n):
            v = (v << 1) | bit()
        return v

    def copy(offset, count):
        nonlocal a2
        for _ in range(count):
            a2 -= 1
            out[a2] = out[a2 + offset]

    def literal(count):
        nonlocal a2
        for _ in range(count):
            a2 -= 1
            out[a2] = bits(8)

    while a2 > 0:
        if a0 < 0:
            raise BadChecksum('ran out of input')
        if not bit():
            if bit():
                copy(bits(8), 2)
            else:
                literal(bits(3) + 1)
        else:
            k = bits(2)
            if k < 2:
                copy(bits(9 + k), k + 3)
            elif k == 3:
                literal(bits(8) + 9)
            else:
                n = bits(8)
                copy(bits(12), n + 1)
    if d5 & 0xffffffff:
        raise BadChecksum('checksum %08x' % d5)
    return bytes(out)

def find_end(data, start=12):
    """The packed length of a blob at the start of `data` whose length is not known: the first end position
    at which it unpacks with a good checksum."""
    for end in range(start, len(data) + 1, 2):
        size = struct.unpack('>I', data[end - 4:end])[0]
        if not 256 <= size < 0x100000:
            continue
        try:
            return end, decrunch(data, end)
        except (BadChecksum, IndexError, struct.error):
            pass
    return None, None

def decrunch_lz2(data, end):
    """An LZ format with no checksum, found as the self-unpacking main program of Wreckers (Audiogenic, 1991;
    its unpacker at $4f480). The trailer before `end` is the unpacked length, then the first bit-word; the bit
    stream is read backwards a longword at a time, with a sentinel bit, like ByteKiller. Each round is a
    literal run (3 bits, escaping to 4, 10 or 18), then a match (2 bits choose a length class, then offsets of
    8, 12, 14 or 16 bits)."""
    a0 = end
    def long():
        nonlocal a0
        a0 -= 4
        return struct.unpack('>I', data[a0:a0 + 4])[0]
    size = long()
    d0 = long()
    out = bytearray(size)
    a2 = size

    def bit():
        nonlocal d0
        c = d0 & 1
        d0 >>= 1
        if d0:
            return c
        d0 = long()
        c = d0 & 1
        d0 = (d0 >> 1) | 0x80000000
        return c

    def bits(n):
        v = 0
        for _ in range(n):
            v = (v << 1) | bit()
        return v

    while True:
        n = bits(3)
        if n == 7:
            if not bit():
                n = bits(4) + 7
            else:
                n = bits(10)
                if n == 0:
                    n = bits(18)
        for _ in range(n):
            a2 -= 1
            out[a2] = bits(8)
        if a2 <= 0:
            break
        k = bits(2)
        if k == 0:
            count, width = 2, 8
        elif k == 1:
            count, width = 3, (8 if bit() else 14)
        else:
            if k == 2:
                count = 4
            else:
                j = bits(2)
                count = bits(8) if j == 3 else bits(2) + 7 if j == 2 else j + 5
            width = 16 if not bit() else (8 if bit() else 12)
        offset = bits(width)
        for _ in range(count):
            a2 -= 1
            out[a2] = out[a2 + offset]
    return bytes(out)
