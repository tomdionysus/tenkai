# The map and information screens' data for the remake (remake/src/screens.js), from tools/screens.py's export
# (build/screens/export) and the main program (build/game.bin, loaded at $7DC):
#
#   python3 tools/screens_data.py
#
# remake/data/screens.json: palette A, the icons' places and looks, the faces' places, the room hotspots, the
# zone rectangles, the four icon hotspots, the text layouts, the bars, and $BB00 (by entity state: 0 = the
# report is built when the slot is chosen, else emptied, L_BAC0; 256 bytes, since the state byte indexes past
# the table into the code after it). The pictures are copied as screens-*.png.
import os, json, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
EXP = os.path.join(ROOT, 'build', 'screens', 'export')
DATA = os.path.join(ROOT, 'remake', 'data')
GAME = os.path.join(ROOT, 'build', 'game.bin')
BASE = 0x7dc

PICTURES = {
    'map-screen-top.png': 'screens-map.png',
    'icons.png': 'screens-icons.png',
    'markers.png': 'screens-markers.png',
    'faces.png': 'screens-faces.png',
    'corner-no-scorebox.png': 'screens-corner.png',
}


def main():
    src = json.load(open(os.path.join(EXP, 'screens.json')))
    game = open(GAME, 'rb').read()
    table = game[0xbb00 - BASE:0xbb00 - BASE + 256]
    assert table[:18] == bytes.fromhex('000000010100010000010100010101010100'), 'game.bin: $BB00 not where expected'
    out = {
        'palette': src['palette']['A'],
        'icons': {'modes012': src['icons']['modes012'], 'looks': src['icons']['looks']},
        'markers': src['markers'],
        'faces': src['faces'],
        'rooms': src['rooms'],
        'zones': src['zones'],
        'hotspots': [{k: h[k] for k in ('n', 'x0', 'x1', 'y0', 'y1')} for h in src['hotspots']],
        'texts': src['texts'],
        'bars': {'colours': src['bars']['colours'], 'x': src['bars']['x'], 'y': src['bars']['y'], 'height': src['bars']['height']},
        'speechReset': list(table),
    }
    with open(os.path.join(DATA, 'screens.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    for a, b in PICTURES.items():
        shutil.copyfile(os.path.join(EXP, a), os.path.join(DATA, b))
    print('wrote remake/data/screens.json and', ', '.join(PICTURES.values()))


if __name__ == '__main__':
    main()
