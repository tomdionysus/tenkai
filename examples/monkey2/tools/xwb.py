"""List the entries of an XACT wave bank (.xwb): codec, channels, rate, length, name."""
import struct
import sys

CODECS = {0: 'pcm', 1: 'xma', 2: 'adpcm', 3: 'wma'}


def entries(path):
    f = open(path, 'rb')
    head = f.read(12 + 40)
    magic, version = head[:4], struct.unpack('<I', head[4:8])[0]
    assert magic == b'WBND', magic
    segs = [struct.unpack('<II', head[12 + i * 8:20 + i * 8]) for i in range(5)]
    f.seek(segs[0][0])
    flags, count = struct.unpack('<II', f.read(8))
    f.read(64)
    entry_size = struct.unpack('<I', f.read(4))[0]
    f.seek(segs[1][0])
    out = []
    for i in range(count):
        dur, fmt, off, length, lo, ll = struct.unpack('<6I', f.read(24))
        if entry_size > 24:
            f.read(entry_size - 24)
        out.append({'codec': CODECS[fmt & 3], 'channels': (fmt >> 2) & 7, 'rate': (fmt >> 5) & 0x3FFFF,
                    'align': (fmt >> 23) & 0xFF, 'bits': (fmt >> 31) & 1, 'offset': off + segs[4][0], 'length': length})
    if segs[3][0]:
        f.seek(segs[3][0])
        for e in out:
            e['name'] = f.read(64).split(b'\0')[0].decode('latin-1')
    return out


if __name__ == '__main__':
    es = entries(sys.argv[1])
    codecs = {}
    for e in es:
        codecs[e['codec']] = codecs.get(e['codec'], 0) + 1
    print(len(es), codecs)
    for i, e in enumerate(es[:int(sys.argv[2]) if len(sys.argv) > 2 else 8]):
        print(i, e)
