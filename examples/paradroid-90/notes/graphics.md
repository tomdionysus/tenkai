# Graphics

## The screen (confirmed)

- Play: 320 pixels wide, four planes interleaved by line (160 bytes a line), the deck's background copied each pass
  from a ring of 256 lines (`$1976` points at it; `F_b3d0`), the view's top line in the ring at `$126A`.
- The deck scrolls only vertically; it is exactly the screen's width (40 tiles of 8 pixels).
- Palette: 16 colours for the playfield, 17-31 for hardware sprites; colours 2 and 3 are changed by the copper.

## Deck tiles (confirmed)

- 8 x 8 pixels, 32 bytes each: a row is the four planes' bytes. The table's address is at $1212 ($3D01E).
- A map cell is two words: the tile number times 32 (low five bits flags) and an overlay chain (doors, consoles and
  the like, through a table at $56F8; `F_b038`, `F_b148`, `F_b156`, `F_b180`).

## Object frames (confirmed)

- `F_36760` draws an object (a2): frame number = +$62 + $64 + $66, frame table at $3B416, 12 bytes an entry:
  graphics address (long), height less one, y offset, width code ($10 for 16 pixels, else 32), x offset. The table
  holds offsets in the file and is fixed up at start: export it from play memory.
- A row is the mask then the four planes: 16 wide one word each (10 bytes a row), 32 wide one long each (20 bytes).
- 406 frames: `tools/export/frames.py`.

## Palettes

- Six deck palettes at $5618, 32 bytes each; a ship takes one at random (`F_a686`: `$274(a5)` = random x 6, times
  32). They differ in colours 10-14, the deck's main tone.
