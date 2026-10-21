"""Export Myst's cursors (CLRC hotspots + WDIB bitmaps) as transparent PNGs with build/cursors.json."""
import io
import json
import os
import struct
import sys

from PIL import Image

from mohawk import Mohawk, myst_bitmap

root = sys.argv[1]
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(here, 'build', 'cursors')
os.makedirs(out, exist_ok=True)
m = Mohawk(os.path.join(root, 'MYST.DAT'))
meta = {}
for cid in m.ids('CLRC'):
    hx, hy = struct.unpack('<HH', m.get('CLRC', cid)[:4])
    im = Image.open(io.BytesIO(myst_bitmap(m.get('WDIB', cid))))
    if im.mode == 'P':
        # Transparent colour is index 255, except the main cursor and the page cursors, which use their
        # first pixel
        used = {c for n, c in im.getcolors(256)}
        key = im.getpixel((0, 0)) if cid == 100 or 255 not in used else 255
        alpha = Image.eval(im, lambda v: 0 if v == key else 255)
        rgba = im.convert('RGBA')
        rgba.putalpha(alpha.convert('L'))
    else:
        rgba = im.convert('RGBA')
        px = rgba.load()
        for y in range(rgba.height):
            for x in range(rgba.width):
                if px[x, y][:3] == (255, 255, 255):
                    px[x, y] = (0, 0, 0, 0)
    rgba.save(os.path.join(out, '%d.png' % cid))
    meta[cid] = {'x': hx, 'y': hy, 'w': rgba.width, 'h': rgba.height}
json.dump(meta, open(os.path.join(here, 'build', 'cursors.json'), 'w'))
print('cursors', sorted(meta))
