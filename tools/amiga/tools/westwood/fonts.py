"""Westwood fonts as the Amiga ports store them (seen in Dune II, Amiga 1993: NEW6P, NEW8P.FNT, INTRO.FNT).

    from fonts import Font
    font = Font(data)        # .height, .width (largest), .glyphs: {code: Glyph(.top, .width, .rows)} (rows of colour numbers)

Layout (big-endian): u16 file size - 2, u8 largest height, u8 largest width, 256 u16 glyph offsets (from byte 4).
Each glyph is a small planar shape: u8 top (rows above the glyph), u8 ?, u8 advance width, u8 0, u16 row width in
bits, u16 height, u8 planes (5), u8 0, u16 bytes a row, then the planes one after another. The game's fonts are
two-tone: plane 0 is the letter's body and planes 1-4 together its shadow, so pixels are colour 1, 30 or 31.
Offsets shared by many codes point at one empty glyph; offsets past the file's end (some high codes) are no glyph.
"""
import struct


class Glyph:
    @staticmethod
    def empty(width):
        g = Glyph.__new__(Glyph)
        g.top, g.field1, g.width, g.field3, g.bits, g.height, g.planes, g.row_bytes, g.rows = 0, 0, width, 0, 0, 0, 0, 0, []
        return g

    def __init__(self, data, at):
        self.top, self.field1, self.width, self.field3 = data[at], data[at + 1], data[at + 2], data[at + 3]
        self.bits, self.height = struct.unpack('>HH', data[at + 4:at + 8])
        self.planes, self.row_bytes = data[at + 8], struct.unpack('>H', data[at + 10:at + 12])[0]
        body = at + 12
        plane = self.row_bytes * self.height
        self.rows = []
        for y in range(self.height):
            row = []
            for x in range(self.bits):
                c = 0
                for p in range(self.planes):
                    b = data[body + p * plane + y * self.row_bytes + (x >> 3)]
                    if (b >> (7 - (x & 7))) & 1:
                        c |= 1 << p
                row.append(c)
            self.rows.append(row)


class Font:
    def __init__(self, data):
        self.height, self.width = data[2], data[3]
        offsets = struct.unpack('>256H', data[4:516])
        self.glyphs = {}
        for code, off in enumerate(offsets):
            if off + 4 + 12 > len(data):
                continue
            at = off + 4
            if data[at] == 0xff:
                # An empty glyph (the space): four bytes, the advance in the third
                self.glyphs[code] = Glyph.empty(data[at + 2])
                continue
            bits, height = struct.unpack('>HH', data[at + 4:at + 8])
            row_bytes = struct.unpack('>H', data[at + 10:at + 12])[0]
            if (height and data[at + 8] != 5) or bits > 64 or height > 64 or at + 12 + 5 * row_bytes * height > len(data):
                continue
            g = Glyph(data, at)
            if g.height and any(any(r) for r in g.rows) or g.width:
                self.glyphs[code] = g
