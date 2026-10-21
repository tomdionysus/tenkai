# Export what the remake needs from a saved in-game state, into remake/data/:
#
#   palette.json    the play area's 16 colours, as CSS hex
#   tiles.png       the 256 interior tiles, 32 by 16, in a 16 by 16 sheet (colour 0 drawn black)
#   map.json        the 128 by 128 tile map, row by row
#   world.json      decks, zones (regions) and collision rectangles, in the remake's box rule
#   officer.png     the officer's 28 frames, then the same mirrored, 32 by 34, in one row; colour 0 clear
#   officer.json    frame size and the movement scripts the officer uses (steps of dx, dy, dz, frame)
#   occluders.png   the foreground of every occluder: the map's art where its mask covers, transparent elsewhere
#   aliens.png      the alien frames (41, then mirrored), 32 wide; aliens.json their scripts and the wave,
#                   landing, patrol and zone graph tables
#   occluders.json  each occluder's zone, place on the map, part of the atlas, and the X and Y beyond which a
#                   character in that zone is behind it (the original tests X > tx and Y > ty, F_136C2)
#
#   python tools/export.py [state]
#
# Box rule: the game tests x0 < X <= x1 (F_2490, F_24F4); IsometricWorld includes the low edge and excludes the
# high one, so every box is shifted by one: [x0 + 1, x1 + 1).
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
from pic import png

STATE = sys.argv[1] if len(sys.argv) > 1 else 'build/states/control.state'
OUT = os.path.join(os.path.dirname(__file__), '..', 'remake', 'data')
os.makedirs(OUT, exist_ok=True)

m = resume(STATE)
m.run_frames(1)
pal = m.line_palettes[100][:16]
rgb = lambda c: bytes((((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17))
json.dump(['#%02x%02x%02x' % tuple(rgb(c)) for c in pal], open(os.path.join(OUT, 'palette.json'), 'w'))
w16 = lambda a: struct.unpack('>h', m.read(a, 2))[0]

# Tiles: rows of four longwords, one per 8-pixel column, each the four planes' bytes
tiles = m.read(0x3808a, 0x10000)
W, H = 16 * 32, 16 * 16
sheet = bytearray(W * H * 3)
for t in range(256):
    tx, ty = (t % 16) * 32, (t // 16) * 16
    for row in range(16):
        for col in range(4):
            b = tiles[t * 256 + row * 16 + col * 4:t * 256 + row * 16 + col * 4 + 4]
            for bit in range(8):
                ci = sum(((b[p] >> (7 - bit)) & 1) << p for p in range(4))
                o = ((ty + row) * W + tx + col * 8 + bit) * 3
                sheet[o:o + 3] = rgb(pal[ci])
png(os.path.join(OUT, 'tiles.png'), W, H, sheet)

# Map
mp = m.read(0x4808a, 128 * 128)
json.dump({'width': 128, 'height': 128, 'tiles': list(mp)}, open(os.path.join(OUT, 'map.json'), 'w'))

# World: decks by height (Z of 792 or more is the upper deck), zones, collision rectangles
def box(a):
    x0, x1, y0, y1, v = (w16(a + k * 2) for k in range(5))
    return {'x0': x0 + 1, 'x1': x1 + 1, 'y0': y0 + 1, 'y1': y1 + 1}, v

world = {'decks': [{'name': 'upper', 'z0': 792, 'z1': 4096, 'floor': 896},
                   {'name': 'lower', 'z0': -4096, 'z1': 792, 'floor': 0}],
         'zones': [], 'colliders': []}
zone_ids = set()
for deck, table in (('upper', 0x2d60), ('lower', 0x2e0a)):
    for i in range(17):
        b, zid = box(table + i * 10)
        if zid < 0:
            continue
        d = next(x for x in world['decks'] if x['name'] == deck)
        world['zones'].append(dict(b, name='zone%d' % zid, id=zid, deck=deck, z0=d['z0'], z1=d['z1']))
        zone_ids.add(zid)
for zid in sorted(zone_ids):
    lst = m.long(0x44ea + zid * 4)
    for i in range(w16(lst) + 1):
        b, typ = box(lst + 2 + i * 10)
        world['colliders'].append(dict(b, region='zone%d' % zid, type=typ))
json.dump(world, open(os.path.join(OUT, 'world.json'), 'w'), indent=0)

# The officer: 28 frames from the frame table at $34770, then each mirrored
frames = []
for i in range(28):
    w, h = m.read(0x34770 + i * 6, 2)
    frames.append((w, h, m.long(0x34770 + i * 6 + 2)))
FW, FH = 32, 34
img = bytearray(FW * 56 * FH * 4)

def put(n, x, y, ci):
    if ci:
        o = (y * FW * 56 + n * FW + x) * 4
        img[o:o + 4] = rgb(pal[ci]) + b'\xff'

for n, (w, h, ptr) in enumerate(frames):
    data = m.read(ptr, (w // 16) * 8 * h)
    for y in range(h):
        for wx in range(w // 16):
            pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                x = wx * 16 + b
                yy = y + FH - h
                put(n, x, yy, ci)
                put(n + 28, w - 1 - x, yy, ci)
png(os.path.join(OUT, 'officer.png'), FW * 56, FH, img, rgba=True)

# The officer's scripts: (animation, command) -> script (table $333e, the player's scripts at $3476)
scripts = {}
table = []
for anim in range(16):
    row = list(m.read(0x333e + anim * 12, 12))
    table.append(row)
    for b in row:
        idx = b & 0x7f
        if idx in scripts:
            continue
        s = m.long(0x3476 + idx * 4)
        if not 0x7dc <= s < 0x80000:
            continue
        count, b1, nxt, flags = m.read(s, 4)
        scripts[idx] = {'next': nxt, 'flags': flags,
                        'steps': [[w16(s + 4 + i * 8 + k * 2) for k in range(4)] for i in range(count)]}
json.dump({'frameWidth': FW, 'frameHeight': FH, 'frames': 28, 'mirrored': 28,
           'table': table, 'scripts': scripts}, open(os.path.join(OUT, 'officer.json'), 'w'))
# Occluders: per zone (lists at $13B3A), each a rectangle of the map, a shape (grids at $15870 of 16-pixel
# cells, two to a byte, from 32 by 16 patterns at $15B5E) and thresholds. A pattern's 0 bits hide the sprite.
from occluders import occluders as list_occluders, shape_mask
import occluders as occmod
occmod.m = m
# The cryo pods' own occluders ($1410C + 16p, zone 6): F_1F06A switches one off while its pod is open by setting
# bit 14 of its x0 (bit 6 of the record's first byte), which moves it out of reach; exported switched on, with
# the pod number
PODS = {0x1410c + 16 * p: p for p in range(3)}
occ = []
for o in list_occluders():
    if o['address'] in PODS:
        o['x0'] &= ~0x4000
        o['pod'] = PODS[o['address']]
    if 0 < o['x1'] - o['x0'] <= 512 and 0 < o['y1'] - o['y0'] <= 512:
        occ.append(o)
map_pixels = {}

def ground_pixel(x, y):
    t = mp[(y // 16) * 128 + x // 32]
    tx, ty = (t % 16) * 32 + x % 32, (t // 16) * 16 + y % 16
    o = (ty * W + tx) * 3
    return sheet[o:o + 3]

AW = 1024
ax = ay = row_h = 0
placed = []
for o in occ:
    w, h = o['x1'] - o['x0'], o['y1'] - o['y0']
    if ax + w > AW:
        ax, ay, row_h = 0, ay + row_h, 0
    placed.append((o, ax, ay, w, h))
    ax += w
    row_h = max(row_h, h)
AH = ay + row_h
atlas = bytearray(AW * AH * 4)
out = []
for o, px, py, w, h in placed:
    mask = shape_mask(o['shape'], w, h)
    for y in range(h):
        for x in range(w):
            mx, my = o['x0'] + x, o['y0'] + y
            if mask[y][x] and 0 <= mx < 4096 and 0 <= my < 2048:
                i = ((py + y) * AW + px + x) * 4
                atlas[i:i + 4] = bytes(ground_pixel(mx, my)) + b'\xff'
    out.append({'zone': 'zone%d' % o['zone'], 'x': o['x0'], 'y': o['y0'], 'width': w, 'height': h, 'sx': px, 'sy': py, 'tx': o['tx'], 'ty': o['ty']})
    if 'pod' in o:
        out[-1]['pod'] = o['pod']
png(os.path.join(OUT, 'occluders.png'), AW, AH, atlas, rgba=True)
json.dump(out, open(os.path.join(OUT, 'occluders.json'), 'w'))
# Shots: the frame table at $19DE0 (24 frames: 4 classes x 4 directions, then orange and green bursts), each
# frame drawn from its left edge and bottom, as characters are
shot_frames = []
for i in range(24):
    w, h = m.read(0x19de0 + i * 6, 2)
    shot_frames.append((w, h, m.long(0x19de0 + i * 6 + 2)))
SW, SH = max(f[0] for f in shot_frames), max(f[1] for f in shot_frames)
simg = bytearray(SW * 24 * SH * 4)
for n, (w, h, ptr) in enumerate(shot_frames):
    data = m.read(ptr, (w // 16) * 8 * h)
    for y in range(h):
        for wx in range(w // 16):
            pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    o = ((y + SH - h) * SW * 24 + n * SW + wx * 16 + b) * 4
                    simg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'shots.png'), SW * 24, SH, simg, rgba=True)
# Muzzle offsets per class and facing ($18E5A: dX, dY, dZ words, then byte 0 and life), and the rectangle types
# that stop shots ($17FBA, one byte per type)
muzzle = [[[w16(0x18e5a + 32 * c + 8 * f + k * 2) for k in range(3)] + list(m.read(0x18e5a + 32 * c + 8 * f + 6, 2)) for f in range(4)] for c in range(4)]
stops = [t for t in range(32) if m.read(0x17fba + t, 1)[0]]
json.dump({'frameWidth': SW, 'frameHeight': SH, 'muzzle': muzzle, 'stops': stops}, open(os.path.join(OUT, 'shots.json'), 'w'))

# Lifts (notes/lifts.md): ten stops (rectangle types 1 and 3-11), five cars (car 0 the elevator between the
# decks, cars 1-4 shuttles along them)
lifts = {'stops': [], 'cars': [], 'paths': [], 'riders': []}
for st in range(10):
    car_off, rider_off, end, car = m.read(0x7946 + st * 4, 4)
    door = m.read(0x2954 + st * 4, 4)
    lifts['stops'].append({
        'type': 1 if st == 0 else st + 2, 'car': car, 'end': 'B' if end & 0x20 else 'A',
        'board': [w16(0x791e + st * 4), w16(0x791e + st * 4 + 2)],
        'door': {'offset': struct.unpack('>H', door[:2])[0], 'closed': door[2], 'open': door[3]}})
for c in range(5):
    r = m.read(0x1c400 + c * 16, 16)
    lifts['cars'].append({'shuttle': bool(r[0] & 0x40), 'zone': w16(0x1c400 + c * 16 + 2),
                          'start': [w16(0x1c400 + c * 16 + 4 + k * 2) for k in range(3)], 'end': 'B'})
    a = 0x1c32e + c * 18
    lifts['paths'].append({'step': [w16(a + k * 2) for k in range(3)], 'A': [w16(a + 6 + k * 2) for k in range(3)], 'B': [w16(a + 12 + k * 2) for k in range(3)]})
for i in range(10):
    a = 0x1c388 + i * 12
    b = m.read(a + 8, 4)
    lifts['riders'].append({'offset': [w16(a + k * 2) for k in range(3)], 'zone': w16(a + 6), 'ride': [b[0], b[1]], 'arrive': [b[2], b[3]]})
json.dump(lifts, open(os.path.join(OUT, 'lifts.json'), 'w'), indent=0)
# Lift car sprites: the frame table at $1C45E (3 frames)
car_frames = []
for i in range(3):
    w, h = m.read(0x1c45e + i * 6, 2)
    car_frames.append((w, h, m.long(0x1c45e + i * 6 + 2)))
CW, CH = 32, max(f[1] for f in car_frames)
cimg = bytearray(CW * 3 * CH * 4)
for n, (w, h, ptr) in enumerate(car_frames):
    data = m.read(ptr, (w // 16) * 8 * h)
    for y in range(h):
        for wx in range(w // 16):
            pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    o = ((y + CH - h) * CW * 3 + n * CW + wx * 16 + b) * 4
                    cimg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'cars.png'), CW * 3, CH, cimg, rgba=True)

# Aliens (notes/aliens.md): the alien frame table at $317B0 (41 frames: spores, wobbling, sprouting, big blob,
# small crawler, splat, plasmozomb), then the same mirrored; their scripts (the alien script table $355A through
# the (animation, command) table $333E); the wave table, spore directions, landing points, patrol and door points,
# the zone graph and the damage per class
alien_frames = []
for i in range(41):
    w, h = m.read(0x317b0 + i * 6, 2)
    alien_frames.append((w, h, m.long(0x317b0 + i * 6 + 2)))
# Frames 41 and 42: the plasmozomb's first frame for Hambleton and Knight (the game points frame 34 at one of
# $3274A, $328AA, $32A0A by officer, F_1F0EA; the state holds Tweddell's)
w34, h34 = alien_frames[34][:2]
alien_frames += [(w34, h34, 0x328aa), (w34, h34, 0x32a0a)]
AN = len(alien_frames)
AFW, AFH = 32, max(f[1] for f in alien_frames)
aimg = bytearray(AFW * 2 * AN * AFH * 4)
for n, (w, h, ptr) in enumerate(alien_frames):
    data = m.read(ptr, (w // 16) * 8 * h)
    for y in range(h):
        for wx in range(w // 16):
            pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    for nn, x in ((n, wx * 16 + b), (n + AN, w - 1 - wx * 16 - b)):
                        o = ((y + AFH - h) * AFW * 2 * AN + nn * AFW + x) * 4
                        aimg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'aliens.png'), AFW * 2 * AN, AFH, aimg, rgba=True)
ascripts = {}
for idx in range(0x20):
    s = m.long(0x355a + idx * 4)
    count, b1, nxt, flags = m.read(s, 4)
    ascripts[idx] = {'next': nxt, 'flags': flags,
                     'steps': [[w16(s + 4 + i * 8 + k * 2) for k in range(4)] for i in range(count)]}
# The plasmozomb's scripts (table $34DE), whose frames count from frame 34 of the alien set ($3187C)
zscripts = {}
for idx in list(range(0x10)) + [0x10]:
    sc = m.long(0x34de + idx * 4)
    count, b1, nxt, flags = m.read(sc, 4)
    steps = [[w16(sc + 4 + i * 8 + k * 2) for k in range(4)] for i in range(count)]
    for st in steps:
        st[3] = (st[3] & 0x80) | ((st[3] & 0x7f) + 34)
    zscripts[idx] = {'next': nxt, 'flags': flags, 'steps': steps}
graph = [x if x < 128 else -1 for x in m.read(0xa16a, 0xa1d0 - 0xa16a)]
json.dump({
    'frameWidth': AFW, 'frameHeight': AFH, 'frames': AN, 'mirrored': AN, 'zombieFaces': [34, 41, 42],
    'heights': [f[1] for f in alien_frames],
    'table': table, 'scripts': ascripts,
    'zombie': zscripts,
    'waves': [[w16(0xd726 + i * 4), w16(0xd726 + i * 4 + 2)] for i in range(16)],
    'directions': [[struct.unpack('b', m.read(0xd776 + i * 2 + k, 1))[0] for k in range(2)] for i in range(8)],
    'landing': [[[w16(m.long(0xd886 + side * 4) + i * 8 + k * 2) for k in range(3)] + list(m.read(m.long(0xd886 + side * 4) + i * 8 + 6, 2)) for i in range(32)] for side in range(4)],
    'patrol': [[[w16(0xa284 + z * 16 + p * 4), w16(0xa284 + z * 16 + p * 4 + 2)] for p in range(4)] for z in range(34)],
    'doors': [[w16(0xa1d0 + z * 4), w16(0xa1d0 + z * 4 + 2)] for z in range(34)],
    'graph': {'upper': graph[1:graph.index(-1, 1)], 'lower': graph[0x33:graph.index(-1, 0x33)]},
    'damage': [list(m.read(0x18f6a + c * 4, 3)) for c in range(11)],
}, open(os.path.join(OUT, 'aliens.json'), 'w'))

# The map screen (mode 1, F_649C): a 256 by 128 plan of both decks, packed at $5F594 ($1720 bytes, unpacked by
# F_250E6 into $4808A), 16-pixel groups of four plane words, 128 bytes a line; and the rectangle of each zone on
# it ($DC9A: x in bytes, bit 0 the odd byte; width - 1 in bytes; y; height - 1) that F_D5FE recolours by alien count
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'amiga-tools', 'tools'))
import packers
plan = packers.decrunch(m.read(0x5f594, 0x1720))
mimg = bytearray(256 * 128 * 4)
for y in range(128):
    for g in range(16):
        pw = [struct.unpack('>H', plan[y * 128 + g * 8 + p * 2:y * 128 + g * 8 + p * 2 + 2])[0] for p in range(4)]
        for b in range(16):
            ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
            o = (y * 256 + g * 16 + b) * 4
            mimg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'map-screen.png'), 256, 128, mimg, rgba=True)
zones = []
for z in range(34):
    b0, b1, b2, b3 = m.read(0xdc9a + z * 4, 4)
    zones.append({'x': (b0 >> 1) * 16 + (b0 & 1) * 8, 'y': b2, 'width': (b1 + 1) * 8, 'height': b3 + 1})
json.dump({'palette': ['#%02x%02x%02x' % tuple(rgb(c)) for c in pal], 'zones': zones}, open(os.path.join(OUT, 'map-screen.json'), 'w'))

# The officers (notes/officers.md): starting stats ($1F758: health, stamina, morale), traits ($1F764: damage
# taken per hit H, S, M, fire cooldown), the cryo pods' rectangles (zone 6) and tiles ($1F746: map offset, closed
# pair, open pair; the second tile of each pair a row below), and the two colours each officer's frames use
# ($1F0D6, palette indices)
officers = {
    'stats': [list(m.read(0x1f758 + 4 * k, 3)) for k in range(3)],
    'traits': [list(m.read(0x1f764 + 4 * k, 4)) for k in range(3)],
    'colours': [list(m.read(0x1f0d6 + 2 * k, 2)) for k in range(3)],
    'palette': ['#%02x%02x%02x' % tuple(rgb(c)) for c in pal],
    'pods': [{'offset': struct.unpack('>H', m.read(0x1f746 + 6 * p, 2))[0], 'closed': list(m.read(0x1f748 + 6 * p, 2)),
              'open': list(m.read(0x1f74a + 6 * p, 2)), 'x0': 1012, 'x1': 1020, 'y0': 340 + 16 * p, 'y1': 348 + 16 * p} for p in range(3)],
}
json.dump(officers, open(os.path.join(OUT, 'officers.json'), 'w'))

# Droids (notes/droids.md): ids 1-10 are the HUD slots. Frames: 12 per model from its frame table ($8D9A: models
# 1-8), then the same mirrored, one row per model; scripts $33CE (and the cleaner's $3422) through the (animation,
# command) table $333E; the entities and stats at the start; build times ($1CE5C); off-screen fight rows ($8DF2)
DROID_FRAMES = [m.long(0x8d9a + 8 * c + 4) for c in range(1, 9)]
DW, DH, DN = 32, 32, 12
dimg = bytearray(DW * DN * 2 * DH * 8 * 4)
for row, ft in enumerate(DROID_FRAMES):
    for n in range(DN):
        w, h = m.read(ft + n * 6, 2)
        data = m.read(m.long(ft + n * 6 + 2), (w // 16) * 8 * h)
        for y in range(h):
            for wx in range(w // 16):
                pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
                for b in range(16):
                    ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                    if ci:
                        for nn, x in ((n, wx * 16 + b), (n + DN, w - 1 - wx * 16 - b)):
                            o = (((row * DH) + y + DH - h) * DW * DN * 2 + nn * DW + x) * 4
                            dimg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'droids.png'), DW * DN * 2, DH * 8, dimg, rgba=True)

def script_table(base, count=0x20):
    out = {}
    for idx in range(count):
        sc = m.long(base + idx * 4)
        if not 0x7dc <= sc < 0x80000:
            continue
        n, b1, nxt, flags = m.read(sc, 4)
        if n > 60:
            continue
        out[idx] = {'next': nxt, 'flags': flags, 'steps': [[w16(sc + 4 + i * 8 + k * 2) for k in range(4)] for i in range(n)]}
    return out

json.dump({
    'frameWidth': DW, 'frameHeight': DH, 'frames': DN, 'mirrored': DN,
    'table': table, 'scripts': script_table(0x33ce), 'cleanerScripts': script_table(0x3422),
    'models': list(m.read(0x101a4, 11)),
    'entities': [{'state': m.read(0x8e16 + 16 * n + 1, 1)[0], 'zone': w16(0x8e16 + 16 * n + 2),
                  'x': w16(0x8e16 + 16 * n + 4), 'y': w16(0x8e16 + 16 * n + 6), 'z': w16(0x8e16 + 16 * n + 8),
                  'e': m.read(0x8e16 + 16 * n + 14, 1)[0], 'f': m.read(0x8e16 + 16 * n + 15, 1)[0]} for n in range(11)],
    'stats': [list(m.read(0x1011c + 8 * n, 4)) for n in range(11)],
    'build': list(m.read(0x1ce5c, 9)),
    'fight': [list(m.read(0x8df2 + 4 * c, 4)) for c in range(9)],
    'queue': [[w16(0xa1d0 + z * 4), w16(0xa1d0 + z * 4 + 2)] for z in range(34, 45)],
    'pad': [w16(0x7bc4), w16(0x7bc6)],
    # The HUD slots ($101CC, 6 bytes each from slot 0: last image, counter, empty image, screen offset)
    'slots': [{'empty': w16(0x101cc + 6 * n + 2) & 0xff, 'offset': w16(0x101cc + 6 * n + 4) & 0xffff} for n in range(11)],
}, open(os.path.join(OUT, 'droids.json'), 'w'))

# The outside (notes/outside.md) and the bay and airlock doors (notes/lifts.md section 2): the 128 stars ($5CA08,
# made at start-up), the return arrow (2 frames of 16 by 12 at $B3CC) and its places ($AE6E), the re-entry
# rectangles of zones 39 and 40 ($4E0A, $4E2A: X1 < X <= X2, Y1 < Y <= Y2, type 20 + n for airlock stop 4 + n),
# and the doors: per stop the map offset and the pictures (1 by 3 tiles each, $62FA)
stars = [[w16(0x5ca08 + 4 * i), w16(0x5ca08 + 4 * i + 2)] for i in range(128)]
arrow_frames = []
for i in range(2):
    w, h = m.read(0xb3cc + i * 6, 2)
    arrow_frames.append((w, h, m.long(0xb3cc + i * 6 + 2)))
AW2, AH2 = 16, max(f[1] for f in arrow_frames)
arimg = bytearray(AW2 * 2 * AH2 * 4)
for n, (w, h, ptr) in enumerate(arrow_frames):
    data = m.read(ptr, (w // 16) * 8 * h)
    for y in range(h):
        for wx in range(w // 16):
            pw = [struct.unpack('>H', data[(y * (w // 16) + wx) * 8 + p * 2:(y * (w // 16) + wx) * 8 + p * 2 + 2])[0] for p in range(4)]
            for b in range(16):
                ci = sum(((pw[p] >> (15 - b)) & 1) << p for p in range(4))
                if ci:
                    o = ((y + AH2 - h) * AW2 * 2 + n * AW2 + wx * 16 + b) * 4
                    arimg[o:o + 4] = rgb(pal[ci]) + b'\xff'
png(os.path.join(OUT, 'arrow.png'), AW2 * 2, AH2, arimg, rgba=True)
def rects(a):
    n = w16(a) + 1
    return [dict(zip(('x1', 'x2', 'y1', 'y2', 'type'), (w16(a + 2 + 10 * i + 2 * k) for k in range(5)))) for i in range(n)]
pictures = []
for i in range(8):
    pp = m.long(0x62fa + 4 * i)
    pw, ph = m.read(pp, 2)
    pictures.append([list(m.read(pp + 2 + r * (pw + 1), pw + 1)) for r in range(ph + 1)])
json.dump({
    'stars': stars,
    'arrow': {'frameWidth': AW2, 'frameHeight': AH2, 'places': [[w16(0xae6e + 4 * i), w16(0xae6e + 4 * i + 2)] for i in range(8)]},
    'reentry': {'39': rects(0x4e0a), '40': rects(0x4e2a)},
    'doors': [{'stop': k, 'offset': struct.unpack('>H', m.read(0x6262 + 8 * k + 4, 2))[0], 'hatch': k >= 4} for k in range(12)],
    'doorZones': list(m.read(0x2760, 12)),
    'pictures': pictures,
}, open(os.path.join(OUT, 'outside.json'), 'w'))

print('exported to', os.path.normpath(OUT), '(%d occluders)' % len(out))
