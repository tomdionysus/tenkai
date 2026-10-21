"""Westwood's EMC scripts (FORM EMC2), the bytecode Dune II runs for every unit, structure and team type:

    from emc import Script
    s = Script(data)        # .text (strings, or []), .order (each type's entry, in words), .code (16-bit words)

Chunks: TEXT (optional: u16 offsets then NUL-ended strings), ORDR (a big-endian u16 per type: where its script
starts in DATA, in words), DATA (big-endian u16 instruction words). The instruction encoding and the 19 operations
are in Dune II's notes (local/duneii/notes/scripts.md).
"""
import struct


class Script:
    def __init__(self, data):
        assert data[:4] == b'FORM' and data[8:12] == b'EMC2', 'not an EMC2 script'
        chunks = {}
        p = 12
        while p + 8 <= len(data):
            name = data[p:p + 4].decode('latin-1')
            n = struct.unpack('>I', data[p + 4:p + 8])[0]
            chunks[name] = data[p + 8:p + 8 + n]
            p += 8 + n + (n & 1)
        self.order = list(struct.unpack('>%dH' % (len(chunks.get('ORDR', b'')) // 2), chunks.get('ORDR', b'')))
        self.code = list(struct.unpack('>%dH' % (len(chunks.get('DATA', b'')) // 2), chunks.get('DATA', b'')))
        self.text = []
        t = chunks.get('TEXT')
        if t:
            first = struct.unpack('>H', t[:2])[0]
            offsets = struct.unpack('>%dH' % (first // 2), t[:first])
            for o in offsets:
                end = t.index(b'\0', o)
                self.text.append(t[o:end].decode('latin-1'))
