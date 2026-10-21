# Data terminals (rectangle types 17/18) and the promotion letter: dump the static data from build/game.bin.
#   python -I tools/terminals_data.py   -> build/terminals/data.json and a text report on stdout
import json, os, struct, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
B = open(os.path.join(ROOT, 'build/game.bin'), 'rb').read()
BASE = 0x7dc
def b(a): return B[a - BASE]
def w(a): return struct.unpack('>h', B[a - BASE:a - BASE + 2])[0]
def uw(a): return struct.unpack('>H', B[a - BASE:a - BASE + 2])[0]
def l(a): return struct.unpack('>I', B[a - BASE:a - BASE + 4])[0]
msgs = json.load(open(os.path.join(ROOT, 'build/ui/messages.json')))
words = [e['text'] for e in msgs['words']['entries']]
texts = [e['text'] for e in msgs['text']['entries']]
logic = json.load(open(os.path.join(ROOT, 'build/data/logic.json')))
out = {}

# 1. Console rectangles (types 17, 18) per zone
cons = []
for zid, rects in logic['rects'].items():
    for i, (x0, x1, y0, y1, t) in enumerate(rects):
        if t in (17, 18):
            deck = 'upper' if any(z[4] == int(zid) for z in logic['zones']['upper']) else 'lower'
            cons.append({'zone': int(zid), 'zoneName': words[int(zid)], 'index': i, 'x0': x0, 'x1': x1,
                         'y0': y0, 'y1': y1, 'type': t, 'deck': deck,
                         'facing': '+X (animation 1)' if t == 17 else '+Y? (animation 0)'})
out['consoles'] = sorted(cons, key=lambda c: (c['zone'], c['index']))

# 2. Per-zone status routine table $1EA58 (34 zones, 2 bytes: parameter, routine index into $1E8DA)
routines = ['F_1E8FE infestation', 'F_1E916 bulb', 'F_1E932 power (battlepod)', 'F_1E942 atmosphere',
            'F_1E952 cryogenics', 'F_1E9A4 gravity', 'F_1E9D8 droid factory', 'F_1EA2A generator',
            'F_1EA3A recharge unit']
zt = []
for z in range(34):
    zt.append({'zone': z, 'name': words[z], 'param': b(0x1ea58 + 2 * z), 'routine': b(0x1ea59 + 2 * z),
               'what': routines[b(0x1ea59 + 2 * z)]})
out['zoneStatus'] = zt

# 3. The terminal's text layout list $26E3E (F_12AC0 -> F_12D72): count word, then (text, colour, offset)
def layout(a, count=None):
    n = (count if count is not None else uw(a)) + 1
    items = []
    for i in range(n):
        t, c, o = uw(a + 2 + 6 * i), uw(a + 4 + 6 * i), uw(a + 6 + 6 * i)
        line, byte = divmod(o, 160)
        x = (byte // 8) * 16 + (8 if byte & 1 else 0) + (byte % 8 // 2) * 0
        items.append({'text': t, 'string': texts[t] if t < len(texts) else None, 'colour': c,
                      'offset': '$%X' % o, 'line': line, 'x': (byte >> 3) * 16 + (byte & 1) * 8})
    return items
out['terminalLayout'] = layout(0x26e3e, 8)
out['terminalLayoutCount'] = '6 normally (7 entries); 8 (9 entries) while the self-destruct countdown runs'
out['letterLayout'] = layout(0x26dbe)

# 4. Lines drawn by F_1EA4A from $1EB5C (count-1, then count, x, y, colour, dir) in view coordinates
lines = []
a = 0x1eb5c
for i in range(uw(a) + 1):
    r = a + 2 + 8 * i
    n, x, y, col, d = uw(r), uw(r + 2), uw(r + 4), b(r + 6), b(r + 7)
    vert = d >= 0x80
    lines.append({'vertical': vert, 'x': x + 32, 'y': y + 7, 'length': (n + 1) if vert else (n + 1) * 16,
                  'colour': col, 'raw': [n, x, y, col, d]})
out['terminalLines'] = lines

# 5. Promotion texts and ranks
out['letterTexts'] = {i: texts[i] for i in range(101, 105)}
out['ranks'] = words[51:59]
out['statusTexts'] = {i: texts[i] for i in range(57, 93)}
json.dump(out, open(os.path.join(ROOT, 'build/terminals/data.json'), 'w'), indent=1)
for k, v in out.items():
    print('==', k)
    if isinstance(v, list):
        for x in v: print('  ', x)
    else: print('  ', v)
