# Dump a character's sprite frames from a saved state: the frame table (6 bytes a frame: width, height,
# graphics address) and each frame's graphics, rows of word-interleaved planes (planes 0-3 for each 16 pixels),
# colour 0 transparent. Writes a sheet PNG with the play palette.
#   python tools/sprites.py <state> <frame table hex> <name> [max frames]
import sys, os, struct
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
from pic import png

m = resume(sys.argv[1])
m.run_frames(1)
pal = m.line_palettes[100][:16]
table = int(sys.argv[2], 16)
limit = int(sys.argv[4]) if len(sys.argv) > 4 else 256
frames = []
for i in range(limit):
    w, h = m.read(table + i * 6, 2)
    ptr = m.long(table + i * 6 + 2)
    if not (0 < w <= 64 and 0 < h <= 80 and 0x7dc <= ptr < 0x80000) or w % 16:
        break
    frames.append((w, h, ptr))
print('%d frames' % len(frames), ' '.join('%dx%d@%x' % f for f in frames[:12]))
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
cell_w = max(f[0] for f in frames) + 4
cell_h = max(f[1] for f in frames) + 4
cols = 16
rows = (len(frames) + cols - 1) // cols
W, H = cols * cell_w, rows * cell_h
img = bytearray(b'\x30\x30\x40' * (W * H))
for n, (w, h, ptr) in enumerate(frames):
    words = w // 16
    data = m.read(ptr, words * 8 * h)
    ox, oy = (n % cols) * cell_w + 2, (n // cols) * cell_h + 2
    for y in range(h):
        for wx in range(words):
            base = (y * words + wx) * 8
            pw = [struct.unpack('>H', data[base + p * 2:base + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    o = ((oy + y) * W + ox + wx * 16 + b) * 3
                    img[o:o + 3] = rgb(pal[ci])
os.makedirs('build/data/sprites', exist_ok=True)
png('build/data/sprites/%s.png' % sys.argv[3], W, H, img)
