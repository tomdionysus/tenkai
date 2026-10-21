"""
Builds the sprite atlases from the cut frames: each character's animations, listed in tools/animations.json as
frame numbers of its folder in assets/frames/, aligned on the feet (the anchor) and packed one row an animation,
one column a frame, into data/<character>.png; the screen pieces of assets/frames/ui/ stacked into data/ui.png;
the font and the logo with their backgrounds taken out; every place in data/atlases.json.

A frame in an animation is:
    N                   assets/frames/<folder>/NNN.png
    [N, 'mirror']       the same, mirrored (a frame drawn facing the other way on its sheet)
    [N, dx, dy]         moved dx right and dy down from where its feet put it
    [N, 'mirror', dx, dy]

Usage (needs Pillow and numpy):
    python3 -m venv .venv && .venv/bin/pip install pillow numpy
    .venv/bin/python tools/build_atlases.py [character ...]
"""
import json
import os
import sys
import time

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets')
FRAMES = os.path.join(ASSETS, 'frames')
DATA = os.path.join(ROOT, 'data')
ANIMATIONS = os.path.join(ROOT, 'tools', 'animations.json')

# Standing and moving frames are aligned on the shoulders, so a raised weapon does not shift the body; attacks and
# falls on the feet, so a swing's lunge is in the picture and the feet stay planted
TORSO_ANCHORED = {'idle', 'walk', 'walkUp', 'run'}


def anchor(frame, torso=False):
    """Feet position: the bottom row, centred on the opaque pixels of the lowest few rows, or with `torso` on the
    opaque pixels of the shoulder rows."""
    alpha = frame[:, :, 3] > 0
    h = frame.shape[0]
    band = alpha[int(h * 0.1):max(int(h * 0.1) + 1, int(h * 0.25))] if torso else alpha[max(0, h - 6):]
    xs = np.nonzero(band.any(axis=0))[0]
    return (xs.min() + xs.max()) / 2, h


def frame_of(folder, ref):
    """A frame reference as its pixels and its offset: N, [N, 'mirror'], [N, dx, dy] or [N, 'mirror', dx, dy]."""
    if isinstance(ref, int):
        ref = [ref]
    n, rest = ref[0], list(ref[1:])
    mirror = bool(rest) and rest[0] == 'mirror'
    if mirror:
        rest = rest[1:]
    dx, dy = (rest + [0, 0])[:2]
    a = np.array(Image.open(os.path.join(FRAMES, folder, '%03d.png' % n)).convert('RGBA'))
    if mirror:
        a = a[:, ::-1].copy()
    return a, dx, dy


def build(name, spec):
    anims = {}
    for anim, refs in spec['anims'].items():
        frames = []
        for ref in refs:
            frame, dx, dy = frame_of(spec['frames'], ref)
            ax, ay = anchor(frame, anim in TORSO_ANCHORED)
            frames.append((frame, (ax - dx, ay - dy)))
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
            'facesLeft': spec['facesLeft'], 'anims': {}}
    for row, (anim, frames) in enumerate(anims.items()):
        for col, (frame, (ax, ay)) in enumerate(frames):
            px = col * cell_w + int(round(anchor_x - ax))
            py = row * cell_h + int(anchor_y - ay)
            atlas.alpha_composite(Image.fromarray(frame), (px, py))
        meta['anims'][anim] = {'row': row, 'frames': len(frames)}
    atlas.save(os.path.join(DATA, name + '.png'))
    return meta


def build_ui(names):
    pieces = [(n, Image.open(os.path.join(FRAMES, 'ui', n + '.png')).convert('RGBA')) for n in names]
    sheet = Image.new('RGBA', (max(im.width for n, im in pieces), sum(im.height for n, im in pieces)))
    rects, y = {}, 0
    for name, im in pieces:
        sheet.alpha_composite(im, (0, y))
        rects[name] = [0, y, im.width, im.height]
        y += im.height
    sheet.save(os.path.join(DATA, 'ui.png'))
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
    without_colours(Image.open(os.path.join(ASSETS, 'font.png')), FONT_BACKGROUND).save(os.path.join(DATA, 'font.png'))


def build_logo():
    x, y, w, h = LOGO_RECT
    title = Image.open(os.path.join(ASSETS, 'title.png')).crop((x, y, x + w, y + h))
    without_colours(title, TITLE_SKY).save(os.path.join(DATA, 'logo.png'))


def main():
    os.makedirs(DATA, exist_ok=True)
    only = sys.argv[1:]
    spec = json.load(open(ANIMATIONS))
    out_path = os.path.join(DATA, 'atlases.json')
    meta = json.load(open(out_path)) if only and os.path.exists(out_path) else {}
    for name, cspec in spec.items():
        if name == 'ui' or (only and name not in only):
            continue
        meta[name] = build(name, cspec)
        m = meta[name]
        print('%-10s cell %dx%d, %d animations' % (name, m['cellWidth'], m['cellHeight'], len(m['anims'])))
    if not only or 'font' in only:
        build_font()
        build_logo()
        print('font, logo')
    if not only or 'ui' in only:
        meta['ui'] = build_ui(spec['ui'])
        print('ui         %d pieces' % len(meta['ui']))
    # A version for the page's picture URLs, so a rebuilt sheet is never shown through a cached one
    meta['version'] = int(time.time())
    json.dump(meta, open(out_path, 'w'), indent=1)


if __name__ == '__main__':
    main()
