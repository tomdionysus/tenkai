"""Amiga palettes: 12-bit colour words ($0RGB, 4 bits a component) as stored in programs and colour registers.

    from palette import read, css, splits
    pal = read(data, offset, 16)            # 16 big-endian colour words
    css(pal)                                # ['#000000', '#ffffff', ...] (each 4-bit level times 17)
    splits(m.line_palettes)                 # [(first line, palette)] where a running machine's palette changes
                                            # down the screen (a copper split or an interrupt changing colours)

A palette in a program is usually found next to the code that copies it into COLOR00-COLOR31 ($DFF180-$DFF1BE),
in a copper list (MOVEs to $180-$1BE, see copper.py), or by reading the colour registers of a running machine
(amiga.Amiga.palette, and line_palettes for each visible line).

Command line:
    palette.py <file> <offset hex> [count=16] [--png=swatch.png]     print (and draw) a palette from a file
"""
import os
import struct
import sys


def read(data, offset, count=16):
    return list(struct.unpack('>%dH' % count, data[offset:offset + 2 * count]))


def rgb(c):
    return (((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17)


def css(pal):
    return ['#%02x%02x%02x' % rgb(c) for c in pal]


def plausible(pal):
    """True if the words could be a palette: no bits above the 12 colour bits."""
    return all(c < 0x1000 for c in pal)


def splits(line_palettes, count=None):
    """[(line, palette)] at each visible line where the palette (first `count` colours) differs from the line
    above: where a copper list or an interrupt switches colours part way down the screen."""
    out = []
    prev = None
    for y, p in enumerate(line_palettes):
        p = tuple(p[:count] if count else p)
        if p != prev:
            out.append((y, list(p)))
            prev = p
    return out


def swatch(path, pal, size=16):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    from pic import png
    w = size * len(pal)
    row = b''.join(bytes(rgb(c)) * size for c in pal)
    png(path, w, size, row * size)


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) < 2:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    count = int(args[2]) if len(args) > 2 else 16
    pal = read(data, int(args[1], 16), count)
    for i, (c, h) in enumerate(zip(pal, css(pal))):
        print('%2d  $%03x  %s' % (i, c, h))
    if not plausible(pal):
        print('(words above $FFF: probably not a palette)')
    if 'png' in opts:
        swatch(opts['png'], pal)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
