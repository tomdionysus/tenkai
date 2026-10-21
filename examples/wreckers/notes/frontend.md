# Front end: title sequence, game control menu, game over, high score table, score

Work in progress; written as found. Two programs are involved:

- the **title program** (listings/title.asm; copied by the boot block to `$440` and run there; addresses below
  marked "title" are in it), which shows the pictures and credits while it loads the game, then unpacks and
  starts it;
- the **main program** (build/game.bin at `$7DC`; listings/game/), which never returns to the title: after game
  over it starts a new game itself.

Frame = one PAL vertical blank (50 Hz). Tick = one pass of the main loop (see notes/officers.md). In the main
program F_FB0 waits for the next frame (the flag `$38080`, set by the vertical blank), so the fades F_23952
(16 steps of 4 frames, both palettes) take 65 frames and F_2392C (16 steps of 3 frames) 49.
Tools: tools/frontend_title.py (assets from the disk, no emulation), tools/frontend_boot.py and
tools/frontend_timing.py (the title in the emulator), tools/frontend_end.py (endings, game over, high scores
in the emulator). Outputs in build/frontend/ and build/shots/frontend-*.png.

## 1. The title program

### 1.1 Hardware set-up (title F_hwInit $1086)

- All 32 colour registers and the working palette `$85B2` cleared (so everything starts black).
- Level 2 interrupt `$612` (keyboard): reads the CIA serial byte, stores the raw key code (bit 7 = released)
  in `$674` (and the code in `$675`), handshakes. So `$674` is non-zero after any key event.
- Level 3 interrupt `$6B4` (vertical blank): copies the working palette `$85B2` (16 colours) to the colour
  registers every frame (unless `$4C9`), adds 1 to the frame flag `$7CA2`, and calls the music driver's play
  entry (`$140C0`) while `$4C8` is set.
- Display: one 320 x 200 lowres screen, 4 bitplanes of `$1F40` bytes (8,000) each, planes consecutive (not
  interleaved); DIWSTRT `$4581`, DIWSTOP `$0DC1` (lines `$45`-`$10D`, 200 lines), DDF `$38`-`$D0`; copper
  list at `$4CA` (bitplane pointers, BPLCON0 `$4200`). Two screens, `$70000` and `$78000`; the long `$8594`
  points at the one being drawn and F_08EE swaps them (sets the copper bitplane pointers to the drawn one,
  then toggles bit 15 of the address).
- F_waitVBlank (`$902`): clears `$7CA2` and waits until the interrupt sets it again: exactly one frame.
- F_fade (`$11EA`): a0 = target palette. Waits 1 frame, then 16 steps; each step moves every R, G and B
  component of the working palette 1 towards the target, writes the palette to the hardware and waits 5
  frames. So a fade is always 81 frames (1.6 s), from any palette to any other.

### 1.2 The sequence (L_start, title `$864`)

| Step | Code | What | Time (frames) |
|---|---|---|---|
| 1 | F_hwInit | black screen | |
| 2 | F_0726 | load title file 0 (sectors 182-231) to `$AFB2`, unpack (ByteKiller, `$5E08` packed bytes) to `$70000`, de-interleave into the 4 planes of `$78000` (shown) and copy to `$70000`; **fade in** from black to the title palette `$7CC4` | 81 (fade) after the load |
| 3 | F_07A0 | load the music (file 3, sectors 754-863) to `$140B2`; `$4C8` on (the vertical blank plays it) | load time |
| 4 | `$140B2`, d0 = 0 | start the title tune (notes/sound.md: 77.8 s loop) | |
| 5 | F_0918 | load the second picture (file 1, sectors 593-622) to `$AFB2` and keep its `$29E0` packed bytes at `$85D2` | load time |
| 6 | F_0810 | load the main program (file 2, sectors 232-486) to `$4F480` (packed) | load time |
| 7 | F_07B0, F_07DE | only if the chip block (`$8590`, from the boot block) is at `$80000` or above (more than 512 KB): load files 4 and 5 and copy them to the chip block (`$5001` and `$A000` bytes) | |
| 8 | F_0938 | **the animated title** (1.3) until a button or key | until input |
| 9 | F_0D10 | **the credits** (1.4) | 1,853 measured (37 s) |
| 10 | `$14106` | fade the tune out (master volume -1 every 3 player ticks, 64 steps) | |
| 11 | `$8BC` | wait 201 frames (`dbra` from `$C8`), so the fade finishes on the station picture | 201 |
| 12 | `$140CE`, `$4C8` off | stop the music | 1 |
| 13 | L_0676 | interrupts off, unpack the main program (LZ, from `$4F480`, end `$6EB74`) to `$7DC` (its unpacker flashes the background colour per byte), `$4C9` set (the palette copy stops), `jmp $800` | unpack time |

The title picture is the "loading screen": it fades in as soon as file 0 is unpacked and stays, with the music
playing, while files 3, 1 and 2 (395 sectors, about 36 tracks) load; the animation starts only after the
main program is loaded. There is no separate loading picture (the cracker's intro at `$40000` is not part of
the game).

### 1.3 The animated title (F_0938)

Before the loop, F_0CC8 saves the 128-pixel column x 32-159 of the title picture (all 200 lines, 4 planes,
16 bytes a line: 12,800 bytes) to `$AFB2`, and F_0C96 builds the scroller's line flags at `$E1B2` (1,536
bytes) from the 17 ranges at `$C26`.

Each pass of the loop (no frame wait in it; the pace is set by the work and a busy delay):

1. F_0986: busy delay, `dbra` 6,000 (about 60,000 cycles, 0.4 frame).
2. `$7D04` += 1 (pass counter).
3. F_0A74, **the credits scroller** in the column x 32-159: restore the column from the saved copy, then
   `$C8C` += 1 (wrapping to 0 at `$4FF` = 1,279; the source pointer `$C8E` is reset to the strip start `$1292`
   at 0). For each screen line y = 0..199: if flag[`$C8C` + y] is set, the next 64 bytes of the strip (128
   pixels, 4 planes, word-interleaved) are drawn there, masked (colour 0 transparent: the picture shows
   through); the source advances past one strip line whenever flag[`$C8C`] (the top line) is set. So the
   strip scrolls up one line per pass, starting below the bottom edge.
   - The strip: 219 lines at `$1292` (build/frontend/title-scroller.png), in 17 blocks placed on a 1,536-line
     track (ranges, first and last track line: 237-245, 252-263, 383-394, 403-419, 539-550, 557-565, 685-696,
     703-719, 839-849, 856-864, 871-878, 899-907, 913-920, 1040-1051, 1058-1082, 1202-1213, 1220-1244;
     build/frontend/title-scroller-track.png). The text, in the title palette (headings in white-to-violet
     capitals, names in green): BY / DENTON DESIGNS / DESIGN / ALLY NOBLE / JOHN HEAP / PROGRAMMING / JOHN
     HEAP / GRAPHICS / PAUL SALMON / HERMAN SERRANO / SOUND / THEME BY / WARREN CANN / MUSIC. EFFECTS /
     DAVID WHITTAKER / PRODUCTION / GARY SHEINWALD / PETER CALVER / MIKE WOLLISTON / COPYRIGHT / DENTON
     DESIGNS / AUDIOGENIC / SOFTWARE 1991.
   - A track line t is on screen line t - `$C8C`; so the first line (237) enters at the bottom at pass 38 and
     the last (1244) leaves the top at pass 1,245; then the column stays empty until the counter wraps at
     1,279 and it starts again.
4. F_09A6, **the "WRECKERS" logo** in the column x 0-31: four 32 x 200 images at `$4952` (3,200 bytes each,
   word-interleaved; build/frontend/title-anim-*.png): the word WRECKERS written downwards in outlined
   capitals, with four shading phases.
   - First a wipe: the long `$990` starts `$80000000`; on every pass image 0 is ORed into the screen through
     that mask (one bit per pixel column, left first), and on the passes where `$7D04` is even (bit 0 of its
     low byte `$7D05` clear) the mask is shifted right arithmetically, adding one pixel column. After 31
     shifts (62 passes) bit 0 is set and the wipe is over: the logo has been revealed left to right over the
     picture's own left edge.
   - Then an animation: `$994` += 1 per pass, image = table `$996`[(`$994` >> 1) & 7] = 0, 1, 2, 3, 3, 2, 1,
     0: each image held 2 passes, a 16-pass ping-pong of the shading. Drawn by copying all four planes (the
     column x 0-31 then shows the logo on black, no longer the picture).
5. F_08EE: show the screen just drawn, swap.
6. Exit when the left mouse button (CIA-A PRA bit 6) or the joystick fire button (bit 7) is down, or a key
   event has arrived (`$674` non-zero). Nothing else ends it: **without input the title animates for ever**
   (the music loops too).

Measured in the emulator (tools/frontend_timing.py; Musashi cycle counts, no chip-memory contention): a pass
takes about 2 frames (0.47 passes a frame during the wipe, 0.50 after: passes 61 to 163 in frames 130 to 334
of the animation). So the wipe lasts about 130 frames (2.6 s), the logo shading cycle (16 passes) about 32
frames, the scroller moves 25 lines a second and a whole cycle of the credits strip (1,279 passes) takes about
2,560 frames (51 s). The loop has no frame lock, so on a real machine the speed is whatever the 68000 manages;
a remake should use 1 pass = 2 frames (25 a second).
Screens: build/shots/frontend-boot-anim-*.png (frames since the animation started: 30 and 64 the wipe, 100
"BY" entering at the bottom, 300-2700 the credits scrolling).

### 1.4 The credits (F_0D10)

1. `$674` cleared. Fade to black (`$7CA4`, all 000): 81 frames.
2. F_1032: unpack picture 1 from the copy at `$85D2` into `$AFB2`, de-interleave it into the drawn screen,
   copy that screen back to `$AFB2` (a clean copy for restoring). F_0FFE: copy it to both screens; fade in to
   the station palette `$7CE4` (81 frames).
3. Loop (pass head `$D3C`): F_0EF8 restores the top 65 lines x 256 pixels of all four planes from the clean
   copy (erases the text area), F_0DEE draws the current page, wait one frame, swap screens, then the tests.

The pages: five texts (pointers at `$DD2`; a sixth, empty, is never reached), glyph codes 0-9, A-Z = 10-35,
36 space, 37 '.', `$48` new line, `$FF` end (build/frontend/credits.json):

| Page | Text |
|---|---|
| 0 | WELCOME TO BEACON 04523N. |
| 1 | AN INTERSTELLAR NAVICOM STATION. |
| 2 | ITS TRANSMISSIONS GUIDE CRAFT / THROUGH THE TURBULENCE OF / OUR SYSTEM. |
| 3 | ON BOARD ARE THREE KEEPERS. |
| 4 | THEY ARE ISOLATED / VULNERABLE / AND ALONE |

F_0DEE (page `$DD0` / 4, characters shown `$DCC`, hold counter `$DEB`, erasing flag `$DCE`):

- Drawing: from the top left of the picture (x 0, y 0), 8 x 8 glyphs from the title font at `$7B52` (42
  glyphs, build/frontend/credits-font.png), one per 8 pixels; a space moves on 8 pixels without counting as
  a character; `$48` starts a new line 10 pixels lower at x 0. The glyph is written into all four planes
  through the table `$ED8`: rows 0-3 in colour 14 (`$A20`), rows 4-7 in colour 13 (`$C40`) of the station
  palette: a two-tone orange text, no outline, drawn opaque over its 8 x 8 cell (the cell's background
  pixels become colour 0).
- Typing: while not holding or erasing, each pass shows one more character (`$DCC` + 1) and waits two extra
  frames (so 3 frames a character).
- When the whole page is shown (`$FF` reached), the hold counter is set to 60; it counts down one per pass;
  at 0 erasing starts: one character fewer per pass (from the end) until none; then the next page.
- After page 4 has been erased (`$DD0` = `$14`), the credits end.
- A button or key while text is shown starts the erasing at once and ends the credits after it (`$DEC`); one
  while the page is empty ends them at once. Key releases (`$674` bit 7) are ignored (`$674` cleared).

Measured (frontend_timing.py, frames; the emulator's pass time is about 2 frames for one- and two-line pages
and 3 for the three-line page 2, because each pass redraws the whole page):

| Page | Typing (first character -> full) | Hold (60 passes) | Erasing | Next page starts |
|---|---|---|---|---|
| (fades) | credits start 556, fade out to 637, picture 1 unpacked, fade in, typing from 765 | | | |
| 0 (22 characters) | 765 -> 849 (4 frames a character) | 849 -> 969 (120) | 969 -> 1011 (2 a character) | 1011 |
| 1 (29) | 1011 -> 1127 | 1127 -> 1247 (120) | 1247 -> 1303 | 1303 |
| 2 (58) | 1303 -> 1535 | 1535 -> 1714 (179) | 1714 -> 1832 | 1832 |
| 3 (23) | 1832 -> 1924 | 1924 -> 2044 (120) | 2044 -> 2088 | 2088 |
| 4 (33) | 2088 -> 2220 | 2220 -> 2340 (120) | 2340 -> 2404 | end 2409 |

Then the tune fades and 201 frames later (2611) the main program is unpacked. A remake: 4 frames a
character typed, 120 frames held, 2 frames a character erased, 81-frame fades.

The station picture stays on screen after the last page while the music fades (step 10-11 of 1.2), then the
main program is unpacked (the screen keeps the picture: the unpacker writes only the background colour).
Skipping (frontend_boot.py 200 mouse skip): the mouse button pressed during page 1 at its 10th character
erased it (2 frames a character) and went straight to the music fade; a press while a page is empty ends the
credits at once. Screens: build/shots/frontend-boot-credits-0.png (page 0 complete).

### 1.5 Palettes (title program)

| Address | Use | Colours 0-15 |
|---|---|---|
| `$7CA4` | black | all 000 |
| `$7CC4` | title picture, scroller, logo | 000 006 406 628 848 86A 84A 88C 080 0C0 248 46A 68C 8AC ACE CEE |
| `$7CE4` | station picture, credits text | 000 ACC 8AA 6A8 468 246 024 884 AA4 EC4 206 408 60A C40 A20 EEE |

### 1.6 Exports (tools/frontend_title.py, from the disk image)

build/frontend/: title-picture.png (file 0), station-picture.png (file 1), title-anim-0..3.png and
title-anim-sheet.png (the logo), title-scroller.png (the 219-line strip) and title-scroller-track.png (the
whole 1,479-line track as it scrolls), credits-font.png, credits.json, title.json (file table, palettes,
logo order, scroller ranges).

## 2. From the title to the commander screen (main program start-up)

`$800`: saves the return address (`$1CB8`, the chip block the title found), clears `$37EEC` up to the end of
the program's variables, sets the stack, `$38086` on (the vertical blank's HUD work off), F_18FA, F_5FC0
(patches, e.g. `$DC96`), loads its own files (F_245B2 game file 1 = sectors 102-141 to `$5E81C`; F_24582 file
4 = sectors 22-101 unpacked to `$3808A`, the interior tiles; F_245C0 file 3 = sectors 624-753, the sound, to
`$4C12A`), clears the input bytes `$1696`-`$1698`, then **F_2545A: the power-on snapshot** (F_7730, then
F_25514 into `$65ED2`, `$25453` "RAM save made" cleared). Fade to black (`$1F706`), F_1A828 (space view set-up),
then `$878`: F_2503C (map picture), `$1D71` on (music/effects from the vertical blank), **F_1F2F2: the commander
selection screen** (mode 8, notes/officers.md 2.3) and the main loop. There is no "press fire to start": the
game opens on the commander screen, whose tune 0 starts there.

The snapshot format (F_25514, also used by RAM save and disk save): the long `$01020304`, then 256 population
entries of 12 bytes (bytes 0-9 and 14-15 of each 16-byte entry at `$8E16`), then the blocks listed at `$25EC2`
(count, then pointer and length - 1 for each). F_25E7E restores it.

## 3. The game control menu (mode 6)

Opened by the G key (F_0E7C) or a click on the lifeforce panel (hotspot 11) in play (with the pointer on).
F_1F770: tune 0 (if not already the current tune), mode 6, hotspot list length `$BD2C` = `$1D` (30
hotspots), error code `$25452` = 0, F_1FA22 (menu reset: `$1FD64` name entry off, `$16A9`, `$1FD65` Y/N
off, `$1FB00` directory off, active hotspot group `$B5EA` = `$10`, the text list `$26E12` (6 texts; the four
labels in colour 13), the message panel text `$26E32` = `$37`, the button images `$C17A`). The game is
frozen while the menu shows (the main loop's short path L_0A80: only the screen, clicks, keys and the
droid slots run). Screen: build/shots/ui-mode6-game-control.png and frontend-new-menu.png.

The buttons (hotspots 19-27, 16 x 16; the parameter is the index of the routine table `$1FA9E`):

| Button | Where (x, y) | Param | Routine | Message (screen text) | Then |
|---|---|---|---|---|---|
| NEW (RESTART row) | 216, 27 | 0 | F_1FAC2 | 119 NEW GAME / PLEASE CONFIRM. | Y/N |
| RS (RAM row) | 216, 49 | 1 | F_254A4 | 120 RAM SAVE / PLEASE CONFIRM. | Y/N |
| RL | 240, 49 | 2 | F_254BE | 121 RAM LOAD / PLEASE CONFIRM. | Y/N |
| ? | 264, 49 | 8 | F_1FAD2 | 134 DIRECTORY | at once, no confirmation |
| S (DISK row) | 216, 71 | 3 | F_25308 | 122 DISK SAVE / PLEASE PLACE A PREPARED DISK IN DRIVE AND ENTER FILENAME | file name, Return, Y/N |
| L | 240, 71 | 4 | F_25272 | 123 DISK LOAD / ... ENTER FILENAME | file name, Return, Y/N |
| F | 264, 71 | 5 | F_246EC | 124 FORMAT. CREATES A SAVE AND LOAD DISK. NB. ALL FILES WILL BE DESTROYED. PLEASE CONFIRM. | Y/N |
| HS (HISCORE row) | 216, 93 | 6 | F_25212 | 132 SAVE HISCORE / PLEASE CONFIRM. | Y/N |
| HL | 240, 93 | 7 | F_251B6 | 133 LOAD HISCORE / PLEASE CONFIRM. | Y/N |

(notes/ui.md lists the hotspots in screen order NEW, RS, RL, S, L, F, ?, HS, HL; the parameters are as
above: ? is 8, HS 6, HL 7.)

F_1F8BA (a button): reset (F_1FA1C), remember the routine in `$1FACE`; highlight the row label (colour 14:
NEW for 0, RAM for 1-2, DISK for 3-5 and for 8; the HISCORE label is not highlighted for 6-7) and the button
(pressed image `$1A` + param in `$C17A`; for ? `$C176` = 3); put text `$77` + param (119-124) or `$7E` +
param (132-134) in the message panel. Then:

- 0-2, 5-7: the confirmation: the N and Y buttons (hotspots 28, 29 at (224, 93) and (256, 93), group `$20`)
  appear, keys Y and N work (`$1FD65`).
- 3, 4: file name entry (`$1FD64` on, up to 10 characters in `$1632`, `$1654` = 10, the same keyboard
  routine as the high score name, 4.3), shown on the panel by F_1F82A as the typed characters then
  underscores (glyph 40) to the length; Return: text 56, then the Y/N confirmation.
- 8: F_1FAD2 at once.

Y (F_1F9C2, button or key): reset, run the routine, name entry off. N (F_1FA1C): reset, nothing done. An error
code left in `$25452` is shown in the panel as text `$7C` + code (F_1F7CC): 1 = 125 INCORRECT DISK TYPE YOU
MUST USE A PREPARED DISK, 2 = 126 UNABLE TO SAVE FILE. DISK IS FULL, 3 = 127 FILENAME NOT FOUND, 4 = 128 DISK
WRITE ERROR, 5 = 129 DISK READ ERROR, 11 = 135 FORMATTING ABORTED. GAME DISK IN DRIVE (130 DISK FORMAT ERROR
has no code that sets it). The menu is left with the quit icon or Q.

What each does:

- **NEW** (F_1FAC2): the score is cleared (`$10280` long = 0) and the game ends exactly like game over
  (`jmp L_23A34`, section 5): the high score table (which a score of 0 cannot enter), then a key or button
  starts a new game from the power-on snapshot. Confirmed in the emulator (frontend_end.py new).
- **RS** (F_254A4): `$25453` set, snapshot (F_25514) to `$64AD2` (one slot in memory).
- **RL** (F_254BE): if a RAM save was made, restore it (F_25E7E from `$64AD2`, F_1F0EA officer colours,
  F_2503C, F_1F06A pods, F_1ED5A rank texts, F_F7DE); **if none was made, it starts a new game** (F_25474).
- **Disk** (all first run F_2540C: read sectors 2-11 of the disk in the drive into `$636D2`; the first long
  must be `$03090109`, the mark of a prepared disk, else error 1; a read error gives 5):
  - the directory: 20 entries of 12 bytes after the mark (file name of 10 characters + 2 zero bytes; all
    `$FF` = free); file n is stored in sectors 30 + 10n to 39 + 10n (10 sectors, 5,120 bytes).
  - **S** (F_25308): F_253A0 looks the name up (the first entry that is free or equal to the name: a free one
    gives a new file, an equal one overwrites; none = error 2), writes the name into the directory, writes
    the directory (F_2475A), snapshot into `$636D2`, writes it to the file's sectors.
  - **L** (F_25272): F_253A0; a free entry reached first or none = error 3 (not found); reads the file and
    restores it as RL does.
  - **F** (F_246EC): reads sector 122; if its first long is `$A9CFF752` (the game disk) error 11 and nothing
    is done; else formats the disk (F_24798, d3 = 2) and writes the empty directory (the mark, then `$FF`).
  - **?** (F_1FAD2): reads the directory and lists the names in the panel (F_12F16, `$1FB00`).
  - **HS** (F_25212): writes the mark and the 160 bytes of the high score table (`$242FA`, 8 records of 20)
    to sector 500 (with the next 9) of the prepared disk.
  - **HL** (F_251B6): reads sector 500 on; if the mark is there, copies the 160 bytes into the table.
  So the high scores are kept only in memory (from power-on, the program's own table; the table is not part
  of the snapshot, so it survives NEW and game over), and on a save disk only if the player saves them.

The snapshot (F_25514) holds 4,879 bytes: the mark, the population entries, and the blocks at `$25EC2`:
`$4ED8` (4), `$D786` (256), `$1E6CA` (84, the message queue), `$5D440` (1,024, the message archive),
`$1011C` (150, stats and system levels), `$D71C` (10, wave state), `$1F726` (32, the officers), `$1D68` (2),
`$5C9F6` (4), `$1B27D` (2), `$7BC8` (1), `$10280` (4, **the score**), `$1D868` (72, the bulbs), `$1C400` (80),
`$1CE66` (22), `$A4A4` (12), `$25F30` (40, character record 0), `$92E` (4).
- Pause is not in the menu: key P in play (notes/ui.md).

## 4. How a game ends

| Ending | Trigger (code) | What is shown | Then |
|---|---|---|---|
| All three officers dead | F_1F2F2 (when the player leaves the last dead officer: Space, a mouse button, or one of the keys F1-F10, M, B, Q, V; notes/officers.md 3.3) finds the three alive words `$1F726` all 0 | nothing special: straight to the high score table | 5 |
| Self-destruct | the countdown minutes `$1019C` go negative (F_F2B2, `$F374`) | end sequence with "AUTO STERILISATION PROCEEDING / BEACON 04532N DESTRUCT ENABLED / STERILIZATION COMPLETE" (`$2386A` = `$2387A`) | 5 |
| A bulb explodes | a bulb's temperature (`$1D869` + 2n, raised 1 every 64 ticks while the bulb is unstable) reaches `$48` (F_FAF2, L_FC02) | end sequence with "BULB n HAS EXPLODED. / NEOPLASMIC CHAIN REACTION PROCEEDING / TRANSMISSION TERMINATED" (n = ZERO .. THREE: the word `$A5` + bulb patched at `$2388B`; `$2386A` = `$2386E`) | 5 |
| NEW in the game control menu | F_1FAC2 | score cleared, the high score table | 5 |

There is no ending for winning: the game goes on until one of these.

### 4.1 The end sequence (L_1765E)

1. `$17B70` set (the pointer sprites hidden), `$3807C` = 0.
2. F_24500: the end picture and frames: game file 2 (sectors 142-181; or the copy the title put in the chip
   block on a machine with more than 512 KB, `$1CB8`), checked (first long `$A9CFF752`, else the "please
   replace game disk" prompt at `$24618`), unpacked (`$4EBC` packed bytes) to `$3808A`: a 320 x 200 picture
   (32,000 bytes, word-interleaved; build/frontend/end-picture.png: the starfield of the station picture
   without the station) followed by the animation frames from `$3FD8A`. (This overwrites the interior tiles,
   reloaded at the end.) F_17794 builds the frame pointers `$5D292`.
3. `$38086` on; fade to black (`$1F706`; F_23952: 16 steps of 4 frames, both palettes, 65 frames).
4. Draw the picture into the back buffer (F_17B10), clear the screen, draw step 0, show it, palette all
   black, fade in to `$17B50` (F_2392C: 16 steps of 3 frames, 49 frames): 000 ACC 8AA 68A 468 246 024 884
   BA4 EC4 206 408 60A C40 000 EEE.
5. Music stopped (`$1C62` = `$FF`, effects reset, driver stop); effect 1 on channel 0.
6. The loop (F_FC0 only waits for the beam to be inside lines `$3E`-`$D0`, so the pace is the work: measured
   about 3.1 frames a pass in the emulator, mostly the 32,000-byte picture copy and the masked blits):
   `$3807C` += 1; redraw the picture (F_17B10, 32,000 bytes); F_12DD0 (the text); if the text is not
   finished: F_177D6 (the animation step), show, wait; else leave the loop.
   - **Text** (F_12DD0): the counter `$12DCE` goes 1..47 then 0 and the line `$23868` + 1: each of the three
     lines takes 48 passes whatever its length; the line is typed one character per pass at the top left of
     the screen (buffer offset 0: x 0, y 0), large font, colour 13 (`$C40`), with the blinking block cursor
     (`$13465`), each line replacing the previous. After the third line (144 passes) the loop ends.
   - **Animation** (F_177D6, every pass): 37 steps at `$17986`, 10 bytes each (word0, x, y, w, h); the
     current step `$17792` is executed on every pass and advances after passes where `$3807C` is even. A
     step with word0 >= 0 draws frame k (w x h, masked: colour 0 transparent) at x + 16, y (and first
     restores the palette `$17B50` if a flash had changed it); `$FFFE` n draws frame n again; `$FFFF` c sets
     all 16 colours of both palettes to c (c = 0: restore `$17B50`) and clears `$3807C`, so a palette step
     lasts 1 pass and a frame step 2; c = `$884` also starts effect `$0E` (an explosion) on all four
     channels; step 15 starts effect `$0E` on channel 0 (on each of its passes). After step 36 nothing more is
     drawn (the plain starfield and the text). 63 passes in all (about 195 frames), so the animation is over
     while the second line is being typed. build/frontend/end-sequence.json.
     | Steps | What |
     |---|---|
     | 0-15 | the station (frame 0: 144 x 127 at 80, 5), burning and shrinking into the distance, frames 1-15 (to 32 x 16 at 144, 72) |
     | 16-19 | it explodes (frames 32-96 wide) |
     | 20-22 | flash: all colours 884, BA4, FFF (explosion sound on all channels at 884) |
     | 23-24 | explosion frames 19, 18 again |
     | 25-27, 28-29, 30-32 | flash 884, BA4, FFF; palette restored (twice); flash 884, BA4, FFF |
     | 33-36 | a horizontal line closing: 160 x 10 at (80, 75), then 272 x 1 at (16, 79), 208 x 1 at (62, 79), 112 x 1 at (110, 79) |
   Exports: end-frame-NN.png.
7. A busy wait (`dbra` `$FFFF`, about 5 frames), fade to black (65 frames), F_2453A reloads the interior tiles
   (game file 0, sectors 22-101, unpacked to `$3808A`), F_2503C, `$17B70` cleared, `jmp L_23A34` (5).

The score is not changed by the end sequence; no tune plays during it (only effects 1 and `$0E`).

Measured in the emulator (frontend_end.py selfdestruct and bulb, frames from the trigger; the bulb case waited
85 frames for its 64-tick step): L_1765E in the same tick as the trigger; effect 1 (loop start) at +195 (load
and unpack, fade out, fade in); explosion effects at +285 (step 15) and the three all-channel ones at +316,
+342, +358; 144 text passes ending at about +636 (3.06 frames a pass); F_2453A at +706; L_23A34 at +847
(after the tile reload, which on a real machine also loads 80 sectors). Screens:
build/shots/frontend-selfdestruct-seq-*.png (every 25 frames: 0225 the station shrinking, 0250 burning with
the first line typing, 0300 the explosion, 0350 a flash, 0400 the second line), frontend-bulb-seq-0375.png
("BULB ZERO HAS EXPLODED.").

## 5. Game over and the high score table (L_23A34, mode 11)

Every ending comes here (section 4). L_23A34 never returns: it runs its own loop until the player leaves,
then starts a new game.

### 5.1 Entering (L_23A34)

1. Tune 0 is started unless it is already the current tune (`$1C62`); the key byte `$1698` cleared; mode
   `$B5E8` = 11 (pointer sprites hidden, the HUD work in the vertical blank off); effect `$16` on channel 2
   (refused: the tune is playing).
2. Fade to black (`$1F706`, both palettes, F_23952: 65 frames).
3. F_2503C (the map picture `$4808A` reloaded if needed), both screens cleared (`$70000`-`$7FCFF`), F_23F7A
   (the interior tiles at `$3808A` rearranged in place for the background drawing: each 16-byte block's 4 x 4
   bytes transposed; undone by the same call on leaving).
4. F_23FE8: the line colours of the 8 entry rows reset (rows of 10 lines: 12 12 12 12 11 11 11 11 0 0).
   F_240A4: the outline mask `$5D840` set to all ones.
5. F_2417C: **does the score qualify** (5.3); if so, the name entry is prepared: `$1FD64` on (the keyboard
   interrupt then feeds F_15B4), `$16A9` (Return seen) off, `$1654` = 6 (length), `$1652` = 0 (position),
   the buffer `$1632` (6 bytes) cleared, and the new row's line colours set to 14 14 14 14 13 13 13 13 0 0
   (yellow `$EE0` over orange `$C80`, the others are red `$C42` over brown `$820`).
6. Wait a frame; F_6414; `$1D6E` on, F_16B0 (show); fade in to the palette `$1CDC` (000 000 CCC 600 00A AAA 888
   666 00E 080 0A0 820 C42 C80 EE0 EEE; 65 frames). F_24054 renders the 10 text rows into a 1-plane bitmap
   (`$5E04C`, 160 x 100, 20 bytes a line, large font through `$13404`), F_240B8 makes its outline mask
   (`$5D854`: the glyphs widened by 1 pixel left, right, up and down, inverted).
7. The loop (`$23B4C`), measured about 3.2 frames a pass in the emulator: F_23B82 (input, 5.5), F_23BE4
   (draw: background F_23C22, name F_23EC4, table F_240FE), show the screen (copper list `$37EEC`, double
   buffered by `$244D4`), F_FC0 (waits only until the beam is between lines `$3E` and `$D0`, so the loop
   is not locked to the frame: its pace is its own work).

Measured (frontend_end.py dead, frames from the press of Space that left the last dead officer): L_23A34 at
+1, the table computed (F_2417C) at +79, the first pass of the loop at +148 (after the fade in), so the table
appears about 3 s after the press.

### 5.2 The screen

- **Background**: a view of the station interior drawn from the map (`$4808A`, 128 tiles a row) and the
  rearranged tiles (32 x 16 each), the full 320 x 200, scrolling: the position (`$23C1E` x, `$23C20` y) moves
  1 unit per pass on each axis towards the current waypoint; x unit = 16 pixels (half a tile), y unit = 8
  lines (half a tile row); when both match, the next waypoint (index `$23BF8`, 0-9 wrapping). Waypoints at
  `$23BFA`: (0, 44), (40, 0), (146, 88), (200, 36), (238, 84), (192, 118), (146, 88), (86, 44), (40, 86), and
  entry 9 is the position itself (so skipped). The position is not reset between games. Shown in the
  normal play palette layout but with palette `$1CDC` for the whole screen.
- **Table**: 160 x 100 (or 90) pixels at x 80, y 50 of the screen (buffer offset `$7DA`), drawn over the
  background each pass: per line, all four planes are cleared under the outline mask, then the text pixels
  are set in the planes of that line's colour (`$24470`, one colour per line). So the text has a 1-pixel
  black outline and a colour per line:
  - header line " NAME  RANKS NUMBER": 15 15 15 2 2 5 5 6 6 0 (white to grey);
  - the 8 entries: 12 12 12 12 11 11 11 11 0 0 (red over brown), the new one 14 14 14 14 13 13 13 13 0 0;
  - "     ENTER NAME    " (row 9, only while a name is being entered: 100 lines drawn instead of 90): 15 15 15
    2 2 5 5 6 6 0.
- Rows are 10 lines (8-line glyphs and 2 blank), 19 characters of 8 pixels (152 of the 160 pixels).
- Screens: build/shots/frontend-dead-hiscore-060.png (entry), -name.png, -120.png (after Return),
  frontend-new-hiscore-*.png (no entry).

### 5.3 The table and how a score qualifies

The table is text: 10 rows of 20 bytes at `$242E6` (19 characters and `$FF`): row 0 the header, rows 1-8 the
eight entries (`$242FA` + 20 n), row 9 "ENTER NAME". An entry: name (6 characters, +0), 2 spaces, ranks (3
digits, +8), 2 spaces, score (6 digits, +13), `$FF`.

As in the program (this disk is a cracked copy; the crack replaced the top four entries with its message):

| Entry | Text |
|---|---|
| 0 | CRACKED BY CLASSIC |
| 1 | IF YOU LIKE THIS |
| 2 | GAME. PLEASE BUY |
| 3 | THE ORIGINAL |
| 4 | GARY 030 008000 |
| 5 | MIKE 121 004000 |
| 6 | BEL 202 002000 |
| 7 | TONY 010 001000 |

(The original's entries 0-3 are lost; given 4-7, they were presumably names with scores above 8,000.)

F_2417C:

1. The score (`$10281`-`$10283`, 3 BCD bytes) is written as 6 ASCII digits at `$243E4`.
2. From entry 7 upwards: the 6 digits are compared as bytes with the entry's +13..+18; if the entry's are
   lower, go up one; if higher, or all equal, stop. The new position is the one below the entry where it
   stopped (0 if it passed entry 0). If that is 8, the score does not qualify (nothing changes).
   So a score must be strictly higher than the entry it displaces; ties go below. In this crack the
   comparison stops at entry 3 (the letter N of ORIGINAL is above any digit), so the best possible place is
   entry 4 (fifth row).
3. Entries from the position to 6 move down one (entry 7 is lost); the new entry: name `______` (6 `$5F`),
   2 spaces kept, the three officers' ranks as digits '0' + rank (Tweddell, Hambleton, Knight in that order,
   from `$1F72C`; 0 = PILOT OFFICER ... 7 = AIR MARSHAL; a dead officer's rank counts), 2 spaces, the 6
   score digits. `$243EE` = position, `$243EA` = pointer to the name, `$243E2` (qualified) and `$243E3`
   (entering) set.

So the RANKS column records all three officers' final ranks, not just one.

### 5.4 Entering the name

Keys reach the name through the keyboard interrupt (F_1196 -> F_15B4, while `$1FD64` is set and `$16A9` is
clear), from the PC-style scan code in `$1698`:

- Return (`$1C`): `$16A9` set (done).
- Backspace (`$0E`): position - 1 (not below 0) and the character there becomes a space.
- Others through the table `$1656` (scan code -> ASCII): digits 1-9, 0; letters QWERTYUIOP, ASDFGHJKL,
  ZXCVBNM; '.' (the full stop key); "'" (the two keys right of L); space (space bar, and the keys -, =, [, ],
  ;, comma, /). Codes above `$3F` and the rest are ignored. Each character is stored at the position,
  effect `$1A` on channel 3 (refused while the tune plays, so silent), position + 1 up to 6; at 6 further
  characters overwrite a seventh, hidden byte.
- No joystick or mouse entry: the keyboard is required.

Each pass F_23EC4 copies the 6 buffer bytes into the entry (0, space and '$' shown as `_`) and redraws the
row when it changed: the name shows the typed characters followed by underscores (no blinking cursor).
After Return: `$1FD64`, `$243E2` off, underscores in the name become spaces, the row redrawn, all entry
colours back to red/brown (F_23FE8), `$243E3` off (the ENTER NAME line goes, and the screen can now be
left), `$1698` cleared. (A write to `$12B78` + 6 n, a text list used by no code, is a leftover.)

Confirmed in the emulator: score 012345, all three officers dead (ranks 0): the new entry at row 4 as
"______  000  012345" in yellow, ENTER NAME shown; T, O, M typed (one character drawn per pass), Return:
"TOM     000  012345", the old 4-6 moved to 5-7, TONY gone.

### 5.5 Leaving

F_23B82, each pass, only when not entering a name: a key press (`$1698` positive and non-zero; a pending key
release, negative, blocks the test for that pass), or the fire button flag `$1697` or the mouse button flag
`$1696` non-zero (F_12A0 sets them to `$FF` when the button goes down and 0 when it comes up; a button still
flagged from play would leave an unqualified table at once): fade to black (65 frames),
screens cleared, F_190E, `$38086` off, F_23F7A (tiles back), **F_25474**: F_7730, restore the power-on
snapshot (F_25E7E from `$65ED2`: officers alive, ranks 0, pods, stats, score 0, waves, systems...),
F_1F0EA, F_2503C, F_1F06A, `$302C` = 0, `jmp $878`: the commander selection screen of a new game (mode 8,
tune 0 still playing). There is no time limit: the table stays until input. The title sequence is never
shown again (it was a separate program).

Measured: Space at frame 0 of the table -> F_25474 at +78, `$878` at +86, mode 8 at +150 (after the
commander screen's own fade).

## 6. The score

- 6 BCD digits in `$10281`-`$10283` (the long `$10280`; reset to 0 by the power-on snapshot at every new
  game, and by NEW before the table). Added only by F_D6D0: d7 = 4 BCD digits, added with `abcd` to the low
  two bytes and the carry into the top byte (`$D772`-`$D775` hold the operand); a carry out of the sixth digit
  is lost (999,999 wraps). Nothing is added while all three officers are dead (`$1F726`-`$1F72B` all 0).
- Shown at the top left of the play screen with a rolling odometer (notes/ui.md "Score").
- Every call of F_D6D0:

| Call | Points | For | Where described |
|---|---|---|---|
| `$1814E` (F_1809C, a shot hits) | 25 | a plasmodian (identity above 13) shot by anyone's shot: killed outright, sound 5 | notes/weapons.md, aliens.md 4 |
| `$3114` (F_30F8, script event 6) | 25 | an alien removed at the end of a death script: outside, killed on the hull by the suit gun (state 5, splat), or sucked up by the Cleaner (vacuum) | aliens.md 4 |
| `$85EA` (F_851A, L_85D8) | 15 | an alien killed off screen by a droid or officer in its zone (probability 1/2 per update) | aliens.md 4 |
| `$1AF7C` (F_1A9C4 space view) | 15 | a spore in flight caught in the sight and destroyed (fire held), sound `$13` | aliens.md "Shooting spores in flight" |
| `$18462` (F_1826A, L_183B2) | 950 | a plasmozomb (jelly monster, identities 11-13) whose health runs out: sound 7, it bursts into 8 new aliens (records 11-18, identities from `$8F16`) | weapons.md |
| `$1EC62` (L_1EBB8, opening the promotion letter) | 625 x (rank + 1) | the promotion letter shown at a terminal (mode 10), after its fade in: F_D6D0 with 0625 called rank + 1 times for the officer's new rank (1,250 for FLYING OFFICER ... 5,000 for AIR MARSHAL; 22,500 for all seven promotions of one officer) | officers.md 4 |

Nothing else scores: no points for time, waves, systems, droids, bulbs or surviving; nothing is subtracted.

## 7. Confirmed in the emulator, and what is not

Scripts (tools/): frontend_title.py (static export), frontend_boot.py (boot to `$800` with screenshots;
arguments: animation frames before input, the input, `skip` to test skipping the credits), frontend_timing.py
(per-frame log of the title, build/frontend/timing.log; saves title-anim.state and title-credits.state),
frontend_game.py (static export of the end sequence and the table), frontend_end.py (from
build/states/control.state: `dead`, `selfdestruct`, `bulb`, `new`; logs build/frontend/end-*.log, states
end-*.state). The kit has no keyboard interrupt, so frontend_end.py feeds the name entry by calling F_15B4 with
a scan code in `$1698`, as the interrupt does; mouse clicks need the button held for several frames (a pass
of the main loop in mode 6 takes more than 3 frames).

Confirmed:

- The title sequence from boot: picture 0 faded in (fade to `$7CC4` 81 frames), the music, the loads, the
  animated title (logo wipe, scroller, never ends by itself), fire / mouse ending it, the credits (5 pages,
  fades, typing, hold, erase, timings above), skipping, the music fade and the 201-frame wait, the main
  program started at `$800`.
- All four endings: all officers dead (Space), self-destruct (minutes negative), bulb 0 exploding
  (temperature `$48`, made unstable through its frequency word), NEW (G, the NEW button, Y). The end sequence
  (picture, steps, flashes, explosion effects, the three typed lines for both texts, timings), the high score
  table (fade, layout, colours, background scrolling), qualification (012345 -> entry 4 as "______  000
  012345", entries below moved down, TONY dropped), name entry (T, O, M, Return -> "TOM"), effect `$1A`
  called per character, the table not entered with score 0 (NEW), leaving with Space, F_25474, `$878`, mode 8
  (the commander screen with all three officers alive).

From the code only:

- Keys other than T, O, M, Return in the name entry (Backspace, digits, '.', "'", the overflow byte).
- The keyboard (`$674`) ending the animated title (only fire and the mouse button were pressed).
- The game control menu's RS, RL, disk save / load / format / directory and HS / HL (no save disk in the
  emulator); the error texts.
- The more-than-512-KB path (files 4 and 5 preloaded, F_24500 using the chip copy).
- Real-machine speeds: the title animation, credits passes, end sequence and high score loop are not frame
  locked; the numbers above are the emulator's (Musashi cycle timing, no DMA contention, instant disk loads).
- Rows 0-3 of the original (uncracked) table: lost in this copy.

## 8. Summary for the remake

- Boot: title picture fades in (81 frames) with the title tune; when loading is done, the WRECKERS logo wipes
  in at the left (62 passes) and animates (4 shades ping-pong, 2 passes each), and the credits strip scrolls up
  in x 32-159 one line a pass (1 pass = 2 frames), for ever, until fire, a mouse button or a key.
- Then fade to black, the station picture fades in, five pages typed at the top left (4 frames a character,
  held 120 frames, erased at 2 a character); input erases and skips; the tune fades, 4 s later the game
  starts on the commander selection screen (tune 0).
- In play, G or the lifeforce panel: the game control menu (frozen game, tune 0): NEW / RAM save, load /
  disk save, load, format, directory / hiscore save, load, with Y/N confirmation (file names typed).
- A game ends when the last officer is left dead (the player's key or click), when the self-destruct
  countdown expires, or when a bulb overheats; the last two first play the end sequence (station burning,
  shrinking, exploding, flashes, a closing line, three typed lines of 48 passes each; about 17 s from the
  trigger to the table in the emulator).
- Game over: fade, the high score table over a slowly scrolling view of the station (tune 0); a score
  strictly above an entry is inserted (8 entries; name 6 characters typed on the keyboard, Return; the three
  officers' ranks as digits; 6-digit score); any key, fire or click then starts a new game from the power-on
  state (score 0, all officers alive), on the commander screen. The table lives as long as the machine is on
  (or on a save disk); the remake should store it.
- Score: 25 per alien shot or killed outside or vacuumed, 15 per alien killed off screen by a droid or officer,
  15 per spore shot in flight from the Battlepod view, 950 per jelly monster (which then bursts into 8
  aliens), 625 x (rank + 1) per promotion letter; nothing while all officers are dead; 999,999 wraps.
