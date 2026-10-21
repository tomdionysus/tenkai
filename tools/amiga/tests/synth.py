"""Synthetic inputs for the self-test: small files in the formats the kit reads, made from scratch (no game data).

    bytekiller(data)         a ByteKiller blob (literal runs only) that packers.decrunch unpacks to data
    lz2(data)                the LZ2 format of packers.decrunch_lz2 (one literal run), and its end offset
    adf(files, ffs=False)    an 880 KB disk image with an OFS or FFS file system holding {name: bytes}
    hunk_exe()               an AmigaDOS executable: code, data and BSS hunks, a RELOC32 and a symbol
    ilbm(w, h, rows, pal)    an IFF ILBM (ByteRun1-compressed) of rows of colour numbers
    png_filtered(w, h, rgb)  an RGB PNG using every row filter (Sub, Up, Average, Paeth), to test read_png
    planar_encode(rows, planes, layout)   rows of colour numbers to bitplane bytes in a layout
    sound_driver()           a tiny replayer (init, play) at $10000 that plays a square wave for 50 ticks
"""
import struct
import zlib


class BitWriter:
    """Bits in the order a backwards-reading Amiga unpacker takes them (the lowest bit of each longword first,
    longwords from the end of the blob towards its start)."""

    def __init__(self):
        self.bits = []

    def put(self, value, n):
        for k in range(n - 1, -1, -1):
            self.bits.append((value >> k) & 1)

    def words(self):
        """(first word with its sentinel bit, [following words in reading order])."""
        r = len(self.bits) % 32
        first = 1 << r
        for i in range(r):
            first |= self.bits[i] << i
        rest = []
        for o in range(r, len(self.bits), 32):
            w = 0
            for i in range(32):
                w |= self.bits[o + i] << i
            rest.append(w)
        return first, rest


def bytekiller(data):
    bw = BitWriter()
    a2 = len(data)
    while a2 > 0:
        n = min(8, a2)
        bw.put(0, 1)
        bw.put(0, 1)
        bw.put(n - 1, 3)
        for _ in range(n):
            a2 -= 1
            bw.put(data[a2], 8)
    first, rest = bw.words()
    check = first
    for w in rest:
        check ^= w
    body = b''.join(struct.pack('>I', w) for w in reversed(rest))
    return body + struct.pack('>III', first, check, len(data))


def lz2(data):
    bw = BitWriter()
    bw.put(7, 3)
    bw.put(1, 1)
    bw.put(0, 10)
    bw.put(len(data), 18)
    for a in range(len(data) - 1, -1, -1):
        bw.put(data[a], 8)
    first, rest = bw.words()
    blob = b''.join(struct.pack('>I', w) for w in reversed(rest)) + struct.pack('>II', first, len(data))
    return blob, len(blob)


def _checksum(block):
    s = 0
    for (v,) in struct.iter_unpack('>I', block):
        s = (s + v) & 0xffffffff
    return (-s) & 0xffffffff


def adf(files, ffs=False):
    """A disk with the files (name -> bytes) in the root directory; returns the image."""
    S = 512
    d = bytearray(901120)
    d[0:4] = b'DOS' + bytes([1 if ffs else 0])
    free = [883]

    def alloc():
        free[0] += 1
        return free[0] - 1

    root = bytearray(S)
    struct.pack_into('>I', root, 0, 2)
    struct.pack_into('>I', root, 12, 72)
    struct.pack_into('>i', root, S - 4, 1)
    name = b'TEST'
    root[S - 80] = len(name)
    root[S - 79:S - 79 + len(name)] = name
    per = S if ffs else S - 24
    for k, (fname, data) in enumerate(files.items()):
        header = alloc()
        blocks = [alloc() for _ in range((len(data) + per - 1) // per)]
        hb = bytearray(S)
        struct.pack_into('>I', hb, 0, 2)
        struct.pack_into('>I', hb, 4, header)
        struct.pack_into('>I', hb, 8, len(blocks))
        struct.pack_into('>I', hb, 16, blocks[0] if blocks else 0)
        for i, b in enumerate(blocks):
            struct.pack_into('>I', hb, 24 + (71 - i) * 4, b)
        struct.pack_into('>I', hb, S - 188, len(data))
        hb[S - 80] = len(fname)
        hb[S - 79:S - 79 + len(fname)] = fname.encode()
        struct.pack_into('>I', hb, S - 12, 880)
        struct.pack_into('>i', hb, S - 4, -3)
        struct.pack_into('>I', hb, 20, _checksum(hb))
        d[header * S:(header + 1) * S] = hb
        for i, b in enumerate(blocks):
            chunk = data[i * per:(i + 1) * per]
            if ffs:
                d[b * S:b * S + len(chunk)] = chunk
            else:
                db = bytearray(S)
                struct.pack_into('>IIIIII', db, 0, 8, header, i + 1, len(chunk), blocks[i + 1] if i + 1 < len(blocks) else 0, 0)
                db[24:24 + len(chunk)] = chunk
                struct.pack_into('>I', db, 20, _checksum(db))
                d[b * S:(b + 1) * S] = db
        struct.pack_into('>I', root, 24 + (k % 72) * 4, header)
    struct.pack_into('>I', root, 20, _checksum(root))
    d[880 * S:881 * S] = root
    return bytes(d)


def hunk_exe():
    """Code hunk: `lea data(pc)`-free code that loads a long pointing at the data hunk (relocated); data hunk:
    'HELLO' padded; BSS of 64 bytes; symbol 'start' at 0 of the code hunk."""
    code = bytes.fromhex('203900000004' + '4e75' + '00000000')    # move.l data+4,d0 ; rts ; pad
    data = b'HELLO\x00\x00\x00'
    out = struct.pack('>I', 0x3f3) + struct.pack('>IIII', 0, 3, 0, 2)
    out += struct.pack('>III', len(code) // 4, len(data) // 4, 16)
    out += struct.pack('>II', 0x3e9, len(code) // 4) + code
    out += struct.pack('>IIII', 0x3ec, 1, 1, 2) + struct.pack('>I', 0)  # one offset (2) relocated to hunk 1
    out += struct.pack('>I', 0x3f0) + struct.pack('>I', 2) + b'start\x00\x00\x00' + struct.pack('>I', 0) + struct.pack('>I', 0)
    out += struct.pack('>I', 0x3f2)
    out += struct.pack('>II', 0x3ea, len(data) // 4) + data + struct.pack('>I', 0x3f2)
    out += struct.pack('>II', 0x3eb, 16) + struct.pack('>I', 0x3f2)
    return out


def byterun1(raw):
    out = bytearray()
    i = 0
    while i < len(raw):
        j = i
        while j < len(raw) and j - i < 128 and raw[j] == raw[i]:
            j += 1
        if j - i >= 3:
            out += bytes([257 - (j - i), raw[i]])
            i = j
        else:
            k = i
            while k < len(raw) and k - i < 128 and not (k + 2 < len(raw) and raw[k] == raw[k + 1] == raw[k + 2]):
                k += 1
            k = max(k, i + 1)
            out += bytes([k - i - 1]) + raw[i:k]
            i = k
    return bytes(out)


def ilbm(w, h, rows, pal, planes):
    row_bytes = ((w + 15) // 16) * 2
    body = bytearray()
    for y in range(h):
        for p in range(planes):
            line = bytearray(row_bytes)
            for x in range(w):
                if (rows[y][x] >> p) & 1:
                    line[x >> 3] |= 0x80 >> (x & 7)
            body += line
    body = byterun1(bytes(body))
    bmhd = struct.pack('>HHhhBBBBHBBhh', w, h, 0, 0, planes, 0, 1, 0, 0, 10, 11, w, h)
    cmap = b''.join(bytes(c) for c in pal)

    def chunk(cid, b):
        return cid + struct.pack('>I', len(b)) + b + (b'\x00' if len(b) & 1 else b'')
    form = b'ILBM' + chunk(b'BMHD', bmhd) + chunk(b'CMAP', cmap) + chunk(b'BODY', body)
    return b'FORM' + struct.pack('>I', len(form)) + form


def png_filtered(w, h, rgb):
    def paeth(a, b, c):
        p = a + b - c
        pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
        return a if pa <= pb and pa <= pc else (b if pb <= pc else c)
    stride = w * 3
    raw = bytearray()
    prev = bytearray(stride)
    for y in range(h):
        line = rgb[y * stride:(y + 1) * stride]
        f = y % 5
        enc = bytearray(stride)
        for i in range(stride):
            a = line[i - 3] if i >= 3 else 0
            b = prev[i]
            c = prev[i - 3] if i >= 3 else 0
            pred = (0, a, b, (a + b) >> 1, paeth(a, b, c))[f]
            enc[i] = (line[i] - pred) & 255
        raw += bytes([f]) + enc
        prev = bytearray(line)

    def ch(t, d):
        return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) +
            ch(b'IDAT', zlib.compress(bytes(raw))) + ch(b'IEND', b''))


def planar_encode(rows, planes, layout):
    h, w = len(rows), len(rows[0])
    pr = w // 8
    out = bytearray(pr * planes * h)
    for y in range(h):
        for x in range(w):
            for p in range(planes):
                if not (rows[y][x] >> p) & 1:
                    continue
                if layout == 'planes':
                    a = p * pr * h + y * pr + (x >> 3)
                elif layout == 'lines':
                    a = y * pr * planes + p * pr + (x >> 3)
                elif layout == 'words':
                    a = y * pr * planes + (x >> 4) * 2 * planes + p * 2 + ((x >> 3) & 1)
                else:
                    a = y * pr * planes + (x >> 3) * planes + p
                out[a] |= 0x80 >> (x & 7)
    return bytes(out)


def sound_driver():
    """(blob, base, init, play, flag): init starts a 32-byte square wave on channel 0 (period 428, volume 64);
    play counts 50 ticks down, then clears the flag at $10080 and stops channel 0's DMA."""
    base = 0x10000
    blob = bytearray(0x200)
    init = bytes.fromhex('23fc0001010000dff0a0' '33fc001000dff0a4' '33fc01ac00dff0a6' '33fc004000dff0a8'
                         '33fc820100dff096' '13fc000100010080' '4e75')
    play = bytes.fromhex('533900010081' '660e' '423900010080' '33fc000100dff096' '4e75')
    blob[0:len(init)] = init
    blob[0x40:0x40 + len(play)] = play
    blob[0x81] = 50
    blob[0x100:0x120] = bytes([0x60] * 16 + [0xa0] * 16)
    return bytes(blob), base, base, base + 0x40, base + 0x80
