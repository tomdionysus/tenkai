"""Read the Monkey Island 2 Special Edition's monkey2.pak (KAPL archive).

Layout: 'KAPL', a float version, then eight little-endian uint32s: the offsets of the index, the file
entries, the file names and the data, and the sizes of each. Each file entry is five uint32s: data offset
(from the start of the data), a name offset, size, size again, and a compressed flag. The names are
NUL-terminated and stored in the same order as the entries.
"""
import struct
import sys


class Pak:
    def __init__(self, path):
        self.f = open(path, 'rb')
        head = self.f.read(40)
        assert head[:4] == b'KAPL', 'not a KAPL archive'
        (self.index_at, self.entries_at, self.names_at, self.data_at,
         self.index_size, self.entries_size, self.names_size, self.data_size) = struct.unpack('<8I', head[8:40])
        self.f.seek(self.names_at)
        names = self.f.read(self.names_size)
        self.f.seek(self.entries_at)
        raw = self.f.read(self.entries_size)
        # The names are stored in the same order as the entries; the entries' name offsets do not match them
        names = names.split(b'\0')
        self.files = {}
        for i in range(0, len(raw), 20):
            data, name, size, size2, compressed = struct.unpack('<5I', raw[i:i + 20])
            self.files[names[i // 20].decode('latin-1')] = (data, size, compressed)

    def read(self, name):
        data, size, compressed = self.files[name]
        self.f.seek(self.data_at + data)
        return self.f.read(size)


if __name__ == '__main__':
    pak = Pak(sys.argv[1])
    if sys.argv[2:3] == ['--classic']:
        # The classic game's index and resource files, for the SCUMM adapter
        import os
        out = os.path.join(os.path.dirname(__file__), '..', 'build', 'classic')
        os.makedirs(out, exist_ok=True)
        for name in ('classic/en/monkey2.000', 'classic/en/monkey2.001'):
            open(os.path.join(out, os.path.basename(name)), 'wb').write(pak.read(name))
        sys.exit(0)
    for name, (data, size, compressed) in sorted(pak.files.items()):
        if len(sys.argv) < 3 or sys.argv[2] in name:
            print('%10d %d %s' % (size, compressed, name))
