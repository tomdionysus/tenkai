"""Convert the Special Edition's original-audio banks into files a browser can play, with a manifest.

- Music: MusicOriginal.xwb, named through MusicCuesOriginal.xsb (cues "track100", "track100_1", ...), MS ADPCM
- Effects: SFXOriginal.xwb, one entry per game sound number, mostly headerless WMA
- Speech: Speech.xwb, named through SpeechCues.xsb, with Patch.xwb replacements, MS ADPCM; and speech.info, which says
  which line of text each speech file speaks, so the game can match a line to its file

Writes build/audio/{music,sfx,speech}/*.m4a and build/audio/manifest.json. Needs ffmpeg.

Usage: python3 tools/audio.py "<Monkey Island 2 SE>/audio" [--only music|sfx|speech|cues]
"""
import concurrent.futures
import json
import os
import struct
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from xwb import entries  # noqa: E402

OUT = os.path.join(os.path.dirname(__file__), '..', 'build', 'audio')
ADPCM_COEFS = [(256, 0), (512, -256), (0, 0), (192, 64), (240, 0), (460, -208), (392, -232)]
WMA_BLOCK_ALIGN = [929, 1487, 1280, 2230, 8917, 8192, 4459, 5945, 2304, 1536, 1485, 1008, 2731, 4096, 6827, 5462, 1280]
WMA_AVG_BYTES = [12000, 24000, 4000, 6000, 8000, 20000, 2500]


def riff(form, chunks):
    body = b''.join(name + struct.pack('<I', len(data)) + data + (b'\0' if len(data) & 1 else b'') for name, data in chunks)
    return b'RIFF' + struct.pack('<I', len(body) + 4) + form + body


def adpcm_wav(e, data):
    """An MS ADPCM entry as a WAV file."""
    ch = e['channels']
    block_align = (e['align'] + 22) * ch
    samples_per_block = (block_align - 7 * ch) * 8 // (4 * ch) + 2
    avg = e['rate'] * block_align // samples_per_block
    fmt = struct.pack('<HHIIHHHHH', 2, ch, e['rate'], avg, block_align, 4, 32, samples_per_block, 7)
    fmt += b''.join(struct.pack('<hh', a, b) for a, b in ADPCM_COEFS)
    samples = (len(data) // block_align) * samples_per_block
    return riff(b'WAVE', [(b'fmt ', fmt), (b'fact', struct.pack('<I', samples)), (b'data', data)]), samples / e['rate']


def xwma(e, data):
    """A headerless WMA entry as an xWMA file, with an estimated packet table."""
    block_align = WMA_BLOCK_ALIGN[e['align'] & 0x1F] if (e['align'] & 0x1F) < len(WMA_BLOCK_ALIGN) else WMA_BLOCK_ALIGN[0]
    avg = WMA_AVG_BYTES[e['align'] >> 5] if (e['align'] >> 5) < len(WMA_AVG_BYTES) else WMA_AVG_BYTES[0]
    ch = e['channels']
    fmt = struct.pack('<HHIIHHH', 0x161, ch, e['rate'], avg, block_align, 16, 0)
    packets = max(1, len(data) // block_align)
    decoded_per_packet = int(e['rate'] * ch * 2 * block_align / avg)
    dpds = b''.join(struct.pack('<I', decoded_per_packet * (i + 1)) for i in range(packets))
    return riff(b'XWMA', [(b'fmt ', fmt), (b'dpds', dpds), (b'data', data)]), len(data) / avg


def pcm_wav(e, data):
    ch = e['channels']
    bits = 16 if e['bits'] else 8
    fmt = struct.pack('<HHIIHH', 1, ch, e['rate'], e['rate'] * ch * bits // 8, ch * bits // 8, bits)
    return riff(b'WAVE', [(b'fmt ', fmt), (b'data', data)]), len(data) / (e['rate'] * ch * bits // 8)


def wrap(e, data):
    return {'adpcm': adpcm_wav, 'wma': xwma, 'pcm': pcm_wav}[e['codec']](e, data)


def encode(src_bytes, path, mono=False, bitrate='128k'):
    """Encode a WAV or xWMA held in memory to AAC, and return the duration ffprobe measures."""
    args = ['ffmpeg', '-v', 'error', '-y', '-i', 'pipe:0', '-c:a', 'aac_at' if have_aac_at() else 'aac', '-b:a', bitrate]
    # The banks' rates wander a little (44082 Hz, 48036 Hz); encoders want standard ones
    args += ['-ar', '24000' if mono else '44100']
    if mono:
        args += ['-ac', '1']
    subprocess.run(args + [path], input=src_bytes, check=True)
    probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                           capture_output=True, text=True)
    try:
        return float(probe.stdout.strip())
    except ValueError:
        return 0.0


_aac_at = None


def have_aac_at():
    global _aac_at
    if _aac_at is None:
        out = subprocess.run(['ffmpeg', '-hide_banner', '-encoders'], capture_output=True, text=True).stdout
        _aac_at = ' aac_at ' in out
    return _aac_at


def read_bank(path):
    es = entries(path)
    f = open(path, 'rb')
    for e in es:
        f.seek(e['offset'])
        e['data'] = f.read(e['length'])
    return es


def xsb_cues(path):
    """Cue name to wave index, for a bank of simple cues (speech) or of simple cues over complex sounds (music)."""
    d = open(path, 'rb').read()
    u16 = lambda o: struct.unpack('<H', d[o:o + 2])[0]  # noqa: E731
    u32 = lambda o: struct.unpack('<I', d[o:o + 4])[0]  # noqa: E731
    simple = u16(0x13)
    names_off = u32(0x2A)
    simple_off = u32(0x22)
    names = d[names_off:].split(b'\0')
    cues = {}
    for i in range(simple):
        snd = u32(simple_off + i * 5 + 1)
        flags = d[snd]
        tracks = []
        if not flags & 1:
            tracks.append(u16(snd + 9))
        else:
            # A complex sound: clips, each a list of events; "play wave" events name the wave
            num_clips = d[snd + 9]
            p = snd + 10
            if flags & 0x0E:
                p += u16(p)
            if flags & 0x10:
                p += u16(p)
            for c in range(num_clips):
                clip = u32(p + 1) & 0xFFFFFF
                p += 9
                n_events = d[clip]
                q = clip + 1
                for ev in range(n_events):
                    info = u32(q)
                    if (info & 0x1F) == 1:
                        tracks.append({'wave': u16(q + 8), 'loop': d[q + 11]})
                    break
        cues[names[i].decode('latin-1')] = tracks
    return cues


def speech_info(path):
    d = open(path, 'rb').read()
    rec = 4 + 2 * 6 + 256 * 5 + 32
    out = []
    for at in range(0, len(d) - rec + 1, rec):
        h, room, script, offset, msg, ego, wait = struct.unpack('<I6H', d[at:at + 16])
        text = d[at + 16:at + 16 + 256].split(b'\0')[0].decode('latin-1')
        name = d[at + 16 + 256 * 5:at + rec].split(b'\0')[0].decode('latin-1').lower()
        out.append([h - (1 << 32) if h >= 1 << 31 else h, room, script, offset, msg, ego, wait, text, name])
    return out


def run(jobs, label):
    done = 0
    results = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as pool:
        futures = {pool.submit(fn): key for key, fn in jobs}
        for fut in concurrent.futures.as_completed(futures):
            results[futures[fut]] = fut.result()
            done += 1
            if done % 200 == 0 or done == len(jobs):
                print('%s %d/%d' % (label, done, len(jobs)), flush=True)
    return results


def main():
    src = sys.argv[1]
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    os.makedirs(OUT, exist_ok=True)
    manifest_path = os.path.join(OUT, 'manifest.json')
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}

    if only == 'cues':
        # Rebuild just the music cue table, without converting anything
        cues = xsb_cues(os.path.join(src, 'MusicCuesOriginal.xsb'))
        manifest.setdefault('music', {'waves': {}})['cues'] = {
            name: [t if isinstance(t, dict) else {'wave': t, 'loop': 0} for t in tracks] for name, tracks in cues.items()}

    if only in (None, 'sfx'):
        os.makedirs(os.path.join(OUT, 'sfx'), exist_ok=True)
        bank = read_bank(os.path.join(src, 'SFXOriginal.xwb'))
        jobs = []
        for i, e in enumerate(bank):
            if not e['length']:
                continue
            wav, _ = wrap(e, e['data'])
            jobs.append((i, lambda wav=wav, i=i: encode(wav, os.path.join(OUT, 'sfx', '%d.m4a' % i), bitrate='96k')))
        durations = run(jobs, 'sfx')
        manifest['sfx'] = {str(i): round(durations[i], 3) for i in sorted(durations)}

    if only in (None, 'music'):
        os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
        bank = read_bank(os.path.join(src, 'MusicOriginal.xwb'))
        cues = xsb_cues(os.path.join(src, 'MusicCuesOriginal.xsb'))
        jobs = []
        for i, e in enumerate(bank):
            wav, _ = wrap(e, e['data'])
            jobs.append((i, lambda wav=wav, i=i: encode(wav, os.path.join(OUT, 'music', '%d.m4a' % i), bitrate='128k')))
        durations = run(jobs, 'music')
        manifest['music'] = {
            'waves': {str(i): round(durations[i], 3) for i in sorted(durations)},
            'cues': {name: [t if isinstance(t, dict) else {'wave': t, 'loop': 0} for t in tracks] for name, tracks in cues.items()}
        }

    if only in (None, 'speech'):
        os.makedirs(os.path.join(OUT, 'speech'), exist_ok=True)
        bank = read_bank(os.path.join(src, 'Speech.xwb'))
        names = {}
        for name, tracks in xsb_cues(os.path.join(src, 'SpeechCues.xsb')).items():
            for t in tracks:
                names[t] = name.lower()
        patch = {e['name'].lower(): e for e in read_bank(os.path.join(src, 'Patch.xwb')) if e.get('name')}
        jobs = []
        for i, e in enumerate(bank):
            name = names.get(i)
            if not name:
                continue
            if name in patch:
                e = patch[name]
            wav, _ = wrap(e, e['data'])
            jobs.append((name, lambda wav=wav, name=name: encode(wav, os.path.join(OUT, 'speech', name + '.m4a'), mono=True, bitrate='48k')))
        run(jobs, 'speech')
        manifest['speech'] = speech_info(os.path.join(src, 'speech.info'))

    json.dump(manifest, open(manifest_path, 'w'))
    print('wrote', manifest_path)


if __name__ == '__main__':
    main()
