# Pictures of the map screen (mode 1) and the information screen (mode 2) from the emulator, each with the
# game's state as the drawing read it, for checking the remake's drawing (remake/src/screens.js) pixel for pixel:
#
#   ../amiga-tools/.venv/bin/python -I tools/screens_verify.py      # writes build/screens/verify/*.json
#
# Each picture: the state at the start of the overlay (F_A4B0; the speech block $12424, the generator's seed
# $D71A and the bars $1027C before this tick's F_12608, F_D704 and F_FF8A), the pointer as F_B758 read it, the
# screen's lines 0-134 as palette numbers (base64, 320 a line). remake/screens.html?verify runs the check
# (tools/screens_probe.mjs drives it headless).
import sys, os, json, base64
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from screens import Recorder, resume, drive, indices, STATE, OUT

DIR = os.path.join(OUT, 'verify')
os.makedirs(DIR, exist_ok=True)


class Rec(Recorder):
    def __init__(self, m):
        super().__init__(m)
        self.pointer = None
        m.trap(0x649c, self.plan)

    def plan(self, mm):
        self.pointer = (mm.word(0x1582), mm.word(0x1584))
        return False

    def overlay(self, mm):
        super().overlay(mm)
        self.cur.update({
            'speech': list(mm.read(0x12424, 0x24)), 'seed': mm.word(0xd71a), 'before': list(mm.read(0x1027c, 3)),
            'stats': list(mm.read(0x1011c, 88)), 'icons': [mm.word(0xc130), mm.word(0xc134), mm.word(0xc138)],
            'groups': [mm.read(0xbea3, 1)[0], mm.read(0xbeaf, 1)[0]], 'count': mm.word(0xbd2c),
            'pointer': self.pointer, 'placed1': mm.read(0x1c65, 1)[0]})
        return False


def record(name, steps, pictures, setup=None):
    m = resume(STATE)
    if setup:
        setup(m)
    rec = Rec(m)
    drive.key(m, 'F1', 30)
    for step in steps:
        step(m)
    out, seen = [], set()
    for i in range(pictures * 6):
        if len(out) >= pictures:
            break
        m.run_frames(1)
        rec.settle(m)
        s = rec.shown
        if s is None or s['tick'] in seen:
            continue
        seen.add(s['tick'])
        idx = indices(m)
        pic = {k: v for k, v in s.items() if k != 'texts'}
        for k in ('entities', 'classes', 'counts', 'bars'):
            pic[k] = list(pic[k])
        pic['speechTexts'] = [{'kind': t['kind'], 'count': t['count'], 'offset': t['offset'], 'glyphs': list(t['glyphs'][:t['glyphs'].index(0xff) + 1] if 0xff in t['glyphs'] else t['glyphs'])}
                              for t in s['texts'] if t['offset'] in (0x4b19, 0x16a1)]
        pic['screen'] = base64.b64encode(bytes(v for row in idx[:135] for v in row)).decode()
        out.append(pic)
    json.dump(out, open(os.path.join(DIR, name + '.json'), 'w'))
    print('%-14s %d pictures, ticks %s-%s' % (name, len(out), out[0]['tick'] if out else '-', out[-1]['tick'] if out else '-'))


def aliens(m):
    """Alien counts and three aliens eating through the hull, written before each pass's recolouring."""
    counts = bytes([4, 0, 0, 0, 18, 0, 40, 0] + [0] * 26)
    def put(mm):
        mm.write(0x5d05a, counts)
        for k, (x, y) in enumerate(((1000, 600), (2047, 400), (3100, 1500))):
            a = 0x8e16 + 16 * (15 + k)
            mm.write(a + 1, b'\x01')
            mm.write(a + 10, bytes([x >> 8, x & 255, y >> 8, y & 255]))
        return False
    m.trap(0xd5fe, put)


if __name__ == '__main__':
    click = lambda x, y, f=20: (lambda mm: drive.click(mm, x, y, f))
    def hover(x, y):
        return lambda mm: drive.point(mm, x, y, 4)
    record('map-droid1', [], 40)
    record('map-orders', [click(256, 16, 10), hover(160, 38)], 12)
    record('map-orders6', [click(256, 16, 10), hover(81, 53)], 6)
    record('map-vacant', [lambda mm: drive.key(mm, 'F5', 20)], 6)
    record('map-aliens', [], 10, aliens)
    record('info-droid1', [click(232, 16)], 40)
    record('info-officer', [lambda mm: drive.key(mm, 'F5', 20), click(232, 16)], 6)
    record('info-vacant', [click(232, 16), lambda mm: drive.key(mm, 'F5', 20)], 4)
