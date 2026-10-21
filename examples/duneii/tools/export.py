"""Exports Dune II's data from the extracted disks (build/disks/1..5) and the unpacked program (build/exe) into
remake/data, for the remake to load.

    export.py [--only=palette,tiles,shapes,pictures,animations,fonts,strings,scenarios]

Writes:
  palette.json            the in-game palette (SCREENA.ENG's) and every scene palette, as CSS colours
  tiles.png               ICON.ICN's 418 tiles, 16x16, 32 a row, in the in-game palette
  tiles.index.png         the same as palette numbers (grey level = number * 8), for remapping
  shapes/<file>.png       each shape file as an atlas in its palette (RGBA; mask or colour 0 clear)
  shapes/<file>.index.png the same as palette numbers (grey = number * 8, alpha as above)
  shapes/<file>.json      frames {x, y, w, h} and header fields, and which palette the colours use
  pictures/<file>.png     every CPS picture in its own palette (the in-game one when it has none)
  animations/<file>.png   each WSA as a strip of frames, palette numbers as grey (= number * 8)
  animations/<file>.json  frame count and size, and the palette when known
  fonts/<file>.json       glyphs for Tenkai's BitmapFont.fromBits, one layer of bits per colour
  strings/<file>.json     string tables, compressed texts, mentat topics, region lists
  scenarios/<file>.json   the 66 scenarios decoded (tools/scenario.py)
  regions/rgnclk.json     the map's region under each 2 x 2 pixels (RGNCLK.CPS), for the region choice
"""
import glob
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
KIT = os.path.join(ROOT, '..', 'amiga-tools', 'tools')
sys.path.insert(0, KIT)
sys.path.insert(0, os.path.join(KIT, 'westwood'))
sys.path.insert(0, HERE)
import kitpath  # noqa: F401,E402
from formats import Cps, Shapes, Wsa, Icons  # noqa: E402
from fonts import Font  # noqa: E402
from texts import StringTable, Digraphs, MentatTopics  # noqa: E402
from planar import rgb12  # noqa: E402
from pic import png  # noqa: E402
from scenario import ScenarioFile
from emc import Script  # noqa: E402

DISKS = os.path.join(ROOT, 'build', 'disks')
OUT = os.path.join(ROOT, 'remake', 'data')


class Disks:
    """The extracted files by name, whichever disk holds them."""

    def __init__(self, root):
        self.paths = {}
        for path in sorted(glob.glob(os.path.join(root, '*', '*'))):
            if os.path.isfile(path):
                self.paths.setdefault(os.path.basename(path).upper(), path)

    def read(self, name):
        return open(self.paths[name.upper()], 'rb').read()

    def names(self, pattern):
        import fnmatch
        return sorted(n for n in self.paths if fnmatch.fnmatch(n, pattern.upper()))


class Exporter:
    SHAPE_FILES = ['UNITS.SHP', 'UNITS1.SHP', 'UNITS2.SHP', 'SHAPES.SHP', 'MOUSE.SHP', 'PIECES.SHP', 'ARROWS.SHP',
                   'MENSHPA.SHP', 'MENSHPH.SHP', 'MENSHPO.SHP', 'MENSHPM.SHP', 'BTTN.ENG', 'CHOAM.ENG', 'MENTAT.ENG']
    FONT_FILES = ['NEW6P.ENG', 'NEW8P.FNT', 'INTRO.FNT', 'FINTRO.FNT']
    # Which palette each shape file's colours use (the mentat shapes sit on the mentat pictures)
    SHAPE_PALETTE = {'MENSHPA.SHP': 'MENTATA.CPS', 'MENSHPH.SHP': 'MENTATH.CPS', 'MENSHPO.SHP': 'MENTATO.CPS',
                     'MENSHPM.SHP': 'MENTATM.CPS', 'MENTAT.ENG': 'MENTATA.CPS', 'PIECES.SHP': 'DUNEMAP.CPS',
                     'ARROWS.SHP': 'DUNEMAP.CPS'}

    def __init__(self, disks, out):
        self.disks = disks
        self.out = out
        self.game = Cps(disks.read('SCREENA.ENG')).palette
        self.palettes = {}

    def path(self, *parts):
        p = os.path.join(self.out, *parts)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        return p

    @staticmethod
    def css(palette):
        return ['#%02x%02x%02x' % rgb12(c) for c in palette]

    @staticmethod
    def write_json(path, value):
        with open(path, 'w') as f:
            json.dump(value, f, indent=1)

    # Pixels

    @staticmethod
    def rgba(rows, palette, clear=None, mask=None, index=False):
        out = bytearray()
        for y, row in enumerate(rows):
            for x, c in enumerate(row):
                out += bytes((c * 8,) * 3) if index else bytes(rgb12(palette[c]))
                transparent = (mask is not None and not mask[y][x]) or (mask is None and clear is not None and c == clear)
                out.append(0 if transparent else 255)
        return out

    @staticmethod
    def sheet(images, columns, cell_w, cell_h):
        """One image from many (rows of numbers or None for clear), in a grid; returns rows and alpha rows."""
        n = len(images)
        rows_n = max(1, (n + columns - 1) // columns)
        W, H = columns * cell_w, rows_n * cell_h
        pix = [[0] * W for _ in range(H)]
        alpha = [[False] * W for _ in range(H)]
        for k, (rows, mask) in enumerate(images):
            ox, oy = (k % columns) * cell_w, (k // columns) * cell_h
            for y, row in enumerate(rows):
                for x, c in enumerate(row):
                    pix[oy + y][ox + x] = c
                    alpha[oy + y][ox + x] = mask[y][x] if mask is not None else True
        return pix, alpha

    # Parts

    def palette(self):
        pals = {'game': self.css(self.game)}
        for name in self.disks.names('*.CPS') + ['SCREENA.ENG', 'SCREENH.ENG', 'SCREENO.ENG', 'TITLE.ENG', 'HERALD.ENG']:
            pic = Cps(self.disks.read(name))
            if pic.palette:
                pals[name] = self.css(pic.palette)
        for name in self.disks.names('*.WSA'):
            if Wsa(self.disks.read(name)).is_cps:
                pic = Cps(self.disks.read(name))
                if pic.palette:
                    pals[name] = self.css(pic.palette)
        for name in self.disks.names('*.PAL'):
            raw = self.disks.read(name)
            pals[name] = self.css(struct.unpack('>%dH' % (len(raw) // 2), raw))
        pals['_note'] = ('game is SCREENA.ENG\'s palette, the play screen\'s; colours 0 and 31 are both black, so a '
                         'colour picture cannot tell them apart: use the .index.png files for palette numbers')
        self.palettes = pals
        self.write_json(self.path('palette.json'), pals)

    def tiles(self):
        icn = Icons(self.disks.read('ICON.ICN'))
        images = [(t, None) for t in icn.tiles]
        pix, alpha = self.sheet(images, 32, icn.width, icn.height)
        W, H = len(pix[0]), len(pix)
        png(self.path('tiles.png'), W, H, self.rgba(pix, self.game)[0::1], rgba=True)
        png(self.path('tiles.index.png'), W, H, self.rgba(pix, self.game, index=True), rgba=True)
        self.write_json(self.path('tiles.json'), {'count': len(icn.tiles), 'width': icn.width, 'height': icn.height,
                                                  'columns': 32, 'palette': 'game'})

    def shapes(self):
        for name in self.SHAPE_FILES:
            shapes = Shapes(self.disks.read(name)).shapes
            palette_name = self.SHAPE_PALETTE.get(name, 'SCREENA.ENG')
            palette = Cps(self.disks.read(palette_name)).palette
            # Pack left to right in rows of up to 320 pixels
            frames = []
            x = y = row_h = 0
            for s in shapes:
                if x + s.width > 320:
                    x, y, row_h = 0, y + row_h + 1, 0
                frames.append({'x': x, 'y': y, 'w': s.width, 'h': s.height, 'masked': s.mask is not None,
                               'flags': s.flags, 'planes': s.planes})
                x += s.width + 1
                row_h = max(row_h, s.height)
            W = max(1, max((f['x'] + f['w'] for f in frames), default=1))
            H = max(1, y + row_h)
            pix = [[0] * W for _ in range(H)]
            alpha = [[False] * W for _ in range(H)]
            for s, f in zip(shapes, frames):
                for yy in range(s.height):
                    for xx in range(s.width):
                        c = s.rows[yy][xx]
                        pix[f['y'] + yy][f['x'] + xx] = c
                        alpha[f['y'] + yy][f['x'] + xx] = s.mask[yy][xx] if s.mask is not None else c != 0
            base = name.replace('.', '_')
            png(self.path('shapes', base + '.png'), W, H, self.rgba(pix, palette, mask=alpha), rgba=True)
            png(self.path('shapes', base + '.index.png'), W, H, self.rgba(pix, palette, mask=alpha, index=True), rgba=True)
            self.write_json(self.path('shapes', base + '.json'), {
                'file': name, 'palette': palette_name, 'frames': frames,
                'transparency': 'masked shapes: clear where the mask is clear; unmasked shapes: colour 0 is clear '
                                '(assumed from how the pictures look; not yet checked in the program)'})

    def pictures(self):
        names = self.disks.names('*.CPS') + ['SCREENA.ENG', 'SCREENH.ENG', 'SCREENO.ENG', 'TITLE.ENG', 'HERALD.ENG',
                                             'MISC.ENG', 'AND.ENG']
        for name in self.disks.names('*.WSA'):
            if Wsa(self.disks.read(name)).is_cps:
                names.append(name)
        made = []
        for name in names:
            pic = Cps(self.disks.read(name))
            palette = pic.palette or self.game
            png(self.path('pictures', name.replace('.', '_') + '.png'), 320, 200,
                self.rgba(pic.rows, palette), rgba=True)
            png(self.path('pictures', name.replace('.', '_') + '.index.png'), 320, 200,
                self.rgba(pic.rows, palette, index=True), rgba=True)
            made.append({'file': name, 'png': name.replace('.', '_') + '.png', 'ownPalette': bool(pic.palette)})
        self.write_json(self.path('pictures', 'index.json'), made)

    def animations(self):
        made = []
        for name in self.disks.names('*.WSA'):
            wsa = Wsa(self.disks.read(name))
            if wsa.is_cps:
                continue
            frames = wsa.frames()
            W, H = wsa.width * len(frames), wsa.height
            pix = [sum((f[y] for f in frames), []) for y in range(H)]
            png(self.path('animations', name.replace('.', '_') + '.png'), W, H, self.rgba(pix, self.game, index=True), rgba=True)
            pal = name.replace('.WSA', '.PAL')
            info = {'file': name, 'frames': len(frames), 'width': wsa.width, 'height': wsa.height,
                    'pixels': 'palette numbers as grey (= number * 8)',
                    'palette': pal if pal in self.disks.paths else None}
            self.write_json(self.path('animations', name.replace('.', '_') + '.json'), info)
            made.append(info)
        self.write_json(self.path('animations', 'index.json'), made)

    def fonts(self):
        for name in self.FONT_FILES:
            if name not in self.disks.paths:
                continue
            font = Font(self.disks.read(name))
            codes = sorted(font.glyphs)
            cell_w = max(16, max(g.bits for g in font.glyphs.values()))
            cell_h = max(g.height for g in font.glyphs.values())
            colours = sorted({v for g in font.glyphs.values() for r in g.rows for v in r if v})
            layers = {}
            for c in colours:
                layers[str(c)] = []
                for code in codes:
                    g = font.glyphs[code]
                    rows = [0] * g.height
                    for y, row in enumerate(g.rows):
                        bits = 0
                        for x, v in enumerate(row):
                            if v == c:
                                bits |= 1 << (cell_w - 1 - x)
                        rows[y] = bits
                    layers[str(c)].append(rows)
            self.write_json(self.path('fonts', name.replace('.', '_') + '.json'), {
                'file': name, 'cellWidth': cell_w, 'cellHeight': cell_h, 'height': font.height,
                'characters': {chr(code): i for i, code in enumerate(codes)},
                # The header's third byte is the glyph's width plus 3 (ink, shadow, 2 more); two less is the
                # advance, as the original's play screen shows its sidebar text (CONST. YARD, BUILD IT, DMG)
                'widths': [max(0, font.glyphs[code].width - 2) for code in codes],
                'tops': [font.glyphs[code].top for code in codes],
                'layers': layers,
                'note': 'one BitmapFont.fromBits({bits: layers[colour], ...}) per colour; draw the layers in order. '
                        'Colour 1 is the letter, 30/31 its shadow (NEW6P, NEW8P); INTRO uses 1 and 2.'})

    def _digraphs(self):
        exe = open(os.path.join(ROOT, 'build', 'exe', 'hunks.bin'), 'rb').read()
        at = exe.find(b' etainosrlhcdupm')
        assert at >= 0, 'the digraph table is not in build/exe/hunks.bin: run tools/unpack.py'
        return Digraphs(exe[at:at + 144])

    def strings(self):
        dig = self._digraphs()
        plain = ['DUNE.ENG', 'MESSAGE.ENG', 'INTRO.ENG', 'FINTRO.ENG']
        packed = ['TEXTA.ENG', 'TEXTH.ENG', 'TEXTO.ENG', 'PROTECT.ENG']
        for name in plain:
            self.write_json(self.path('strings', name.replace('.', '_') + '.json'), StringTable(self.disks.read(name)).strings)
        for name in packed:
            self.write_json(self.path('strings', name.replace('.', '_') + '.json'), StringTable(self.disks.read(name), dig).strings)
        for name in ['MENTATA.ENG', 'MENTATH.ENG', 'MENTATO.ENG']:
            m = MentatTopics(self.disks.read(name), dig)
            self.write_json(self.path('strings', name.replace('.', '_') + '.json'), {'info': m.info, 'topics': m.topics})
        for name in self.disks.names('REGION?.INI'):
            self.write_json(self.path('strings', name.replace('.', '_') + '.json'), self._ini(self.disks.read(name).decode('latin-1')))
        if 'CREDITS.ENG' in self.disks.paths:
            raw = self.disks.read('CREDITS.ENG')
            self.write_json(self.path('strings', 'CREDITS_ENG.json'), {'raw': raw.decode('latin-1')})

    @staticmethod
    def _ini(text):
        out = {}
        section = None
        for line in text.splitlines():
            line = line.split(';')[0].strip()
            if not line:
                continue
            if line.startswith('['):
                section = line.strip('[]')
                out[section] = {}
            elif '=' in line and section is not None:
                k, v = line.split('=', 1)
                out[section][k.strip()] = v.strip()
        return out

    def scenarios(self):
        made = []
        for name in self.disks.names('SCEN?[0-9][0-9][0-9].INI'):
            raw = self.disks.read(name)
            if raw[:1] == b';':
                continue            # SCENO000.INI: a leftover text file
            scen = ScenarioFile(raw)
            self.write_json(self.path('scenarios', name.replace('.INI', '.json')), scen.data)
            made.append(name.replace('.INI', '.json'))
        self.write_json(self.path('scenarios', 'index.json'), made)

    def regions(self):
        """RGNCLK.CPS: the map's region under each pair of pixels (the Amiga's: 152 x 60 bytes, a byte for each 2 x 2
        pixels of the map's 304 x 120 area at (8, 24); the PC's is a byte a pixel), for the region a click is on."""
        data = self.disks.read('RGNCLK.CPS')
        size, compression, unpacked, pbytes = struct.unpack('<HHIH', data[:10])
        from lcw import format80
        px, _ = format80(data, unpacked, 10 + pbytes) if compression == 4 else (data[10 + pbytes:10 + pbytes + unpacked], 0)
        self.write_json(self.path('regions', 'rgnclk.json'), {'note': 'RGNCLK.CPS: the region (1-27, 0 none) of each 2 x 2 pixels of the map area', 'x': 8, 'y': 24, 'width': 152, 'height': 60, 'scale': 2, 'regions': list(px[:152 * 60])})


class ScriptExport:
    """The three EMC scripts as JSON (order: each type's entry in words; code: the instruction words)."""

    def __init__(self, exporter):
        self.exporter = exporter

    def run(self):
        for name in ['UNIT.EMC', 'BUILD.EMC', 'TEAM.EMC']:
            sc = Script(self.exporter.disks.read(name))
            self.exporter.write_json(self.exporter.path('scripts', name.replace('.', '_') + '.json'),
                                     {'file': name, 'order': sc.order, 'code': sc.code, 'text': sc.text})


def main():
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
    parts = opts.get('only', 'palette,tiles,shapes,pictures,animations,fonts,strings,scenarios,scripts,regions').split(',')
    ex = Exporter(Disks(DISKS), OUT)
    for part in parts:
        if part == 'scripts':
            ScriptExport(ex).run()
        else:
            getattr(ex, part)()
        print('exported', part)


if __name__ == '__main__':
    main()
