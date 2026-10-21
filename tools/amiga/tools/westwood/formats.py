"""Westwood's file formats as their Amiga ports store them (seen in Dune II, Amiga 1993): the containers are the PC
ones (little-endian headers, Format80 and Format40 compression), but the pixels are Amiga bitplanes and the
palettes 12-bit colour words.

    from formats import Cps, Shapes, Wsa, Icons
    pic = Cps(data)          # .rows (colour numbers), .palette (12-bit words)
    shp = Shapes(data)       # .shapes: [Shape(.width, .height, .rows, .mask)]
    wsa = Wsa(data)          # .frames(): rows per frame
    icn = Icons(data)        # .tiles: rows per 16x16 tile

CPS: u16 size-2, u16 compression (4 = Format80), u32 unpacked size, u16 palette bytes, the palette (big-endian
$0RGB words), then the picture: 320 x 200 in line-interleaved bitplanes (unpacked size / 8000 planes).
Shapes (big-endian, unlike the PC's): u16 count, count+1 u16 offsets from the file start; each shape a 16-byte
header (u16 width, u16 height, u16 ?, u16 ?, u8 flags (4: has a mask), u8 ?, u8 planes, u8 ?, u16 bytes, u16 image
bytes (0 without a mask)) then plane-sequential bitplanes and, with a mask, one mask plane.
WSA: u16 frames (bit 15 set), u16 width, u16 height, u16 delta buffer size, then frames + 2 u32 offsets; frame k is
Format80 at offset k, unpacking to a Format40 delta applied to the previous frame (byte-interleaved planes: each byte of plane 0, then the same byte of planes 1 on).
Some .WSA files are CPS pictures; Wsa.is_cps tells.
ICN: IFF FORM ICON with SINF (u8 width and height in 8-pixel units, u8 ?, u8 planes) and SSET (8 bytes, then raw
tiles in line-interleaved bitplanes).
"""
import os
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'gfx'))
from lcw import format80, format40  # noqa: E402
from planar import decode, decode_mask  # noqa: E402


class Cps:
    def __init__(self, data, width=320, height=200):
        size, self.compression, self.unpacked, pbytes = struct.unpack('<HHIH', data[:10])
        self.palette = list(struct.unpack('>%dH' % (pbytes // 2), data[10:10 + pbytes]))
        if self.compression == 4:
            self.pixels, _ = format80(data, self.unpacked, 10 + pbytes)
        else:
            self.pixels = data[10 + pbytes:10 + pbytes + self.unpacked]
        self.planes = self.unpacked // (width * height // 8)
        self.width, self.height = width, height
        self.rows = decode(self.pixels, width, height, self.planes, 'lines')


class Shape:
    def __init__(self, data):
        self.width, self.height, self.field4, self.field6 = struct.unpack('>HHHH', data[:8])
        self.flags, self.planes = data[8], data[10]
        self.size, self.image_size = struct.unpack('>HH', data[12:16])
        body = data[16:]
        row = (self.width + 15) // 16 * 2
        image = self.image_size or self.size
        self.rows = decode(body[:image], row * 8, self.height, self.planes, 'planes')
        self.rows = [r[:self.width] for r in self.rows]
        self.mask = None
        if self.image_size:
            m = decode_mask(body[image:], row * 8, self.height)
            self.mask = [r[:self.width] for r in m]


class Shapes:
    def __init__(self, data):
        n = struct.unpack('>H', data[:2])[0]
        offs = struct.unpack('>%dH' % (n + 1), data[2:4 + 2 * n])
        self.shapes = [Shape(data[offs[i]:offs[i + 1]]) for i in range(n)]


class Wsa:
    def __init__(self, data):
        self.data = data
        self.is_cps = struct.unpack('<H', data[2:4])[0] == 4 and struct.unpack('<I', data[4:8])[0] == 40000
        if self.is_cps:
            return
        count, self.width, self.height, self.delta = struct.unpack('<HHHH', data[:8])
        self.count = count & 0x7fff
        self.offsets = struct.unpack('<%dI' % (self.count + 2), data[8:8 + 4 * (self.count + 2)])
        self.planes = 5

    def frames(self, planes=None):
        """Rows of colour numbers for every frame; the first frame starts from a blank picture."""
        planes = planes or self.planes
        row = (self.width + 7) // 8
        buf = bytearray(row * planes * self.height)
        out = []
        for k in range(self.count):
            start = self.offsets[k]
            if start == 0:
                out.append(decode(bytes(buf), self.width, self.height, planes, 'bytes'))
                continue
            delta, _ = format80(self.data, 0x10000, start)
            format40(delta, buf)
            out.append(decode(bytes(buf), self.width, self.height, planes, 'bytes'))
        return out


class Icons:
    def __init__(self, data):
        assert data[:4] == b'FORM' and data[8:12] == b'ICON'
        p = 12
        chunks = {}
        while p + 8 <= len(data):
            name = data[p:p + 4].decode('latin-1')
            n = struct.unpack('>I', data[p + 4:p + 8])[0]
            chunks[name] = data[p + 8:p + 8 + n]
            p += 8 + n + (n & 1)
        sinf = chunks['SINF']
        self.width, self.height, self.planes = sinf[0] * 8, sinf[1] * 8, sinf[3]
        tiles = chunks['SSET'][8:]
        one = self.width // 8 * self.height * self.planes
        self.tiles = [decode(tiles, self.width, self.height, self.planes, 'lines', k * one) for k in range(len(tiles) // one)]
