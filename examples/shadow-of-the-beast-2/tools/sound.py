"""Shadow of the Beast II's music and sound effects, rendered from the original's own players and samples.

Every sound is made by running the game's own code in the Amiga kit's emulator and mixing what it writes to Paula
(`paula.Capture`, `paula.mix`: 44,100 Hz, 16 bits, channels 0 and 3 left, 1 and 2 right). The players are run on
their own (`replayer.Standalone`: the player, its module and its samples loaded where the game loads them, a
vertical blank handler calling the play routine 50 times a second); the intro's sounds are taken from the game
itself run from the boot. See notes/sound.md for the players, their data and when the game plays what.

    data/sound/music/<name>.flac     stereo: the tunes (from the start of their first row) and the intro's sounds
    data/sound/effects/<name>.flac   mono: each effect as it sounds on its own Paula channel
    data/sound/sounds.json

sounds.json (compact):

    { "rate": 44100,
      "music": { <name>: { "file": "music/<name>.flac", "samples": n,
                           "loop": { "start": s, "end": e } | null,    (sample frames: play [0, end), then [start, end)
                                                                         again and again; null: plays once)
                           "module": file number, "tune": n | null, "plays": text } },
      "effects": { <name>: { "file": "effects/<name>.flac", "samples": n, "number": the game's effect number,
                             "channels": the Paula channels the game plays it on (0 and 3 are on the left, 1
                                         and 2 on the right; [] when nothing asks for it),
                             "loop": { "start": s, "end": e } | null, "triggers": [text, ...] } },
      "channels": text }   (how effects and music share Paula's channels)

The rendering runs the players in the kit's emulator (seconds for the tunes and effects); the intro runs the game
from the boot (minutes, at low priority). The FLAC files are made by the flac tool (`flac --best`, at low
priority) from the rendered PCM, and each is decoded again and checked to be that PCM bit for bit. A tune that
loops ends at its loop's end (nothing after it is ever heard).

    ../../tools/amiga/.venv/bin/python -I tools/sound.py [--no-intro] [--only=<name>,...] [--wav=<folder>]
    ../../tools/amiga/.venv/bin/python -I tools/sound.py --check [--frames=1500]
        runs the game in play in the first place (build/states/go600.state), captures what it writes to Paula and
        compares it, row by row of the tune, with the rendering of the same tune
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)
KIT = os.path.join(GAME, '..', '..', 'tools', 'amiga', 'tools')
sys.path.insert(0, HERE)
sys.path.insert(0, KIT)
sys.path.insert(0, os.path.join(KIT, 'sound'))
sys.path.insert(0, os.path.join(KIT, 'emu'))
import files  # noqa: E402
import paula  # noqa: E402
import runonce  # noqa: E402

DATA = os.path.join(GAME, 'data', 'sound')
RATE = 44100
FRAME = paula.FRAME_LINES * paula.LINE_CYCLES       # CPU cycles a frame (the vertical blank's period)


def cycles_to_samples(cycles):
    return int(cycles * RATE / paula.CPU_PAL)


# ---- the game's files ----

_FILES = {}


def game_file(n):
    """File n of the game's file table, unpacked as the game unpacks it."""
    if n not in _FILES:
        disks = [open(p, 'rb').read() for p in files.DISKS]
        _, disk, offset, size, run = files.table()[n]
        data = disks[disk][offset:offset + size]
        _FILES[n] = runonce.unpack(data) if run else (files.unpack_any(data) or data)
    return _FILES[n]


# ---- the players ----

class ModulePlayer:
    """One of the game's two builds of its Soundtracker-style player (files 13 and 6) with its module and effect
    samples, where the game loads them. Tunes are stretches of the module's song: (first position, the position
    that ends it, the position it goes back to)."""

    def __init__(self, name, player, base, play, module, module_at, samples, v):
        self.name, self.player, self.base, self.play = name, player, base, play
        self.module, self.module_at, self.samples = module, module_at, samples
        self.v = v        # the player's variables and routines

    def standalone(self):
        from replayer import Standalone
        poke = [(self.module_at, game_file(self.module))] + [(at, game_file(n)) for n, at in self.samples]
        s = Standalone(game_file(self.player), self.base, self.play, stack=0xff0, poke=poke)
        return s

    def start(self, s, tune):
        """Initialise the player with interrupts off (as the game does, before it lets the vertical blank call
        the play routine), the tune asked for, PAL timing."""
        m = s.m
        v = self.v
        m.write(v['ntsc'], b'\0')
        m.write(v['speed'], bytes([v.get('speed0', m.read(v['speed'], 1)[0])]))
        # jsr init; move.w #$2000,sr; bra.s *
        m.write(s.caller, bytes.fromhex('4eb9%08x46fc200060fe' % self.base))
        m.start(s.caller, sr=0x2700, sp=s.stack)
        m.run_frames(1)
        if tune:
            m.write(v['tune'], bytes([tune]))


GAME_PLAYER = ModulePlayer(
    'disk2', player=13, base=0xEB7E, play=0xED04, module=14, module_at=0xF920,
    samples=[(15, 0x26488), (16, 0x27BC2), (17, 0x28AB2)],
    v={'tune': 0xF3C6, 'ntsc': 0xF3C3, 'speed': 0xF3C4, 'speed0': 5, 'row_routine': 0xF060, 'pos': 0xF36E,
       'row': 0xF36A, 'requests': 0xF66E, 'effects': 0xF6D0,
       'tunes': {1: (0x00, 0x04, 0x01), 2: (0x04, 0x0F, 0x05), 3: (0x0F, 0x1A, 0x11), 4: (0x1A, 0x29, 0x1C)}})

DISK1_PLAYER = ModulePlayer(
    'disk1', player=6, base=0xF38A, play=0xF512, module=7, module_at=0x1013A,
    samples=[(8, 0x2AF4A), (9, 0x2C7B6), (10, 0x2D6A6)],
    v={'tune': 0xFBD4, 'ntsc': 0xFBD1, 'speed': 0xFBD2, 'row_routine': 0xF86C, 'pos': 0xFB7C, 'row': 0xFB78,
       'requests': 0xFE88, 'effects': 0xFEEA,
       'tunes': {1: (0x00, 0x03, 0x00), 2: (0x04, 0x0C, 0x04), 3: (0x0D, 0x13, 0x0D), 4: (0x14, 0x20, 0x14)}})


def capture_rows(s, row_routine, pos, row):
    """A Paula capture of s's machine that also records, each time the player starts a row, the cycle and the
    row's (position, row)."""
    cap = paula.Capture(s.m)
    rows = []

    def at_row(m):
        rows.append((((m.frame - cap.frame0) * paula.FRAME_LINES + m.line) * paula.LINE_CYCLES,
                     m.long(pos), m.long(row) // 16))
        return False
    s.m.trap(row_routine, at_row)
    return cap, rows


def render_tune(player, tune):
    """(stereo samples, loop or None, the rows) for one of a module player's tunes, from its first row to the
    first row it goes back to on its second time round."""
    first, end, back = player.v['tunes'][tune]
    s = player.standalone()
    player.start(s, tune)
    cap, rows = capture_rows(s, player.v['row_routine'], player.v['pos'], player.v['row'])
    loop_at = None
    while True:
        cap.run(50)
        starts = [r[0] for r in rows if r[1] == back and r[2] == 0]
        if len(starts) >= 2:
            loop_at = starts[:2]
            break
        if len(rows) > 64 * 128:
            raise RuntimeError('tune %d does not come round' % tune)
    t0 = next(r[0] for r in rows if r[1] == first and r[2] == 0)
    samples = paula.mix(cap.events, cap.memory, rate=RATE, start=t0, end=loop_at[1])
    loop = {'start': cycles_to_samples(loop_at[0] - t0), 'end': cycles_to_samples(loop_at[1] - t0)}
    return samples, loop, [(t - t0, p, r) for t, p, r in rows if t0 <= t < loop_at[1]]


def render_gameover():
    """The game over tune: player file 48 at $F0C6 (play $F16A) with module file 49 at $F57C and the samples of
    file 50 at $70400. It plays its song once and clears its 'playing' byte ($F57A); rendered to then and two
    seconds on, as the game leaves it sounding while it goes back to the title."""
    from replayer import Standalone
    s = Standalone(game_file(48), 0xF0C6, 0xF16A, stack=0xff0,
                   poke=[(0xF57C, game_file(49)), (0x70400, game_file(50))])
    s.m.write(0xF57B, b'\0')
    s.m.write(s.caller, bytes.fromhex('4eb9%08x46fc200060fe' % 0xF0C6))
    s.m.start(s.caller, sr=0x2700, sp=s.stack)
    s.m.run_frames(1)
    cap, rows = capture_rows(s, 0xF2CC, 0xF52C, 0xF528)
    while s.m.read(0xF57A, 1)[0]:
        cap.run(1)
    end = (s.m.frame - cap.frame0) * FRAME
    cap.run(100)
    t0 = rows[0][0]
    return paula.mix(cap.events, cap.memory, rate=RATE, start=t0, end=end + 100 * FRAME), None


def render_effect(player, number, channel):
    """(mono samples, loop or None) for one of the player's effects asked for on a channel (the request byte
    set to $80 + the number, as the game does), the music stopped. An effect whose sound never ends (its
    record's last flag set, as number 9's is) is rendered for four seconds with a loop over whole cycles of its
    pitch, at the place where the sound is most alike."""
    s = player.standalone()
    player.start(s, 0)
    req = player.v['requests'] + 14 * channel
    cap = paula.Capture(s.m)
    s.m.write(req, bytes([0x80 | number]))
    cap.run(2)
    frames = 2
    while s.m.read(req + 2, 1)[0] and frames < 200:
        cap.run(1)
        frames += 1
    if frames < 200:
        cap.run(1)
        return paula.mix(cap.events, cap.memory, rate=RATE, stereo=False, channels=(channel,),
                         end=(frames + 1) * FRAME), None
    samples = paula.mix(cap.events, cap.memory, rate=RATE, stereo=False, channels=(channel,), end=frames * FRAME)
    a = 25 * FRAME
    start = cycles_to_samples(a)
    probe = 256
    best = None
    for k in range(40, 175, 4):
        e = cycles_to_samples(a + k * FRAME)
        if e + probe > len(samples):
            break
        d = sum((samples[start + i] - samples[e + i]) ** 2 for i in range(probe))
        if best is None or d < best[0]:
            best = (d, e)
    return samples[:best[1]], {'start': start, 'end': best[1]}


def render_intro(log=print):
    """The intro's sounds as the game plays them: the game run from the boot, captured from the frame its second
    part has loaded (frame 886) to the next load (2,518), where the intro ends. Its sounds are the first stage's
    samples and the intro's, played by the intro's script ($AF4: sample, channel, repeats, volume; $B6E: a
    volume slide) through $1D60-$1D84 and the audio interrupt ($1340)."""
    import beast
    m = beast.machine(lambda text: None)
    while not any(entry[2] == 0x2ADA4 for entry in m.loads):
        m.run_frames(1)
    first = m.frame
    log('  intro: its second part loaded at frame %d' % first)
    cap = paula.Capture(m)
    while not any(entry[2] == 0x73B80 for entry in m.loads):
        cap.run(10)
        if (m.frame - first) % 500 < 10:
            log('  intro: frame %d' % m.frame)
    end = (m.frame - cap.frame0) * FRAME
    return paula.mix(cap.events, cap.memory, rate=RATE, end=end), first


# ---- what is rendered, and when the game plays it ----

TUNES = [
    # name, player, tune, what
    ('title', GAME_PLAYER, 1, 'the title screen (with the music option on), and in play when the game starts it '
                              'again (see notes/sound.md)'),
    ('tune2', GAME_PLAYER, 2, 'places on disk 2 the game moves to by transitions 7 and 10, the place of file 25, '
                              'and parts of the places of files 30 and 45 (see notes/sound.md)'),
    ('tune3', GAME_PLAYER, 3, 'started by creatures (their scripts in the places of files 21, 27 and 30) when they '
                              'come for the hero; the place goes back to its own tune after'),
    ('karamoon', GAME_PLAYER, 4, 'the land of Karamoon (the first place) from the start of play, and the places '
                                 'that share its tune, whenever the hero comes back to them'),
    ('disk1-tune1', DISK1_PLAYER, 1, 'the place on disk 1 (file 0), from its start'),
    ('disk1-tune2', DISK1_PLAYER, 2, 'the place on disk 1, in its parts its code switches to it'),
    ('disk1-tune3', DISK1_PLAYER, 3, 'the place on disk 1, in its parts its code switches to it'),
    ('disk1-tune4', DISK1_PLAYER, 4, 'the place on disk 1, in its parts its code switches to it'),
]

EFFECTS = [
    # number, the channel rendered on, the channels the game asks for it on, name, what asks for it
    (1, 1, [], 'effect-01', ['nothing found asks for it']),
    (2, 1, [1], 'pickup', ['the hero picks up one of the things lying about']),
    (3, 1, [1], 'item', ['an item goes into a slot of the panel']),
    (4, 1, [1], 'effect-04', ['the hero is given 40 energy with a knock back, heard only when his energy is already '
                              '80 or more (else hurt replaces it)', 'creatures\' scripts (the place on disk 1)']),
    (5, 1, [1], 'throw-heavy', ['the hero throws his heavier weapon']),
    (6, 1, [1], 'throw', ['the hero throws his weapon', 'creatures\' scripts (places of files 0, 21, 30, 45)']),
    (7, 1, [1], 'effect-07', ['a creature\'s script (the place on disk 1)']),
    (8, 1, [1], 'hurt', ['the hero\'s energy changes (a hit, or energy given)']),
    (9, 1, [1], 'hum', ['creatures\' scripts (places of files 27 and 0); it sounds until the place\'s code '
                        'stops it']),
    (10, 1, [1], 'effect-10', ['creatures\' scripts (the place on disk 1)']),
    (11, 1, [1], 'hit', ['the hero\'s weapon hits a creature that is not killed by it']),
    (12, 1, [1], 'effect-12', ['six things are scattered on the ground at once',
                               'creatures\' scripts (places of files 21, 27, 30, 45)']),
    (13, 0, [0], 'effect-13', ['a creature\'s script (the place on disk 1)']),
    (14, 2, [2, 1], 'effect-14', ['in places of type 2, the hero\'s feet low in their tile, with an energy change '
                                  '(channel 2)', 'creatures\' scripts (place of file 30, channel 1)']),
    (15, 1, [1], 'effect-15', ['creatures\' scripts (places of files 0, 21, 27, 45)']),
]

CHANNELS = ('An effect is asked for on one Paula channel (nearly all on channel 1, on the right; effect 14 also on '
            'channel 2, right, and 13 on channel 0, left). While it sounds the music writes nothing to that '
            'channel (its notes go on being read, unheard); when the effect ends the channel is the music\'s again '
            'from its next note. Another request on the same channel cuts the effect playing there and starts the '
            'new one. The music plays at volume 40 of 64 at most, the effects at up to 64.')


# ---- FLAC ----

def write_flac(path, samples, channels, work):
    """Encode 16-bit samples (interleaved when stereo) at RATE with the flac tool (--best), then decode the file
    back and check it is the same PCM, bit for bit."""
    import subprocess
    wav = os.path.join(work, 'encode.wav')
    paula.write_wav(wav, samples, RATE, channels=channels)
    subprocess.run(['nice', '-n', '19', 'flac', '--best', '--silent', '--force', '-o', path, wav], check=True)
    raw = subprocess.run(['flac', '--decode', '--silent', '--stdout', '--force-raw-format', '--endian=little',
                          '--sign=signed', path], check=True, capture_output=True).stdout
    if raw != struct.pack('<%dh' % len(samples), *[max(-32768, min(32767, int(v))) for v in samples]):
        raise RuntimeError('%s does not decode to what was rendered' % path)


# ---- the check ----

def check(frames, log=print):
    """Run the game in play (go600: the first place, tune 4 playing), capture Paula and the rows its player
    starts; render tune 4 alone; compare the register writes of each frame that starts the same row, and the
    sound mixed over the stretch both cover."""
    import beast
    state = os.path.join(GAME, 'build', 'states', 'go600.state')
    m = beast.resume(state, lambda text: None)

    class Machine:
        pass
    game = Machine()
    game.m = m
    v = GAME_PLAYER.v
    cap, rows = capture_rows(game, v['row_routine'], v['pos'], v['row'])
    cap.run(frames)
    log('  game: %d frames, %d register writes, %d rows (from position %d row %d)' %
        (frames, len(cap.events), len(rows), rows[0][1], rows[0][2]))
    s = GAME_PLAYER.standalone()
    GAME_PLAYER.start(s, 4)
    alone, arows = capture_rows(s, v['row_routine'], v['pos'], v['row'])
    alone.run(9000)

    def per_frame(events):
        # the audio registers, and DMACON's audio bits (the game also switches the display's DMA)
        out = {}
        for t, r, val in events:
            if r == 0x96:
                if not val & 0xf:
                    continue
                val &= 0x800f
            out.setdefault(t // FRAME, []).append((r, val))
        return out
    g, a = per_frame(cap.events), per_frame(alone.events)
    first = {}
    for t, p, r in arows:
        first.setdefault((p, r), t)
    same = differ = 0
    pairs = []
    for t, p, r in rows:
        if (p, r) not in first:
            continue
        ta = first[(p, r)]
        pairs.append((t, ta))
        fg, fa = t // FRAME, ta // FRAME
        for k in range(5):
            wg, wa = g.get(fg + k, []), a.get(fa + k, [])
            if wg == wa:
                same += 1
            else:
                differ += 1
                if differ <= 3:
                    log('  differ at position %d row %d, frame %d after it: game %s, alone %s' % (p, r, k, wg, wa))
    log('  register writes: %d frames the same, %d different (each row and the four frames after it)' %
        (same, differ))
    t0g, t0a = pairs[0]
    span = min(pairs[-1][0] - t0g, pairs[-1][1] - t0a)
    mg = paula.mix(cap.events, cap.memory, rate=RATE, start=t0g, end=t0g + span)
    ma = paula.mix(alone.events, alone.memory, rate=RATE, start=t0a, end=t0a + span)
    # A channel already sounding when the game's capture began is unknown to its mix until the channel is next
    # started; compare from when all four have been started again
    ready = t0g
    for ch in range(4):
        ready = max(ready, next((t for t, r, val in cap.events
                                 if t >= t0g and r == 0x96 and val & 0x8000 and val & (1 << ch)), ready))
    k0 = 2 * cycles_to_samples(ready - t0g)
    n = min(len(mg), len(ma))
    diff = sum(1 for i in range(k0, n) if mg[i] != ma[i])
    log('  mixed: %.1f s compared (from %.2f s, when the game has started all four channels again): %d of %d '
        'sample values differ' % ((n - k0) / 2 / RATE, k0 / 2 / RATE, diff, n - k0))
    return same, differ, diff


# ---- main ----

def main(argv):
    opts = dict((a[2:].split('=', 1) + [''])[:2] for a in argv if a.startswith('--'))
    known = {'check', 'frames', 'only', 'wav', 'no-intro'}
    if set(opts) - known or [a for a in argv if not a.startswith('--')]:
        print(__doc__)
        return 2
    if 'check' in opts:
        check(int(opts.get('frames') or 1500))
        return 0
    only = set(opts['only'].split(',')) if opts.get('only') else None
    wav = opts.get('wav')
    work = os.path.join(GAME, 'build', 'sound')
    os.makedirs(work, exist_ok=True)
    os.makedirs(os.path.join(DATA, 'music'), exist_ok=True)
    os.makedirs(os.path.join(DATA, 'effects'), exist_ok=True)
    out_path = os.path.join(DATA, 'sounds.json')
    table = json.load(open(out_path)) if os.path.exists(out_path) and only else \
        {'rate': RATE, 'music': {}, 'effects': {}, 'channels': CHANNELS}

    def save(kind, name, samples, channels, entry):
        path = os.path.join(DATA, kind, name + '.flac')
        write_flac(path, samples, channels, work)
        if wav:
            os.makedirs(wav, exist_ok=True)
            paula.write_wav(os.path.join(wav, name + '.wav'), samples, RATE, channels=channels)
        entry = dict({'file': kind + '/' + name + '.flac', 'samples': len(samples) // channels}, **entry)
        table[kind][name] = entry
        loop = entry.get('loop')
        if loop and entry['samples'] > loop['end'] + RATE:
            raise RuntimeError('%s runs on past its loop' % name)
        print('%s/%s: %.2f s%s' % (kind, name, entry['samples'] / RATE,
                                   ', loop %d-%d' % (loop['start'], loop['end']) if loop else ''))

    for name, player, tune, what in TUNES:
        if only and name not in only:
            continue
        samples, loop, _ = render_tune(player, tune)
        save('music', name, samples, 2, {'loop': loop, 'module': player.module, 'tune': tune, 'plays': what})
    if not only or 'gameover' in only:
        samples, loop = render_gameover()
        save('music', 'gameover', samples, 2,
             {'loop': None, 'module': 49, 'tune': None,
              'plays': 'the game over: the hero has died (with the title\'s game over option on), over its picture, '
                       'once; then the title'})
    if (not only or 'intro' in only) and 'no-intro' not in opts:
        samples, first = render_intro()
        save('music', 'intro', samples, 2,
             {'loop': None, 'module': None, 'tune': None,
              'plays': 'the intro (the storm and the cottage): from its first frame, %d frames after the boot, to '
                       'its end' % first})
    for number, channel, channels, name, triggers in EFFECTS:
        if only and name not in only:
            continue
        samples, loop = render_effect(GAME_PLAYER, number, channel)
        save('effects', name, samples, 1,
             {'number': number, 'channels': channels, 'loop': loop, 'triggers': triggers})
    # The place on disk 1 has its own build of the player; its effects are the same but for 14, whose sample there
    # is file 8's
    if not only or 'effect-14-disk1' in only:
        samples, loop = render_effect(DISK1_PLAYER, 14, 2)
        save('effects', 'effect-14-disk1', samples, 1,
             {'number': 14, 'channels': [2, 1], 'loop': loop,
              'triggers': ['as effect-14, in the place on disk 1 (its sample is that place\'s own)']})
    table['channels'] = CHANNELS
    json.dump(table, open(out_path, 'w'), separators=(',', ':'))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
