"""Run a game's sound driver on its own in the emulated Amiga and record what it plays.

Most Amiga game music is an executable replayer: a block of code with a jump table (init a tune, play one tick,
stop, start an effect, ...) followed by its data, called by the game from the vertical blank interrupt. Rather
than decode its format first, load just that block where the game loads it, install a vertical blank handler
that calls its play entry 50 times a second, call its init entry with the registers the game passes, and capture
Paula's registers (paula.Capture) while it runs. The capture mixes to a WAV through a model of Paula's DMA. This
renders any replayer, known format or not, exactly as the game would play it; Wreckers' David Whittaker driver
was rendered this way (local/wreckers/tools/sounds.py), and the game's own register stream for a tune equalled
the standalone driver's frame for frame.

    from replayer import Standalone
    s = Standalone(blob, base=0x4c12a, play=0x4c138)
    s.call(0x4c12a, d0=0)                     # init tune 0
    cap = s.capture(frames=3000, until=None)  # or until=lambda m: not m.read(flag, 1)[0]
    cap.save('tune0.log.json')

The handler and the caller sit at fixed low addresses (default $1000 and $1100), which must not overlap the
driver. A driver that also needs the game's variables (a pointer to sample data set by the game, a flag) can be
given them with poke=[(address, bytes)].

Command line:
    replayer.py <file> <base hex> --play=<hex> --call=<hex> [--d0=n --d1=n ...] [--frames=3000] <out.wav>
                [--skip=hex] [--length=hex] [--until-zero=<hex>] [--log=<log.json>] [--rate=44100]
        <file>: the driver block (or a disk image with --skip/--length to cut it out); --call: the entry to call
        first (init tune, start effect) with the registers given; --until-zero: stop when the byte at that
        address becomes 0 (a "playing" flag), checked every 50 frames, else after --frames
"""
import os
import struct
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401


class Standalone:
    def __init__(self, blob, base, play, handler=0x1100, caller=0x1000, stack=0x7f000, poke=()):
        from amiga import Amiga
        self.m = Amiga(b'')
        self.base, self.play = base, play
        self.caller, self.stack = caller, stack
        self.m.load_image(base, blob)
        for addr, data in poke:
            self.m.write(addr, data)
        # movem.l d0-d7/a0-a6,-(sp); jsr play; movem.l (sp)+,d0-d7/a0-a6; move.w #$20,INTREQ; rte
        self.m.write(handler, bytes.fromhex('48e7fffe' + '4eb9%08x' % play + '4cdf7fff' + '33fc002000dff09c' + '4e73'))
        self.m.write(0x6c, struct.pack('>I', handler))          # level 3 autovector
        self.m.intena = 0x4020                                  # master enable + vertical blank
        self.m.dmacon = 0x0200

    def call(self, entry, **regs):
        """Call an entry point (jsr entry, then loop forever with interrupts open) with registers set."""
        self.m.write(self.caller, bytes.fromhex('4eb9%08x' % entry + '60fe'))
        self.m.start(self.caller, sp=self.stack, **regs)

    def capture(self, frames=3000, until=None, step=50):
        """Run up to `frames` frames capturing Paula, stopping early (plus `step` more frames) once until(m)."""
        import paula
        cap = paula.Capture(self.m)
        done = 0
        while done < frames:
            cap.run(step)
            done += step
            if until and until(self.m):
                cap.run(step)
                break
        return cap


def main(argv):
    import paula
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in argv if a.startswith('--') and '=' in a)
    if len(args) != 3 or 'play' not in opts or 'call' not in opts:
        print(__doc__)
        return 2
    data = open(args[0], 'rb').read()
    skip = int(opts.get('skip', '0'), 16)
    blob = data[skip:skip + int(opts['length'], 16)] if 'length' in opts else data[skip:]
    s = Standalone(blob, int(args[1], 16), int(opts['play'], 16))
    regs = {k: int(v, 0) for k, v in opts.items() if k[:1] in 'da' and k[1:].isdigit()}
    s.call(int(opts['call'], 16), **regs)
    flag = int(opts['until-zero'], 16) if 'until-zero' in opts else None
    cap = s.capture(int(opts.get('frames', 3000)), (lambda m: not m.read(flag, 1)[0]) if flag is not None else None)
    rate = int(opts.get('rate', 44100))
    if 'log' in opts:
        cap.save(opts['log'])
    samples = paula.mix(cap.events, cap.memory, rate=rate)
    paula.write_wav(args[2], samples, rate, channels=2)
    st = paula.stats(samples, 2)
    print('%s: %d frames, %d register writes; %s' % (args[2], cap.m.frame - cap.frame0, len(cap.events), st))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
