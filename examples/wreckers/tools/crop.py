# Crop an RGB PNG: python tools/crop.py <in.png> <out.png> x y w h
import sys, struct, zlib, os
sys.path.insert(0, os.path.dirname(__file__))
import wreckers  # noqa: F401
from pic import png
d = open(sys.argv[1], 'rb').read()
W, H = struct.unpack('>II', d[16:24])
idat = b''
o = 8
while o < len(d):
    n = struct.unpack('>I', d[o:o + 4])[0]
    if d[o + 4:o + 8] == b'IDAT':
        idat += d[o + 8:o + 8 + n]
    o += 12 + n
raw = zlib.decompress(idat)
x, y, w, h = map(int, sys.argv[3:7])
out = bytearray()
for r in range(y, y + h):
    row = raw[r * (W * 3 + 1) + 1:(r + 1) * (W * 3 + 1)]
    out += row[x * 3:(x + w) * 3]
png(sys.argv[2], w, h, out)
