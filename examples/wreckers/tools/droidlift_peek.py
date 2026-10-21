# Dump the elevator-related state of a save state: droid entities, records, car 0, the queue, zone rectangles.
import sys, struct
sys.path.insert(0, 'tools')
from wreckers import resume
m = resume(sys.argv[1] if len(sys.argv) > 1 else 'build/states/control.state')
w = lambda a: struct.unpack('>h', m.read(a, 2))[0]
print('queue $A4A4', m.read(0xa4a4, 12).hex(' '))
print('car0', m.read(0x1c400, 16).hex(' '), '5ca00/01', m.read(0x5ca00, 2).hex())
for i in range(11):
    b = m.read(0x8e16 + 16 * i, 16)
    print('ent', i, b.hex(' '), 'class', m.read(0x101a4 + i, 1).hex())
for r in range(11):
    a = 0x25f30 + 40 * r
    b = m.read(a, 40)
    print('rec', r, b[:10].hex(' '), 'XYZ', w(a + 10), w(a + 12), w(a + 14), 'zone', w(a + 0x24))
for name, lst in (('upper', 0x2d60), ('lower', 0x2e0a)):
    for k in range(17):
        x1, x2, y1, y2, z = struct.unpack('>hhhhh', m.read(lst + 10 * k, 10))
        print(name, k, x1, x2, y1, y2, 'zone', z)
print('view', w(0x4ed8), w(0x4eda), 'tick', w(0x3807c), 'cursor74ea', w(0x74ea))
