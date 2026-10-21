"""Wreckers' sound: the sound driver (disk sectors 624-753, loaded at $4C12A) and the title's music file (title
file 3, sectors 754-863, at $140B2). See notes/sound.md.

    ../../tools/amiga/.venv/bin/python -I tools/sounds.py tables          # print the effect, sample and tune tables
    ../../tools/amiga/.venv/bin/python -I tools/sounds.py effects         # build/sound/effects/*.wav + sounds.json
    ../../tools/amiga/.venv/bin/python -I tools/sounds.py music           # build/sound/music/*.wav
    ../../tools/amiga/.venv/bin/python -I tools/sounds.py check           # the model of the effect player against
                                                                       # the driver run in the emulator

The driver is run on its own in the emulated Amiga (no game): a few instructions call its entry points and a
vertical blank handler calls its player, as the game's does ($1B32). Paula's registers are captured and mixed by
amiga-tools/tools/paula.py.
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
sys.path.insert(0, HERE)
from wreckers import Amiga, DISK   # noqa: E402  (also puts amiga-tools/tools on the path)
import paula                       # noqa: E402

OUT = os.path.join(ROOT, 'build', 'sound')

# ---- the in-game driver ----
BASE = 0x4C12A              # loaded here by the game's file 3 (F_245C0 "ld_snd")
SECTORS = (624, 130)
INIT, PLAY, STOP, RESUME, EFFECT, HOLD, FADE = (BASE + 14 * i for i in range(7))   # the jump table
PLAYING = BASE + 0x62       # $4C18C: a tune is playing
CH_OWNED = BASE + 0x6A      # $4C194-$4C197: the channel is an effect's (the music leaves it alone)
FX_STATE = BASE + 0x7A      # $4C1A4: 4 x 40 bytes, an effect per channel
MUSIC_STATE = BASE + 0x11A  # $4C244: 4 x 48 bytes, the music per channel
FX_RECORDS = 0x4CF16        # 47 synthesised effects, 24 bytes each
FX_COUNT = 47
ENV_TABLE = 0x4D37E         # 19 volume envelopes (word offsets from BASE)
ENV_COUNT = 19
NOISE_LEVEL = 0x4D41A       # envelope 7's only volume, set by the game: the alien noise level
SAMPLES = 0x4D5C8           # sample bank: the music's 64-byte wave, 64 bytes of silence, then the waves
WAVES = 0x4D64E             # the synthesised effects' wave table ($4C3AA points here)
FX_SAMPLES = SAMPLES + 0xF42   # $4E50A: the 8 sampled effects ($80-$87), each: length.l, rate.w, bytes
FX_SAMPLE_TABLE = 0x4C318   # 8 x 18 bytes, filled from the bank on first use
TUNES = 0x4CA0A             # 3 tunes, 10 bytes each
NOTE_TABLE = 0x4C928        # 1024 x period ratios
NTSC = 3579545              # the driver's clock ($369E99) for sample rate -> period

# ---- the title's driver ----
TITLE_BASE = 0x140B2
TITLE_SECTORS = (754, 110)
TITLE_TUNES = 0x1494A
TITLE_SAMPLES = 0x153FC     # 7 instruments
TITLE_SAMPLE_TABLE = 0x14294

FRAME_SECONDS = 313 * 454 / 7093790.0     # a PAL frame: one driver tick


def disk():
    return open(DISK, 'rb').read()


def driver_file(title=False):
    first, n = TITLE_SECTORS if title else SECTORS
    return disk()[first * 512:(first + n) * 512]


class Image:
    def __init__(self, data, base):
        self.data, self.base = data, base

    def b(self, a):
        return self.data[a - self.base]

    def sb(self, a):
        v = self.b(a)
        return v - 256 if v > 127 else v

    def w(self, a):
        return struct.unpack('>H', self.data[a - self.base:a - self.base + 2])[0]

    def sw(self, a):
        return struct.unpack('>h', self.data[a - self.base:a - self.base + 2])[0]

    def l(self, a):
        return struct.unpack('>I', self.data[a - self.base:a - self.base + 4])[0]

    def bytes(self, a, n):
        return self.data[a - self.base:a - self.base + n]


def image(title=False):
    return Image(driver_file(title), TITLE_BASE if title else BASE)


# ---- tables ----

FX_FIELDS = ('step', 'reset_period', 'alt1', 'alt2', 'period', 'wave1', 'wave2', 'reset_every', 'alt_every',
             'alt_pattern', 'wave_pattern', 'duration', 'env_speed', 'envelope', 'sample', 'length')


def effect_record(img, n):
    """Synthesised effect n: the 24 bytes at $4CF16 + 24n."""
    a = FX_RECORDS + 24 * n
    return dict(zip(FX_FIELDS, (img.sw(a), img.w(a + 2), img.sw(a + 4), img.sw(a + 6), img.w(a + 8),
                                img.w(a + 10), img.w(a + 12), img.b(a + 14), img.b(a + 15), img.b(a + 16),
                                img.b(a + 17), img.b(a + 18), img.b(a + 19), img.b(a + 20), img.b(a + 21),
                                img.w(a + 22))))


def envelope(img, n, noise_level=None):
    """Volume envelope n: its bytes up to and including the end mark ($80 loop to the start, $FF hold)."""
    a = BASE + img.w(ENV_TABLE + 2 * n)
    out = []
    while True:
        v = img.b(a)
        if a == NOISE_LEVEL and noise_level is not None:
            v = noise_level
        out.append(v)
        a += 1
        if v & 0x80:
            return out


def bank(img, first, count):
    """Samples in a bank: (address of the bytes, length in bytes, rate in Hz as stored)."""
    out, a = [], first
    for _ in range(count):
        n, r = img.l(a), img.w(a + 4)
        out.append((a + 6, n, r))
        a += 6 + n
    return out


def fx_samples(img):
    """The 8 sampled effects $80-$87: address, length, stored rate, the period the driver plays it at
    ($369E99 / rate), and its duration in ticks (low word of length * 50 / rate) after which it is stopped."""
    out = []
    for i, (a, n, r) in enumerate(bank(img, FX_SAMPLES, 8)):
        t = FX_SAMPLE_TABLE + 18 * i
        out.append({'id': 0x80 + i, 'address': a, 'length': n, 'stored_rate': r, 'period': NTSC // r,
                    'volume': img.w(t + 12), 'duration_ticks': (n & 0xffff) * 50 // r,
                    'loops': img.b(t + 15) != 0, 'slide': img.sw(t + 16)})
    return out


COMMANDS = {0x80: ('next', 0), 0x81: ('portamento', 2), 0x82: ('rest', 0), 0x83: ('tie', 0), 0x84: ('end', 0),
            0x85: ('transpose all', 1), 0x86: ('vibrato', 2), 0x87: ('vibrato off', 0),
            0x88: ('transpose', 1), 0x89: ('track list', 2), 0x8A: ('speed', 1), 0x8B: ('fade', 1),
            0x8C: ('volume', 1)}


def tunes(img, title=False):
    """Each tune: speed, tempo, and each channel's track list (sequence addresses) with the ticks one pass
    through it takes (or until an end command)."""
    base = TITLE_BASE if title else BASE
    table = TITLE_TUNES if title else TUNES
    count = 1 if title else 3
    out = []
    for t in range(count):
        a = table + 10 * t
        speed, tempo = img.sb(a), img.b(a + 1)
        chans = []
        for c in range(4):
            lst = base + img.w(a + 2 + 2 * c)
            seqs, i = [], lst
            while img.w(i):
                seqs.append(base + img.w(i))
                i += 2
            ticks, ended, notes = 0, False, 0
            sp, dur = speed, 0
            for s in seqs:
                p = s
                while True:
                    c0 = img.b(p)
                    p += 1
                    if c0 < 0x80 or c0 in (0x82, 0x83):
                        ticks += dur
                        notes += c0 < 0x80
                    elif c0 >= 0xE0:
                        dur = (c0 - 0xDF) * sp
                    elif c0 >= 0x90:
                        pass
                    else:
                        name, nargs = COMMANDS.get(c0, ('?', 0))
                        if name == 'speed':
                            sp = img.sb(p)
                        p += nargs
                        if name == 'next':
                            break
                        if name == 'end':
                            ended = True
                            break
                        if name == 'track list':
                            break          # not used by these tunes
                if ended:
                    break
            chans.append({'list': lst, 'sequences': seqs, 'ticks': ticks, 'ends': ended, 'notes': notes})
        out.append({'tune': t, 'speed': speed, 'tempo': tempo, 'channels': chans})
    return out


# ---- the effect player, modelled (F_4CC36 starts, F_4CE1A each tick) ----

def model_effect(img, n, ticks=None, noise_level=None, reset_period=None):
    """Per tick (vertical blank) after the start: (period, volume, wave offset, DMA on) as the driver writes
    them for synthesised effect n. Stops at the effect's end, or after `ticks`. Also returns the tick from which
    the sound repeats exactly (None if it ends or no repeat was found)."""
    r = effect_record(img, n)
    if reset_period is not None:
        r['reset_period'] = reset_period
    env = envelope(img, r['envelope'], noise_level)
    period = r['period']
    rst_c, alt_c, env_c = r['reset_every'], r['alt_every'], 1
    alt_pat, wave_pat = r['alt_pattern'], r['wave_pattern']
    dur = r['duration']
    env_i, vol = 0, 0
    out, seen, loop = [], {}, None
    limit = ticks or 4000
    while len(out) < limit:
        if dur:
            dur -= 1
            if dur == 0:
                out.append((None, vol, None, False))
                break
        if r['alt_every']:
            alt_c = (alt_c - 1) & 0xff
            if alt_c == 0:
                alt_c = r['alt_every']
                bit = alt_pat & 1
                alt_pat = ((alt_pat >> 1) | (bit << 7)) & 0xff
                period = (period + (r['alt2'] if bit else r['alt1'])) & 0xffff
        period = (period + r['step']) & 0xffff
        if r['reset_every']:
            rst_c = (rst_c - 1) & 0xff
            if rst_c == 0:
                rst_c = r['reset_every']
                period = r['reset_period']
        env_c = (env_c - 1) & 0xff
        if env_c == 0:
            env_c = r['env_speed']
            v = env[env_i]
            if v < 0x80:
                vol, env_i = v, env_i + 1
            elif v == 0x80:
                vol, env_i = env[0], 1
        p = period - 0x10000 if period & 0x8000 else period
        bit = wave_pat & 1
        wave_pat = ((wave_pat >> 1) | (bit << 7)) & 0xff
        out.append((max(p, 124), vol, r['wave2'] if bit else r['wave1'], True))
        if r['duration'] == 0 and loop is None:
            key = (period, rst_c, alt_c, alt_pat, wave_pat, env_i, env_c, vol)
            if key in seen:
                loop = (seen[key], len(out) - 1)
                if ticks is None:
                    break
            seen[key] = len(out) - 1
    return out, loop


# ---- running the driver on its own ----

def standalone(title=False, noise_level=None):
    """An emulated Amiga with only the driver loaded, a vertical blank handler at $1100 calling its player,
    and a caller at $1000 (`jsr <entry>`, then a loop) set up by call()."""
    m = Amiga(DISK)
    base = TITLE_BASE if title else BASE
    m.load_image(base, driver_file(title))
    if noise_level is not None and not title:
        m.write(NOISE_LEVEL, bytes([noise_level]))
    play = base + 14
    m.write(0x1100, bytes.fromhex('48e7fffe' + '4eb9%08x' % play + '4cdf7fff' + '33fc002000dff09c' + '4e73'))
    m.write(0x6c, struct.pack('>I', 0x1100))
    m.intena = 0x4020
    m.dmacon = 0x0200
    return m


def call(m, entry, **regs):
    """Call a driver entry point (with registers) from $1000, which then loops, interrupts open."""
    m.write(0x1000, bytes.fromhex('4eb9%08x' % entry + '60fe'))
    m.start(0x1000, sp=0x7f000, **regs)


def capture_effect(n, channel=0, frames=None, noise_level=48):
    """Start effect n (0-$2E synthesised, $80-$87 sampled) on a channel and capture Paula until it stops
    (or for `frames`)."""
    m = standalone(noise_level=noise_level)
    call(m, EFFECT, d0=n, d1=channel)
    cap = paula.Capture(m)
    active = FX_STATE + 40 * channel + 0x1A
    if frames:
        cap.run(frames)
    else:
        cap.run(1)
        while m.read(active, 1)[0] and cap.m.frame - cap.frame0 < 3000:
            cap.run(1)
        cap.run(2)
    return cap


def capture_tune(n, frames, title=False):
    m = standalone(title)
    call(m, TITLE_BASE if title else INIT, d0=n)
    cap = paula.Capture(m)
    playing = (TITLE_BASE if title else BASE) + 0x62
    done = 0
    while done < frames:
        cap.run(50)
        done += 50
        if not m.read(playing, 1)[0]:
            cap.run(50)
            break
    return cap


def frames_seen(cap, channel):
    """Per frame, the channel's (period, volume, pointer, DMA on) after the frame's writes."""
    out = []
    regs = {'per': None, 'vol': None, 'lch': 0, 'lcl': 0}
    for f in paula.frames_of(cap.events):
        for ch, k, v in f['writes']:
            if ch == channel:
                regs[k] = v
        out.append((f['frame'], regs['per'], regs['vol'], (regs['lch'] << 16) | regs['lcl'],
                    bool(f['dma'] & (1 << channel))))
    return out


# ---- what the game plays ----

# Effect ids as the game passes them to F_1C68 (place_effect), with the channel and where. $16 is played as
# effect 9 (F_1C68 swaps it; the pitch it writes to $4C1F6 first is overwritten when the effect starts).
USES = [
    # id, channel(s), where (routine, its name), what
    (0x01, '0', 'F_25FE (cryo pod), F_1581E (end sequence)', 'rising sweep: going to sleep in a cryo pod; the end sequence'),
    (0x02, '0,1', 'F_60B0, F_6204', 'a door opens / closes (started on channels 0 and 1 at once)'),
    (0x03, '2', 'F_1FA8 (seqproc, outside)', 'spacesuit breathing in, every 64 frames'),
    (0x04, '2', 'F_1FA8 (seqproc, outside)', 'spacesuit breathing out, 32 frames after'),
    (0x05, '0', 'F_1809C projectileHit', 'shot hits an alien (it dies)'),
    (0x06, '0', 'F_18868 sprayHull', 'suit spray (surfactant) on an alien eating the hull'),
    (0x07, '1', 'F_1826A damage', 'damage to an identity above 10 (F_1826A)'),
    (0x08, '1', 'F_1E240 (news system)', 'a new message on the ticker'),
    (0x09, '2', 'F_7E4A stateRiding, F_31D8', 'station hum; the elevator (then $4C1F6 = 8: reset period $0808); a Battlepod bay (F_31D8)'),
    (0x0A, '2', 'F_1C9FA factoryScreen', 'droid factory screen (endless)'),
    (0x0D, '0,1', 'F_25FE, F_294E, F_26EE', 'blip when he starts standing in a cryo pod, a lift stop, a re-entry hatch'),
    (0x0E, '0-3', 'F_177D6 (end sequence), F_7EF8', 'explosions of the end sequence (all four channels); ? F_7EF8'),
    (0x0F, '2,3', 'F_0932 (main loop, "alarm" $92E)', 'self-destruct siren, endless, while the alarm flag is set'),
    (0x10, '1', 'F_18562', '? sparks of a damaged machine (misc_dam)'),
    (0x11, '0,1', 'F_17B78 fireWeapon', 'officer fires'),
    (0x12, '0', 'F_17B78 fireWeapon', 'droid fires (class 1-3)'),
    (0x13, '0,1', 'F_1809C projectileHit, F_8272 alienFalling, F_1ADF6', 'alien spit hits a droid; a spore lands on the hull; the Battlepod kills an alien'),
    (0x14, '0', 'F_17B78 fireWeapon', 'droid fires (class 4-8)'),
    (0x15, '0,1', 'F_181FA shotDamage, F_32F2 evSporeLanded', 'a jelly is hit; an alien drops to the floor'),
    (0x16, '2', 'F_0932 and every return to play', 'background hum of the station (effect 9), restarted whenever channel 2 is free'),
    (0x18, '0', 'F_17B78 fireWeapon, F_80F2', 'an alien (or jelly) spits'),
    (0x19, '1', 'F_1809C projectileHit', 'a shot hits the officer'),
    (0x1A, '3', 'F_15B4 (text entry)', 'key click while typing'),
    (0x1B, '1', 'F_12990 (newstime)', 'a digit of the clock changes (newstime)'),
    (0x1E, '0,2', 'F_DD22 (radar), F_1D8C0 bulbScreen', 'radar plasmodian blip; bulb stabiliser screen'),
    (0x1F, '1', 'F_2F0E', 'plasmozomb tread (event 12)'),
    (0x20, '1', 'F_2234', '? the jetpack, outside'),
    (0x21, '1', 'F_B148', '? a HUD panel drawn'),
    (0x23, '2', 'F_FE84 countAliens', 'alien noise: endless, volume = alien noise level $4D41A (envelope 7)'),
    (0x29, '1', 'F_B6E4 hotspotHit', 'click on a hotspot'),
    (0x2B, '1', 'F_2EEA', '? jelly attack (script end event)'),
    (0x2C, '2', 'F_7E4A stateRiding', 'shuttle car hum (endless)'),
    (0x2D, '0', 'F_1D9A0 (bulb heat bar)', 'bulb heating'),
    (0x2E, '0,1', 'F_17F3C projectileWall, F_1809C', 'shot bursts on a wall / character'),
    (0x2F, '2,3', 'F_0932, F_31D8, $1C64 = $2F2F2F2F', 'silence: not a record (reads the envelope table); stops the channel after 18 ticks'),
    (0x80, '3', 'F_2B2A collideCharacters, F_2FF6 evOfficerDown', 'sample 0: the officer grabbed by a plasmozomb / falls dead'),
    (0x81, '3', 'F_1FA8 (seqproc, outside, air gone)', 'sample 1: choking, every 32 ticks'),
    (0x82, '3', 'F_1FA8 (seqproc, outside, air gone)', 'sample 2: choking, 16 ticks after'),
    (0x83, '3', 'F_1826A damage, F_80F2, F_8B76', 'sample 3: a droid destroyed'),
    (0x84, '3', 'F_12608 droidSpeech', 'samples 4-7: droid chatter, one at random per $ in a droid message, pitch varied'),
]


def cmd_tables():
    img = image()
    print('Synthesised effects ($4CF16, 24 bytes):')
    for n in range(FX_COUNT):
        r = effect_record(img, n)
        print('%02X ' % n + ' '.join('%s=%s' % (k, v) for k, v in r.items()))
    print('\nEnvelopes ($4D37E):')
    for n in range(ENV_COUNT):
        print(n, ' '.join('%02x' % v for v in envelope(img, n)))
    print('\nSampled effects:')
    for s in fx_samples(img):
        print(s)
    print('\nTunes:')
    for t in tunes(img):
        print(t)
    ti = image(True)
    print('\nTitle instruments:')
    for s in bank(ti, TITLE_SAMPLES, 7):
        print('$%x len %d rate %d' % s)
    for t in tunes(ti, True):
        print(t)


def sample_frames(seconds, rate):
    return int(round(seconds * rate))


def cmd_effects(rate=44100):
    img = image()
    os.makedirs(os.path.join(OUT, 'effects'), exist_ok=True)
    entries = []
    channel_of = {}
    for u in USES:
        channel_of[u[0]] = u
    for n in range(FX_COUNT):
        r = effect_record(img, n)
        ticks, loop = model_effect(img, n, noise_level=48)
        frames = len(ticks) + 1
        if loop:
            frames = loop[1] + 2
        cap = capture_effect(n, 0, frames=frames)
        out = paula.mix(cap.events, cap.memory, rate=rate, stereo=False, channels=(0,))
        name = '%02x.wav' % n
        paula.write_wav(os.path.join(OUT, 'effects', name), out, rate, 1)
        u = channel_of.get(n)
        e = {'id': n, 'file': 'effects/' + name, 'kind': 'synthesised', 'rate': rate, 'volume': 64,
             'rendered': 'mixed at volume 64 full scale = 8192; envelope included',
             'ticks': len(ticks), 'seconds': round(len(out) / rate, 3), 'record': r,
             'envelope': envelope(img, r['envelope'])}
        if loop:
            # the sound from tick loop[0] repeats from tick loop[1]; tick k starts at k + 1 frames (the start
            # call happens in frame 0, the first tick at the next vertical blank)
            fs = FRAME_SECONDS * rate
            e['loop_start'] = int(round((loop[0] + 1) * fs))
            e['loop_length'] = int(round((loop[1] - loop[0]) * fs))
            e['endless'] = True
        if u:
            e['channel'], e['used_by'], e['what'] = u[1], u[2], u[3]
        if n == 0x23:
            e['note'] = 'volume follows the alien noise level ($4D41A = min(4 x aliens in the zone, 48)); rendered at 48'
        if n == 9:
            e['also'] = 'played for id $16 (the station hum); the elevator then sets the reset pitch to $08xx'
        st = paula.stats(out)
        e['peak'], e['rms'] = st['peak'], st['rms']
        entries.append(e)
        print('%02x %5.2fs peak %5d rms %7.1f %s' % (n, e['seconds'], st['peak'], st['rms'], 'loop %s' % (loop,) if loop else ''))
    for s in fx_samples(img):
        i = s['id']
        data = img.bytes(s['address'], s['length'])
        prate = paula.period_to_rate(s['period'])
        name = '%02x.wav' % i
        paula.write_pcm8_wav(os.path.join(OUT, 'effects', name), data, prate)
        u = channel_of.get(i) or channel_of.get(0x84)
        e = {'id': i, 'file': 'effects/' + name, 'kind': 'sample', 'rate': round(prate, 1),
             'period': s['period'], 'volume': s['volume'], 'stored_rate': s['stored_rate'],
             'length': s['length'], 'seconds': round(s['length'] / prate, 3),
             'stopped_after_ticks': s['duration_ticks'], 'loop_start': None, 'loop_length': None,
             'channel': '3', 'address': '$%X' % s['address']}
        if u:
            e['used_by'], e['what'] = u[2], u[3]
        entries.append(e)
        print('%02x sample %d bytes at %.1f Hz' % (i, s['length'], prate))
    json.dump({'source': 'Wreckers sound driver, disk sectors 624-753 at $4C12A; see notes/sound.md',
               'paula_clock': paula.PAL, 'tick_seconds': FRAME_SECONDS, 'effects': entries},
              open(os.path.join(OUT, 'sounds.json'), 'w'), indent=1)


def cmd_music(rate=44100):
    os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
    img = image()
    info = []
    for t in tunes(img):
        pass_ticks = max(c['ticks'] for c in t['channels'])
        ends = any(c['ends'] for c in t['channels'])
        frames = min(pass_ticks, 9000) + 100
        cap = capture_tune(t['tune'], frames)
        out = paula.mix(cap.events, cap.memory, rate=rate)
        name = 'tune%d.wav' % t['tune']
        paula.write_wav(os.path.join(OUT, 'music', name), out, rate, 2)
        cap.save(os.path.join(OUT, 'music', 'tune%d.log.json' % t['tune']))
        st = paula.stats(out, 2)
        info.append({'tune': t['tune'], 'file': 'music/' + name, 'ticks': cap.m.frame - cap.frame0,
                     'channel_ticks': [c['ticks'] for c in t['channels']], 'ends': ends, **st})
        print(info[-1])
    ti = image(True)
    for t in tunes(ti, True):
        pass_ticks = max(c['ticks'] for c in t['channels'])
        cap = capture_tune(0, min(pass_ticks * 2, 9000) + 100, title=True)
        out = paula.mix(cap.events, cap.memory, rate=rate)
        paula.write_wav(os.path.join(OUT, 'music', 'title.wav'), out, rate, 2)
        cap.save(os.path.join(OUT, 'music', 'title.log.json'))
        st = paula.stats(out, 2)
        info.append({'tune': 'title', 'file': 'music/title.wav', 'ticks': cap.m.frame - cap.frame0,
                     'channel_ticks': [c['ticks'] for c in t['channels']], **st})
        print(info[-1])
    json.dump(info, open(os.path.join(OUT, 'music', 'music.json'), 'w'), indent=1)


def cmd_check():
    """Compare the modelled per-tick registers of every synthesised effect with the driver run in the
    emulator."""
    img = image()
    bad = 0
    for n in range(FX_COUNT):
        ticks, loop = model_effect(img, n, noise_level=48)
        frames = min(len(ticks), 300) + 2
        cap = capture_effect(n, 1, frames=frames)
        seen = frames_seen(cap, 1)
        wave_base = WAVES
        diffs = 0
        for k, (per, vol, off, on) in enumerate(ticks[:frames - 2]):
            fr = seen[k + 1] if k + 1 < len(seen) else None
            if fr is None:
                diffs += 1
                continue
            _, sper, svol, slc, son = fr
            if per is None:
                ok = not son
            else:
                ok = (sper == per and svol == vol and slc == wave_base + off and son)
            if not ok:
                diffs += 1
                if diffs < 3:
                    print('  %02x tick %d model %s emulator %s' % (n, k, (per, vol, off, on), fr[1:]))
        bad += diffs > 0
        print('%02x %d ticks checked, %d differ' % (n, min(len(ticks), frames - 2), diffs))
    print('effects with differences:', bad)


def _ingame_run(state, frames, setup=None, each=None, stop=None, after=60):
    """Run the game from a state, logging every F_1C68 call (frame, id, channel, accepted) and Paula."""
    from wreckers import resume
    m = resume(state)
    calls = []

    def place(m):
        d0, d1 = m.reg('d0') & 0xff, m.reg('d1') & 0xff
        tune, playing = m.read(0x1C62, 1)[0], m.read(PLAYING, 1)[0]
        ok = tune >= 0x80 or not playing
        if ok and d1 == 3 and m.read(0x1C67, 1)[0] >= 0x80 and m.read(FX_STATE + 3 * 40 + 0x1A, 1)[0]:
            ok = False
        calls.append({'frame': m.frame, 'id': d0, 'ch': d1, 'accepted': ok,
                      'noise': m.read(NOISE_LEVEL, 1)[0]})
    m.trap(0x1C68, place)
    tunes_started = []

    def tune(m):
        tunes_started.append((m.frame, m.reg('d0') & 0xff))
        calls.append({'frame': m.frame, 'tune': m.reg('d0') & 0xff})
    m.trap(INIT, tune)
    # the game retunes a running effect on channel 2 through $4C1F6 (its reset period's high byte)
    for a in (0x7E7A, 0x1AC48, 0x1AC52):
        m.trap(a, lambda m: calls.append({'frame': m.frame, 'retune': m.word(0x4C1F6)}))
    if setup:
        setup(m)
    cap = paula.Capture(m)
    for i in range(frames):
        cap.run(1)
        if each:
            each(m, i)
        if stop and stop(m, calls):
            cap.run(after)
            break
    return m, cap, calls, tunes_started


def _verify_calls(img, cap, calls, overrides=None):
    """For each accepted synthesised effect call, compare the model's per-tick registers with the frames
    captured on its channel until the next call there. overrides: {frame: (channel, reset_period)} for
    writes the game makes to a running effect (the elevator's $4C1F6)."""
    results = []
    seen = {ch: {f: v for f, *v in frames_seen(cap, ch)} for ch in range(4)}
    retunes = {c['frame']: c['retune'] for c in calls if 'retune' in c}
    acc = [c for c in calls if c.get('accepted')]
    for i, c in enumerate(acc):
        n = 9 if c['id'] == 0x16 else c['id']
        if n >= FX_COUNT:
            results.append((c, 'not a synthesised record' if n < 0x80 else 'sample', None))
            continue
        nxt = [d['frame'] for d in acc[i + 1:] if d['ch'] == c['ch']]
        end = nxt[0] if nxt else c['frame'] + 400
        ticks, _ = model_effect(img, n, ticks=max(1, end - c['frame'] - 1), noise_level=c['noise'],
                                reset_period=retunes.get(c['frame']) if c['ch'] == 2 else None)
        good = bad = 0
        f0 = c['frame'] - cap.frame0
        for k, (per, vol, off, on) in enumerate(ticks):
            v = seen[c['ch']].get(f0 + 1 + k)
            if v is None or f0 + 1 + k >= end - cap.frame0:
                break
            sper, svol, slc, son = v
            if per is None:
                ok = not son
            else:
                ok = sper == per and svol == vol and slc == WAVES + off
            good += ok
            bad += not ok
        results.append((c, '%d ticks match, %d differ' % (good, bad), (good, bad)))
    return results


def cmd_ingame():
    """Effects and tunes triggered by the game itself, checked against the model."""
    img = image()
    report = []

    # 1. Firing, from the control state: officer shots ($11), bursts ($2E), the station hum ($16 -> 9)
    m, cap, calls, tunes_started = _ingame_run('build/states/control.state', 120,
                                              setup=lambda m: setattr(m, 'fire', True))
    report.append(('fire (control.state, fire held 120 frames)', calls, _verify_calls(img, cap, calls)))

    # 2. An alien: a spore injected beside the officer lands, grows and spits ($18), as build/aliens-spawn.py
    def spore(m):
        e = 0x8E16 + 15 * 16
        m.write(e, bytes([15, 0, 0, 0]) + struct.pack('>hhh', 1036, 352, 1020) + b'\0\0\0\0' + bytes([0xec, 0]))

    def shorten(m, i):
        r = 0x25F30 + 11 * 40
        if m.read(r + 1, 1)[0] == 1 and m.read(r + 2, 1)[0] > 20:
            m.write(r + 2, bytes([12]))
    m, cap2, calls2, t2 = _ingame_run('build/states/control.state', 900, setup=spore, each=shorten,
                                      stop=lambda m, c: any(x['id'] == 0x18 for x in c) and
                                      sum(x['id'] == 0x18 for x in c) >= 2)
    report.append(('alien spit (spore injected beside the officer)', calls2, _verify_calls(img, cap2, calls2)))
    cap2.save(os.path.join(OUT, 'ingame-alien.log.json'))

    # 3. The elevator, from the lifts notes' state (standing in the upper stop's doorway)
    def at_elevator(m):
        # the officer placed in the upper elevator stop's doorway, as build/lifts/test.py elev 798 776 896 8
        m.write(0x25F30 + 0xA, struct.pack('>hhh', 798, 776, 896))
        m.write(0x25F30 + 0x24, struct.pack('>h', 8))
    m, cap3, calls3, t3 = _ingame_run('build/states/control.state', 1200, after=200, setup=at_elevator,
                                      stop=lambda m, c: any(x['id'] == 9 for x in c))
    report.append(('elevator ride (officer put in the upper stop doorway, standing still)', calls3,
                   _verify_calls(img, cap3, calls3)))
    hum = [v for f, *v in frames_seen(cap3, 2)]
    report.append(('elevator: channel 2 periods seen', [], sorted(set(p for p, *_ in hum if p))[:12]))
    cap3.save(os.path.join(OUT, 'ingame-elevator.log.json'))
    out = paula.mix(cap3.events, cap3.memory, rate=22050)
    paula.write_wav(os.path.join(OUT, 'ingame-elevator.wav'), out, 22050, 2)
    report.append(('elevator mix', [], paula.stats(out, 2)))
    out = paula.mix(cap2.events, cap2.memory, rate=22050)
    paula.write_wav(os.path.join(OUT, 'ingame-alien.wav'), out, 22050, 2)
    report.append(('alien mix', [], paula.stats(out, 2)))
    # 4. Death: health 2, an alien shot at the officer; F_7AA6 starts tune 2
    def doomed(m):
        m.write(0x1011C, bytes([2, 200, 200]))
        p = m.read(0x25F30, 40)
        X, Y, Z = struct.unpack('>hhh', p[10:16])
        zone = struct.unpack('>h', p[0x24:0x26])[0]
        m.write(0x19C20, struct.pack('>BBhhhhhh', 0x18, 24, X - 12, Y, Z + 6, 0, 0, zone))
    m, cap4, calls4, t4 = _ingame_run('build/states/control.state', 900, setup=doomed, after=480,
                                      stop=lambda m, c: any('tune' in x for x in c))
    report.append(('death (health 2, alien shot)', calls4, 'tunes started (frame, tune): %s' % t4))
    cap4.save(os.path.join(OUT, 'ingame-death.log.json'))
    out = paula.mix(cap4.events, cap4.memory, rate=22050)
    paula.write_wav(os.path.join(OUT, 'ingame-death.wav'), out, 22050, 2)
    report.append(('death mix', [], paula.stats(out, 2)))
    if t4:
        # the tune as the game played it against the tune run on its own: per-frame period and volume per channel
        ref = capture_tune(t4[0][1], 420)
        same = total = 0
        for ch in range(4):
            a = [(p, v) for f, p, v, lc, on in frames_seen(cap4, ch) if f > t4[0][0] - cap4.frame0][:400]
            b = [(p, v) for f, p, v, lc, on in frames_seen(ref, ch)][1:401]
            k = min(len(a), len(b))
            same += sum(1 for i in range(k) if a[i] == b[i])
            total += k
        report.append(('death music: frames equal to tune %d run alone' % t4[0][1], [], '%d of %d' % (same, total)))

    for title, cl, res in report:
        print('==', title)
        for c in cl:
            if 'tune' in c:
                print('   frame %d: tune %d started' % (c['frame'], c['tune']))
                continue
            if 'retune' in c:
                print('   frame %d: $4C1F6 = $%04X' % (c['frame'], c['retune']))
                continue
            print('   call frame %d id $%02X ch %d %s noise %d' % (c['frame'], c['id'], c['ch'],
                                                                   'accepted' if c['accepted'] else 'refused',
                                                                   c['noise']))
        if isinstance(res, list) and res and isinstance(res[0], tuple) and len(res[0]) == 3:
            for c, txt, _ in res:
                print('   $%02X ch%d frame %d: %s' % (c['id'], c['ch'], c['frame'], txt))
        else:
            print('  ', res)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'tables'
    {'tables': cmd_tables, 'effects': cmd_effects, 'music': cmd_music, 'check': cmd_check, 'ingame': cmd_ingame}[cmd]()
