"""Westwood's compression formats: Format80 (LCW), used by CPS pictures, WSA frames, SHP shapes and more, and
Format40 (XOR deltas), used by WSA frames on top of the previous one.

    from lcw import format80, format40
    out = format80(data, size)              # bytes
    format40(delta, frame)                  # frame (bytearray) updated in place
"""


def format80(src, size, start=0):
    """Unpack Format80 from src[start:] into `size` bytes (or fewer if the stream ends first). Absolute copies are
    from the start of the output. Returns (bytes, end offset in src)."""
    out = bytearray()
    p = start
    n = len(src)
    while p < n and len(out) < size:
        c = src[p]; p += 1
        if c == 0x80:
            break
        if not c & 0x80:                                    # 0cccpppp pppppppp: copy c+3 from out[-p]
            count = (c >> 4) + 3
            pos = len(out) - (((c & 0x0f) << 8) | src[p]); p += 1
            for _ in range(count):
                out.append(out[pos]); pos += 1
        elif not c & 0x40:                                  # 10cccccc: c literal bytes
            count = c & 0x3f
            out += src[p:p + count]; p += count
        elif c == 0xfe:                                     # fe cccc vv: fill
            count = src[p] | (src[p + 1] << 8); v = src[p + 2]; p += 3
            out += bytes((v,)) * count
        elif c == 0xff:                                     # ff cccc pppp: long copy from absolute
            count = src[p] | (src[p + 1] << 8); pos = src[p + 2] | (src[p + 3] << 8); p += 4
            for _ in range(count):
                out.append(out[pos]); pos += 1
        else:                                               # 11cccccc pppp: c+3 from absolute
            count = (c & 0x3f) + 3
            pos = src[p] | (src[p + 1] << 8); p += 2
            for _ in range(count):
                out.append(out[pos]); pos += 1
    return bytes(out[:size]), p


def format40(src, dst, start=0):
    """Apply a Format40 delta from src[start:] to dst (a bytearray) in place: XORs, skips and fills."""
    p = start
    d = 0
    while True:
        c = src[p]; p += 1
        if c == 0:                                          # 00 cc vv: xor v over c bytes
            count = src[p]; v = src[p + 1]; p += 2
            for _ in range(count):
                dst[d] ^= v; d += 1
        elif not c & 0x80:                                  # 0ccccccc: xor the next c bytes
            for _ in range(c):
                dst[d] ^= src[p]; d += 1; p += 1
        elif c != 0x80:                                     # 1ccccccc: skip c
            d += c & 0x7f
        else:
            w = src[p] | (src[p + 1] << 8); p += 2
            if w == 0:
                break
            if not w & 0x8000:                              # 80 wwww (0...): skip w
                d += w
            elif not w & 0x4000:                            # 80 wwww (10..): xor the next w&3fff bytes
                for _ in range(w & 0x3fff):
                    dst[d] ^= src[p]; d += 1; p += 1
            else:                                           # 80 wwww (11..) vv: xor v over w&3fff bytes
                v = src[p]; p += 1
                for _ in range(w & 0x3fff):
                    dst[d] ^= v; d += 1
    return dst
