"""Trace a game tick by tick: the state of chosen variables at each call of its logic tick routine, optionally
under a seeded random sequence of commands fed in through the game's own input routine.

This is how Wreckers' remake was checked against the original (local/wreckers/tools/movetrace.py and
stationtrace.py): find the routine called once per logic tick (from the listing, or hotspots.py: a routine run
a steady number of times a second), trap it, and record the variables the remake must reproduce as each tick
begins (so entry t is the state after t ticks). To drive the game reproducibly, replace the routine that turns
the joystick into a command with one that returns the next scripted command (put in a register's low byte), so
input arrives through the same path and at the same point in the tick as the player's. The remake then runs the
same commands and the two traces are compared tick by tick (tracediff.py, or a check in the remake's language).

Fields are given as name=<address hex>:<type>[*count], types b/B (signed/unsigned byte), h/H (word), l/L (long),
e.g. "x=25f3a:h,y=25f3c:h,anim=25f38:B,table=1d870:H*8". A count gives a list.

    from tracer import TickTracer, Field, commands
    t = TickTracer(m, tick=0x1d72, fields=Field.parse('x=25f3a:h,y=25f3c:h'))
    t.drive(0xcc8, 'd1', commands(seed=11, ticks=500))     # optional
    trace = t.run(500)

Command line:
    tracer.py --game=<profile.py> [--from=<state>] --tick=<hex> --fields="<spec>" <ticks>
              [--input=<routine hex>:<register>] [--seed=n] [--commands=0,1,2,3,4] [--hold=1-40]
              [--max-frames=20000] > trace.json
        --input with --seed: the routine at that address is replaced by one that sets the register's low byte
        to the scripted command for the tick (runs of one command held for 1-40 ticks, chosen from --commands)
"""
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402

SIZES = {'b': 1, 'B': 1, 'h': 2, 'H': 2, 'l': 4, 'L': 4}


class Field:
    def __init__(self, name, addr, kind='H', count=1):
        if kind not in SIZES:
            raise ValueError('type must be one of b B h H l L')
        self.name, self.addr, self.kind, self.count = name, addr, kind, count

    @staticmethod
    def parse(spec):
        out = []
        for item in spec.split(','):
            name, rest = item.split('=')
            addr, kind = rest.split(':')
            count = 1
            if '*' in kind:
                kind, count = kind.split('*')
            out.append(Field(name.strip(), int(addr, 16), kind, int(count)))
        return out

    def read(self, m):
        n = SIZES[self.kind]
        vals = list(struct.unpack('>%d%s' % (self.count, self.kind), m.read(self.addr, n * self.count)))
        return vals[0] if self.count == 1 else vals


def commands(seed, ticks, choices=(0, 1, 2, 3, 4), hold=(1, 40)):
    """A reproducible command sequence: runs of one command held for hold[0]-hold[1] ticks."""
    rnd = random.Random(seed)
    out = []
    while len(out) < ticks:
        out += [rnd.choice(choices)] * rnd.randint(*hold)
    return out[:ticks]


class TickTracer:
    def __init__(self, m, tick, fields):
        self.m, self.tick_addr, self.fields = m, tick, fields
        self.trace = []
        self.ticks = 0
        self.sequence = None
        m.trap(tick, self._on_tick)

    def state(self):
        return {f.name: f.read(self.m) for f in self.fields}

    def drive(self, routine, register, sequence):
        """Replace the input routine at `routine` with one setting `register`'s low byte to a command and
        returning. The command is sequence[k], k the number of calls of the tick routine so far: right for a
        game that reads input before calling its tick routine in each pass (as Wreckers does); a game that
        reads it inside the tick gets the command one entry later."""
        self.sequence = sequence

        def command(m):
            t = self.ticks
            c = sequence[t] if 0 <= t < len(sequence) else 0
            m.reg(register, (m.reg(register) & ~0xff) | (c & 0xff))
        self.m.replace(routine, command)

    def _on_tick(self, m):
        self.trace.append(self.state())
        self.ticks += 1
        return False

    def run(self, ticks, max_frames=20000):
        """Run until `ticks` ticks have begun after the first; returns the trace: entry t is the state as tick
        t began (entry 0 the state when tracing started)."""
        start = self.m.frame
        while self.ticks <= ticks and self.m.frame - start < max_frames:
            self.m.run_frames(1)
        return self.trace[:ticks + 1]


def main(argv):
    args, opts = options(argv)
    if len(args) != 1 or 'game' not in opts or 'tick' not in opts or 'fields' not in opts:
        print(__doc__)
        return 2
    m = Game(opts['game']).machine(opts.get('from'))
    m.joy = 0
    ticks = int(args[0])
    t = TickTracer(m, int(opts['tick'], 16), Field.parse(opts['fields']))
    seq = None
    if 'input' in opts:
        routine, register = opts['input'].split(':')
        choices = tuple(int(c) for c in opts.get('commands', '0,1,2,3,4').split(','))
        hold = tuple(int(h) for h in opts.get('hold', '1-40').split('-'))
        seq = commands(int(opts.get('seed', 0)), ticks, choices, hold)
        t.drive(int(routine, 16), register, seq)
    trace = t.run(ticks, int(opts.get('max-frames', 20000)))
    json.dump({'tick': opts['tick'], 'fields': opts['fields'], 'seed': opts.get('seed'), 'commands': seq,
               'trace': trace}, sys.stdout)
    sys.stderr.write('%d ticks in %d frames\n' % (len(trace) - 1, m.frame))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
