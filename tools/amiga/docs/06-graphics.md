# Graphics: bitplanes, palettes, sprites, fonts, tiles

How Wreckers' pictures, tiles, sprites, fonts and palettes were extracted. Sources: `local/wreckers/TODO/COMPLETED/03d-wreckers.md`
("Drawing", "The screen", "Characters and objects on screen"), `local/wreckers/notes/ui.md` ("Screen, palettes and
frame timing", "Fonts"), `local/wreckers/notes/frontend.md` (1.1, 1.6), `local/wreckers/tools/export.py`,
`sprites.py`, `findsprites.py`, `frontend_title.py`, `hud_palette.py`, `bulbscreen.py`, `build/ui/fonts.py`,
`build/ui/pointer.py`, `build/ui/hudgfx.py`.

## 1. Planar graphics and their layouts

Each bit of a pixel's colour number is in a different bitplane. What varies between games (and within one) is
how the planes are laid out in memory; `gfx/planar.py` decodes all the usual ones:

| Layout | Where it was in Wreckers |
|---|---|
| `planes`: each plane whole, one after another | the screen at $70000, 4 planes of 8,000 bytes (40 bytes a line); the title program's screens |
| `words`: per 16 pixels, one word per plane | sprites and character frames, the title files as stored, the back buffer (160 bytes a line) |
| `bytes`: per 8 pixels, one byte per plane | the interior tiles at $3808A (each tile row four longwords, one per 8-pixel column, each the four planes' bytes, written with one `movep`) |
| `lines`: each line holds plane 0's row, then plane 1's... | (not used by Wreckers; common elsewhere) |

The way to find the layout: read the drawing code (the plane step it adds, `movep`, the modulo) or try each
layout on a candidate region and look. A wrong layout gives a recognisable mess: four squashed copies side by
side (planes taken as lines), or stripes every 16 pixels.

```
python -I tools/gfx/planar.py mem.bin tiles.png 32 16 4 bytes --offset=3808a --count=16 --palette=mem.bin:1a46
```

Colour 0 is usually transparent for objects: the game's mask is the OR of the planes (Wreckers `F_AC00`), so
`to_rgb(rows, palette, transparent=0)`. Some graphics carry an explicit mask plane (`decode_mask`).

## 2. Palettes

Amiga colours are 12-bit words $0RGB (4 bits a component; times 17 for 8-bit). Find them:

- next to the code that copies 16 or 32 words to $DFF180 (COLOR00) or to a working copy that the vertical blank
  handler writes out (Wreckers' title program fades a working palette at $85B2, copied by the interrupt);
- in a copper list: `gfx/copper.py mem.bin <address>` decodes it and lists colour MOVEs by the line they take
  effect;
- from the running machine: `m.palette`, and `m.line_palettes[y]` for what each visible line was drawn with.

**Palette splits.** Wreckers shows its play screen in two palettes: the copper interrupt at beam line 204 makes the
level 3 handler load colours 0-15 from palette B, so screen lines 0-134 use palette A and lines 135-199 palette B.
A screenshot taken through the emulator is right; graphics extracted with one palette are wrong below the split
(`local/wreckers/tools/hud_palette.py` remapped the bottom of the HUD afterwards). `palette.splits(m.line_palettes)`
lists the lines where the palette changes.

## 3. Sprites and frame tables

Software sprites (blitted objects) are found through their tables: Wreckers' characters each point (record +$1C)
at a frame table of 6-byte entries (width, height, graphics address). Such tables are easy to spot in a memory
dump, and `gfx/frametables.py scan` finds them by shape (widths a multiple of 16, small heights, even pointers
inside the program, runs of several entries); `dump` draws a table's frames:

```
python -I tools/emu/snapshot.py --game=tools/wreckers.py --from=build/states/control.state --out=snap
python -I tools/gfx/frametables.py scan snap/mem.bin --lo=7dc --hi=70000
python -I tools/gfx/frametables.py dump snap/mem.bin 34770 officer.png --colours=000,000,ccc,600,...
```

This found the officer ($34770, 28 frames of 32 x 34), the droids, the aliens ($317B0, 71 frames), smoke, shots
and items. Frames facing the other way were mirrored at run time through a byte-reversal table, so only one
direction is stored.

Hardware sprites (the mouse pointer, sometimes the player) are two words per line (bit 0 and bit 1 of each pixel)
after two control words, optionally attached in pairs for 16 colours from colour 16: `planar.decode_sprite`.
Wreckers' pointer is sprites 0 and 1 attached (`build/ui/pointer.py`).

## 4. Fonts

Fixed-size one-bit glyphs, and a byte table mapping characters to glyph numbers. Wreckers: a 96-byte ASCII-to-glyph
table at $13404, a large font at $13564 (42 glyphs of 8 bytes, 8 x 8) and a small one at $13468 (6 bytes a glyph,
each row's 4 pixels in both nibbles of the byte, so it can be drawn at either half of a byte). Find a font from the
text routine (glyph number times glyph size plus the font address), or by drawing candidate regions as glyphs:

```
python -I tools/gfx/font.py game.bin 12d88 42 8 8 font-large.png --map=12c28:0:96
```

(offsets in the file: address minus the load address.)

## 5. Tiles and maps

Wreckers' interior is one flat map of pre-drawn isometric tiles: 256 tiles of 32 x 16 (`bytes` layout) and a
128 x 128 byte map, composed into a single 4,096 x 2,048 picture; the isometric look is entirely in the art. The
game shows doors opening by patching map cells from a table of (offset, tile) pairs. Extract the tile sheet and the
map array separately (as `export.py` did), then compose to check.

## 6. Pictures

Full-screen pictures are usually raw planes, often packed: unpack (02-packers.md), then draw with the layout and
palette the display code uses. Wreckers' title files unpack to 32,000 bytes, word-interleaved; the title program
de-interleaves them into the screen's planes. `tools/pic.py` draws the word-interleaved case directly. Pictures on
DOS disks are often IFF ILBM: `gfx/ilbm.py`.

## 7. Capture screens from the running game

For screens built at run time from many pieces (consoles, menus, HUDs), let the game draw them and capture:
`m.screenshot()` gives RGB as displayed (with palette splits); reading the screen memory with `planar.decode`
gives palette numbers. Switch off the moving parts first (`m.replace(routine, lambda m: None)`), set the state that
selects a variant (a flag, a text number), and capture each variant (`bulbscreen.py`: per bulb, stable and
unstable). The difference between two captures gives the patch that changes (the blinking "TEMP. CRITICAL" label).

## Tools

| Tool | Use |
|---|---|
| `tools/gfx/planar.py` | bitplanes in any layout to colour numbers and PNG; hardware sprites; masks |
| `tools/gfx/palette.py` | read and print palettes, palette splits |
| `tools/gfx/copper.py` | decode a copper list: display set-up, bitplane pointers, colours by line |
| `tools/gfx/frametables.py` | find and draw sprite frame tables |
| `tools/gfx/font.py` | one-bit fonts to a sheet and character map |
| `tools/gfx/ilbm.py` | IFF ILBM pictures |
| `tools/gfx/crop.py`, `tools/pic.py` | crop and zoom screenshots; PNG read/write; word-interleaved pictures |
