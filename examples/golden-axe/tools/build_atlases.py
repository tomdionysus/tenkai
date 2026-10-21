"""
Builds the sprite sheet from the cut frames: every frame the characters' animations use (tools/animations.json, frame
numbers of each character's folder in assets/frames/) and the screen pieces of assets/frames/ui/, packed into one
picture, data/sprites.png; data/atlases.json gives each frame's rectangle and where it is drawn from the character's
feet, each character's animations as lists of frame indexes, and the screen pieces' rectangles. The font and the
logo, their backgrounds taken out, are pictures of their own.

A frame in an animation is:
    N                   assets/frames/<folder>/NNN.png
    [N, 'mirror']       the same, mirrored (a frame drawn facing the other way on its sheet)
    [N, dx, dy]         moved dx right and dy down from where its feet put it
    [N, 'mirror', dx, dy]

Usage (needs Pillow and numpy):
    python3 -m venv .venv && .venv/bin/pip install pillow numpy
    .venv/bin/python tools/build_atlases.py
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


def place(name, spec):
    """A character's frames placed on their feet as in a grid of equal cells (the cell wide enough for every frame
    either side of a shared, centred anchor): each frame with its offset from the anchor, `(pixels, ox, oy)`, by
    animation; and the cell's size and anchor."""
    anims = {}
    for anim, refs in spec['anims'].items():
        frames = []
        for ref in refs:
            frame, dx, dy = frame_of(spec['frames'], ref)
            ax, ay = anchor(frame, anim in TORSO_ANCHORED)
            frames.append((frame, (ax - dx, ay - dy)))
        anims[anim] = frames
    left = max(ax for fs in anims.values() for f, (ax, ay) in fs)
    right = max(f.shape[1] - ax for fs in anims.values() for f, (ax, ay) in fs)
    up = max(ay for fs in anims.values() for f, (ax, ay) in fs)
    half = int(np.ceil(max(left, right))) + 1
    cell = (half * 2, int(up) + 2, half, int(up))
    placed = {anim: [(f, int(round(half - ax)) - half, int(up - ay) - int(up)) for f, (ax, ay) in fs] for anim, fs in anims.items()}
    return placed, cell


def pack(pieces, width=1024):
    """Shelves, tallest first: each piece's top left, by its index."""
    order = sorted(range(len(pieces)), key=lambda i: -pieces[i].shape[0])
    at, x, y, shelf = {}, 0, 0, 0
    for i in order:
        h, w = pieces[i].shape[:2]
        if x + w > width:
            x, y, shelf = 0, y + shelf + 1, 0
        at[i] = (x, y)
        x += w + 1
        shelf = max(shelf, h)
    return at, y + shelf


def build(spec):
    pieces, frames, keys, out = [], [], {}, {'characters': {}, 'ui': {}}
    for name, cspec in spec.items():
        if name == 'ui':
            continue
        placed, (cw, ch, cx, cy) = place(name, cspec)
        anims = {}
        for anim, fs in placed.items():
            idx = []
            for frame, ox, oy in fs:
                key = (frame.tobytes(), frame.shape, ox, oy)
                if key not in keys:
                    keys[key] = len(frames)
                    pieces.append(frame)
                    frames.append([len(pieces) - 1, ox, oy])
                idx.append(keys[key])
            anims[anim] = idx
        out['characters'][name] = {'facesLeft': cspec['facesLeft'], 'anims': anims}
        if name == 'items':
            # The HUD's magic pot: the first pot frame in its cell, cropped as the arcade's panel shows it
            frame, ox, oy = placed['pot'][0]
            cellpic = np.zeros((ch, cw, 4), np.uint8)
            cellpic[cy + oy:cy + oy + frame.shape[0], cx + ox:cx + ox + frame.shape[1]] = frame
            pieces.append(cellpic[4:ch, cx - 7:cx + 7].copy())
            out['ui']['pot'] = len(pieces) - 1
    for n in spec['ui']:
        pieces.append(np.array(Image.open(os.path.join(FRAMES, 'ui', n + '.png')).convert('RGBA')))
        out['ui'][n] = len(pieces) - 1
    at, height = pack(pieces)
    width = max(at[i][0] + p.shape[1] for i, p in enumerate(pieces))
    sheet = Image.new('RGBA', (width, height))
    for i, p in enumerate(pieces):
        sheet.paste(Image.fromarray(p), at[i])
    sheet.save(os.path.join(DATA, 'sprites.png'))
    rect = lambda i: [at[i][0], at[i][1], pieces[i].shape[1], pieces[i].shape[0]]
    out['frames'] = [rect(p) + [ox, oy] for p, ox, oy in frames]
    out['ui'] = {n: rect(i) for n, i in out['ui'].items()}
    return out, len(pieces), (width, height)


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
    spec = json.load(open(ANIMATIONS))
    meta, n, size = build(spec)
    build_font()
    build_logo()
    # A version for the page's picture URLs, so a rebuilt sheet is never shown through a cached one
    meta['version'] = int(time.time())
    json.dump(meta, open(os.path.join(DATA, 'atlases.json'), 'w'), indent=1)
    print('data/sprites.png: %d pieces, %dx%d; %d characters' % (n, size[0], size[1], len(meta['characters'])))


if __name__ == '__main__':
    main()
