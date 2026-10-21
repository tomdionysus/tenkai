"""
Extract a Myst stack from the user's own copy of Myst: Masterpiece Edition, for the local Tenkai demo.

    python3 tools/extract_myst.py "<path to Myst Masterpiece Edition>" [STACK]

STACK defaults to MYST (Myst Island). Writes build/<stack>/img/<id>.jpg (or .png) for every card image, build/<stack>/snd/<id>.wav for every sound, and
build/<stack>/cards.json describing each card: its images, sounds, hotspots and scripts.

Formats follow ScummVM's Mohawk engine (engines/mohawk/myst_card.cpp, myst_areas.cpp, myst_scripts.cpp).
Card and hotspot data is little-endian.
"""
import json
import os
import struct
import subprocess
import sys

from mohawk import Mohawk, myst_bitmap

AREA_TYPES = {0: 'forward', 1: 'left', 2: 'right', 3: 'down', 4: 'up', 5: 'action', 6: 'video',
              7: 'actionSwitch', 8: 'imageSwitch', 10: 'slider', 11: 'drag', 12: 'videoInfo', 13: 'hover'}


class Reader:
    def __init__(self, data):
        self.data = data
        self.pos = 0

    def u16(self):
        v, = struct.unpack_from('<H', self.data, self.pos)
        self.pos += 2
        return v

    def s16(self):
        v, = struct.unpack_from('<h', self.data, self.pos)
        self.pos += 2
        return v

    def cstring(self):
        end = self.data.index(b'\0', self.pos)
        s = self.data[self.pos:end].decode('latin-1')
        self.pos = end + 1
        return s


def read_sound_block(r):
    sound = r.s16()
    block = {'sound': sound}
    if sound > 0 or sound == -2:
        block['volume'] = r.u16()
    elif sound == -4:
        block['var'] = r.u16()
        items = []
        for _ in range(r.u16()):
            action = r.s16()
            item = {'action': action}
            if action == -2 or action >= 0:
                item['volume'] = r.u16()
            items.append(item)
        block['list'] = items
    return block


def read_script(r, kind='normal'):
    script = []
    for _ in range(r.u16()):
        entry = {}
        if kind != 'normal':
            entry['resource'] = r.u16()
        entry['opcode'] = r.u16()
        entry['var'] = r.u16()
        entry['args'] = [r.u16() for _ in range(r.u16())]
        if kind == 'exit':
            entry['u1'] = r.u16()
        script.append(entry)
    return script


def read_area(r, parent=None):
    t = r.u16()
    area = {'type': AREA_TYPES.get(t, t)}
    if parent is None:
        area['flags'] = r.u16()
        left, top, right, bottom = r.s16(), r.s16(), r.s16(), r.s16()
        area['rect'] = [left, max(0, top), right, bottom]
        area['dest'] = r.u16()
    else:
        area['flags'], area['rect'], area['dest'] = parent['flags'], parent['rect'], parent['dest']

    if t in (5, 6):
        area['script'] = read_script(r)
    if t == 6:
        name = r.cstring()
        if len(name) % 2 == 0:
            r.pos += 1
        area['video'] = name
        area['left'], area['top'] = r.s16() % 10000, r.s16() % 10000
        area['playOnCardChange'] = r.u16() != 0
        area['direction'], area['blocking'], area['loop'], area['rate'] = r.s16(), r.u16(), r.u16(), r.u16()
    if t in (7, 8, 10, 11, 12):
        area['switchVar'] = r.u16()
        area['children'] = [read_area(r, area) for _ in range(r.u16())]
    if t in (8, 10, 11, 12):
        area['imageVar'] = r.u16()
        images = []
        for _ in range(r.u16()):
            image = {'image': r.u16()}
            left = r.s16()
            if left != -1:
                image['rect'] = [left, r.s16(), r.s16(), r.s16()]
            images.append(image)
        area['images'] = images
    if t in (10, 11, 12):
        area['drag'] = {'flagHV': r.u16(), 'minH': r.u16(), 'maxH': r.u16(), 'minV': r.u16(), 'maxV': r.u16(),
                        'stepsH': r.u16(), 'stepsV': r.u16(),
                        'downOp': r.u16(), 'dragOp': r.u16(), 'upOp': r.u16()}
        area['lists'] = [[r.u16() for _ in range(r.u16())] for _ in range(3)]
    if t == 10:
        area['dragSound'] = r.u16()
    if t == 12:
        area['video'] = {'frames': r.u16(), 'first': r.u16(), 'width': r.u16(), 'height': r.u16(), 'left': r.u16(), 'top': r.u16()}
    if t == 13:
        area['enterOp'], area['leaveOp'] = r.u16(), r.u16()
    return area


def read_card(m, cid):
    r = Reader(m.get('VIEW', cid))
    card = {'id': cid, 'flags': r.u16()}
    count = r.u16()
    if count:
        card['conditionalImages'] = []
        for _ in range(count):
            var = r.u16()
            card['conditionalImages'].append({'var': var, 'values': [r.u16() for _ in range(r.u16())]})
    else:
        card['image'] = r.u16()
    card['sound'] = read_sound_block(r)
    resources = []
    for _ in range(r.u16()):
        t = r.u16()
        if t == 3:
            var, n, sub = r.u16(), r.u16(), r.u16()
            resources.append({'type': 'switch', 'var': var, 'of': sub, 'ids': [r.s16() for _ in range(n)]})
        else:
            resources.append({'type': {1: 'image', 2: 'sound', 4: 'image', 5: 'sound'}.get(t, t), 'id': r.u16()})
    card['resources'] = resources
    rlst, hint, init, exit_ = r.u16(), r.u16(), r.u16(), r.u16()

    rr = Reader(m.get('RLST', rlst))
    card['areas'] = [read_area(rr) for _ in range(rr.u16())]
    # Cursor hints are stored under the card's own id (as ScummVM reads them)
    if hint and cid in m.types.get('HINT', {}):
        hr = Reader(m.get('HINT', cid))
        hints = []
        for _ in range(hr.u16()):
            area_id, cursor = hr.u16(), hr.s16()
            if cursor == -1:
                var = hr.u16()
                hints.append({'area': area_id, 'var': var, 'cursors': [hr.u16() for _ in range(hr.u16())]})
            else:
                hints.append({'area': area_id, 'cursor': cursor})
        card['hints'] = hints
    if init and init in m.types.get('INIT', {}):
        card['init'] = read_script(Reader(m.get('INIT', init)), 'init')
    if exit_ and exit_ in m.types.get('EXIT', {}):
        card['exit'] = read_script(Reader(m.get('EXIT', exit_)), 'exit')
    return card


def extract_images(m, out):
    os.makedirs(out, exist_ok=True)
    skipped = []
    for pid in m.ids('PICT'):
        d = m.get('PICT', pid)
        start = d.find(b'\xff\xd8\xff')
        end = d.rfind(b'\xff\xd9')
        if start < 0 or end < start:
            # Uncompressed QuickDraw picture: let macOS convert it
            pict = os.path.join(out, '%d.pict' % pid)
            with open(pict, 'wb') as f:
                f.write(d)
            ok = subprocess.run(['sips', '-s', 'format', 'png', pict, '--out', os.path.join(out, '%d.png' % pid)],
                                capture_output=True).returncode == 0
            os.remove(pict)
            if not ok:
                skipped.append(pid)
            continue
        with open(os.path.join(out, '%d.jpg' % pid), 'wb') as f:
            f.write(d[start:end + 2])
    # Images with no PICT are stored as LZ-compressed Windows bitmaps (WDIB); cursors are handled separately
    pict_ids = set(m.ids('PICT'))
    for wid in m.ids('WDIB'):
        if wid in pict_ids or wid < 1000:
            continue
        bmp = os.path.join(out, '%d.bmp' % wid)
        with open(bmp, 'wb') as f:
            f.write(myst_bitmap(m.get('WDIB', wid)))
        ok = subprocess.run(['sips', '-s', 'format', 'png', bmp, '--out', os.path.join(out, '%d.png' % wid)],
                            capture_output=True).returncode == 0
        os.remove(bmp)
        if not ok:
            skipped.append(wid)
    return skipped


def extract_sounds(m, out):
    # Masterpiece Edition stores its sounds as ordinary RIFF WAVE files
    os.makedirs(out, exist_ok=True)
    count = 0
    for sid in m.ids('MSND'):
        d = m.get('MSND', sid)
        if d[:4] == b'RIFF':
            with open(os.path.join(out, '%d.wav' % sid), 'wb') as f:
                f.write(d)
            count += 1
    return count


def main():
    root = sys.argv[1]
    stack = sys.argv[2] if len(sys.argv) > 2 else 'MYST'
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    build = os.path.join(here, 'build', stack.lower())
    m = Mohawk(os.path.join(root, stack + '.DAT'))

    skipped = extract_images(m, os.path.join(build, 'img'))
    sounds = extract_sounds(m, os.path.join(build, 'snd'))
    cards = {}
    failed = []
    for cid in m.ids('VIEW'):
        try:
            cards[cid] = read_card(m, cid)
        except Exception as e:  # report and continue, so one odd card does not stop the extraction
            failed.append((cid, str(e)))
    json.dump(cards, open(os.path.join(build, 'cards.json'), 'w'))
    # Which images are PNG rather than JPEG
    pngs = sorted(int(f[:-4]) for f in os.listdir(os.path.join(build, 'img')) if f.endswith('.png'))
    json.dump({'png': pngs}, open(os.path.join(build, 'images.json'), 'w'))
    print('%s: %d images (%d failed: %s), %d sounds, %d cards (%d failed: %s)' % (
        stack, len(m.ids('PICT')) - len(skipped), len(skipped), skipped, sounds, len(cards), len(failed), failed[:5]))


if __name__ == '__main__':
    main()
