"""
Reader for Cyan's Mohawk archives (the .DAT files of Myst). Format as implemented by ScummVM's
engines/mohawk/resource.cpp. All integers are big-endian.
"""
import struct


class Mohawk:
    def __init__(self, path):
        self.path = path
        self.data = open(path, 'rb').read()
        d = self.data
        assert d[0:4] == b'MHWK' and d[8:12] == b'RSRC', 'not a Mohawk archive'
        version, = struct.unpack('>H', d[12:14])
        assert version == 0x100, 'unsupported version %x' % version
        # version (12), compaction (14), resource size (16), then the resource directory's offset (20)
        abs_offset, file_table_offset = struct.unpack('>IH', d[20:26])

        # File table: where each resource's data lives
        p = abs_offset + file_table_offset
        count, = struct.unpack('>I', d[p:p + 4])
        files = []
        for i in range(count):
            off, size_lo, size_hi, flags, _ = struct.unpack('>IHBBH', d[p + 4 + i * 10:p + 14 + i * 10])
            files.append((off, size_lo | (size_hi << 16) | ((flags & 7) << 24)))

        # Type table, then each type's resource table and name table
        string_table, type_count = struct.unpack('>HH', d[abs_offset:abs_offset + 4])
        self.types = {}
        for t in range(type_count):
            q = abs_offset + 4 + t * 8
            tag = d[q:q + 4].decode('latin-1')
            res_table, name_table = struct.unpack('>HH', d[q + 4:q + 8])

            n = abs_offset + name_table
            name_count, = struct.unpack('>H', d[n:n + 2])
            names = {}
            for j in range(name_count):
                name_off, index = struct.unpack('>HH', d[n + 2 + j * 4:n + 6 + j * 4])
                s = abs_offset + string_table + name_off
                names[index] = d[s:d.index(b'\0', s)].decode('latin-1')

            r = abs_offset + res_table
            res_count, = struct.unpack('>H', d[r:r + 2])
            resources = {}
            for j in range(res_count):
                rid, index = struct.unpack('>HH', d[r + 2 + j * 4:r + 6 + j * 4])
                off, size = files[index - 1]
                resources[rid] = {'offset': off, 'size': size, 'name': names.get(index, '')}
            self.types[tag] = resources

    def get(self, tag, rid):
        r = self.types[tag][rid]
        return self.data[r['offset']:r['offset'] + r['size']]

    def ids(self, tag):
        return sorted(self.types.get(tag, {}))


def decompress_lz(data, size):
    """Mohawk LZSS (ScummVM bitmap.cpp decompressLZ): 1KB window, 6-bit lengths from 3, 16-bit BE codes."""
    out = bytearray()
    pos = 0
    flags = 0
    while pos < len(data) and len(out) < size:
        flags >>= 1
        if not (flags & 0x100):
            flags = data[pos] | 0xff00
            pos += 1
        if flags & 1:
            out.append(data[pos])
            pos += 1
        else:
            code = (data[pos] << 8) | data[pos + 1]
            pos += 2
            length = (code >> 10) + 3
            string_pos = (code + 66) & 1023
            insert_pos = len(out) & 1023
            dist = (insert_pos - string_pos) & 1023 or 1024
            src = len(out) - dist
            for _ in range(length):
                out.append(out[src] if src >= 0 else 0)
                src += 1
    return bytes(out[:size])


def myst_bitmap(data):
    """A WDIB resource: a Windows BMP, LZ-compressed unless the leading size is zero."""
    import struct
    size, = struct.unpack('<I', data[:4])
    return decompress_lz(data[4:], size) if size else data[4:]
