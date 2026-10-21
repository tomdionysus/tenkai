"""Westwood's text files as the Amiga ports store them (seen in Dune II, Amiga 1993).

    from texts import StringTable, Digraphs, MentatTopics
    table = StringTable(data, Digraphs(couples))     # .strings: list of str (decompressed when a Digraphs is given)

StringTable: big-endian u16 offsets from the file start (the first offset / 2 is the count), each string NUL-ended.
Digraphs: Westwood's text compression. A byte with bit 7 set stands for two characters: c = byte & 0x7f, then
couples[c >> 3] and couples[c + 16]; 0x1b escapes the next byte as 0x7f + it; others are themselves. `couples` is a
144-character table kept in the game's program (16 first characters, then 8 groups of 16 seconds); read it from there.
MentatTopics: IFF FORM MENT: NAME (entries: u8 entry size, u32 offset from the file's start into DESC, two digit characters, a title,
NUL, padding, and last the campaign from which the topic shows), DESC (compressed strings), INFO (three u32).
"""
import struct


class Digraphs:
    def __init__(self, couples):
        if isinstance(couples, bytes):
            couples = couples.decode('latin-1')
        assert len(couples) >= 144
        self.couples = couples

    def decode(self, data):
        out = []
        k = 0
        while k < len(data):
            c = data[k]
            k += 1
            if c == 0:
                break
            if c & 0x80:
                c &= 0x7f
                out.append(self.couples[c >> 3])
                out.append(self.couples[c + 16])
            elif c == 0x1b and k < len(data):
                out.append(chr(0x7f + data[k]))
                k += 1
            else:
                out.append(chr(c))
        return ''.join(out)


class StringTable:
    def __init__(self, data, digraphs=None):
        count = struct.unpack('>H', data[:2])[0] // 2
        offsets = list(struct.unpack('>%dH' % count, data[:2 * count])) + [len(data)]
        self.strings = []
        for i in range(count):
            raw = data[offsets[i]:offsets[i + 1]]
            raw = raw.split(b'\0')[0]
            self.strings.append(digraphs.decode(raw) if digraphs else raw.decode('latin-1'))


class MentatTopics:
    def __init__(self, data, digraphs):
        assert data[:4] == b'FORM' and data[8:12] == b'MENT'
        chunks = {}
        p = 12
        while p + 8 <= len(data):
            n = struct.unpack('>I', data[p + 4:p + 8])[0]
            chunks[data[p:p + 4].decode('latin-1')] = data[p + 8:p + 8 + n]
            p += 8 + n + (n & 1)
        self.info = list(struct.unpack('>%dI' % (len(chunks.get('INFO', b'')) // 4), chunks.get('INFO', b'')))
        names, desc = chunks['NAME'], chunks['DESC']
        self.topics = []
        p = 0
        while p < len(names) and names[p]:
            size = names[p]
            offset = struct.unpack('>I', names[p + 1:p + 5])[0]
            digits = names[p + 5:p + 7].decode('latin-1')
            title = names[p + 7:p + size].split(b'\0')[0].decode('latin-1')
            text = digraphs.decode(data[offset:].split(b'\0')[0]) if offset < len(data) else ''
            campaign = names[p + size - 1]
            self.topics.append({'title': title, 'digits': digits, 'offset': offset, 'campaign': campaign, 'text': text})
            p += size
