"""
Build sprite atlases for the Golden Axe demo from the ripped sheets in ../assets.

The source sheets place frames irregularly, some on a magenta background with text labels.
Tenkai Entities address tiles on a regular grid, so this cuts out each animation frame, aligns
every frame of a character on its feet (the anchor), and packs them into one grid per character:
one row per animation, one column per frame.

Usage (needs Pillow, numpy and scipy):
    python3 -m venv .venv && .venv/bin/pip install pillow numpy scipy
    .venv/bin/python tools/build_atlases.py

Writes data/<character>.png and data/atlases.json.

Characters face right on their sheet unless 'faces': 'left' is set.

Frame references:
    N               frame N of the sheet's automatic segmentation (rows split on empty rows,
                    frames split on empty columns, label text removed)
    (x, y, w, h)    a rectangle on the sheet; only sprite pixels inside it are kept
    (N, 'left') / (N, 'right')
                    one half of a segmented frame that holds two touching sprites
    (N, 'mirror')   frame N drawn facing the other way on the sheet, mirrored to face as the rest
"""
import json
import os
import sys
import time

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets')
BUILD = os.path.join(ROOT, 'data')

# The sheets' walk rows end with the frame they began with (the loop closed on the sheet); played round that
# shows the wide stance twice in a row, a limp, so the closing frames are left out below. Ax's run has one frame
# twice on the sheet, likewise left out.

# Ax Battler's sheet has no labels and many touching frames, so it uses rectangles throughout
AX = {
    'idle': [(4, 0, 29, 70)],
    'walk': [(4, 0, 29, 70), (38, 0, 29, 70), (72, 0, 33, 70), (110, 0, 29, 70), (144, 0, 28, 70)],
    'walkUp': [(4, 70, 29, 66), (38, 70, 29, 66), (72, 70, 33, 66), (110, 70, 29, 66), (144, 70, 28, 66)],
    'run': [(4, 812, 35, 56), (46, 812, 48, 56), (100, 810, 41, 58), (146, 812, 36, 56), (188, 812, 46, 56), (288, 810, 40, 58)],
    'attack1': [(4, 1112, 38, 76), (4, 499, 60, 67)],
    'attack2': [(104, 233, 62, 75), (4, 581, 67, 87)],
    'attack3': [(104, 402, 29, 73), (138, 402, 69, 73)],
    'runAttack': [(284, 424, 44, 51)],
    'backAttack': [(78, 580, 44, 88)],
    'jump': [(4, 951, 41, 75), (50, 948, 46, 78)],
    'jumpAttack': [(134, 976, 48, 50)],
    'hurt': [(4, 1194, 43, 63), (54, 1202, 37, 55)],
    'knockdown': [(4, 1261, 35, 73), (46, 1281, 33, 53), (84, 1283, 68, 51), (158, 1263, 69, 71), (232, 1285, 72, 49)],
    'lie': [(4, 1350, 99, 24)],
    'rise': [(172, 1338, 45, 36), (96, 1215, 45, 42)],
    'magic': [(66, 886, 42, 57), (112, 889, 42, 54), (158, 873, 47, 70), (212, 872, 58, 71), (274, 882, 40, 61)],
    'victory': [(230, 1545, 52, 72), (282, 1530, 52, 87)],
}

# Gilius Thunderhead's and Tyris Flare's sheets are label-free with regular rows; the rows that touch (walk over
# walkUp, the victory poses) are rectangles, the rest the segmentation's frame numbers
GILIUS = {
    # The standing figure at the sheet's top right is a larger drawing (the select screen's); the idle is the
    # walk's first frame, the stance, as Ax's is
    'idle': [(3, 11, 49, 51)],
    'walk': [(3, 11, 49, 51), (57, 7, 52, 55), (115, 9, 54, 53), (173, 3, 54, 59), (231, 6, 52, 56)],
    'walkUp': [(3, 66, 27, 58), (37, 70, 26, 54), (67, 67, 28, 57), (101, 71, 25, 53), (131, 69, 26, 55)],
    # The run: hunched forward, the axe held low, six strides (the rows with weapon trails are swings)
    'run': [29, 30, 31, 32, 33, 34],
    'attack1': [7, 10],
    'attack2': [8, 11],
    'attack3': [9, 12],
    # The run attack is a forward roll, axe out, over and round, up on one knee with the axe swung (the last two
    # frames face the other way on the sheet)
    'runAttack': [48, 49, 50, 51, (52, 'mirror'), (53, 'mirror')],
    'backAttack': [14],
    'jump': [43, 44],
    'jumpAttack': [46],
    'hurt': [54, 55],
    'knockdown': [52, 59, 60, 61, 63],
    'lie': [62],
    'rise': [64, 57],
    'magic': [36, 37, 38, 39, 40],
    'victory': [(235, 1093, 46, 54), (285, 1082, 54, 65)],
}

TYRIS = {
    # The idle is the walk's first frame, the stance, as Ax's is
    'idle': [(5, 8, 26, 59)],
    'walk': [(5, 8, 26, 59), (35, 8, 26, 59), (65, 6, 28, 61), (99, 6, 26, 61), (129, 7, 23, 60)],
    'walkUp': [(5, 75, 26, 56), (35, 75, 26, 56), (65, 73, 29, 58), (99, 72, 29, 59), (133, 71, 27, 60)],
    'run': [33, 34, 35, 36, 37, 38],
    'attack1': [7, 9],
    'attack2': [8, 10],
    'attack3': [14, 25],
    'runAttack': [16],
    'backAttack': [23],
    'jump': [47, 48],
    'jumpAttack': [31],
    'hurt': [62, 63],
    'knockdown': [66, 68, 69, 70, 74],
    'lie': [71],
    'rise': [73, 64],
    'magic': [40, 41, 43, 44, 45],
    'victory': [(198, 1183, 42, 61), (244, 1172, 41, 72)],
}

CHARACTERS = {
    'ax': {'sheet': 'ax-battler.png', 'faces': 'left', 'anims': AX},
    'gilius': {'sheet': 'gilius-thunderhead.png', 'faces': 'left', 'anims': GILIUS},
    'tyris': {'sheet': 'tyris-flare.png', 'faces': 'left', 'anims': TYRIS},
    'heninger': {'sheet': 'heninger.png', 'anims': {
        'idle': [0, 1], 'walk': [2, 3, 4, 5, 6], 'walkUp': [8, 9, 10, 11, 12],
        'run': [14, 15, 16, 17, 18, 19], 'runAttack': [20],
        'jumpAttack': [24, 25], 'land': [26],
        'attack1': [47, 48], 'attack2': [53, 54], 'attack3': [56, 57],
        'hurt': [28, 29], 'knockdown': [32, 33, 34, 35, 36, 37], 'lie': [39],
        'dead': [(38, 'right')], 'rise': [40, 41],
    }},
    'longmoan': {'sheet': 'longmoan.png', 'anims': {
        'idle': [0, 1], 'walk': [2, 3, 4, 5, 6], 'walkUp': [8, 9, 10, 11, 12, 13],
        'run': [14, 15, 16, 17, 18, 19], 'runAttack': [20],
        'jumpAttack': [24, 25], 'land': [27],
        'attack1': [47, 49], 'attack2': [57, 58], 'attack3': [73, 74],
        'hurt': [29, 30], 'knockdown': [33, 34, 35, 36, 39, 40], 'lie': [41],
        'dead': [43], 'rise': [42],
    }},
    'badbrother': {'sheet': 'bad-brother.png', 'anims': {
        'idle': [0, 1], 'walk': [2, 3, 4, 5], 'walkUp': [6, 7, 8, 9],
        'run': [10, 11, 12, 13, 14, 15], 'runAttack': [16],
        'attack1': [36, 37, 39], 'attack2': [40, 41, 42], 'attack3': [52, 53, 54],
        'hurt': [18, 19], 'knockdown': [21, (22, 'left'), 23, 27, 28], 'lie': [29],
        'dead': [30], 'rise': [31, 32],
    }},
    'strobaya': {'sheet': 'strobaya.png', 'anims': {
        'idle': [0, 1], 'walk': [2, 3, 4, 5, 6], 'walkUp': [8, 9, 10, 11, 12],
        'run': [14, 15, 16, 17, 18, 19], 'runAttack': [20],
        'jumpAttack': [23, 24], 'land': [25],
        'attack1': [42, 43], 'attack2': [44, 46], 'attack3': [51, 52],
        'hurt': [26, 28], 'knockdown': [30, 31, 32, 33, 35, 36], 'lie': [37],
        'dead': [38], 'rise': [39, 40],
    }},
    'skeleton': {'sheet': 'skeleton.png', 'anims': {
        'idle': [0], 'walk': [0, 1, 2, 3, 4], 'walkUp': [6, 7, 8, 9, 10, 11],
        'run': [12, 13, 14, 15, 16, 17], 'runAttack': [18],
        'jumpAttack': [20, 22], 'land': [24],
        'attack1': [41, 42], 'attack2': [46, 47], 'attack3': [52, 53],
        'hurt': [27, 28], 'knockdown': [31, 32, 33, 34, 35, 36], 'lie': [37],
        'dead': [38], 'rise': [39, 40],
    }},
    'alex': {'sheet': 'npcs.png', 'faces': 'left', 'anims': {
        'walk': [0, 1, 2, 3, 4, 5, 6], 'collapse': [7, 8, 9], 'lie': [10],
    }},
    'thief': {'sheet': 'npcs.png', 'faces': 'left', 'anims': {
        'run': [41, 42, 43, 44, 45], 'flee': [56, 57, 58, 59, 60], 'sleep': [61, 62],
        'hit': [63, 65], 'fall': [68, 70],
    }},
    'villagers': {'sheet': 'npcs.png', 'faces': 'left', 'anims': {
        'woman': [11, 12, 13, 14, 15], 'man': [16, 17, 18, 19, 20],
    }},
    'items': {'sheet': 'magic-bottle.png', 'anims': {
        'pot': [(64, 24, 16, 26), (88, 24, 20, 26), (116, 24, 30, 26)],
    }},
    'meat': {'sheet': 'npcs.png', 'anims': {'meat': [66]}},
}


def background_mask(a):
    """Everything that is not the sheet's background colour (taken from the top-left pixel)."""
    bg = a[0, 0]
    if bg[3] == 0:
        return a[:, :, 3] > 0
    return np.any(np.abs(a[:, :, :3].astype(int) - bg[:3].astype(int)) > 12, axis=2)


def foreground_mask(a):
    mask = background_mask(a)
    # Drop label text: small blobs that are not inside or touching a large sprite blob
    lab, n = ndimage.label(mask, structure=np.ones((3, 3)))
    if n:
        objs = ndimage.find_objects(lab)
        sizes = ndimage.sum(np.ones_like(lab), lab, index=range(1, n + 1))
        big = [o for o, s in zip(objs, sizes) if s >= 200]
        keep = np.zeros(n + 1, bool)
        for i, (o, s) in enumerate(zip(objs, sizes)):
            if s >= 200:
                keep[i + 1] = True
                continue
            cy, cx = (o[0].start + o[0].stop) / 2, (o[1].start + o[1].stop) / 2
            keep[i + 1] = any(b[0].start - 6 <= cy <= b[0].stop + 6 and b[1].start - 6 <= cx <= b[1].stop + 6 for b in big)
        mask &= keep[lab]
    return mask


def runs(v, mingap):
    out, start, gap, end = [], None, 0, 0
    for i, x in enumerate(list(v) + [False] * (mingap + 2)):
        if x:
            if start is None:
                start = i
            gap = 0
            end = i
        elif start is not None:
            gap += 1
            if gap > mingap:
                out.append((start, end + 1))
                start = None
    return out


def segment(mask):
    frames = []
    for (y0, y1) in runs(mask.any(axis=1), 1):
        for (x0, x1) in runs(mask[y0:y1].any(axis=0), 0):
            sub = mask[y0:y1, x0:x1]
            if sub.sum() < 40:
                continue
            ys = np.nonzero(sub.any(axis=1))[0]
            frames.append((x0, y0 + ys[0], x1 - x0, ys[-1] - ys[0] + 1))
    return frames


def split_half(mask, rect, side):
    x, y, w, h = rect
    cols = mask[y:y + h, x:x + w].any(axis=0)
    gaps = [(b - a, a, b) for a, b in runs(~cols, 0)] if (~cols).any() else []
    cut = max(gaps)[1] if gaps else w // 2
    return (x, y, cut, h) if side == 'left' else (x + cut, y, w - cut, h)


def cut(a, mask, rect):
    """Return the RGBA pixels of the sprite inside rect, cropped to its opaque bounds."""
    x, y, w, h = rect
    sub = a[y:y + h, x:x + w].copy()
    m = mask[y:y + h, x:x + w].copy()
    # Keep the largest blob and anything within a few pixels of it (detached weapon trails), dropping
    # stray label letters that fall inside the rectangle
    lab, n = ndimage.label(m, structure=np.ones((3, 3)))
    if n > 1:
        sizes = ndimage.sum(np.ones_like(lab), lab, index=range(1, n + 1))
        main = ndimage.binary_dilation(lab == (np.argmax(sizes) + 1), iterations=4)
        near = np.unique(lab[main & m])
        keep = np.isin(lab, near[near > 0]) | np.isin(lab, np.nonzero(sizes >= 60)[0] + 1)
        m &= keep
    sub[~m] = 0
    ys, xs = np.nonzero(m)
    return sub[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


# Standing and walking frames are anchored under the shoulders, not between the feet: the feet spread and close
# as the legs swing (and the arms swing lower down), and an anchor between them would throw the body from side to
# side every frame. The shoulders (the rows a tenth to a quarter of the way down) move least, and sit below a
# raised weapon's tip. Attacks and falls keep the feet anchor, so a swing's lunge is in the picture and the feet
# stay planted.
TORSO_ANCHORED = {'idle', 'walk', 'walkUp', 'run'}


def anchor(frame, torso=False):
    """Feet position: the bottom row, centred on the opaque pixels of the lowest few rows, or with `torso` on the
    opaque pixels of the shoulder rows."""
    alpha = frame[:, :, 3] > 0
    h = frame.shape[0]
    band = alpha[int(h * 0.1):max(int(h * 0.1) + 1, int(h * 0.25))] if torso else alpha[max(0, h - 6):]
    xs = np.nonzero(band.any(axis=0))[0]
    return (xs.min() + xs.max()) / 2, h


def build(name, spec):
    sheet = np.array(Image.open(os.path.join(ASSETS, spec['sheet'])).convert('RGBA'))
    mask = foreground_mask(sheet)
    raw = background_mask(sheet)
    segs = segment(mask)

    anims = {}
    for anim, refs in spec['anims'].items():
        frames = []
        for ref in refs:
            mirror = False
            if isinstance(ref, int):
                rect = segs[ref]
            elif len(ref) == 2 and ref[1] == 'mirror':
                rect = segs[ref[0]]
                mirror = True
            elif len(ref) == 2:
                rect = split_half(mask, segs[ref[0]], ref[1])
            else:
                rect = ref
            # Hand-placed rectangles skip the label filter, which would drop small sprites
            hand_placed = not isinstance(ref, int) and len(ref) == 4
            frame = cut(sheet, raw if hand_placed else mask, rect)
            if mirror:
                frame = frame[:, ::-1]
            frames.append((frame, anchor(frame, anim in TORSO_ANCHORED)))
        anims[anim] = frames

    # Cell size: room for every frame either side of a shared, centred anchor
    left = max(ax for fs in anims.values() for f, (ax, ay) in fs)
    right = max(f.shape[1] - ax for fs in anims.values() for f, (ax, ay) in fs)
    up = max(ay for fs in anims.values() for f, (ax, ay) in fs)
    half = int(np.ceil(max(left, right))) + 1
    cell_w, cell_h = half * 2, int(up) + 2
    anchor_x, anchor_y = half, int(up)

    cols = max(len(fs) for fs in anims.values())
    atlas = Image.new('RGBA', (cell_w * cols, cell_h * len(anims)))
    # Which way the sheet's characters face, so the game can mirror them the right way round
    meta = {'cellWidth': cell_w, 'cellHeight': cell_h, 'anchorX': anchor_x, 'anchorY': anchor_y,
            'facesLeft': spec.get('faces') == 'left', 'anims': {}}
    for row, (anim, frames) in enumerate(anims.items()):
        for col, (frame, (ax, ay)) in enumerate(frames):
            px = col * cell_w + int(round(anchor_x - ax))
            py = row * cell_h + int(anchor_y - ay)
            atlas.alpha_composite(Image.fromarray(frame), (px, py))
        meta['anims'][anim] = {'row': row, 'frames': len(frames)}
    atlas.save(os.path.join(BUILD, name + '.png'))
    return meta


# Screen graphics, cut out with the sheet background made transparent: (sheet, (x, y, w, h), keep background)
UI = {
    'throne': ('select-screen.png', (19, 1, 320, 224), True),
    'selectTitle': ('select-screen.png', (410, 22, 200, 33), False),
    'skeleton': ('select-screen.png', (355, 51, 310, 171), False),
    'gilius': ('select-screen.png', (430, 261, 52, 78), False),
    'ax': ('select-screen.png', (507, 256, 45, 83), False),
    'tyris': ('select-screen.png', (581, 257, 53, 82), False),
    'map': ('map.png', (0, 0, 142, 226), False),
    'mapRoute': ('map.png', (142, 0, 141, 226), False),
}


def build_ui():
    pieces = []
    for name, (sheet, (x, y, w, h), opaque) in UI.items():
        a = np.array(Image.open(os.path.join(ASSETS, sheet)).convert('RGBA'))
        sub = a[y:y + h, x:x + w].copy()
        if not opaque:
            sub[~background_mask(a)[y:y + h, x:x + w]] = 0
        pieces.append((name, Image.fromarray(sub)))
    width = max(im.width for n, im in pieces)
    height = sum(im.height for n, im in pieces)
    sheet = Image.new('RGBA', (width, height))
    rects, y = {}, 0
    for name, im in pieces:
        sheet.alpha_composite(im, (0, y))
        rects[name] = [0, y, im.width, im.height]
        y += im.height
    sheet.save(os.path.join(BUILD, 'ui.png'))
    return rects


# The arcade fonts, with the sheet's cell backgrounds and grid lines made transparent
FONT_BACKGROUND = [(169, 173, 153), (115, 140, 156), (21, 23, 54), (16, 17, 48)]

# The eight cloud colours of the title screen sky, removed to cut out the logo
TITLE_SKY = [(8, 66, 99), (16, 74, 107), (25, 82, 115), (33, 91, 123), (41, 99, 132), (49, 107, 140), (58, 115, 148), (66, 123, 156)]
LOGO_RECT = (30, 10, 276, 182)


def without_colours(im, colours):
    a = np.array(im.convert('RGBA'))
    for c in colours:
        a[np.all(a[:, :, :3] == c, axis=2)] = 0
    return Image.fromarray(a)


def build_font():
    without_colours(Image.open(os.path.join(ASSETS, 'font.png')), FONT_BACKGROUND).save(os.path.join(BUILD, 'font.png'))


def build_logo():
    x, y, w, h = LOGO_RECT
    title = Image.open(os.path.join(ASSETS, 'title.png')).crop((x, y, x + w, y + h))
    without_colours(title, TITLE_SKY).save(os.path.join(BUILD, 'logo.png'))


def main():
    os.makedirs(BUILD, exist_ok=True)
    only = sys.argv[1:]
    out_path = os.path.join(BUILD, 'atlases.json')
    meta = json.load(open(out_path)) if only and os.path.exists(out_path) else {}
    for name, spec in CHARACTERS.items():
        if only and name not in only:
            continue
        meta[name] = build(name, spec)
        m = meta[name]
        print('%-10s cell %dx%d, %d animations' % (name, m['cellWidth'], m['cellHeight'], len(m['anims'])))
    if not only or 'font' in only:
        build_font()
        build_logo()
        print('font, logo')
    if not only or 'ui' in only:
        meta['ui'] = build_ui()
        print('ui         %d pieces' % len(meta['ui']))
    # A version for the page's picture URLs, so a rebuilt sheet is never shown through a cached one
    meta['version'] = int(time.time())
    json.dump(meta, open(out_path, 'w'), indent=1)


if __name__ == '__main__':
    main()
