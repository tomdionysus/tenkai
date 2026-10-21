# Export the Battlepod graphics and tables from a state taken while the pod is up (build/battlepod/run1-in.state).
#   build/battlepod/palette.json   the 16 colours on screen rows 7-134 (the pod window), as CSS hex
#   build/battlepod/pod.png        frames 0-8 at $1B738 (16x16, 128 bytes each): 0-7 the nozzle by facing, 8 the
#                                  ball (pod body and tether links); colour 0 clear
#   build/battlepod/spore.png      frames 0-4 at $1BC38 (16x16): 0-3 a caught spore pulled in a direction, 4 the
#                                  spore in flight ($1BE38)
#   build/battlepod/hull.png       the hull strip: 8 blocks of 32x16 from the pointers at $1B718 ($1B418, $1B518,
#                                  $1B618), as F_1A856 draws it at screen (32, 7)
#   build/battlepod/tables.txt     the tables the pod logic reads, dumped from memory
# Format of a 16x16 frame: 16 rows of 4 words, one word per bitplane 0-3 (bit 15 = leftmost pixel); the mask is
# the OR of the planes. A hull block: 16 rows of 16 bytes = two such 4-word groups.
import sys, os, json, struct
sys.path.insert(0, 'tools')
from wreckers import resume
from pic import png

m = resume(sys.argv[1] if len(sys.argv) > 1 else 'build/battlepod/run1-in.state')
m.run_frames(4)
OUT = 'build/battlepod/'
pal = m.line_palettes[70][:16]
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
json.dump(['#%02x%02x%02x' % tuple(rgb(c)) for c in pal], open(OUT + 'palette.json', 'w'))
pals = {r: ['%03x' % c for c in m.line_palettes[r][:16]] for r in (0, 7, 20, 70, 134, 150, 200)}

def frames(addr, n, scale=1, clear=(0, 0, 0)):
    W, H = n * 17, 16
    img = bytearray(clear * (W * H))
    for f in range(n):
        d = m.read(addr + f * 128, 128)
        for r in range(16):
            ws = struct.unpack('>4H', d[r * 8:r * 8 + 8])
            for x in range(16):
                ci = sum(((ws[p] >> (15 - x)) & 1) << p for p in range(4))
                if ci:
                    o = (r * W + f * 17 + x) * 3
                    img[o:o + 3] = rgb(pal[ci])
    return W, H, img

png(OUT + 'pod.png', *frames(0x1b738, 9, clear=(255, 0, 255)))
png(OUT + 'spore.png', *frames(0x1bc38, 5, clear=(255, 0, 255)))
ptrs = struct.unpack('>8I', m.read(0x1b718, 32))
W, H = 256, 16
img = bytearray(W * H * 3)
for blk, p in enumerate(ptrs):
    d = m.read(p, 256)
    for r in range(16):
        for g in range(2):
            ws = struct.unpack('>4H', d[r * 16 + g * 8:r * 16 + g * 8 + 8])
            for x in range(16):
                ci = sum(((ws[q] >> (15 - x)) & 1) << q for q in range(4))
                o = (r * W + blk * 32 + g * 16 + x) * 3
                img[o:o + 3] = rgb(pal[ci])
png(OUT + 'hull.png', W, H, img)

t = open(OUT + 'tables.txt', 'w')
def hx(a, n): return m.read(a, n).hex(' ')
def sw(a, n): return list(struct.unpack('>%dh' % n, m.read(a, 2 * n)))
t.write('palettes by screen row (12-bit RGB): %s\n' % pals)
t.write('hull block pointers $1B718: %s\n' % ['%x' % p for p in ptrs])
t.write('joystick table $1B342 (dx, dy, facing) by $169A 0-15:\n')
for j in range(16):
    t.write('  %2d: %s\n' % (j, list(struct.unpack('>3b', m.read(0x1b342 + 3 * j, 3)))))
t.write('nozzle offset $1B23C by facing (dx, dy): %s\n' % [sw(0x1b23c + 4 * f, 2) for f in range(8)])
t.write('beam origin $1B25C by facing (dx, dy): %s\n' % [sw(0x1b25c + 4 * f, 2) for f in range(8)])
t.write('beam arcs $1B218 by facing, 2 x (angle, step, ysign, xsign): %s\n'
        % [[list(struct.unpack('>BbBB', m.read(0x1b218 + 4 * f + 4 * k, 4))) for k in (0, 1)] for f in range(8)])
t.write('catch box $1B37C by facing (x0, x1, y0, y1) in spore units: %s\n' % [sw(0x1b37c + 8 * f, 4) for f in range(8)])
t.write('beam dot patterns $1B29E (8 x 4 plane words): %s\n' % [sw(0x1b29e + 8 * k, 4) for k in range(8)])
t.write('beam dot colours: %s\n' % [sum(((w & 0x8000) != 0) << q for q, w in enumerate(struct.unpack('>4H', m.read(0x1b29e + 8 * k, 8)))) for k in range(8)])
t.write('sine quarter $1B3BC (91 bytes): %s\n' % list(m.read(0x1b3bc, 91)))
t.write('wobble $1B2E2 (42 bytes): %s\n' % list(struct.unpack('>42b', m.read(0x1b2e2, 42))))
t.write('spore frame by pull direction $1B082: %s\n' % list(m.read(0x1b082, 10)))
t.write('draw list $1B1A4 (x, y, frame) x 12: %s\n' % [sw(0x1b1a4 + 6 * k, 3) for k in range(12)])
t.write('trail $1B1EC (x, y) x 11: %s\n' % [sw(0x1b1ec + 4 * k, 2) for k in range(11)])
t.write('vars $1B27C-$1B29D: %s\n' % hx(0x1b27c, 0x22))
t.write('stars $5D332 (angle, radius, speed) x 45: %s\n' % [sw(0x5d332 + 6 * k, 3) for k in range(45)])
t.write('spore directions $D776 (dx, dy): %s\n' % [list(struct.unpack('>2b', m.read(0xd776 + 2 * k, 2))) for k in range(8)])
t.write('$D772-$D775 (BCD add scratch): %s\n' % hx(0xd772, 4))
t.close()
print(open(OUT + 'tables.txt').read())
