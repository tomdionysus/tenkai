# The game control menu (mode 6) and the battlepod long range scanner (mode 3)

Addresses are in the main program (build/game.bin). Screen coordinates are the 320 by 200 screen; "view
coordinates" are the line lists' own (screen x - 32, screen y - 7). Back buffer offsets: 160 bytes a line, 8 bytes
per 16 pixels (planes 0-3 words), the odd byte the right 8 pixels. Both screens are drawn in palette A (as in
play) and hide the score box (the HUD corner from $6DAA). notes/frontend.md section 3 has what each menu routine
does on the original's disk; notes/ui.md the hotspots and keys.

The remake: remake/src/menu.js (GameMenu, and ViewPicture, the view's drawing routines both screens share),
remake/src/scanner.js (Scanner), data from tools/menu_scanner_data.py (remake/data/menu.json, scanner.json),
test page remake/menu.html (src/menu-test.js). Checked against the emulator pixel for pixel:
tools/menu_scanner_verify.py records pictures with the state their drawing read (build/menu/verify), and
tools/menu_scanner_probe.mjs redraws each in headless Chrome and counts the pixels of lines 0-134 that differ.
Result: 159 pictures (11 menu cases, 3 scanner cases with 283 spores charted and 4 beeps), 0 pixels differ, the text and icon lists equal the
original's after the same clicks and keys, and the scanner's beeps fall on the same ticks.

## 1. The game control menu (mode 6)

### Entering and leaving

- F_1F770 (hotspot 11, the lifeforce panel, or key G in any mode up to 7 or above 11, including mode 6 itself,
  where it starts the menu afresh): tune 0 unless `$1C62` already says 0, mode 6, hotspot count `$BD2C` = `$1D`
  (hotspots 0-29), error `$25452` = 0, F_1FA22 (the reset, below).
- The game is frozen: the main loop takes the short path L_0A80 (F_4EE0 the mode's drawing, F_A4B0 the overlay,
  F_B5EE clicks, F_FF8 keys, F_EFEE the droid slots, F_16B0 the copy). A pass took 3 or 4 frames in the emulator
  (14 passes in 50 frames). The clock stops (F_1E32E skips mode 6), the ticker does not scroll new messages.
- Left by the quit icon (hotspot 13) or Q (F_B9AC: `$1C62` = `$FF`, every channel `$2F`, driver stop, the hum
  `$16` on channel 2, mode `$FF`), or Space (F_0ADA, modes 1-7). The HUD's own hotspots stay live (group `$FF`):
  a droid slot opens the map (mode 1), the scanner panel the scanner, the message line the archive, the lifeforce
  panel the menu afresh; keys F1-F10, B, M likewise.

### Drawing (every pass)

gmenback F_1F7AC (from the table `$63E0`), then gmendraw F_1F7CC (from the overlay table `$AE8E`):

1. kill_all F_7730 (the characters' sprites put away; nothing drawn), F_6528 (the view, back buffer +`$470`, 128
   lines of 256 pixels, cleared).
2. iconprin F_BCB6 with the list `$C172` (table `$C0E2`, mode 6): (icon, buffer offset) words, `$FFFE` skips an
   entry, `$FFFF` ends; each icon of the table `$C1A4` 16 by 16, opaque, at a byte (8-pixel) boundary.

   | Entry | Address | Icon (normal) | Pressed | At |
   |---|---|---|---|---|
   | quit | `$C172` | 0 | | (272, 7) |
   | ? | `$C176` | 1 | 3 | (264, 49) |
   | NEW | `$C17A` | `$0B` | `$1A` | (216, 27) |
   | RS | `$C17E` | `$0C` | `$1B` | (216, 49) |
   | RL | `$C182` | `$0D` | `$1C` | (240, 49) |
   | S | `$C186` | `$0E` | `$1D` | (216, 71) |
   | L | `$C18A` | `$0F` | `$1E` | (240, 71) |
   | F | `$C18E` | `$20` | `$1F` | (264, 71) |
   | HS | `$C192` | `$21` | (`$FFFE` while confirming) | (216, 93) |
   | HL | `$C196` | `$22` | (`$FFFE` while confirming) | (240, 93) |
   | N | `$C19A` | `$FFFF` (end), `$10` while confirming | | (224, 93) |
   | Y | `$C19E` | `$11` | | (256, 93) |

   (game.bin holds `$1F` at `$C18E`; F_1FA22 writes `$20` at every opening.)
3. F_1F804: the plane 2 and 3 words of the 16 pixels at (256, 67) set to `$F000` (so 256-259 become colour 12,
   joining the DISK row's line to the '?' box), then boxdraw F_1DB9C over the list `$1FD02` (10 lines, colour 12,
   the last one colour 0 at x 287 trimming the right edge): x_line F_DF78 (horizontal: whole 16-pixel groups from
   x & `$1F0`, all four planes written) and y_line F_DEF4 (vertical: one pixel a line, masked).
4. termprin F_1CD12: the desk (4 pieces of 32 by 32 from `$1D062`, F_B22A, colour 0 transparent) at (96, 103),
   then the counter `$1CD98` + 1 and the monitor's 9 rows from row (counter & 31) of the 32-row strip `$1CEA2` at
   (128, 116). The counter is shared with the data terminal, the factory desk and the bulb desk (never reset).
5. gmendraw: F_1F82A (the file name entry, only while `$1FD64`), the error (if `$25452` is not 0 the panel's text
   `$26E32` becomes `$7C` + code), game_txt F_12C62: the text list `$26E12` through print_ta F_12D72 (large font,
   F_13032, count `$77F`), then while `$1FD64` the typed name (colour 15 at `$3AD1`), and while `$1FB00` the
   directory (dir_prin F_12F16).

The text list `$26E12`: count - 1 (5, or 6 while confirming), then (text, colour, offset):

| Entry | Text | Colour | At |
|---|---|---|---|
| 0 | 54 GAME CONTROL MENU | 14 | (88, 9) |
| 1 | 50 RESTART | 13, 14 when highlighted | (152, 30) |
| 2 | 51 RAM | 13 / 14 | (152, 52) |
| 3 | 52 DISK | 13 / 14 | (152, 74) |
| 4 | 131 HISCORE | 13; 0 while confirming (drawn black on black) | (152, 96) |
| 5 | the panel: 55 "SELECT OPTIONS" | 10 | (40, 30) |
| 6 | 53 CONFIRM (only while confirming) | 15 | (152, 96) |

### Buttons, confirmation, keys

- gamecom F_1F8BA (hotspots 19-27, group `$10`; parameter = index into the routine table `$1FA9E`; keys S and L
  call it with 3 and 4 directly, even while a confirmation waits): error = 0, con_no (reset), routine `$1FACE` =
  `$1FA9E`[param]; the row's label in colour 14 (param 0: RESTART; 1-2: RAM; 3-5 and 8: DISK; 6-7: none); the
  pressed image `$1A` + param for 0-5, `$C176` = 3 for 8; the panel's text `$77` + param, plus 7 above `$7C`
  (119-124, 132-134). Then for 0-2 and 5-7 L_1F986: count 6 (CONFIRM), HISCORE's colour 0, `$C19A` = `$10` (N, Y
  shown), HS and HL `$FFFE`, `$1FD65` set, group `$20`. For 3-4 the name entry instead (frontend.md); for 8 the
  directory at once.
- N (hotspot 28 or key N while `$1FD65`): con_no F_1FA1C = `$1FA1A` set (a clear of the Y/N strip that the full
  redraw makes moot) and F_1FA22. Y (hotspot 29 or key Y): con_yes F_1F9C2: F_1FA1C, then the routine, then name
  entry off.
- F_1FA22, the reset: name entry off, `$16A9` off, `$1FD65` off, `$1FB00` off, group `$10`, `$C19A` = `$FFFF`, count
  5, labels 1-4 colour 13, panel text `$37`, `$C176` = 1, `$C17A`-`$C18A` = `$B`-`$F`, `$C18E`/`$C192`/`$C196` =
  `$20`/`$21`/`$22`.
- Errors (`$25452`, shown as text `$7C` + code until the next button): 1 INCORRECT DISK TYPE, 2 DISK IS FULL,
  3 FILENAME NOT FOUND, 4 DISK WRITE ERROR, 5 DISK READ ERROR, 11 FORMATTING ABORTED (130 DISK FORMAT ERROR has
  no code).
- A click answers once per press: the first hotspot holding the pointer (bounds inclusive) whose group mask ANDs
  with `$B5EA`; sound `$29` on channel 1 first.

### The remake's changes (decided by the user)

- S and L (the buttons or the keys) ask for nothing: no file name, no prepared disk and no Y/N. They call the
  game's fileSave() / fileLoad() at once, which use the browser's own download and file picker (the browser's
  dialogue is the confirmation), and the menu stays as it was. A failure is reported back (report(code)):
  DISK READ ERROR (5) for a file that is not a save, DISK WRITE ERROR (4) if a save cannot be made.
- F and ? are drawn as the original's but do nothing (no click effect but the click sound).
- HS and HL save and load the high score table as a browser file (texts 132 / 133, Y/N).

## 2. The battlepod long range scanner (mode 3)

### Entering and leaving

- radar_in F_B966 (hotspot 10, the scanner panel, or key B, both refused as other keys are in lifts and modes
  8-10): `$1C62` = `$FF`, every channel `$2F`, driver stop F_4C146; if the mode is already 3, the battlepod word
  `$E0BE` + 1, and 3 (so B or the panel again shows the next battlepod, 0 1 2 3 0 ...; `$E0BE` is never reset, so
  the scanner opens on the battlepod last shown); mode 3; F_BC1A (hotspot count `$2C`, group 1, the map's '>'
  look); hotspot count `$E` (0-14: the HUD's and the quit icon).
- Left by the quit icon (13), Q or Space (F_B9AC as for the menu). G, M, F1-F10 open their screens.
- The station keeps running: the scanner is drawn by the normal main loop, after F_D3B0 has launched and moved
  the spores (so the chart shows this tick's positions). No random number is drawn (F_D704 is not called).

### Drawing (every tick)

radar_ba F_DFD8 (from `$63E0`), then F_B1E8 (overlay table `$AE8E`):

1. F_6528: the view cleared. Then 64 lines from back buffer +`$1890` (screen (96, 39)), 8 groups each, planes 0-1
   and 3 clear and plane 2 set: a 128 by 64 field of colour 4 (`$00A`).
2. rad_plas F_DD22 for battlepod d6 = the low byte of `$E0BE`: for each of the 64 entries of the in-flight table
   `$D786` (4 bytes: side, direction, x, y) whose side byte equals d6 exactly (a free entry has bit 7 set, a spore
   held by the Battlepod's beam bit 3, so neither shows):
   - if y > d7 (unsigned; d7 starts at 0, so a spore at y 0 is never chosen; the first of equals wins), `$DEDE` = x
     and d7 = y;
   - F_DDF0: the position and four positions back (each step subtracts the direction's (dx, dy) of the table
     `$D776`: (0,2) (-1,1) (1,1) (-1,2) (1,2) (0,1) (-1,3) (1,3), in bytes) are plotted by F_DEA2 at
     (96 + x / 2, 39 + y / 2), one pixel each, all four planes set: 4 back colour 6, 3 back colour 6, 2 back colour 5,
     1 back colour 2, the spore itself colour 15. A position back whose y byte is negative (above the chart) is
     skipped. So the spores fall down the chart (y grows towards the station), white heads with grey tails.
   - then the cross lines' targets: y = d7 / 2 + `$20`; `$DEDE` = `$DEDE` / 2 + `$40` (a shift of the word: with a
     spore found this is x / 2 + 64; with none the old value is halved and 64 added again, so it settles at 128,
     the middle). Four steps: `$E118` (the horizontal line's y) moves 1 towards y, `$E11E` (the vertical line's x)
     1 towards `$DEDE`. d2 = whether `$E11E` differed from its target before the fourth step: when it did not and
     `$DDEE` is clear, effect `$1E` on channel 0 (F_1C68) and `$DDEE` set (one beep per arrival); when it did,
     `$DDEE` cleared. `$E118`, `$E11E` and `$DEDE` start at `$20`, `$C0`, 0 and are never reset (not part of the
     snapshot either).
3. The line list `$E0C2` (12 entries, x_line / y_line as in the menu, colour byte into `$E0C0`): horizontal lines
   at y 39, 55, 71, 87, 103 (x 96-223, colour 7, `$666`), vertical lines at x 96, 128, 160, 192, 223 (y 39-103,
   colour 7), then the cross: a horizontal line at view y `$E118` (entry 10, x 96-223) and a vertical one at view x
   `$E11E` (entry 11, y 39-103), both colour 12 (`$C42`). The horizontal lines overwrite whole groups, so spores on
   the rows 39, 55 ... and on the cross's row vanish under them.
4. radtxt F_12E2E: the range labels in the small font (F_12F68, opaque 4 by 6 cells): "   4000" .. "   0000" from
   `$1739`, `$2139`, `$2B39`, `$3539`, `$3F39` (the digits at x 76-91, y 37, 53, 69, 85, 101) and " 4000" .. from
   `$1789` etc. (x 228-243); so range 4000 at the top and 0000 at the bottom, by the station. Then planes 0 and 1
   are cleared in x 64-95 and 224-255 for lines 37-106: the labels' ink (15) turns colour 12 (red). Then the
   battlepod's name: the word `$12EEA`[pod] (2, 11, 23, 32: "BATTLEPOD 0" .. "BATTLEPOD 3", the bay rooms' zone
   names) in the large font, colour 14, from `$4639` (x 120, y 112).
5. iconprin with the list `$C13C`: the quit icon at (272, 7).

So the chart is one side's sky: x across the sector (0-255), y the distance flown (0 at the top, where spores
appear, to 127, where they reach the station and one in three lands, notes/aliens.md 2.2); "range" 4000 to 0000
labels that distance. The battlepod n watches side n, the side whose spores its bay's pod can catch.
