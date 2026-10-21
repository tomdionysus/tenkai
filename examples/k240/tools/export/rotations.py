"""The asteroid view's four rotations, exported from the original's program image:

  remake/data/rotations.json
    places      the 561 places of the view (17 a row, 33 rows): place p = row * 17 + column stands at
                x = 16 column (8 more on odd rows), y = 50 + 4 row.
    order       for each rotation 0-3, the 561 places in drawing order (the order is the places' own: place 0 first),
                each holding the surface cell drawn there, [row, column], or null for a place left empty (the
                original puts cell 0, always space, there).
    facings     for each rotation, the facing an object is drawn with for each of its 8 facings.
    subCell     for each rotation, how an object's offset inside its cell (ox 0-16 across, oy 0-8 down) moves its
                picture: dx = x[0] ox + x[1] oy + x[2], dy = y[0] ox + y[1] oy + y[2] (halves rounded down).

The rotation turns a quarter with the arrow keys (right +1, left -1) and the view menu's icons 35 (+1) and 36 (-1).

Provenance (notes/graphics.md): the order is not data in the image; F_c0ede8 builds it into $C24072 (561 words,
cell offsets x 4) from the rotation at $C36E38 each time the view is set up, and both the drawing (F_c0ea30, the
rock piles in F_c0e540) and the pointer's pick (F_c0f13e -> $C0F1E6, then F_c0eef2 / F_c0f372) go through it. The
builder's four loops are reproduced here (the image holds zeros there; checked 2026-10-19 against the table dumped
from the running original in each of the four rotations: identical). The facings
are the table at $C271CC (8 bytes a rotation, read by F_c14f52); the sub-cell offsets are F_c14f52's four cases on
the record's +$E / +$10 words.

    ../amiga-tools/.venv/bin/python -I tools/export/rotations.py      (after tools/image.py)
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '../..')
SLOW_BASE = 0xC089A8
COLUMNS = 17
ROWS = 33
FACING_TABLE = 0xC271CC


class Rotations:
    """The cell order of each rotation as F_c0ede8 builds it, and the tables read with it."""

    def __init__(self):
        self.slow = open(os.path.join(ROOT, 'build/image/slow.bin'), 'rb').read()

    def u8(self, addr):
        return self.slow[addr - SLOW_BASE]

    @staticmethod
    def build(rotation):
        """The builder's loops: cells as row * 17 + column, None for the empty places (the code's clr.w)."""
        out = []
        if rotation == 0:
            for row in range(ROWS):
                for column in range(COLUMNS):
                    out.append(row * COLUMNS + column)
        elif rotation == 1:
            for column in range(COLUMNS):
                for row in range(32, -1, -2):
                    out.append(row * COLUMNS + column)
                if column == 16:
                    break
                for row in range(31, 0, -2):
                    out.append(row * COLUMNS + column)
                out.append(None)
        elif rotation == 2:
            for row in range(32, -1, -1):
                for column in range(16 if row % 2 == 0 else 15, -1, -1):
                    out.append(row * COLUMNS + column)
                if row % 2:
                    out.append(None)
        else:
            column = 16
            for d in range(32, -1, -1):
                start = 0
                if d % 2:
                    start = 1
                    column -= 1
                for row in range(start, ROWS, 2):
                    out.append(row * COLUMNS + column)
                if d % 2:
                    out.append(None)
        assert len(out) == ROWS * COLUMNS, (rotation, len(out))
        return out

    def facings(self):
        return [[self.u8(FACING_TABLE + 8 * r + f) for f in range(8)] for r in range(4)]

    def export(self):
        orders = []
        for r in range(4):
            order = self.build(r)
            cells = [c for c in order if c is not None]
            assert len(set(cells)) == len(cells) == ROWS * COLUMNS - (0 if r == 0 else 16), r
            orders.append([None if c is None else [c // COLUMNS, c % COLUMNS] for c in order])
        return {
            'places': {'columns': COLUMNS, 'rows': ROWS, 'cell': 16, 'top': 50, 'row': 4},
            'order': orders,
            'facings': self.facings(),
            'subCell': [
                {'x': [1, 0, 0], 'y': [0, -1, 0]},
                {'x': [0, 2, 0], 'y': [0.5, 0, -8]},
                {'x': [-1, 0, 16], 'y': [0, 1, -8]},
                {'x': [0, -2, 16], 'y': [-0.5, 0, 0]}
            ]
        }


def main():
    data = Rotations().export()
    path = os.path.join(ROOT, 'remake/data/rotations.json')
    with open(path, 'w') as f:
        f.write('{\n')
        f.write('  "places": ' + json.dumps(data['places']) + ',\n')
        f.write('  "order": [\n')
        f.write(',\n'.join('    ' + json.dumps(o, separators=(',', ':')) for o in data['order']))
        f.write('\n  ],\n')
        f.write('  "facings": ' + json.dumps(data['facings']) + ',\n')
        f.write('  "subCell": ' + json.dumps(data['subCell']) + '\n')
        f.write('}\n')
    print('wrote', path)


if __name__ == '__main__':
    main()
