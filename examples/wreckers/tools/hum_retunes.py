"""The hum (effect 9) as the game retunes it on channel 2: the Battlepod's engine (F_1AC2C writes $4C1F6 = $0D
while firing, $0E not) and, given on the command line, any other high byte (the elevator's 8, F_7E4A).

$4C1F6 is channel 2's effect record +2 ($4C1A4 + 40 x 2), the high byte of the running effect's reset period:
effect 9 resets its period to $0708 (1,800) every 5 ticks, so the write makes that $0D08 (3,336) or $0E08
(3,592). The sweep (+30 a tick, +-8 alternating), the envelope and the loop stay as they are: only the pitch
the period comes back to changes, and with it the whole hum (notes/sound.md, "Retuning a running effect").

Each one is rendered through the driver run alone in the emulator, as tools/sounds.py renders the effects: a
caller starts effect 9 on channel 2 and writes the byte at once (as the game does in the frame it starts the
effect), and channel 2 is captured, checked against the model (sounds.model_effect with that reset period) and
mixed. The WAVs go to build/sound/effects/09-<byte>.wav and their entries into build/sound/sounds.json with ids
'9/<byte>' (for npx tsx tools/remake_assets.ts to carry into data). Run after `sounds.py effects`, which
rewrites sounds.json without them.

    ../../tools/amiga/.venv/bin/python -I tools/hum_retunes.py            # 0d and 0e (the Battlepod)
    ../../tools/amiga/.venv/bin/python -I tools/hum_retunes.py 0d 0e 08   # and the elevator's
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sounds                      # noqa: E402
from sounds import paula           # noqa: E402

HUM = 9
CHANNEL = 2
RETUNE = 0x4C1F6                   # channel 2's effect record +2: the reset period's high byte
WHAT = {
    0x0D: 'the Battlepod hum while firing (F_1AC2C: $4C1F6 = $0D, reset period $0D08)',
    0x0E: 'the Battlepod hum, not firing (F_1AC2C: $4C1F6 = $0E, reset period $0E08)',
    0x08: 'the elevator hum (F_7E4A: $4C1F6 = 8, reset period $0808)',
}


def capture(high, frames):
    """Effect 9 started on channel 2, then $4C1F6 = high, from a caller at $1000; Paula captured."""
    m = sounds.standalone(noise_level=48)
    code = bytes.fromhex('4eb9%08x' % sounds.EFFECT) + struct.pack('>HHI', 0x13FC, high, RETUNE) + bytes.fromhex('60fe')
    m.write(0x1000, code)
    m.start(0x1000, sp=0x7f000, d0=HUM, d1=CHANNEL)
    cap = paula.Capture(m)
    cap.run(frames)
    return cap


def render(img, high, rate=44100):
    reset = (high << 8) | (sounds.effect_record(img, HUM)['reset_period'] & 0xff)
    ticks, loop = sounds.model_effect(img, HUM, reset_period=reset)
    frames = loop[1] + 2
    cap = capture(high, frames)
    seen = sounds.frames_seen(cap, CHANNEL)
    differ = 0
    for k, (per, vol, off, on) in enumerate(ticks[:frames - 2]):
        _, sper, svol, slc, son = seen[k + 1]
        if not (sper == per and svol == vol and slc == sounds.WAVES + off and son):
            differ += 1
    out = paula.mix(cap.events, cap.memory, rate=rate, stereo=False, channels=(CHANNEL,))
    name = '09-%02x.wav' % high
    paula.write_wav(os.path.join(sounds.OUT, 'effects', name), out, rate, 1)
    fs = sounds.FRAME_SECONDS * rate
    st = paula.stats(out)
    entry = {'id': '9/%02x' % high, 'file': 'effects/' + name, 'kind': 'synthesised', 'rate': rate, 'volume': 64,
             'rendered': 'effect 9 on channel 2 with $4C1F6 = $%02X; mixed as the effects' % high,
             'ticks': len(ticks), 'seconds': round(len(out) / rate, 3), 'reset_period': reset,
             'loop_start': int(round((loop[0] + 1) * fs)), 'loop_length': int(round((loop[1] - loop[0]) * fs)),
             'endless': True, 'channel': str(CHANNEL), 'what': WHAT.get(high, 'effect 9 retuned'),
             'peak': st['peak'], 'rms': st['rms']}
    print('9/%02x reset period %d: %d ticks checked against the model, %d differ; loop %s; peak %d rms %.1f'
          % (high, reset, frames - 2, differ, loop, st['peak'], st['rms']))
    return entry, differ


def main(args):
    highs = [int(a, 16) for a in args] or [0x0D, 0x0E]
    img = sounds.image()
    path = os.path.join(sounds.OUT, 'sounds.json')
    table = json.load(open(path))
    bad = 0
    for h in highs:
        entry, differ = render(img, h)
        bad += differ
        table['effects'] = [e for e in table['effects'] if e['id'] != entry['id']] + [entry]
    json.dump(table, open(path, 'w'), indent=1)
    if bad:
        sys.exit('the driver and the model differ')


if __name__ == '__main__':
    main(sys.argv[1:])
