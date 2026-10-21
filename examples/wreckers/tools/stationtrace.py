# Trace the original's station tick by tick with no input, for comparison with the remake
# (tools/stationcheck.mjs): the random seed, the wave clock, the spores in flight, every live alien and droid
# entity, the alien records on screen, the system levels and the bulbs, as each pass of the main loop ($0896)
# begins (so entry t is the state after t ticks). Entry 0 is also the starting state the remake loads.
# With --seed the officer is moved by the random command runs of tools/movetrace.py instead of standing still;
# with --lull the first wave starts after that many ticks (written into the wave clock $D71E).
#   python tools/stationtrace.py <ticks> [state] [--seed n] [--lull n] > trace.json
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume
from movetrace import commands

def w(m, a):
    return struct.unpack('>h', m.read(a, 2))[0]

def entity(m, n):
    r = m.read(0x8e16 + 16 * n, 16)
    st = r[1]
    if st == 0xff:
        return None
    x, y, z = struct.unpack('>hhh', r[4:10])
    mx, my = struct.unpack('>hh', r[10:14])
    return {'id': n, 'state': st, 'zone': struct.unpack('>h', r[2:4])[0], 'x': x, 'y': y, 'z': z, 'e': r[14], 'f': r[15], 'mx': mx, 'my': my}

def record(m, k):
    r = m.read(0x25f30 + 40 * k, 40)
    if r[1] == 0xff:
        return None
    x, y, z = struct.unpack('>hhh', r[10:16])
    return {'slot': k, 'id': r[0], 'state': r[1], 'c2': r[2], 'c3': r[3], 'delay': r[5], 'command': r[7], 'anim': r[8],
            'x': x, 'y': y, 'z': z, 'frame': struct.unpack('>H', r[0x20:0x22])[0], 'zone': w(m, 0x25f30 + 40 * k + 0x24)}

def snapshot(m):
    spores = []
    for i in range(64):
        s = m.read(0xd786 + 4 * i, 4)
        if not s[0] & 0x80:
            spores.append(list(s))
    return {
        'tick': m.word(0x3807c),
        'rng': m.word(0xd71a),
        'wave': {'side': w(m, 0xd71c), 'lull': w(m, 0xd71e), 'count': w(m, 0xd720), 'arrivals': m.read(0xd722, 1)[0], 'index': w(m, 0xd724)},
        'spores': spores,
        'aliens': [e for e in (entity(m, n) for n in range(11, 256)) if e],
        'droids': [e for e in (entity(m, n) for n in range(1, 11)) if e],
        'records': [r for r in (record(m, k) for k in range(19)) if r],
        'levels': list(m.read(0x1018c, 4)),
        'counts': list(m.read(0x5d05a, 34)),
        'cursor': w(m, 0x74ec), 'droidCursor': w(m, 0x74ea),
        'cooldowns': list(m.read(0x18f4a, 32)),
        'classes': list(m.read(0x101a4, 11)),
        'stats': [list(m.read(0x1011c + 8 * n, 4)) for n in range(11)],
        'bulbs': {'flags': list(m.read(0x1d868, 8)), 'records': [[w(m, 0x1d870 + 16 * b + 2 * k) for k in range(8)] for b in range(4)],
                  'timers': [w(m, 0xfc1e + 2 * b) for b in range(4)]},
        'rogue': w(m, 0x101a2),
        # Every record's animation (+8), free ones too: a new character in a slot starts facing as it left it
        'slotAnims': [m.read(0x25f30 + 40 * k + 8, 1)[0] for k in range(19)],
        # Shots in use ($19C20, 14 bytes each): slot, flags (direction, bursting, class), life, X, Y, Z, zone
        'shots': [[i, r[0], r[1]] + list(struct.unpack('>hhh', r[2:8])) + [struct.unpack('>h', r[12:14])[0]]
                  for i, r in ((i, m.read(0x19c20 + 14 * i, 14)) for i in range(32)) if not r[0] & 0x80],
        # Every alien slot's stored map position (+A, +C), stale ones included: a landing spore keeps its slot's
        'maps': [list(struct.unpack('>hh', m.read(0x8e16 + 16 * n + 10, 4))) for n in range(11, 256)],
    }

if __name__ == '__main__':
    args = sys.argv[1:]
    opt = lambda name: int(args[args.index(name) + 1]) if name in args else None
    pos = [a for i, a in enumerate(args) if not a.startswith('--') and (i == 0 or not args[i - 1].startswith('--'))]
    ticks = int(pos[0])
    state = pos[1] if len(pos) > 1 else 'build/states/control.state'
    seed, lull = opt('--seed'), opt('--lull')
    seq = commands(seed, ticks + 1) if seed is not None else [0] * (ticks + 1)
    m = resume(state)
    m.joy = 0
    if lull is not None:
        m.write(0xd71e, struct.pack('>h', lull))
    trace = []

    def command(m):
        # The command for this tick instead of the joystick's (F_0CC8), as in tools/movetrace.py
        t = len(trace) - 1
        m.reg('d1', (m.reg('d1') & ~0xff) | (seq[t] if 0 <= t < len(seq) else 0))
        return True

    def loop(m):
        trace.append(snapshot(m))
        return False

    m.replace(0xcc8, command)
    m.trap(0x896, loop)
    while len(trace) <= ticks and m.frame < 200000:
        m.run_frames(1)
    json.dump({'state': state, 'seed': seed, 'lull': lull, 'commands': seq[:ticks], 'trace': trace[:ticks + 1]}, sys.stdout)
