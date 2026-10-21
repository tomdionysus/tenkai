"""Read an XACT sound bank (.xsb): cue names and the wave each plays, as ScummVM reads MI2's speech cues."""
import struct
import sys


def cues(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'SDBK', d[:4]
    p = 4 + 15
    count = struct.unpack('<I', d[p:p + 4])[0]
    p += 4 + 19
    name_off = struct.unpack('<I', d[p:p + 4])[0]
    p += 4 + 24
    entries_off = struct.unpack('<I', d[p:p + 4])[0]
    indices = []
    p = entries_off
    for i in range(count):
        tag = struct.unpack('<H', d[p:p + 2])[0]
        idx = struct.unpack('<H', d[p + 9:p + 11])[0]
        indices.append((tag, idx))
        p += 11 + (8 if tag == 0x0410 else 1)
    names = d[name_off:].split(b'\0')
    return [(names[i].decode('latin-1'), tag, idx) for i, (tag, idx) in enumerate(indices)]


if __name__ == '__main__':
    cs = cues(sys.argv[1])
    print(len(cs))
    for c in cs[:int(sys.argv[2]) if len(sys.argv) > 2 else 20]:
        print(c)
