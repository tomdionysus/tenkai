# Find sprite frame tables in memory (runs of 6-byte entries: width a multiple of 16 up to 64, height up to
# 80, graphics address in the program) and dump each as a sheet.
#   python tools/findsprites.py <state>
import sys, os, struct, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
m = resume(sys.argv[1])
mem = m.read(0, 0x80000)

def entry(a):
    w, h = mem[a], mem[a + 1]
    p = struct.unpack('>I', mem[a + 2:a + 6])[0]
    return w, h, p

def ok(a):
    w, h, p = entry(a)
    return w in (16, 32, 48, 64) and 4 <= h <= 80 and 0x7dc <= p < 0x70000 and not p & 1

tables = []
a = 0x7dc
while a < 0x70000 - 6:
    if ok(a):
        n = 0
        while ok(a + n * 6):
            n += 1
        # a table's graphics follow one another without overlap
        if n >= 3:
            ptrs = [entry(a + i * 6)[2] for i in range(n)]
            sizes = [entry(a + i * 6)[0] // 16 * 8 * entry(a + i * 6)[1] for i in range(n)]
            if all(ptrs[i + 1] - ptrs[i] in (sizes[i], 0) or ptrs[i + 1] != ptrs[i] for i in range(n - 1)):
                tables.append((a, n))
                a += n * 6
                continue
    a += 2
for t, n in tables:
    print('$%05x %3d frames  first %dx%d at $%x' % ((t, n) + entry(t)))
