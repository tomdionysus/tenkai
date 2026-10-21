"""Paula (Amiga audio): capture a running machine's audio register writes and mix them to a WAV file.

The machine (amiga.py) keeps Paula's registers but makes no sound. Capture records every write to AUD0-3
(LCH, LCL, LEN, PER, VOL) and DMACON with its time (frame and scanline), plus, after each frame, a copy of
the memory each channel points at (so sample data a replayer rewrites, such as a pulse-width wave, is heard as
it was). mix() then plays the log through a model of Paula's DMA: a channel latches its pointer and length
when its DMA is switched on and again each time it reaches the end of the block (so a pointer written while it
plays takes effect at the next loop, as on the hardware); period and volume take effect at once.

Units: period in Paula clocks (PAL 3546895 Hz, NTSC 3579545 Hz), so a sample plays at clock / period bytes
a second; volume 0-64; length in words. Channels 0 and 3 are left, 1 and 2 right.

    from paula import Capture, mix, write_wav
    cap = Capture(m)                   # m: amiga.Amiga; starts logging now
    cap.run(500)                       # run 500 frames, logging
    left_right = mix(cap.events, cap.memory, rate=44100)
    write_wav('out.wav', left_right, 44100, channels=2)
    cap.save('log.json')               # the register log and memory copies, for mixing later

Command line:
    paula.py pcm <raw file> <out.wav> (--rate=N | --period=N [--clock=pal|ntsc]) [--offset=N --length=N]
        8-bit signed PCM (Amiga samples) to a WAV at the given rate or the rate a period plays at.
    paula.py mix <log.json> <out.wav> [--rate=44100] [--mono] [--channels=0123]
        A saved capture to a WAV.
"""
import array
import bisect
import json
import struct
import sys

PAL = 3546895          # Paula clock (PAL): the colour clock, half the 68000's 7.09379 MHz
NTSC = 3579545
CPU_PAL = 7093790
LINE_CYCLES = 454      # CPU cycles a scanline in amiga.py
FRAME_LINES = 313
MIN_PERIOD = 124       # DMA cannot fetch faster than this


def period_to_rate(period, clock=PAL):
    """Sample rate (Hz) a channel plays at for a period."""
    return clock / period


def write_wav(path, samples, rate, channels=1):
    """16-bit PCM WAV. samples: ints (-32768..32767), interleaved if channels > 1."""
    data = array.array('h', (max(-32768, min(32767, int(s))) for s in samples))
    if sys.byteorder == 'big':
        data.byteswap()
    raw = data.tobytes()
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(raw)) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<IHHIIHH', 16, 1, channels, int(rate), int(rate) * channels * 2,
                                      channels * 2, 16))
        f.write(b'data' + struct.pack('<I', len(raw)) + raw)


def write_pcm8_wav(path, data, rate):
    """Amiga 8-bit signed PCM as an 8-bit WAV (unsigned, as WAV requires) at the given rate, unchanged."""
    raw = bytes((b + 128) & 0xff for b in data)
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(raw) + (len(raw) & 1)) + b'WAVE')
        f.write(b'fmt ' + struct.pack('<IHHIIHH', 16, 1, 1, int(round(rate)), int(round(rate)), 1, 8))
        f.write(b'data' + struct.pack('<I', len(raw)) + raw + (b'\x80' if len(raw) & 1 else b''))


def stats(samples, channels=1):
    """Peak, RMS and the length of non-silent sound (first to last sample above 1% of full scale)."""
    n = len(samples) // channels
    peak = max((abs(s) for s in samples), default=0)
    rms = (sum(s * s for s in samples) / len(samples)) ** 0.5 if samples else 0
    loud = [i // channels for i, s in enumerate(samples) if abs(s) > 327]
    return {'frames': n, 'peak': peak, 'rms': round(rms, 1),
            'first': loud[0] if loud else None, 'last': loud[-1] if loud else None}


# ---- capture ----

AUD_REGS = {0x0: 'lch', 0x2: 'lcl', 0x4: 'len', 0x6: 'per', 0x8: 'vol'}


class Capture:
    """Log Paula register writes of a running amiga.Amiga. Times are CPU cycles from the start of the capture
    (frame * 313 + line) * 454, to the scanline."""

    def __init__(self, m):
        self.m = m
        self.events = []          # (cycle, register offset, value): 0x96 DMACON, 0xa0-0xd8 AUDx
        self.snapshots = []       # (cycle, address, bytes) after each frame, for each channel's block
        self.frame0 = m.frame
        self._orig = m._custom_write
        m._custom_write = self._write

    def now(self):
        return ((self.m.frame - self.frame0) * FRAME_LINES + self.m.line) * LINE_CYCLES

    def _write(self, offset, size, value):
        r = offset & 0xffe
        if r == 0x096 or 0xa0 <= r < 0xe0:
            v = ((value << 8) | value) & 0xffff if size == 1 else value & 0xffff
            self.events.append((self.now(), r, v))
        self._orig(offset, size, value)

    def _read(self, addr, n):
        return self.m.read(addr, n)

    def stop(self):
        self.m._custom_write = self._orig

    def _snapshot(self):
        c = self.m.custom
        t = ((self.m.frame - self.frame0) * FRAME_LINES) * LINE_CYCLES
        for ch in range(4):
            base = (0xa0 + 16 * ch) >> 1
            lc = ((c[base] << 16) | c[base + 1]) & 0x7fffe
            n = (c[base + 2] or 0x10000) * 2
            if lc and n <= 0x20000:
                data = self.m.read(lc, n)
                last = self._last.get(lc)
                if last is None or last != data:
                    self.snapshots.append((t, lc, data))
                    self._last[lc] = data

    def run(self, frames, each=None):
        """Run frames, copying each channel's sample block after every frame. each(m, frame) is called after
        each frame (to change input, trigger a sound...)."""
        if not hasattr(self, '_last'):
            self._last = {}
            self._snapshot()
        for i in range(frames):
            self.m.run_frames(1)
            self._snapshot()
            if each:
                each(self.m, i)

    def memory(self, addr, n, t):
        """The bytes [addr, addr + n) as they were at cycle t: the latest copy taken at or before t that covers
        them (the earliest if none is that old), else the machine's memory now."""
        if getattr(self, '_index_len', -1) != len(self.snapshots):
            self._index = {}
            for ts, a, data in self.snapshots:
                self._index.setdefault(a, ([], []))
                self._index[a][0].append(ts)
                self._index[a][1].append(data)
            self._index_len = len(self.snapshots)
        hit = self._index.get(addr)
        if hit and n <= len(hit[1][0]):
            i = max(0, bisect.bisect_right(hit[0], t) - 1)
            if n <= len(hit[1][i]):
                return hit[1][i][:n]
        best = None
        for (ts, a, data) in self.snapshots:
            if a <= addr and addr + n <= a + len(data):
                if best is None or ts <= t:
                    best = data[addr - a:addr - a + n]
                if ts > t:
                    break
        return best if best is not None else self._read(addr, n)

    def save(self, path):
        json.dump({'events': self.events,
                   'snapshots': [(t, a, d.hex()) for t, a, d in self.snapshots]}, open(path, 'w'))


class SavedCapture:
    """A capture loaded from Capture.save()."""

    def __init__(self, path):
        d = json.load(open(path))
        self.events = [tuple(e) for e in d['events']]
        self.snapshots = [(t, a, bytes.fromhex(h)) for t, a, h in d['snapshots']]

    memory = Capture.memory

    def _read(self, addr, n):
        return bytes(n)


def frames_of(events, cycle_per_frame=FRAME_LINES * LINE_CYCLES):
    """The register log grouped per frame: [{frame, dmacon writes, per-channel register values after it}]."""
    out = []
    regs = [{'lc': 0, 'len': 0, 'per': 0, 'vol': 0} for _ in range(4)]
    dma = 0
    cur = None
    for t, r, v in events:
        f = t // cycle_per_frame
        if cur is None or cur['frame'] != f:
            cur = {'frame': f, 'dmacon': [], 'writes': []}
            out.append(cur)
        if r == 0x96:
            cur['dmacon'].append(v)
            dma = dma | (v & 0x7fff) if v & 0x8000 else dma & ~v
        else:
            ch, k = (r - 0xa0) >> 4, AUD_REGS.get((r - 0xa0) & 0xf)
            if k:
                cur['writes'].append((ch, k, v))
        cur['dma'] = dma & 0xf
    return out


# ---- mixing ----

class _Channel:
    __slots__ = ('lc', 'len', 'per', 'vol', 'on', 'data', 'pos')

    def __init__(self):
        self.lc = self.len = self.per = self.vol = 0
        self.on = False
        self.data = None
        self.pos = 0.0


def mix(events, memory, rate=44100, stereo=True, clock=PAL, cpu=CPU_PAL, channels=(0, 1, 2, 3),
        start=0, end=None, gain=1.0):
    """Mix a register log to 16-bit samples (interleaved left, right if stereo).
    events: (cycle, register, value) sorted by cycle. memory(addr, n, cycle) -> bytes.
    start, end: the stretch to render, in cycles (end defaults to one frame after the last event)."""
    if end is None:
        end = (events[-1][0] if events else 0) + FRAME_LINES * LINE_CYCLES
    ch = [_Channel() for _ in range(4)]
    total = int((end - start) * rate / cpu)
    left = [0.0] * total
    right = [0.0] * total if stereo else left
    scale = gain * 64.0 / 64        # a full-scale sample at volume 64 = 128 * 64 = 8192 per channel

    def latch(c, t):
        n = (c.len or 0x10000) * 2
        raw = memory(c.lc & 0x7fffe, n, t)
        c.data = array.array('b', raw)
        c.pos = 0.0

    def render(i0, i1, t):
        for k in channels:
            c = ch[k]
            if not c.on or c.data is None or c.vol == 0 or i1 <= i0:
                continue
            per = max(c.per, MIN_PERIOD) if c.per else 65536
            step = clock / per / rate
            vol = min(c.vol, 64) * scale
            buf = left if (k in (0, 3) or not stereo) else right
            data, pos, n = c.data, c.pos, len(c.data)
            for i in range(i0, i1):
                buf[i] += data[int(pos)] * vol
                pos += step
                if pos >= n:
                    pos -= n
                    tt = start + i * cpu / rate
                    latch(c, tt)
                    data, n = c.data, len(c.data)
                    if pos >= n:
                        pos = 0.0
            c.pos = pos

    i = 0
    for t, r, v in events:
        if t > end:
            break
        j = max(0, min(total, int((t - start) * rate / cpu)))
        if j > i:
            render(i, j, t)
            i = j
        if r == 0x96:
            for k in range(4):
                if v & (1 << k):
                    c = ch[k]
                    if v & 0x8000:
                        if not c.on:
                            c.on = True
                            latch(c, t)
                    else:
                        c.on = False
        elif 0xa0 <= r < 0xe0:
            k, reg = (r - 0xa0) >> 4, (r - 0xa0) & 0xf
            c = ch[k]
            if reg == 0x0:
                c.lc = (v << 16) | (c.lc & 0xffff)
            elif reg == 0x2:
                c.lc = (c.lc & 0xffff0000) | v
            elif reg == 0x4:
                c.len = v
            elif reg == 0x6:
                c.per = v
            elif reg == 0x8:
                c.vol = v & 0x7f
    if total > i:
        render(i, total, end)
    if stereo:
        out = [0] * (2 * total)
        out[0::2] = [int(x) for x in left]
        out[1::2] = [int(x) for x in right]
        return out
    return [int(x) for x in left]


def _opts(argv):
    return dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in argv if a.startswith('--')), \
        [a for a in argv if not a.startswith('--')]


def main():
    opts, args = _opts(sys.argv[1:])
    if not args:
        print(__doc__)
        return
    if args[0] == 'pcm':
        data = open(args[1], 'rb').read()
        off = int(opts.get('offset', '0'), 0)
        n = int(opts.get('length', str(len(data) - off)), 0)
        data = array.array('b', data[off:off + n])
        if 'period' in opts:
            rate = period_to_rate(int(opts['period'], 0), NTSC if opts.get('clock') == 'ntsc' else PAL)
        else:
            rate = float(opts['rate'])
        write_pcm8_wav(args[2], data, rate)
        print('%s: %d bytes at %.1f Hz (%.2f s)' % (args[2], len(data), rate, len(data) / rate))
    elif args[0] == 'mix':
        cap = SavedCapture(args[1])
        rate = int(opts.get('rate', '44100'))
        stereo = 'mono' not in opts
        chans = tuple(int(c) for c in opts.get('channels', '0123'))
        out = mix(cap.events, cap.memory, rate=rate, stereo=stereo, channels=chans)
        write_wav(args[2], out, rate, 2 if stereo else 1)
        print(args[2], stats(out, 2 if stereo else 1))


if __name__ == '__main__':
    main()
