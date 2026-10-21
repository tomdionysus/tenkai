# First look at an Amiga disk image (ADF, 880 KB DD): disk type, bootblock, whether it has an AmigaDOS file
# system (and if so its files), and how full and how packed each cylinder is.
#   python tools/adf.py <disk.adf> [--boot] [--files] [--map] [--extract=<dir>]
# --extract writes each file of an OFS or FFS disk into <dir> (directories as folders).
import os, sys, struct, math, collections

SECTOR = 512
CYL = 11 * SECTOR * 2

def entropy(b):
    if not b:
        return 0.0
    c = collections.Counter(b)
    n = len(b)
    return -sum(v / n * math.log2(v / n) for v in c.values())

def bootblock(d):
    kind = d[:3]
    flags = d[3]
    return {'dos': kind == b'DOS', 'flags': flags, 'ffs': bool(flags & 1),
            'text': ''.join(chr(c) if 32 <= c < 127 else ' ' for c in d[12:1024]).split()}

def files(d):
    """List the files of an OFS/FFS disk: (path, size, first header block)."""
    root = 880
    out = []
    def block(n):
        return d[n * SECTOR:(n + 1) * SECTOR]
    def name(b):
        n = b[SECTOR - 80]
        return b[SECTOR - 79:SECTOR - 79 + n].decode('latin-1')
    def walk(n, path, depth=0):
        b = block(n)
        for i in range(72):
            h = struct.unpack('>I', b[24 + i * 4:28 + i * 4])[0]
            while h and depth < 16:
                hb = block(h)
                sec_type = struct.unpack('>i', hb[SECTOR - 4:])[0]
                nm = path + name(hb)
                if sec_type == 2:
                    out.append((nm + '/', 0, h))
                    walk(h, nm + '/', depth + 1)
                elif sec_type == -3:
                    out.append((nm, struct.unpack('>I', hb[SECTOR - 188:SECTOR - 184])[0], h))
                h = struct.unpack('>I', hb[SECTOR - 16:SECTOR - 12])[0]
    b = block(root)
    if struct.unpack('>I', b[:4])[0] != 2 or struct.unpack('>i', b[SECTOR - 4:])[0] != 1:
        return None
    walk(root, '')
    return out

def read_file(d, header, ffs=None):
    """The bytes of the file whose header block is `header`. Data block numbers are listed from offset 24 of the
    header (and of each extension block, linked at SECTOR - 8), last first; OFS data blocks have a 24-byte header
    (their data size at +12), FFS blocks are all data. ffs: None to take it from the bootblock."""
    if ffs is None:
        ffs = bool(d[3] & 1)
    def block(n):
        return d[n * SECTOR:(n + 1) * SECTOR]
    hb = block(header)
    size = struct.unpack('>I', hb[SECTOR - 188:SECTOR - 184])[0]
    out = bytearray()
    b = hb
    while b and len(out) < size:
        count = struct.unpack('>I', b[8:12])[0]
        table = struct.unpack('>72I', b[24:24 + 288])
        for i in range(count):
            n = table[71 - i]
            if not n:
                break
            db = block(n)
            if ffs:
                out += db
            else:
                out += db[24:24 + struct.unpack('>I', db[12:16])[0]]
        ext = struct.unpack('>I', b[SECTOR - 8:SECTOR - 4])[0]
        b = block(ext) if ext else None
    return bytes(out[:size])

def extract(d, outdir):
    """Write every file of the disk under outdir; returns [(path, size)]."""
    done = []
    for name, size, h in files(d) or []:
        path = os.path.join(outdir, *name.rstrip('/').split('/'))
        if name.endswith('/'):
            os.makedirs(path, exist_ok=True)
            continue
        os.makedirs(os.path.dirname(path), exist_ok=True)
        data = read_file(d, h)
        open(path, 'wb').write(data)
        done.append((name, len(data)))
    return done

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('usage: adf.py <disk.adf> [--boot] [--files] [--map] [--extract=<dir>]')
        sys.exit(2)
    d = open(sys.argv[1], 'rb').read()
    print('%d bytes, %d sectors' % (len(d), len(d) // SECTOR))
    bb = bootblock(d)
    print('bootblock: %s%s; text: %s' % ('DOS' if bb['dos'] else 'not DOS', ' (FFS)' if bb['ffs'] else '', ' '.join(bb['text'])[:120]))
    fs = files(d)
    if fs is None or not fs:
        print('no AmigaDOS files: the disk is read by its own loader (trackloader)')
    else:
        print('%d files' % len(fs))
        if '--files' in sys.argv:
            for nm, size, h in fs:
                print('  %-40s %8d  header %d' % (nm, size, h))
        for a in sys.argv:
            if a.startswith('--extract='):
                got = extract(d, a.split('=', 1)[1])
                print('extracted %d files to %s' % (len(got), a.split('=', 1)[1]))
    if '--map' in sys.argv:
        for cyl in range(len(d) // CYL):
            b = d[cyl * CYL:(cyl + 1) * CYL]
            print('%2d %6x ent %.2f zero %3d%%' % (cyl, cyl * CYL, entropy(b), b.count(0) * 100 // len(b)),
                  end='   ' if cyl % 3 != 2 else '\n')
        print()
        print('(entropy near 8 with no zero bytes is packed data or filler; low entropy is raw graphics or code)')
    if '--boot' in sys.argv:
        print('bootblock code (from offset 12): python tools/disasm.py %s c 400 0' % sys.argv[1])
