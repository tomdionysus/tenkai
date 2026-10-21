# Graphics of the main game

How playk240 draws what the player sees during play, the tables the pictures come from, and what the exporter
(`tools/export/graphics.py`) writes. Addresses are the emulator's (chip hunk at $14C20, code/data from $C089A8);
they stay here. Read 2026-10-19 from the listing, checked in the emulator (port 8081) and by recomposing the first
asteroid screen from the exported pictures (identical to the game's back buffer bar the building and 36 pixels of
stars hidden under rock).

## The screen

- One copper list at the start of the chip hunk ($14C20): BPLCON0 $4200 (4 planes, lores), DIW $2C81-$F4C1:
  **320 x 200**, plane modulo 0, the planes separate (8000 bytes apart, `$1F40`). Colours 0-15 from the copper
  at $14C82+; 16-31 the sprites'. The level-3 interrupt (vertical blank, $C09334) re-points COP1LC each frame,
  counts frames, positions the pointer sprites and runs the colour cycle and the screen shake.
- **Windows** switch to 5 planes (BPLCON0 $5200, F_c0e0cc / F_c0ddf0). Colours 0-15 are then loaded dark
  ($C239CA: a quarter-bright copy) and 16-31 keep the normal ones, so the view behind a window is dimmed and
  everything drawn in the window sets the 5th plane (blits take the 5th plane from $15364, 64 bytes of $FF; text
  ORs it in). Palette `window` in palettes.json.
- **Buffers**: three 40000-byte chip screens (5 planes each) allocated at start (table $C08E12 of sizes, pointers
  stored at $C08ED2+): $C08ED2 the back buffer drawn into, $C08ED6 the shown one (swapped by F_c0e078 after a wait
  for line $E0, which also re-points the copper's BPLxPT), $C08EDA the background (stars and the asteroid's rock
  body), copied whole into the back buffer every frame (F_c0dee8: one blit of 4 planes, F_c0df2c: 5 planes).
  Other allocations: $C08EE2 (22800 chip) the alien race's space pictures (aNdata2), $C08EE6 (8000 chip) a one-plane
  overlay for the map's sensor ranges, $C08EDE a load buffer (files from disk 3).
- **Palettes** (data hunk, 32 words each): $C2394A the game (`game`), $C2398A/$C239AA/$C239CA the window
  variants, $C2390A black (fades; also where an IFF's CMAP is put), $C238CA the fade's working copy (F_c0e316,
  F_c0e37a step it every 4 frames from the vertical blank).
- **Colour cycle**: while $C0955D is set (the asteroid view) the vertical blank swaps the copper's colours 14 and
  15 every 14 frames (copper words at $14CBA/$14CBE: red $700 and yellow $FF2): the blinking lights. Exported as
  palettes `game` / `gameCycled` and `cycles.blink`.
- **Sector map**: colours 14 and 15 become colour 2 and colour 1 (F_c0e47e saves them in $C36870 and the old
  ones are put back by F_c0e3e0): palette `sector`.
- **Screen shake**: BPLCON1 written from the vertical blank with random scroll values while $C28BD0 counts down
  (an explosion) or while a fade runs. Not a picture; the remake shakes the view by 0-15 pixels.
- **Sprites**: only the pointer, an attached pair (sprites 0 and 1, 15 colours: 16-31) at $14D04 + n * $90,
  three pointers (n from $C36E40 in the modes that change it); sprites 2-7 point at the blank $14EB4. The
  image's top-left is drawn one pixel left of the pointer's x (sprite x = x + $80, the display window starts at
  $81): hot spot (1, 0).

## The bob routine and the picture form

Almost everything is blitted by **F_c152be** (and copies of it: F_c0d3e4, F_c0d4ba with the third buffer): a0 =
the picture's planes, a2 = its mask, d2 = height, d6 = width in words, d0/d1 = x/y of the top-left, clipped to the
box at $C26DAE-$C26DB4. The form, everywhere: **4 planes one after another, each w words by h rows, then a
1-plane mask** of the same size (mask = planes + 8 w h). Cookie-cut blit (minterm $CA with shift); in 5-plane
mode a 5th blit sets the 5th plane from $15364 through the mask. Tables of pictures are 10-byte entries
(long planes, long mask, word height); the width comes from the caller or is (mask - planes) / 8h words.

The exporter writes every picture as 8-bit indexed PNG sheets whose pixel values are colour numbers (0-31) and
255 where the mask leaves the pixel out (transparent in tRNS); the PLTE is for viewing only.

## The asteroid view

- **Grid**: 17 columns x 33 rows of cells, staggered: cell slot (c, r) is at x = 16 c + 8 (r odd), y = 50 + 4 r
  (built by F_c0ede8 into $C244D4 / $C24936, and the cell order for each of the 4 view rotations into $C24072;
  $C36E38 the rotation, F_c0ea02 / F_c0ea18 turn it). The surface map (pointer $C368A0) has 4 bytes a cell: word 0
  bits 0-3 the rock pile under the cell, word 1 the surface: 0 space, 45-66 a ground/rock tile, bit 15 a
  building (bits 0-13 index its 14-byte record at $C368A4; byte 0 of the record is the building's type), bit 14
  with bit 15 a building under construction (stage = bits 4-5 of word 0: scaffold pictures 41-44).
- **Strips**: the surface and every building are **16-pixel-wide vertical strips**, one per cell, from the strip
  table at $165D6 (79 entries, relocated at start by F_c0ab72: entries 1-44 + $1AB54, 45-79 + $1E1F0), followed
  directly by the alien race's 40 at $168EC (file aNdata3, entries 80-119, relocated + $16A7C). A cell's tile or
  building type n is entry n. Surface strips are stored **bottom row first** and blitted upwards (F_c0ec60 with
  modulo -42): the bottom row lands on line y + 2 of the cell slot (byte offset $820 + ... in F_c0ea30), so a
  taller strip is a taller building. The exporter flips them upright; anchor = bottom-left pixel at (x, y + 2).
- **The rock body**: F_c0e540 draws the background once per view: clear, stars (F_c0f1e8), then for each cell
  with a pile (word 0 bits 0-3, 1-15) the pile's pieces from $C25242 (4 strip numbers per pile, 67-79), drawn
  top-down (modulo $26) from (x, y - 4), each next piece 7 lines lower (+$118). Then each frame: copy the
  background, then F_c0ea30 walks the 561 slots in rotation order drawing the surface strip (or building, or
  scaffold) and after each cell the objects in it (up to 4, F_c14f52), then the fire marker (space entry 80,
  every other frame) on burning cells.
- **Map mode** ($C36E3A = 2, the colony map): each cell is a flat 16 x 7 diamond instead ($1591E...: plain,
  ore (tile 45-47 / >= $30), building, flagged/marked buildings, rich ore, special; one mask at $15910).
- **Building names**: the building table $C24D9C (10 bytes a type 1-40: name text, description text, cost, ...)
  gives each strip its name; the alien table is aNdata4.bin + 34 (copied to $C250B2), the same form.
- **Selected building**: F_c0f554 clears a 32 x 68 box at (296, 106) in the background and draws the selected
  building's strip at (296, 164 bottom) with the building page number in the blue number box (button 9) at
  (289, 176) beside it: the bottom-right indicator. The big ship at the top-left is space entry 165 (type 55).
- **Stars**: F_c0f1e8 reseeds the game's random generator (F_c095b4, a 24-bit shift register in $C09605-07)
  from $C24052 + 4 x rotation, writes 201 dots (the first 73 colour 13, the rest colour 1), 16 small and 6 big
  crosses straight into the planes, and puts the random state back. The exporter runs the same generator:
  `stars.rotation0-3` (checked: rotation 0 equals the game's background).

## Space objects (the sector map, and things on the surface)

- Table **$C262AA**: 282 pictures, relocated in groups by F_c0ab72 (bases $207AC, $215BC, $23E0C, $248B6, $25D88,
  $29DE8, $2ABB2, $2B472, $2C3AE, $1F136, $2D286, $2052C, $2EE06, $2FB08, $3033C, $3060C); entries 188-248 and
  270 are the alien race's (aNdata1 = their table, aNdata2 = their planes, group bases from $30904 + 24 x (race
  - 1), relocated by F_c0ad4a into the $C08EE2 allocation).
- An object's type (byte 8 of its record) picks its first picture ($C26DBE, a word a type) and width ($C26E5E);
  a facing (byte 9) through $C271CC + 8 x rotation adds 0-7. Types 1-4 ships (8 facings), 5-32 the 28 asteroid
  kinds, then missiles, explosions, sparkles, fleets, the Tetracorp transporter (165), the pyramid (167), ship
  parts (168-183, the equipment placed on the wire plans), the rotate buttons (279-281)... The type labels in
  pictures.json are by sight; the game has no names for them.
- On the surface F_c14f52 draws an object at its cell slot: top-left (x - 8, y + 8 - h), less its height above
  ground (record +$26), with per-type offsets for rotations; on the map F_c1bea6 draws asteroids at
  (x - 16, y - h + 12) and the fleet markers ($16456 + 64 k, 16 x 8, five kinds; $16596 the enemy's), the asteroid
  markers ($16406, $1642E, 16 x 5, the picture is its own mask), and the sensor ranges ($153A4 64 x 43 and $154FC
  96 x 87, one plane) into the overlay plane.
- **Drones**: 8 tiny facings at $2EC12 ($C28FA8, 16-byte entries with offsets) and composite layouts at $C275D2
  (128 bytes a kind, 16 per facing) for object types $35-$43 via the jump table $C15146.

## Windows, buttons, text

- **Windows** (F_c103b2): a record (title bar x, y, text, width; body x, y, w, h in 8-pixel units; tile strings)
  drawn by F_c104ce from the **window tiles** at $15AA6: 16 x 8, 5 planes + mask, $60 bytes each, 29 of them;
  a tile string is bytes: 1-29 a tile, $FD n tile 25 n times, $FE next row, $FF end. Text by F_c0ff22 (a script
  of strings with $FA colour, $F3/$F2/$F6/$F9... controls).
- **Buttons** (F_c19c7e): lists of (id, x, y) words; ids 1-50: 32 x 15 at $30AC0 + $F0 (id - 1), one shared mask
  at $30994; ids 52-55 ($34-$37): 64 x 30 at $339A0 + $3C0 (id - 52), mask $309D0 (the fleet order buttons).
  Names in pictures.json are by id (`button.N`) with a `guess` of what each shows.
- **Fonts**: F_c0fcb8 draws text with the CPU: per character a width byte ($tab + code) and a glyph number
  ($tab + $61 + code), the glyph 8 x 9 one plane (9 bytes); the ink clears the 4 planes and ORs the colour
  ($C36E2A) in, and always sets the 5th plane. Lines are 10 pixels ($190 bytes). Two fonts, and only two: the
  game's (widths $C254BE, glyph numbers $C2551F, glyphs $C256EA) and the bold one (widths $C2559A, glyph numbers
  $C255FB, glyphs $C25A38), chosen by the pointers $C25296 (widths) / $C2529A (glyphs); F_c0fbd4 (the word wrap)
  and F_c101ac read the same pointers. The pointers are written in ten places only: the bold font is selected on
  entry and the game's put back on exit by exactly five full screens: F_c0b51e the intelligence reports, F_c0b7fc
  the encoded message (outros), F_c0b98e the setup screen (with its load/save prompts), F_c0c3da Sci-Tek, F_c0d0e0
  the alien choice. Everything else, **every window and pop-up included**, the mission start (F_c0cb72), the
  authorisation code and the play screens, uses the game's font. Checked pixel for pixel (2026-10-19): the colony
  analysis title (ui-03) is the game's font; the alien description (ui-28, ui-29), the setup menu (ui-26) and
  Sci-Tek's menu (ui-31) are the bold font exactly. There is no third font: the "lower-case-looking" letters are
  the game font's M, N and W (drawn like m, n, w); the small labels on Sci-Tek's research pictures are part of the
  pictures. The exported names are historical: `window` is the bold full-screen font, not the windows' (the
  client's TextPainter and TextBlock default to `game`). Codes 1-19 are symbols, 32-95 ASCII (upper case only).
  Exported as fonts.json + fonts/game.png, window.png.

## Files from disk 3 drawn in play

- **wireplan.mgl**: 8 ship plans of $B40 bytes: two planes of 96 x 120 (rows of 12 bytes, the second plane at
  +$5A0). F_c12b22 writes them with the CPU at (16, 8) in the shipyard window: planes 0 = A, 1 = B, 3 and 4 =
  A or B, plane 2 cleared where A or B: colours 25, 26, 27 (window palette: red, dark green, green); the
  equipment pictures (space 168-183) are placed on them from $C261EA. `wireplan.1-8`.
- **shop1-6.mgl**: the Sci-Tek research pictures, $D80 bytes each (shops 1-5: 6, shop 6: 4): two planes of
  96 x 96 then a mask, drawn by F_c0d3e4 at (32, 36) over the Sci-Tek screen, whose palette is the CMAP of
  scitek.mgl (palette `scitek`): colours 0-3 (black, green, dark green). Which picture: the research table
  $C23C32 (10 bytes an item: name, description, shop file, picture, price): `scitek.<item name>`.
- The scenario pictures (scenario/planet*, alienp*) are exported by the scenarios exporter (races/).

## Other chip data

- $346A0-$4ED58 (108 KB, the end of the chip hunk): no picture; signed-byte waveforms (the sound effects).
- $14EB4: 1200 zero bytes (blank sprite, black palette, the zero source for unused planes).

## Unknown or not done

- Damaged and destroyed building states: no separate damaged pictures were found for the player; burning cells
  get the fire marker (space entry 80) blinking over the building. Several alien strips have no name in their
  table (exported as `building<N>`): perhaps damaged forms.
- The space types' labels (shipA-D, the explosions, the alien ship kinds) are by sight; which ship is a scout,
  transporter or battleship is for the rules helper to tie to the object types.
- Menu and window layouts (the window records at $C37248, $C3739E..., the button lists) are not exported; the
  pieces they are drawn from are.
- The 4 rotations' per-type picture offsets in F_c14f52 (types $37, $38, $42, $43, $34, $44) are summarised, not
  tabled.
