"""Extract a trackloaded game's files using its own file table.

A game with no AmigaDOS file system keeps, somewhere in its loader or main program, a table of its files: for
each, where it starts on the disk and how long it is (in sectors, tracks or bytes), and often where it is loaded.
Once that table is found (read the code that calls the sector loader: it indexes a table with the file number),
this tool cuts every file out of the disk image and tries to unpack each as ByteKiller (packers.find_end), so the
results can be disassembled or looked at.

Command line:
    filetable.py <disk.adf> <file with the table> <table offset hex> <entries> <out dir>
                 [--format=>HHI] [--fields=start,count,addr] [--unit=512] [--start-unit=512]
        --format: the entry as a Python struct format (big-endian); --fields: the meaning of each value, using
                  start (first sector), count (length), addr (load address), and any other names (kept, printed);
        --unit: bytes per unit of `count` (512 for sectors, 5632 for tracks, 1 for bytes); --start-unit likewise
                for `start`.
    Writes <out>/NN.bin (the raw bytes) and NN.unpacked when it unpacks as ByteKiller with a good checksum.
"""
import os
import struct
import sys


def entries(table, offset, n, fmt='>HHI', fields=('start', 'count', 'addr')):
    size = struct.calcsize(fmt)
    return [dict(zip(fields, struct.unpack(fmt, table[offset + k * size:offset + (k + 1) * size])))
            for k in range(n)]


def cut(disk, entry, unit=512, start_unit=512):
    a = entry['start'] * start_unit
    return disk[a:a + entry['count'] * unit]


def main(argv):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import kitpath  # noqa: F401
    from packers import find_end
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 5:
        print(__doc__)
        return 2
    disk = open(args[0], 'rb').read()
    table = open(args[1], 'rb').read()
    fmt = opts.get('format', '>HHI')
    fields = tuple(opts.get('fields', 'start,count,addr').split(','))
    unit, start_unit = int(opts.get('unit', 512)), int(opts.get('start-unit', 512))
    out = args[4]
    os.makedirs(out, exist_ok=True)
    for k, e in enumerate(entries(table, int(args[2], 16), int(args[3]), fmt, fields)):
        raw = cut(disk, e, unit, start_unit)
        open(os.path.join(out, '%02d.bin' % k), 'wb').write(raw)
        end, unpacked = find_end(raw) if raw else (None, None)
        if unpacked:
            open(os.path.join(out, '%02d.unpacked' % k), 'wb').write(unpacked)
            note = 'ByteKiller: %d bytes unpack to %d' % (end, len(unpacked))
        else:
            note = 'not ByteKiller (or not one whole blob)'
        extra = ' '.join('%s=%s' % (f, hex(v) if f == 'addr' else v) for f, v in e.items() if f not in ('start', 'count'))
        print('file %2d: start %d, %d units (%d bytes) %s  %s' % (k, e['start'], e['count'], len(raw), extra, note))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
