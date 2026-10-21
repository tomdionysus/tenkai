"""Look for packed data in a disk image or file: known packers' signatures, and high-entropy stretches.

Many Amiga packers mark their output with a magic word at the start (PowerPacker "PP20", Crunch-Mania "CrM!",
Imploder "IMP!", Rob Northen "RNC") or leave a name in the unpacker or the cracker's intro (Wreckers' cracked
copy carried "TETRAGON" beside a patched ByteKiller). ByteKiller itself has no magic: its blob ends with three
longwords (first bit-word, checksum, unpacked length) and is found from the code that calls its unpacker, or by
trying packers.find_end at the start of each file the loader reads.

Command line:
    packscan.py <file> [--entropy] [--block=512]
        lists every signature found with its offset (and sector); --entropy also prints blocks whose byte
        entropy is above 7.5 bits (packed data, or random filler), merged into runs
"""
import collections
import math
import sys

SIGNATURES = [
    (b'PP20', 'PowerPacker data (header PP20, then the efficiency table)'),
    (b'PX20', 'PowerPacker data, encrypted'),
    (b'CrM!', 'Crunch-Mania'), (b'CrM2', 'Crunch-Mania (LZH)'), (b'Crm!', 'Crunch-Mania (sampled)'),
    (b'Crm2', 'Crunch-Mania (sampled, LZH)'),
    (b'IMP!', 'Imploder (also ATN!, BDPI, CHFI, Dupa, EDAM, FLT!, M.H., PARA, RDC9 for its clones)'),
    (b'ATN!', 'Imploder clone'), (b'RNC\x01', 'Rob Northen Compression, method 1'),
    (b'RNC\x02', 'Rob Northen Compression, method 2'), (b'S404', 'StoneCracker 4.04'),
    (b'S403', 'StoneCracker 4.03'), (b'S310', 'StoneCracker 3.10'), (b'TPWM', 'Turbo Packer'),
    (b'XPKF', 'XPK packed file'), (b'ICE!', 'Pack-Ice'), (b'Ice!', 'Pack-Ice (old)'),
    (b'LZX', 'LZX archive'), (b'FORM', 'IFF FORM (ILBM picture, 8SVX sample, SMUS...)'),
    (b'\x00\x00\x03\xf3', 'AmigaDOS executable (hunk header)'),
    (b'TETRAGON', 'Tetragon (ByteKiller patched by Tetragon, in a crack)'),
    (b'BYTEKILL', 'ByteKiller name in an unpacker'),
    (b'M.K.', 'Protracker module (offset 1080 of the module)'),
]


def entropy(b):
    if not b:
        return 0.0
    c = collections.Counter(b)
    n = len(b)
    return -sum(v / n * math.log2(v / n) for v in c.values())


def signatures(data):
    """[(offset, magic, description)] of every signature occurrence."""
    out = []
    for magic, what in SIGNATURES:
        i = data.find(magic)
        while i >= 0:
            out.append((i, magic, what))
            i = data.find(magic, i + 1)
    return sorted(out)


def dense(data, block=512, threshold=7.5):
    """[(first offset, end offset)] of runs of blocks with entropy above the threshold."""
    runs = []
    for o in range(0, len(data) - block + 1, block):
        if entropy(data[o:o + block]) > threshold:
            if runs and runs[-1][1] == o:
                runs[-1] = (runs[-1][0], o + block)
            else:
                runs.append((o, o + block))
    return runs


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 1:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    found = signatures(data)
    for o, magic, what in found:
        print('$%06x (sector %4d +%3d)  %-10s %s' % (o, o // 512, o % 512, magic.decode('latin-1').strip('\x00') or repr(magic), what))
    print('%d signatures' % len(found))
    if '--entropy' in argv:
        block = int(opts.get('block', 512))
        for a, b in dense(data, block):
            print('dense $%06x-$%06x (sectors %d-%d, %d bytes)' % (a, b, a // 512, (b - 1) // 512, b - a))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
