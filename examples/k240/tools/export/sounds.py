"""The original's sounds for the remake: the effects (signed 8-bit samples in the program's chip data, each with its
period, volume and how many times it plays, from the sound driver's table) and the speech (the speech/*.mgl files,
unpacked, raw signed 8-bit samples played at one period). Each is written as a WAV in build/sound and encoded
losslessly with the `flac` tool into remake/data/sounds/: effect-<n>.flac (played as many times as the table says,
baked in) and <speech name>.flac. remake/data/sounds.json says, by the game's numbers, which file each is, its rate
and its length; speech by its number and its file's name.

The driver's table is notes/sound.md's. A period is the Paula's: the rate is the PAL clock (3546895) over it.

    ../amiga-tools/.venv/bin/python -I tools/export/sounds.py      (after tools/image.py and tools/mgl.py)
"""
import json
import os
import struct
import subprocess
import wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
PAL_CLOCK = 3546895
CODE = 0xC089A8
CHIP = 0x14C20
EFFECTS_TABLE = 0xC39FA6
EFFECT_SIZE = 16
EFFECT_COUNT = 23
SPEECH_ENTRY = 24
SPEECH_FILES = 0xC3A126
SPEECH_COUNT = 21


def wav(path, rate, samples, volume=64):
    """Signed 8-bit samples at a Paula volume (0-64) as a 16-bit mono WAV."""
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(b''.join(struct.pack('<h', (b - 256 if b > 127 else b) * 256 * volume // 64) for b in samples))


def flac(src, dest):
    subprocess.run(['flac', '-s', '-f', '--best', '-o', dest, src], check=True)


def main():
    slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()
    chip = open(os.path.join(ROOT, 'build/image/chip.bin'), 'rb').read()
    out = os.path.join(ROOT, 'remake/data/sounds')
    work = os.path.join(ROOT, 'build/sound')
    os.makedirs(out, exist_ok=True)
    os.makedirs(work, exist_ok=True)
    table = {'effects': {}, 'speech': {}}

    def entry(n):
        a = EFFECTS_TABLE + (n - 1) * EFFECT_SIZE - CODE
        start, words, period, volume, _, repeats = struct.unpack('>IHHHBB', slow[a:a + 12])
        return start, words * 2, period, volume, repeats - 1

    for n in range(1, EFFECT_COUNT + 1):
        start, length, period, volume, plays = entry(n)
        samples = chip[start - CHIP:start - CHIP + length] * plays
        rate = round(PAL_CLOCK / period)
        name = 'effect-%d' % n
        wav(os.path.join(work, name + '.wav'), rate, samples, volume)
        flac(os.path.join(work, name + '.wav'), os.path.join(out, name + '.flac'))
        table['effects'][n] = {'file': name + '.flac', 'rate': rate, 'seconds': round(len(samples) / rate, 4)}

    _, _, period, volume, _ = entry(SPEECH_ENTRY)
    rate = round(PAL_CLOCK / period)
    for n in range(SPEECH_COUNT):
        p = struct.unpack('>I', slow[SPEECH_FILES - CODE + n * 4:SPEECH_FILES - CODE + n * 4 + 4])[0] - CODE
        end = slow.find(b'\0', p + 8)
        name = slow[p + 8:end].decode().split('/')[-1].split('.')[0].lower()
        samples = open(os.path.join(ROOT, 'build/mgl/3/speech', name.upper() + '.MGL' if name != 'welcome' else 'welcome.mgl'), 'rb').read()
        # The driver plays the alert twice (its entry asks for one play more), every other line once
        plays = 2 if n == 1 else 1
        samples = samples * plays
        if not os.path.exists(os.path.join(out, name + '.flac')):
            wav(os.path.join(work, name + '.wav'), rate, samples, volume)
            flac(os.path.join(work, name + '.wav'), os.path.join(out, name + '.flac'))
        table['speech'][n] = {'name': name, 'file': name + '.flac', 'rate': rate, 'seconds': round(len(samples) / rate, 4)}

    with open(os.path.join(ROOT, 'remake/data/sounds.json'), 'w') as f:
        json.dump(table, f, indent=1)
        f.write('\n')
    print('%d effects, %d speech lines' % (len(table['effects']), len(table['speech'])))


main()
