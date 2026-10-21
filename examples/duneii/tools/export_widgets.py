"""Exports the play screen's widgets (the program's table at $40668: buttons, the map window, the radar, the scroll
strips) to remake/data/widgets.json, so the page lays out and answers clicks exactly as the original.

Each entry is 24 bytes: u16 index, u32 click routine, u16 string id, u16 flags, u16 key, u16 x, u16 y, u16 width,
u16 height, u16 two more; the table ends with index $ffff.

    export_widgets.py
"""
import json
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
BASE = 0x1088
TABLE = 0x40668


class WidgetTable:
    def __init__(self, image):
        self.widgets = []
        a = TABLE
        while True:
            e = struct.unpack('>HIHHHHHHHHH', image[a - BASE:a - BASE + 24])
            if e[0] == 0xffff:
                break
            index, click, string, flags, key, x, y, w, h, f10, f11 = e
            self.widgets.append({'index': index, 'click': '$%x' % click, 'string': string, 'flags': flags, 'key': key,
                                 'x': x, 'y': y, 'width': w, 'height': h, 'extra': [f10, f11]})
            a += 24


def main():
    image = open(os.path.join(ROOT, 'build', 'exe', 'hunks.bin'), 'rb').read()
    t = WidgetTable(image)
    out = {'note': 'The play screen widgets, from the program table at $%x (index, click routine, DUNE.ENG string id, '
                   'flags, key, rectangle, two more). Index 3 the selected name line, 6 its picture, 4/5/7 the panel '
                   'buttons, 8-11 the unit order buttons, $27-$2a the scroll strips (up, right, left, down), $2b the '
                   'map, $2c the radar, $2d the whole screen.' % TABLE, 'widgets': t.widgets}
    with open(os.path.join(ROOT, 'remake', 'data', 'widgets.json'), 'w') as f:
        json.dump(out, f, indent=1)
    for w in t.widgets:
        print('%3d %-8s str %3d flags %04x key %04x  %3d,%3d %3dx%3d  %s' % (w['index'], w['click'], w['string'], w['flags'], w['key'], w['x'], w['y'], w['width'], w['height'], w['extra']))


if __name__ == '__main__':
    main()
