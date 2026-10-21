"""Indexed PNG writing for the K240 exporters: 8-bit palette PNGs whose pixel values are the game's colour numbers."""
import struct
import zlib


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)


def write_indexed(path, w, h, pixels, rgb=None, transparent=None):
    """Write w x h colour numbers (a bytes-like of w*h) as an 8-bit indexed PNG. rgb: a list of (r, g, b) 0-255 for
    the PLTE (the colour numbers keep their meaning whatever the PLTE shows); transparent: a colour number written
    fully transparent in tRNS (the sheets use 255 for 'no pixel')."""
    # The browser reads a picture's colours, not its numbers: the palette is grey levels, the number times 8, as
    # Tenkai's IndexedSurface.fromNumbers reads them (rgb is kept for viewing elsewhere and not written)
    rgb = [(min(255, i * 8),) * 3 for i in range(256)]
    while len(rgb) < 256:
        rgb.append((255, 0, 255) if len(rgb) == 255 else (0, 0, 0))
    raw = b''.join(b'\x00' + bytes(pixels[y * w:(y + 1) * w]) for y in range(h))
    out = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0))
    out += chunk(b'PLTE', b''.join(bytes(c) for c in rgb[:256]))
    if transparent is not None:
        out += chunk(b'tRNS', bytes(255 if i != transparent else 0 for i in range(transparent + 1)))
    out += chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(out)


def amiga_rgb(word):
    """An Amiga 12-bit colour word as (r, g, b) 0-255."""
    return (((word >> 8) & 15) * 17, ((word >> 4) & 15) * 17, (word & 15) * 17)
