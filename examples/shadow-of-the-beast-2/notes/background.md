# The first place's background

What is drawn behind and around the playfield in the first place (outside, after "THE LAND OF KARAMOON ..."), read
from the game in play (`build/states/go600.state`, chip memory `build/go600.bin`). `tools/background.py` extracts
it (below).

## The scene, back to front

1. **Colour 0**, black ($000), wherever nothing else has a pixel.
2. **Playfield 2, plane 2: the distant landscape.** A one-plane picture, 336 x 192: its set bits are the sky
   (colour 9, a gradient down the screen), its clear bits show colour 0, so the landscape is a black silhouette
   (rocks, spires, an arch, a castle) against a dusk sky. It scrolls at a quarter of the foreground's speed and
   repeats every 336 pixels; it does not move vertically.
3. **Playfield 2, planes 4 and 6: creatures.** Cleared, and drawn into when creatures are on screen (colours 10
   to 15). Not part of the background.
4. **Playfield 1, the foreground**: the tiled playfield (`notes/screen.md`), in front of playfield 2 (BPLCON2's
   PF2PRI clear).
5. **Sprites**: Aarbron (sprites 0 and 1), the world's objects (sprites 2 to 7), the panel's items. There is no
   parallax layer made of sprites in this place.
6. **The panel**: the flask of energy (bottom left) and the item slots (top left) are sprites over the play area;
   the text strip is a one-plane screen of 16 lines below it.

So the whole background of this place is one picture (file 22) and one colour gradient; everything else in the
scene is the foreground, the characters or the panel.

## The display

- Display window $2C91 to $FCB1: 288 pixels wide (lores $91 to $1B1), lines $2C to $FB (208 rows). Fetch $38 to
  $C8 (19 words: one word more than shown, for the fine scroll).
- Rows 0 to 191 (lines $2C to $EB): dual playfield, BPLCON0 $6600. Row 192: the copper switches; rows 193 to 207
  (lines $ED to $FB): the text strip, BPLCON0 $1200 (one plane), fetch $3C to $C4.
- BPL1MOD $C4 (playfield 1's 234-byte line-interleaved rows), BPL2MOD $2E (playfield 2's 84-byte rows).
- Two copper lists, swapped each frame: $C22 (playfield 2 in the buffer at $78200/$7C100) and $FD6 (the buffer at
  $70400/$74300). Each is a fixed list of WAITs, each followed by a COP2LC/COPJMP2 pair that the game re-points to
  splice in the moves it needs at run time (the foreground's buffer wrap, playfield 1's colour bands), in line order
  (the slots by line are tabled at $1522 and $1576; the splicing is $4A94, $4AFA, $4B50, $4B94).
- A WAIT at a horizontal position of $98 lands in the middle of the line (colour clock $98, lores $130: x 159),
  just right of Aarbron's sprites; the game re-points sprites 0 and 1 there to reuse them lower down. A WAIT at $D8
  is the line's right edge, so it counts from the next line.

## Playfield 2

- **Data**: file 22 (disk 2, $363E8, $3A0 packed to $1F80), loaded to $6DE1C: 192 rows of 42 bytes, one plane,
  336 pixels wide. The game copies each row twice, side by side, into plane 2 of both display buffers: rows of 84
  bytes at $74300 and $7C100 (each $3F00 bytes, right after that buffer's planes 4 and 6). The copy at $6DE1C is
  then overwritten by playfield 1's buffer.
- **Layout in the buffer**: plane 2 at $74300 / $7C100 (84 bytes a row: the picture twice); planes 4 and 6
  line-interleaved at $70400 / $78200 (each row plane 4's 42 bytes, then plane 6's). All three advance by 84 a line
  (38 fetched + BPL2MOD $2E).
- **Scroll**: the copper's BPL2PT is $xC100 or $x4300 plus $2CE (a byte offset, 2 to $2A, even), BPLCON1's
  playfield 2 delay is $2DA (written at $3FF4 / $3DB8 and $40B4 / $3E78). Each 2-pixel step of the camera ($2BE,
  the camera's x; $33E4 right, $31E0 left) moves playfield 2 one pixel every other step ($2DC toggles): a quarter of
  the foreground's speed. At $2CE = $2C it goes back to 2 (42 bytes: the picture's width), so it wraps seamlessly.
  The leftmost pixel shown is 8 x $2CE + 16 - $2DA (mod 336): 94 in go600, with the camera at $41DA. Walking, the
  foreground moves 2 pixels a frame and playfield 2 half a pixel.
- **Vertically** it stands still in this place. The byte at $2C8 is the place's background mode: 0 (here) is the
  above; positive moves playfield 2 one pixel every step (half speed) and offsets it vertically ((192 - $2E0 / 2)
  rows of 84 bytes, wrapping through a second BPL2PT move spliced in at $4AFA); negative leaves it still.
- **Colours**: colour 9 the sky, by row (below); colours 10 to 15 ($213 $311 $422 $532 $643 $754, in the place's
  descriptor at $AC12) for the creatures in planes 4 and 6; colour 8 unused.

### The sky's gradient (COLOR09)

25 colours from the table at $44E90, copied into both copper lists by $76AC (to the word addresses tabled at $7ABE
and $7AF0) when the place is set up. Each takes effect at the start of its line:

| Rows | Colour | Rows | Colour | Rows | Colour |
|---|---|---|---|---|---|
| 0-25 | $013 | 113-117 | $813 | 136-137 | $235 |
| 26-46 | $113 | 118-121 | $923 | 138-140 | $336 |
| 47-63 | $213 | 122-124 | $A33 | 141-143 | $437 |
| 64-78 | $313 | 125-127 | $B43 | 144-147 | $538 |
| 79-90 | $413 | 128-130 | $C53 | 148-153 | $639 |
| 91-99 | $513 | 131-132 | $D63 | 154-160 | $73A |
| 100-106 | $613 | 133-134 | $E73 | 161-168 | $83B |
| 107-112 | $713 | 135 | $134 | 169-178 | $93C |
| | | | | 179-191 | $A4D |

Dark blue at the top to orange at the horizon (row 134). File 22's sky ends at row 134, so the blue colours from
row 135 down are never seen in this place.

## Sprites

No sprite carries scenery here. How the eight are used:

- **0 and 1**: Aarbron (from file 55, loaded to $46FB4), re-pointed down the screen for his upper and lower parts;
  above him the item slots and the arrow, below him the flask.
- **2 and 3**: the item slots at the top left, then (from line $40) world objects from the table at $35E (entries
  of 12 bytes: world x, world y, sprite data), placed by $4331E at their world position minus the camera ($2BE,
  $2C0), so they move with the foreground.
- **4 and 5**: world objects from the same table (the copper's pointers come from $37A and $386, written by $41B0).
- **6 and 7**: one world object at $B1A (two sprites side by side, optionally attached), built by $4324C.
- Unused sprites point at $515DC (tile 0, all zeros), which ends them at once. In the states seen (go600, and 400
  frames walking right) sprites 2 to 7 are unused below the panel.

Priorities (BPLCON2) by rows: rows 0 to 20 $22 (sprites 0 to 3 in front of playfield 1, 4 to 7 behind it); 21 to
71 $21 (sprites 0 and 1 in front, 2 to 7 behind); 72 to 128 $20 (playfield 1 in front of every sprite: Aarbron's
lower part goes behind the foreground's pixels); 129 to 191 $21. Playfield 2 is behind every sprite (PF2P 4).

## The panel

- **The flask of energy**: sprites 0 and 1 (32 x 41) at x 5, rows 150 to 190, colours 17 to 19 $A99 $820 $500
  (from line $C0). File 56 (loaded to $70000, $390 bytes): the full flask's two halves (41 rows of two words each,
  $A4 bytes apiece), the empty flask's two halves, then a 256-byte bit-reversal table. The game copies the flask
  into the sprites at $4CEFC and $4CFA8; as energy ($2A8, 80 when full) drops, $6E82 copies the empty flask's rows
  over the full one's from the top, one row for each 2 points.
- **The item slots**: sprites 0 to 3 at x 9, 27, 45, 63, rows 1 to 20, colours 17 to 19 and 21 to 23 $541 $870
  $CB8 (from line $0C). Their headers are the last $16C bytes of file 55 ($4D694 to $4D7FF); the icons are copied in
  from file 60 (loaded to $50398): 20 icons of 16 x 20, 80 bytes each, no headers (the pouch, keys, potions, a
  scroll, a dagger ...).
- **The arrow** under the chosen slot: sprite 0, rows 22 to 27 at x 9 (16 x 6), colour 17 $C00 (from line $40),
  file 55's last segment.
- **The text strip**: one plane at $501A0, two rows of 36 characters, each 8 x 7 (rows 193 to 199 and 201 to 207;
  bitplane DMA is off for line $F4 between them). Column 0 is at x -8 (the fetch starts at $3C, the window at $91),
  so 35 characters show. The font is file 58 (loaded to $50000): characters $20 to $5A, 7 bytes each; $2F28 draws a
  message (the glyph for code c at $4FF20 + 7 c). Colour 1 changes every line, $A7A $969 $858 $747 $636 $525 $414
  (the table at $2DA4, which goes on $303 $202 $101 for the fade), and is $000 while no message shows. Colour 0 is
  black.

## Playfield 1's colours

Two sets of seven (colours 1 to 7), from the table at $44D36: $344 $233 $122 $011 $221 $432 $544 above world y
$4040, $452 $343 $222 $332 $543 $654 $765 below it. The world height is in $2E8 (a second band at $2EA is $7FFF
here: none); $4337E turns it into a line ($2E8 - camera y + $2B) and $4B50 splices the colour moves in at that
line (WAIT at $D8, so from the next row). In go600 (camera y $401E) the split is at row 34.

## The palette by rows

From the copper list at $C22 in go600 (the list at $FD6 is the same). Colours 17 to 19 change with Aarbron's state
($412C writes $840 $520 $300, or $BBB while he flashes); the row of playfield 1's split follows the camera. Rows are
screen rows (line - $2C). Colour 0 is $000, colour 8 $000, colours 10 to 15 $213 $311 $422 $532 $643 $754, colours
20, 24, 28 to 31 $000 and colours 25 to 27 $221 $333 $555 on every row; the table gives the rest.

| Rows | 1-7 (playfield 1) | 9 | 17-19 | 21-23 | BPLCON2 |
|---|---|---|---|---|---|
| 0-20 | 344 233 122 011 221 432 544 | 013 | 541 870 CB8 (items) | 541 870 CB8 (items) | $22 |
| 21-25 | same | 013 | C00 870 CB8 (arrow) | 221 333 555 | $21 |
| 26-27 | same | 113 | C00 870 CB8 | 221 333 555 | $21 |
| 28-33 | same | 113 | 900 B50 1A3 (Aarbron, top) | 221 333 555 | $21 |
| 34-71 | 452 343 222 332 543 654 765 | 113, 213 from 47, 313 from 64 | 900 B50 1A3 | 221 333 555 | $21 |
| 72-128 | same | gradient | 840 520 300 (Aarbron, lower) | 221 333 555 | $20 |
| 129-148 | same | gradient | 778 547 324 | 221 333 555 | $21 |
| 149-191 | same | gradient | A99 820 500 (flask) | 221 333 555 | $21 |
| 193-207 | colour 1: the text's colour by line | | | | $00 |

`build/extract/first-place/background.json` has every band in full (`palette_bands`) and the copper's colour moves
(`copper_moves`).

## Where the data comes from

| What | File | Loaded to |
|---|---|---|
| The landscape (playfield 2) | 22 | $6DE1C, copied to $74300 / $7C100 |
| The sky's gradient, playfield 1's colour sets | in the block file 62 unpacks to $4324C ($44E90, $44D36) | |
| Playfield 2's colours 10 to 15, the place's set-up | 21 (the place's descriptor, $AC00) | $AC00 |
| The flask | 56 | $70000, copied to $4CEFC / $4CFA8 |
| The item slots, the arrow (and Aarbron) | 55 | $46FB4 |
| The item icons | 60 | $50398 |
| The font | 58 | $50000 |

Files 21 and 62 are among those run once loaded: their packed data is followed by code that unpacks them, which
`tools/files.py` does not do yet, so their tables are read from memory, not from the files.

Other places' backgrounds are files of the same size: file 4 (a wall of boulders), file 32 (a hall with three
windows), file 43 (a domed silhouette); file 35 is $1F80 bytes too but is not a 336 x 192 picture as it is.

## The extractor

```
../../tools/amiga/.venv/bin/python -I tools/background.py [build/go600.bin] [--list=c22] [--out=build/extract/first-place]
```

Writes `pf2-landscape.png` (file 22 as a palette PNG: 0 landscape, 1 sky), `pf2-coloured.png` (with the gradient),
`pf2-view.png` (the 288 x 192 window as go600 shows it), `gradient.png`, `palette-by-line.png` (32 colours a row),
`hud-flask.png` (full, then empty), `hud-items.png`, `hud-arrow.png`, `font.png`, `other-pf2-files.png` and
`background.json` (the screen, the layers, their scroll, the panel's positions and palettes, the palette bands, the
copper moves). The emulator's frame from go600 with playfield 1's buffer cleared ($641F0 to $6FFFF) shows playfield
2, Aarbron, the pouch and the flask; outside the sprites it matches `pf2-view.png` pixel for pixel.

## Open

- Where playfield 2's offset starts when the place is entered (the place set-up routines at $7C7E and the like
  set $2CE; which one sets up this place, and $2DA and the toggle, are not traced), so the remake's phase of the
  landscape against the camera is free.
- What the world objects on sprites 2 to 7 are in this place (their colours: $221 $333 $555 for 2 to 5, $000 for 6
  and 7 until set), and when they appear.
- How files 21 and 62 (and the other files run once loaded) unpack themselves.
