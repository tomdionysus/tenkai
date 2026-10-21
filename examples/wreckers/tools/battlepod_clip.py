"""Spore clipping at the edges of the Battlepod's view (F_1ADF6), checked in the emulator.

From build/battlepod/run1-in.state, once the pod flies, spores of the bay's side are put at chosen (x, y) at the
start of F_1ADF6 every tick (held: +1 bit 3, so F_D54E does not move them), and the back buffer is read before
and after F_1ADF6. The pixels it changed are compared with the rule read from the code: frame 4 ($1BE38) drawn
with its top-left at (2x - 96, 247 - 2y) and clipped exactly to the view window x 32-287, y 7-134 (and spores
with x outside 57-191 not drawn at all).

    ../../tools/amiga/.venv/bin/python -I tools/battlepod_clip.py
"""
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from wreckers import resume        # noqa: E402

# (x, y) in spore units. The round spore's pixels are columns 1-10, rows 3-12 of its 16 x 16: across the left
# edge (x 57, 60, 62, 63, 64), the right (184, 188, 191), the top (y 122, 126, 128), the bottom (56, 58, 60),
# a corner, and two the x test leaves out (56, 192)
SPORES = [(57, 100), (60, 70), (62, 90), (63, 110), (64, 80), (184, 70), (188, 90), (191, 110), (100, 122),
          (120, 126), (140, 128), (100, 56), (120, 58), (140, 60), (62, 124), (56, 100), (192, 100)]
SPORE_RECORDS = 0xD786
FRAME = 0x1BE38


def main():
    m = resume(os.path.join(HERE, '..', 'build', 'battlepod', 'run1-in.state'))
    side = [None]
    before, after = [], []

    def buffer():
        a = struct.unpack('>I', m.read(0x1D5C, 4))[0]
        return struct.unpack('>I', m.read(a, 4))[0]

    def pixels():
        # rows 0-159 (the view ends at 134; the buffer at $78000 runs past the end of chip memory)
        data = m.read(buffer(), 160 * 160)
        out = {}
        for r in range(160):
            for g in range(20):
                ws = struct.unpack('>4H', data[r * 160 + g * 8:r * 160 + g * 8 + 8])
                for b in range(16):
                    out[(g * 16 + b, r)] = sum(((ws[p] >> (15 - b)) & 1) << p for p in range(4))
        return out

    def enter(m):
        if not m.read(0x1B27E, 1)[0]:
            return
        side[0] = m.read(0x1B27D, 1)[0]
        for i, (x, y) in enumerate(SPORES):
            m.write(SPORE_RECORDS + 4 * i, bytes([side[0], 8, x, y]))
        before.append(pixels())

    def leave(m):
        if len(before) > len(after):
            after.append(pixels())
    m.trap(0x1ADF6, enter)
    m.trap(0x1B080, leave)
    m.joy = 0
    frames = 0
    while len(after) < 2 and frames < 400:
        m.run_frames(1)
        frames += 1
    if len(after) < 2:
        sys.exit('the pod did not fly')

    sprite = m.read(FRAME, 128)
    expected = {}
    for x, y in SPORES:
        if not 57 <= x <= 191:
            continue
        x0, y0 = 2 * x - 96, 247 - 2 * y
        for r in range(16):
            ws = struct.unpack('>4H', sprite[r * 8:r * 8 + 8])
            for b in range(16):
                c = sum(((ws[p] >> (15 - b)) & 1) << p for p in range(4))
                px, py = x0 + b, y0 + r
                if c and 32 <= px <= 287 and 7 <= py <= 134:
                    expected[(px, py)] = c
    b, a = before[-1], after[-1]
    changed = {k: v for k, v in a.items() if b[k] != v}
    # A spore pixel over one of the same colour changes nothing: those are only checked to be that colour
    missing = [k for k, v in expected.items() if a[k] != v]
    extra = [k for k in changed if k not in expected]
    print('side %d, %d frames; %d pixels expected, %d changed, %d expected but not that colour, %d changed outside'
          % (side[0], frames, len(expected), len(changed), len(missing), len(extra)))
    for k in sorted(missing)[:10]:
        print('  missing', k, 'expected', expected[k], 'found', a[k])
    for k in sorted(extra)[:10]:
        print('  extra', k, b[k], '->', a[k])
    for x, y in SPORES:
        x0, y0 = 2 * x - 96, 247 - 2 * y
        got = [k for k in changed if x0 <= k[0] < x0 + 16 and y0 <= k[1] < y0 + 16]
        if got:
            xs, ys = [k[0] for k in got], [k[1] for k in got]
            print('  spore (%d, %d) top-left (%d, %d): drawn x %d-%d, y %d-%d' % (x, y, x0, y0, min(xs), max(xs), min(ys), max(ys)))
        else:
            print('  spore (%d, %d) top-left (%d, %d): nothing drawn' % (x, y, x0, y0))
    sys.exit(1 if missing or extra else 0)


if __name__ == '__main__':
    main()
