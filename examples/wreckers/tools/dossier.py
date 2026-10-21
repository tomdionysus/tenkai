# The officer dossier (mode 9, F_1EDAE) from the emulator, for the remake: the static data and, per officer, the
# screen as it types out, for checking the remake's drawing pixel for pixel.
#
#   ../amiga-tools/.venv/bin/python -I tools/dossier.py
#
# From the commander screen (build/states/commander.state) the '?' under officer k is clicked (F_1ED0E: $1F738 =
# k, mode 9, F_1ED5A patches his texts, the typing counter $12DCC = $78). Written:
#   remake/data/dossier.json   the text layout $26E76 per officer (text, colour, x, y; items 5 and 6 are his own
#                              texts $6D + k and $70 + k), the frame lines $1EB96 (F_1EAA0) with the officer
#                              colours $1EA9C, the portrait's place (buffer offset $461), the typing rule
#   build/dossier/verify-<k>.json   one picture a pass (each new counter), until the typing has ended: the frame,
#                              the counter, the bars' shown lengths $1027C and the screen's 200 lines as palette
#                              numbers (from the planes at $70000, base64); and palettes A and B
import sys, os, json, base64, struct
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', 'build', 'ui'))
from wreckers import resume
import drive
from screens import indices, palettes

ROOT = os.path.join(HERE, '..')
OUT = os.path.join(ROOT, 'build', 'dossier')
os.makedirs(OUT, exist_ok=True)
FIRST, H = 25, 200
QUERY = [76, 180, 284]  # the '?' buttons' middles (x 68-84, 172-188, 276-292; y 176-192)


def layout(m, a):
    """A text list as F_12D76 reads it: count - 1, then (text, colour, buffer offset) words."""
    n = m.word(a) + 1
    out = []
    for i in range(n):
        t, c, o = (m.word(a + 2 + 6 * i + 2 * j) for j in range(3))
        line, byte = divmod(o, 160)
        out.append({'text': t, 'colour': c, 'offset': o, 'x': (byte >> 3) * 16 + (byte & 1) * 8, 'y': line})
    return out


def lines(m, a):
    """F_1EAA0's list: count - 1, then (d0, d1, d2) words, a colour byte ($80 and up: the officer's, $1EA9C) and a
    direction byte (negative: F_DEEA, else F_DF6C)."""
    n = m.word(a) + 1
    out = []
    for i in range(n):
        r = a + 2 + 8 * i
        d0, d1, d2 = (m.word(r + 2 * j) for j in range(3))
        out.append({'d0': d0, 'd1': d1, 'd2': d2, 'colour': m.read(r + 6, 1)[0], 'kind': m.read(r + 7, 1)[0]})
    return out


def record(k, frames):
    m = resume('build/states/commander.state')
    m.run_frames(60)
    assert drive.mode(m) == 8, drive.mode(m)
    drive.click(m, QUERY[k], 184, 4)
    for _ in range(50):
        if drive.mode(m) == 9:
            break
        m.run_frames(1)
    assert drive.mode(m) == 9, drive.mode(m)
    data = {'layout': layout(m, 0x26e76), 'officer': m.word(0x1f738), 'stats': list(m.read(0x1f73a + 4 * k, 4))}
    shots = []
    last = None
    for f in range(frames):
        m.run_frames(1)
        c = m.word(0x12dcc)
        if c == last:
            continue
        last = c
        idx = indices(m)
        shots.append({'frame': f + 1, 'counter': c, 'bars': list(m.read(0x1027c, 3)),
                      'screen': base64.b64encode(bytes(v for row in idx for v in row)).decode()})
    a, b = palettes(m)
    json.dump({'palettes': [a, b], 'pictures': shots}, open(os.path.join(OUT, 'verify-%d.json' % k), 'w'))
    return m, data


per = []
m = None
for k in range(3):
    m, d = record(k, 1300)
    per.append(d)
    print('officer', k, 'layout', [(e['text'], e['colour'], e['x'], e['y']) for e in d['layout']], 'stats', d['stats'])
out = {
    'layouts': [d['layout'] for d in per],
    'lines': lines(m, 0x1eb96),
    'colours': list(m.read(0x1ea9c, 3)),
    'portrait': {'offset': 0x461},
    'typing': {'start': 0x78, 'limit': 0x3800, 'cursorWidth': 0x26},
    'stats': [d['stats'] for d in per],
}
json.dump(out, open(os.path.join(OUT, 'data.json'), 'w'), indent=1)
print('lines', out['lines'], 'colours', out['colours'])
