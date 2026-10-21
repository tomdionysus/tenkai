# Trace the original's movement tick by tick under a seeded random command sequence, for comparison with the
# remake (tools/movecheck.mjs). Each logic tick is a call of F_1D72, and the
# officer's state after the previous tick is recorded. The command comes in through the game's own input path:
# the routine that turns the joystick into a direction (F_0CC8) is replaced by one returning the scripted
# command, and input runs before movement in every tick, as in the remake.
#   python tools/movetrace.py <seed> <ticks> [state] > trace.json
import sys, os, json, struct, random
sys.path.insert(0, os.path.dirname(__file__))
from wreckers import resume

def commands(seed, ticks):
    """Runs of one command (0 none, 1 to 4 the directions) held for 1 to 40 ticks."""
    rnd = random.Random(seed)
    out = []
    while len(out) < ticks:
        c = rnd.choice([0, 1, 2, 3, 4, 1, 2, 3, 4])
        out += [c] * rnd.randint(1, 40)
    return out[:ticks]

if __name__ == '__main__':
    seed, ticks = int(sys.argv[1]), int(sys.argv[2])
    state = sys.argv[3] if len(sys.argv) > 3 else 'build/states/control.state'
    m = resume(state)
    m.joy = 0
    seq = commands(seed, ticks)
    trace = []
    st = {'tick': 0, 'last': None}

    def officer():
        r = m.read(0x25f30, 0x28)
        x, y, z = struct.unpack('>hhh', r[10:16])
        return {'x': x, 'y': y, 'z': z, 'anim': r[8], 'step': r[9], 'frame': struct.unpack('>H', r[0x20:0x22])[0], 'state': r[1]}

    def command(m):
        # F_0CC8 turns the joystick into a command; answer with the scripted one for this tick instead. The
        # game's input code (F_0C94) then sets the command byte, flagging a change, as it does for the joystick.
        t = st['tick']
        m.reg('d1', (m.reg('d1') & ~0xff) | (seq[t] if t < len(seq) else 0))
        return True

    def tick(m):
        # Each call of F_1D72 is a tick: record the officer as the previous tick left him
        if st['tick'] > 0:
            trace.append(officer())
        st['tick'] += 1
        return False

    start = officer()
    m.replace(0xcc8, command)
    m.trap(0x1d72, tick)
    while st['tick'] <= len(seq) and m.frame < 20000:
        m.run_frames(1)
    json.dump({'seed': seed, 'start': start, 'commands': seq, 'trace': trace[:len(seq)]}, sys.stdout)
