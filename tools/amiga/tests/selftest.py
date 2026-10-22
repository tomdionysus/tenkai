"""Self-test of the kit on synthetic inputs (tests/synth.py) and the tiny example game (examples/tiny_game.py):
every tool's command line is run on files made here, and the results are checked. No game data is needed.

    .venv/bin/python -I tests/selftest.py [--tmp=<folder>] [--only=<name>,...] [--skip-js]

Writes its files under --tmp (default: a new temporary folder). Prints one line per check; exits 1 if any fail.
"""
import json
import os
import random
import struct
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
# The repository's tsx, which runs the kit's TypeScript tools
TSX = os.path.join(KIT, '..', '..', 'node_modules', '.bin', 'tsx')
TOOLS = os.path.join(KIT, 'tools')
sys.path.insert(0, TOOLS)
sys.path.insert(0, HERE)
import kitpath  # noqa: E402,F401
import synth  # noqa: E402

PY = sys.executable
GAME = os.path.join(KIT, 'examples', 'tiny_game.py')


def run(*args, ok=(0,)):
    """Run a kit tool (path relative to tools/, or a node script); returns its output."""
    if args[0].endswith('.ts'):
        cmd = [TSX, os.path.join(KIT, args[0])] + list(args[1:])
    else:
        cmd = [PY, '-I', os.path.join(TOOLS, args[0])] + list(args[1:])
    p = subprocess.run(cmd, capture_output=True, text=True, cwd=T)
    if p.returncode not in ok:
        raise AssertionError('%s exited %d:\n%s%s' % (' '.join(args), p.returncode, p.stdout[-2000:], p.stderr[-2000:]))
    return p.stdout + p.stderr


def noise(seed, n, *span):
    """n reproducible random bytes in range(*span)."""
    rnd = random.Random(seed)
    return bytes(rnd.randrange(*span) for _ in range(n))


def write(name, data):
    path = os.path.join(T, name)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)
    return path


def check(cond, what):
    if not cond:
        raise AssertionError(what)


# ---- disk ----

def t_packers():
    from packers import decrunch, find_end, decrunch_lz2, BadChecksum
    data = noise(1, 3000, 256) + b'\x00' * 500
    blob = synth.bytekiller(data)
    check(decrunch(blob) == data, 'ByteKiller round trip')
    end, out = find_end(blob + b'\x55' * 100)
    check(end == len(blob) and out == data, 'find_end finds the blob end')
    bad = bytearray(blob)
    bad[10] ^= 1
    try:
        decrunch(bytes(bad))
        raise AssertionError('a damaged blob unpacked')
    except BadChecksum:
        pass
    lz, end = synth.lz2(data)
    check(decrunch_lz2(lz, end) == data, 'LZ2 round trip')


def t_adf():
    files = {'readme': b'hello amiga\n' * 100, 'empty': b'', 'big': bytes(range(256)) * 20}
    for ffs in (False, True):
        disk = write('disk-%s.adf' % ('ffs' if ffs else 'ofs'), synth.adf(files, ffs))
        out = run('adf.py', disk, '--files', '--map', '--extract=' + os.path.join(T, 'x-%d' % ffs))
        check('3 files' in out and ('(FFS)' in out) == ffs, 'adf.py lists the files: ' + out[:300])
        for name, data in files.items():
            got = open(os.path.join(T, 'x-%d' % ffs, name), 'rb').read()
            check(got == data, 'adf.py extracts %s (%s)' % (name, 'FFS' if ffs else 'OFS'))
    out = run('adf.py', write('blank.adf', bytes(901120)))
    check('trackloader' in out, 'adf.py on a non-DOS disk')


def t_filetable():
    data = noise(2, 5000, 16)
    blob = synth.bytekiller(data)
    disk = bytearray(901120)
    disk[100 * 512:100 * 512 + len(blob)] = blob
    disk[300 * 512:300 * 512 + 1024] = b'\xaa' * 1024
    sectors = (len(blob) + 511) // 512
    table = struct.pack('>HHI', 100, sectors, 0x40000) + struct.pack('>HHI', 300, 2, 0x50000)
    d = write('ft.adf', bytes(disk))
    t = write('ft-table.bin', b'\x00' * 16 + table)
    out = run('disk/filetable.py', d, t, '10', '2', os.path.join(T, 'ft'))
    check('ByteKiller' in out.split('\n')[0], 'filetable.py unpacks file 0: ' + out)
    check(open(os.path.join(T, 'ft', '00.unpacked'), 'rb').read() == data, 'filetable.py file 0 contents')
    check(open(os.path.join(T, 'ft', '01.bin'), 'rb').read() == b'\xaa' * 1024, 'filetable.py file 1 contents')


def t_packscan():
    data = bytearray(20000)
    data[512:516] = b'PP20'
    data[4096:4100] = b'FORM'
    data[8000:12000] = noise(3, 4000, 256)
    out = run('disk/packscan.py', write('ps.bin', bytes(data)), '--entropy')
    check('$000200' in out and 'PowerPacker' in out and 'IFF' in out, 'packscan.py signatures: ' + out)
    check('dense' in out, 'packscan.py finds the dense stretch')


def t_hunk():
    exe = write('prog.exe', synth.hunk_exe())
    img = os.path.join(T, 'prog.bin')
    names = os.path.join(T, 'prog-names.txt')
    out = run('disk/hunk.py', exe, '--load=20000', '--out=' + img, '--names=' + names)
    check('hunk 0: code' in out and 'hunk 1: data' in out and 'hunk 2: bss' in out, 'hunk.py lists: ' + out)
    image = open(img, 'rb').read()
    check(struct.unpack('>I', image[2:6])[0] == 0x20010 + 4, 'hunk.py relocates (data hunk at $20010)')
    check(image[0x10:0x15] == b'HELLO', 'hunk.py places the data hunk')
    check(open(names).read().strip() == '20000 start', 'hunk.py writes symbols')


# ---- program ----

def t_disasm_rd():
    sys.path.insert(0, os.path.dirname(GAME))
    from tiny_game import CODE
    image = bytearray(0x400)
    for addr, hexcode in CODE.items():
        if addr < 0x800:
            code = bytes.fromhex(hexcode.replace(' ', ''))
            image[addr - 0x400:addr - 0x400 + len(code)] = code
    path = write('tiny.bin', bytes(image))
    out = run('disasm.py', path, '200', '10', '600')
    check('move.w' in out and 'btst' in out, 'disasm.py: ' + out)
    listing = os.path.join(T, 'tiny.s')
    p = subprocess.run([PY, '-I', os.path.join(TOOLS, 'rd.py'), path, '400', '400', '500'], capture_output=True, text=True)
    open(listing, 'w').write(p.stdout)
    check('; ---- F_0600' in p.stdout and '; ---- F_0700' in p.stdout, 'rd.py follows jsr: ' + p.stderr)


def t_symtab():
    recs = b''
    for i, name in enumerate([b'main', b'seqproc', b'place_ef', b'fix_hero', b'collisio', b'hiscore', b'tick', b'curtune', b'cursound']):
        recs += name.ljust(8, b'\x00') + struct.pack('>HI', 0xa200, 0x1000 + 0x40 * i)
    data = noise(4, 300, 1, 32) + recs + b'\xff' * 64
    names = os.path.join(T, 'sym-names.txt')
    out = run('program/symtab.py', write('sym.bin', data), '--base=7dc', '--out=' + names)
    check('9 records' in out, 'symtab.py finds the table: ' + out)
    check('1040 seqproc type $A200' in open(names).read(), 'symtab.py writes names')


def t_strings():
    data = b'\x01\x02' + b'HELLO WORLD\xff' + b'\x00' + b'SECOND#LINE\xff' + b'\x00\x00\x00'
    data += struct.pack('>III', 0x1002, 0x100f, 0x1002) + b'\x00' * 4
    out = run('program/strings.py', write('str.bin', data), '--base=1000', '--term=ff', '--extra=#', '--tables', '--min=3')
    check("$001002  'HELLO WORLD'" in out and 'SECOND#LINE' in out, 'strings.py runs: ' + out)
    check('table $00101e: 3 pointers' in out, 'strings.py pointer table: ' + out)


# ---- gfx ----

def rows_pattern(w, h, colours):
    return [[(x * 3 + y * 5 + (x * y) % 7) % colours for x in range(w)] for y in range(h)]


def t_planar():
    from planar import decode, decode_sprite, decode_mask
    rows = rows_pattern(32, 9, 16)
    for layout in ('planes', 'lines', 'words', 'bytes'):
        data = synth.planar_encode(rows, 4, layout)
        check(decode(data, 32, 9, 4, layout) == rows, 'planar decode %s' % layout)
        path = write('pl-%s.bin' % layout, data)
        out = run('gfx/planar.py', path, os.path.join(T, 'pl-%s.png' % layout), '32', '9', '4', layout,
                  '--colours=' + ','.join('%03x' % (i * 0x111) for i in range(16)))
        check('32 x 9' in out, 'planar.py %s' % layout)
    spr = [[(x + y) % 4 for x in range(16)] for y in range(4)]
    raw = b'\x00' * 4
    for y in range(4):
        a = sum(((spr[y][x] & 1) << (15 - x)) for x in range(16))
        b = sum((((spr[y][x] >> 1) & 1) << (15 - x)) for x in range(16))
        raw += struct.pack('>HH', a, b)
    check(decode_sprite(raw, 4) == spr, 'planar decode_sprite')
    check(decode_mask(b'\x80\x01', 16, 1)[0][0] and decode_mask(b'\x80\x01', 16, 1)[0][15], 'planar decode_mask')


def t_pic():
    from pic import png, read_png
    w, h = 23, 11
    rgb = bytes((x * 11 + y * 7 + c * 40) & 255 for y in range(h) for x in range(w) for c in range(3))
    p = write('f.png', synth.png_filtered(w, h, rgb))
    check(read_png(p) == (w, h, 3, bytearray(rgb)), 'read_png with every filter')
    png(os.path.join(T, 'g.png'), w, h, rgb)
    check(read_png(os.path.join(T, 'g.png'))[3] == bytearray(rgb), 'png/read_png round trip')
    out_png = os.path.join(T, 'c.png')
    run('gfx/crop.py', p, out_png, '2', '3', '5', '4', '--zoom=2')
    cw, ch, n, px = read_png(out_png)
    check((cw, ch) == (10, 8) and px[0:3] == rgb[(3 * w + 2) * 3:(3 * w + 2) * 3 + 3], 'crop.py')
    rows = rows_pattern(320, 200, 16)
    pal = [i * 0x111 for i in range(16)]
    pic_file = write('pic.bin', synth.planar_encode(rows, 4, 'words'))
    pal_file = write('pal.bin', b'\x00' * 6 + struct.pack('>16H', *pal))
    run('pic.py', pic_file, os.path.join(T, 'pic.png'), '--palette=%s:6' % pal_file)
    check(read_png(os.path.join(T, 'pic.png'))[3][3:6] == bytes([rows[0][1] * 17] * 3), 'pic.py')


def t_palette_copper():
    pal = [0x000, 0xfff, 0xf00, 0x0f0]
    out = run('gfx/palette.py', write('p.bin', struct.pack('>4H', *pal)), '0', '4', '--png=' + os.path.join(T, 'p.png'))
    check('#ff0000' in out, 'palette.py: ' + out)
    from palette import splits
    check(splits([[1, 2], [1, 2], [3, 2]]) == [(0, [1, 2]), (2, [3, 2])], 'palette.splits')
    cop = struct.pack('>8H', 0x00e0, 0x0007, 0x00e2, 0x0000, 0x0180, 0x0123, 0x2c01, 0xff00)
    cop += struct.pack('>4H', 0x0180, 0x0fff, 0xffff, 0xfffe)
    mem = bytearray(0x200)
    mem[0x100:0x100 + len(cop)] = cop
    out = run('gfx/copper.py', write('cop.bin', bytes(mem)), '100')
    check('BPL1PTH' in out and 'bitplanes: 1 at $70000' in out and 'from line $2C: 0=$FFF' in out and 'END' in out,
          'copper.py: ' + out)


def t_font():
    glyph = bytes([0x18, 0x24, 0x42, 0x7e, 0x42, 0x42, 0x42, 0x00])
    data = b'\x00' * 8 + glyph + bytes(range(8)) + bytes([0, 1, 2])
    out = run('gfx/font.py', write('font.bin', data), '8', '2', '8', '8', os.path.join(T, 'font.png'),
              '--map=18:65:3')
    check('...##...' in out and '.######.' in out, 'font.py draws the glyph: ' + out[:200])
    meta = json.load(open(os.path.join(T, 'font.json')))
    check(meta['chars'] == {'A': 0, 'B': 1, 'C': 2}, 'font.py character map')


def t_frametables():
    img = bytearray(0x4000)
    gfx = 0x1000
    entries = b''
    for k in range(4):
        entries += bytes([16, 8]) + struct.pack('>I', gfx + k * 64)
        img[gfx + k * 64:gfx + k * 64 + 64] = synth.planar_encode(rows_pattern(16, 8, 16), 4, 'words')
    img[0x800:0x800 + len(entries)] = entries
    path = write('ft.bin', bytes(img))
    out = run('gfx/frametables.py', 'scan', path, '--base=0')
    check('$000800   4 frames  first 16x8 at $1000' in out, 'frametables.py scan: ' + out)
    out = run('gfx/frametables.py', 'dump', path, '800', os.path.join(T, 'frames.png'))
    check('4 frames' in out, 'frametables.py dump: ' + out)


def t_ilbm():
    from pic import read_png
    rows = rows_pattern(40, 6, 8)
    pal = [(i * 30, 255 - i * 30, i * 10) for i in range(8)]
    out = run('gfx/ilbm.py', write('pic.iff', synth.ilbm(40, 6, rows, pal, 3)), os.path.join(T, 'iff.png'))
    w, h, n, px = read_png(os.path.join(T, 'iff.png'))
    check((w, h) == (40, 6) and tuple(px[3:6]) == pal[rows[0][1]], 'ilbm.py: ' + out)


# ---- emulator ----

def t_play_states():
    out = run('emu/play.py', '--game=' + GAME, '--script=0:right,20:still,25:save=mid,30:shot', '40', '--every=20',
              '--shots=shots', '--states=states', '--quiet')
    check('ran to frame 40' in out, 'play.py runs: ' + out)
    check(os.path.exists(os.path.join(T, 'states', 'mid.state')) and os.path.exists(os.path.join(T, 'shots', '00030.png')),
          'play.py saves states and shots')
    from game import Game
    m = Game(GAME).machine(os.path.join(T, 'states', 'mid.state'))
    check(m.frame == 25 and m.word(0x2000) == 20, 'a saved state resumes (frame %d, counter %d)' % (m.frame, m.word(0x2000)))


def t_snapshot_copper():
    out = run('emu/snapshot.py', '--game=' + GAME, '--frames=3', '--out=snap')
    check('saved frame 3' in out, 'snapshot.py: ' + out)
    out = run('gfx/copper.py', os.path.join(T, 'snap', 'mem.bin'), '3800')
    check('bitplanes: 1 at $8000' in out, 'copper.py on a snapshot: ' + out)
    st = json.load(open(os.path.join(T, 'snap', 'state.json')))
    check(st['regs']['pc'] in (0x412, 0x40c, 0x40e, 0x410), 'snapshot state pc $%x' % st['regs']['pc'])


def t_cover_hotspots():
    cov = os.path.join(T, 'cov.txt')
    out = run('emu/cover.py', '--game=' + GAME, '--script=0:right', '10', '--out=' + cov)
    addrs = set(int(a, 16) for a in open(cov))
    check({0x400, 0x500, 0x600, 0x60c, 0x700} <= addrs, 'cover.py records the handler and tick: ' + out)
    out = run('emu/hotspots.py', '--game=' + GAME, '10', '--listing=' + os.path.join(T, 'tiny.s'))
    check('F_0400' in out or 'L_0412' in out, 'hotspots.py: ' + out)


def t_finder_watch():
    out = run('emu/finder.py', '--game=' + GAME, '--hold=right', '--frames=20', '--lo=1000', '--hi=3000')
    check('word $02000' in out, 'finder.py finds the counter: ' + out)
    out = run('emu/watch.py', '--game=' + GAME, '--script=0:right', '2000', '2002', '5', '--writes')
    check('00060c  write' in out, 'watch.py finds the writer: ' + out)


def t_tracer():
    trace = os.path.join(T, 'trace.json')
    p = subprocess.run([PY, '-I', os.path.join(TOOLS, 'emu', 'tracer.py'), '--game=' + GAME, '--tick=600',
                        '--fields=counter=2000:H,sum=2002:H', '--input=700:d1', '--seed=5', '--commands=0,1,2,3', '30'],
                       capture_output=True, text=True, cwd=T)
    check(p.returncode == 0, 'tracer.py ran: ' + p.stderr)
    open(trace, 'w').write(p.stdout)
    d = json.loads(p.stdout)
    seq, tr = d['commands'], d['trace']
    check(len(tr) == 31, 'tracer.py entries %d' % len(tr))
    # the tiny game reads its input inside the tick, so tick k gets command k + 1 (see TickTracer.drive)
    check(all(tr[t]['sum'] == sum(seq[1:t + 1]) for t in range(31)), 'tracer.py drives input through the game')
    out = run('emu/tracediff.py', trace, trace)
    check('identical for 31 ticks' in out, 'tracediff.py on equal traces')
    other = json.loads(p.stdout)
    other['trace'][17]['sum'] += 1
    t2 = write('trace2.json', json.dumps(other).encode())
    out = run('emu/tracediff.py', trace, t2, ok=(1,))
    check('first difference at tick 17' in out, 'tracediff.py finds the difference: ' + out)


def t_replayer():
    blob, base, init, play, flag = synth.sound_driver()
    drv = write('drv.bin', blob)
    wav = os.path.join(T, 'drv.wav')
    log = os.path.join(T, 'drv.log.json')
    out = run('sound/replayer.py', drv, '%x' % base, '--play=%x' % play, '--call=%x' % init,
              '--until-zero=%x' % flag, '--frames=400', wav, '--log=' + log)
    check("'rms'" in out and "'peak': 0" not in out, 'replayer.py renders sound: ' + out)
    out = run('paula.py', 'mix', log, os.path.join(T, 'drv2.wav'))
    check('drv2.wav' in out, 'paula.py mix: ' + out)
    raw = write('sq.raw', bytes([0x60] * 16 + [0xa0] * 16) * 100)
    out = run('paula.py', 'pcm', raw, os.path.join(T, 'sq.wav'), '--period=428')
    check('8287.1 Hz' in out, 'paula.py pcm: ' + out)


# ---- js ----

def t_js():
    src = os.path.join(T, 'repo', 'src')
    os.makedirs(src, exist_ok=True)
    git = lambda *a: subprocess.run(['git', '-C', os.path.join(T, 'repo')] + list(a), capture_output=True, text=True, check=True)
    open(os.path.join(src, 'Mover.js'), 'w').write('// moves (F_1D72)\nexport const step = (x) => x + 1 // $25F3A\n')
    git('init', '-q')
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '.')
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'first')
    out = run('js/AddressLint.ts', src, ok=(1,))
    check('2 lines name addresses' in out, 'AddressLint finds addresses: ' + out)
    p = subprocess.run([TSX, os.path.join(KIT, 'js', 'SourceTrail.ts'), 'HEAD', 'src', 'notes'],
                       capture_output=True, text=True, cwd=os.path.join(T, 'repo'))
    check('2 lines' in p.stdout and 'F_1D72' in open(os.path.join(T, 'repo', 'notes', 'Mover.md')).read(),
          'SourceTrail writes the trail: ' + p.stdout + p.stderr)
    open(os.path.join(src, 'Mover.js'), 'w').write('// moves the officer one step\nexport const step = (x) => x + 1\n')
    out = run('js/AddressLint.ts', src)
    check('no addresses' in out, 'AddressLint passes clean code')
    p = subprocess.run([TSX, os.path.join(KIT, 'js', 'CommentOnlyCheck.ts'), 'src'], capture_output=True, text=True,
                       cwd=os.path.join(T, 'repo'))
    check(p.returncode == 0 and '0 with code changes' in p.stdout, 'CommentOnlyCheck: comments only: ' + p.stdout + p.stderr)
    open(os.path.join(src, 'Mover.js'), 'w').write('export const step = (x) => x + 2\n')
    p = subprocess.run([TSX, os.path.join(KIT, 'js', 'CommentOnlyCheck.ts'), 'src'], capture_output=True, text=True,
                       cwd=os.path.join(T, 'repo'))
    check(p.returncode == 1 and 'code changed: src/Mover.js' in p.stdout, 'CommentOnlyCheck: code changed: ' + p.stdout + p.stderr)


CHECKS = [t_packers, t_adf, t_filetable, t_packscan, t_hunk, t_disasm_rd, t_symtab, t_strings, t_planar, t_pic,
          t_palette_copper, t_font, t_frametables, t_ilbm, t_play_states, t_snapshot_copper, t_cover_hotspots,
          t_finder_watch, t_tracer, t_replayer, t_js]


def main(argv):
    global T
    opts = dict((a[2:].split('=', 1) + [''])[:2] for a in argv if a.startswith('--'))
    T = os.path.abspath(opts['tmp']) if opts.get('tmp') else tempfile.mkdtemp(prefix='amiga-tools-test-')
    os.makedirs(T, exist_ok=True)
    only = set(opts['only'].split(',')) if opts.get('only') else None
    failed = 0
    for fn in CHECKS:
        name = fn.__name__[2:]
        if (only and name not in only) or (name == 'js' and 'skip-js' in opts):
            continue
        try:
            fn()
            print('ok    %s' % name)
        except Exception as e:      # report every check, not just the first failure
            failed += 1
            print('FAIL  %s: %s' % (name, e))
    print('%d checks failed' % failed if failed else 'all checks passed (files in %s)' % T)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
