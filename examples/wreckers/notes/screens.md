# How the map screen (mode 1) and the droid information screen (mode 2) are drawn

Work in progress, written as found. Addresses are in the main program (build/game.bin, listings/game/*.asm).
Positions are in the game's 320 by 200 screen (the remake's frame; the emulator's 320 by 256 shots have it 25
lines down). The view is the 256 by 128 rectangle at (32, 7)-(287, 134). Back buffer offsets (160 bytes a line,
8 bytes per 16 pixels, planes 0-3 as words; the odd byte of a word is the right 8 pixels) are converted with
x = (b >> 3) * 16 + (b & 1) * 8, y = offset / 160, b = offset mod 160. Behaviour (speech rules, orders, info texts)
is in notes/ui.md and notes/droids.md sections 6 and 7; this file is only about pictures.

Tool: tools/screens.py (exports into build/screens/export, reference shots in build/screens).

## 1. Who draws what, each main loop pass

Each pass of the main loop (one logic tick) runs, in order:

1. F_4EE0 (the mode routine, table $63E0): F_6342 (score box corner, see 1.3), then mode 1: F_649C, mode 2:
   F_6528.
   - F_649C (mode 1, View Droid off): F_25094 (once: unpack the plan from $5F594 into $4808A, flag $25455), copy
     the plan, 128 lines of 128 bytes, to back buffer offset $470 = (32, 7): the whole view; F_D5FE (zones holding
     aliens recoloured); then, while picking a room ($B5EA = 2), F_B758 (the room under the pointer flashes).
   - F_649C with View Droid on ($B5ED): F_2503C (once: unpack the station's tile map back into $4808A) and
     L_642E (the camera on the droid, section 5), which renders the station view as in play (F_506E).
   - F_6528 (mode 2): clears the view (back buffer $470, 128 lines of 128 bytes) to colour 0.
2. F_A4B0 (the overlay, after the view is drawn): in modes 1-12 the routine of table $AE8E instead of play's
   sprites: mode 1 F_AEC4, mode 2 F_B148.
   - F_AEC4 (mode 1): with View Droid on, F_A4E2 (play's sprites, occluders, frame) and then the common part below;
     otherwise F_7730 (every character record written back: in mode 1 the whole station runs off screen), the
     markers of entities 0-13 (section 3) and their hotspots, the alien dots (F_B0B0), and the common part:
     the speech (F_12608, only for a droid slot whose model byte is not negative), the face at $3FD0 = (32, 102)
     (F_B1F6), the icons (F_BCB6), and while picking a room the room name (F_13216).
   - F_B148 (mode 2): F_7730; a vacant slot (entity state $FF): noise and sound (section 6.5); otherwise the speech
     (droid slots only), the face at $1410 = (32, 32), the icons, the texts (F_12CC4) and the bars (F_FF8A).
3. F_16B0 copies back buffer lines 0-134 to the screen.

So everything in the view is redrawn every tick from scratch; nothing is erased separately.

The emulator runs the main loop about once every 3 frames in mode 1 and every 4 frames in mode 2 (measured from
control.state: 33 passes in 100 frames, 25 in 100), so "a tick" below is that, not a frame. $3807C (word) counts
passes; every blink below reads it.

### 1.1 Palettes

Both screens keep play's two palettes (ui.md): palette A for lines 0-134 (everything in this file), B below.
Palette A in control.state: 0 $000, 1 $000, 2 $CCC, 3 $600, 4 $00A, 5 $AAA, 6 $888, 7 $666, 8 $00E, 9 $080,
10 $0A0, 11 $820, 12 $C42, 13 $C80, 14 $EE0, 15 $EEE (RGB = each nibble x 17).

### 1.2 The HUD around the view

- The score box and its digits are not drawn (F_6342: hidden in modes 1-8 and 12, shown in play and 9-11), and the
  top left corner is redrawn for 3 passes from $6DAA (the corner without the box: 96 by 48 at (0, 0), planes 0-2
  from the data, plane 3 cleared). Only its part outside the view shows (the plan or the cleared view covers the
  rest): the pixels differing from play are inside x 1-71, y 0-43. Exported as corner-no-scorebox.png.
- The rest of the HUD is as in play: the status line ticker, the clock, the gauges, the scanner and the slots keep
  running (the vertical blank does them). The selected slot (in modes 1, 2 and 4) is drawn in colour 2 (ui.md).
- Around the view a thin grey frame line (part of the static HUD: y 4, x 29-291 and down both sides) is visible
  in both modes, since nothing covers it.
- The pointer (sprites 0-1) is on in both modes.

## 2. Mode 1 layout (the map screen)

All confirmed by redrawing the screen from the game's state (tools/screens.py compose()) and comparing every pixel
of lines 0-134 with the emulator's screen: 0 pixels differ (droid selected, officer selected, picking a room with
the highlight and the name, aliens and dots injected, over 10 consecutive ticks).

| Part | Where (screen) | How |
|---|---|---|
| Plan | (32, 7), 256 by 128 | the unpacked plan at $4808A copied over the whole view each tick (remake: map-screen.png) |
| Zones with aliens | the zone rectangles $DC9A | F_D5FE, section 4.1 |
| Room under the pointer (picking only) | its zone rectangle | F_B758, section 4.1 |
| Markers | plan position, section 3 | F_AEC4, 8 by 8 |
| Alien dots | plan position | F_B0B0, 2 by 2, colour 10 |
| Speech | first character at (64, 120) | small font, colour 15 on opaque colour-0 cells, 33 a line, section 6 |
| Face | (32, 102), 32 by 32 | F_B1F6 / F_B22A: masked (colour 0 transparent) |
| Icons | V (200, 7), ? (224, 7), > or M (248, 7), Q (272, 7), 16 by 16 each | F_BCB6, opaque, section 5 |
| Room name (picking only) | first character at (128, 12) | small font, colour 15 on opaque colour-0 cells (F_13216) |

Drawing order (later over earlier): plan, recolouring, highlight, markers (entity 0 first, then 1-13), dots,
speech, face, icons, room name. The face is drawn after the speech, but they do not overlap (face x 32-63, text
from x 64).

Slot 0 (the officer; also what a vacant slot selects in mode 1: F_B7CA sets $B5EB to 0 when the slot's entity is
$FF): no speech (F_AEC4 skips F_12608 for slot 0), the officer's face ($11E24 + $200 x officer $1F738: a portrait
with its own coloured border, in the 32 by 32), his marker blinks as the selected one, the '>' icon is replaced by
'M' (icon 22, red 23 while picking), and V is disabled (its hotspot's group byte $BEAF cleared; the icon is drawn
as usual). A droid under construction (model byte bit 7) has no speech and no face (F_B1F6 returns).

## 3. Markers (F_AEC4) and alien dots (F_B0B0)

(The task called these F_D5FE; F_D5FE is the alien recolouring, section 4.)

- **Who**: entities 0-13 of the entity table $8E16 (0 the officer, 1-10 the droids, 11-13 the plasmozombs of
  officers 0-2), in that order, except state 7 (a droid being built in the factory) and $FF (none). Lifts,
  other objects and aliens get no marker. Off-screen and on-screen characters alike (F_7730 has just written every
  record back to the table).
- **Position**: from the entity's map position (+$A, +$C), which is the map picture's pixel position
  (F_8468: mapX = 2 (Y - X + 1024), mapY = 3072 - X - Y - Z): the plan is the 4,096 by 2,048 map scaled by 1/16.
  px = clamp(max(mapX, 0) / 16 - 4, 0, 248), py = clamp(max(mapY, 0) / 16 - 8, 0, 120) (integer division);
  the 8 by 8 marker's top left is at screen (32 + px, 7 + py), so the point (mapX / 16, mapY / 16) is at the
  marker's bottom middle (column 4 of 0-7, just below row 7). Placed to the pixel (shifted, F_AEC4 $AF72-$B05A).
- **Image** ($B26C + 32 n: 8 rows of 4 bytes, one per plane; colour 0 transparent, masked by the OR of the
  planes): n = 0 for the officer in his spacesuit (entity 0 with $5C9F6 set), otherwise n = 1 + class, class =
  $101A4[entity] (0 the officer, 1-8 the droid models), any class of 9 or more giving n = 10 (the plasmozombs).
  So: 0 white spacesuit figure, 1 the officer (a small dark red figure), 2-4 FIGHTER 1-3 (red, blue, yellow),
  5-7 FIGHTER 4-6 (red, blue, yellow), 8 CLEANER (blue), 9 DR DROID, 10 a green blob. markers.png.
- **The selected one** (entity = $B5EB, the officer for slot 0): drawn as a silhouette (every non-zero pixel of
  its image) in one colour, by k = ($3807C >> 1) & 3: k 0 colour 11 ($820), k 1 colour 12 ($C42), k 2 colour 13
  ($C80), k 3 colour 12: each colour 2 ticks, the cycle 8 ticks. markers-selected.png (the three colours).
  It is drawn in its turn (entity order), not on top.
- **Clicking a marker** selects that entity's slot: each marker of entities 0-10 sets hotspot 33 + entity
  ($BEBA + 12 entity) to (parameter = entity, group $FD, x0 = 32 + px, x1 = x0 + 8, y0 = 8 + py, y1 = y0 + 8,
  action F_BA28); a hidden one (state 7 or $FF) has its group cleared. The box is one line lower than the
  picture (y0 = 8 + py, the picture from 7 + py). Group $FD excludes room picking (group 2).
- **Alien dots** (F_B0B0): entities 15-255 in state 1 (eating through the hull, aliens.md) as 2 by 2 dots at
  screen (32 + x, 7 + y), x = clamp(max(mapX, 0) / 16, 0, 248), y = clamp(max(mapY, 0) / 16, 0, 120) (no offset),
  except that x mod 16 = 15 is drawn at x - 1 (the dot stays in its 16-pixel group). Colour 10 ($0A0): planes 1 and
  3 set, 0 and 2 cleared (confirmed: the long writes set only the low words). Drawn after all markers.

## 4. The plan's colours: aliens, and the room under the pointer

### 4.1 F_D634, the recolouring

Both use F_D634 (a1 = a zone's rectangle at $DC9A + 4 zone: x in 8-pixel columns, width - 1 in columns, y, height -
1, all on the plan; so screen x = 32 + 8 b0, width 8 (b1 + 1), y = 7 + b2, height b3 + 1; the remake has these in
map-screen.json) with a value d2: inside the rectangle, every pixel whose plane 3 is set becomes colour
8 | (~d2 & 7) = 15 - d2; other pixels are untouched. On the plan the plane-3 pixels are the white (15) dotted edges
of the rooms and corridors, so only the edges change colour, not the floors.

- **Aliens** (F_D5FE, each tick): for zones 0-33 with infestation n = $5D05A[zone] (2 per alien) not 0: d2 = 1
  (colour 14, $EE0) for n up to 16, 5 (colour 10, $0A0) up to 32, 6 (colour 9, $080) above.
- **Room under the pointer** (F_B758, only while picking, group 2, after F_D5FE so it wins): the first of the
  34 room hotspots ($BF4A, 12 bytes each, parameter = zone) containing the pointer ($1582, $1584) sets $B5EC to its
  zone ($FF if none) and recolours that zone's rectangle with d2 = $3807D & 7: colour 15 - (tick & 7), stepping
  15, 14, 13, ... 8 one per tick ($EEE, $EE0, $C80, $C42, $820, $0A0, $080, $00E), an 8-tick cycle.

### 4.2 The room name (F_13216)

While picking and $B5EC is a zone: the zone's word (table $26C48, word = zone: "BULB ROOM 0", "CORRIDOR 0", ...;
build/ui/messages.json words 0-33) in the small font at buffer offset $7B9; the first character lands at (128, 12)
(section 6.1 explains the 8-pixel shift). No cursor; up to 128 characters (the longest name is 13). It is drawn
at the top of the plan, not below it.

### 4.3 The room hotspots (45-78)

$BF4A (hotspot 45) on: parameter = zone, group 2, action F_BC3E. Inclusive screen rectangles (the pointer's top
left, as for every hotspot). Exported as rooms in build/screens/export/screens.json.
| Hotspot | Zone | Name | x0-x1 | y0-y1 |
|---|---|---|---|---|
| 45 | 0 | BULB ROOM 0 | 32-56 | 27-40 |
| 46 | 1 | CORRIDOR 0 | 48-72 | 12-28 |
| 47 | 2 | BATTLEPOD 0 | 74-91 | 8-19 |
| 48 | 3 | CORRIDOR 1 | 90-115 | 12-30 |
| 49 | 4 | ATMO. CONTROL | 116-141 | 22-36 |
| 50 | 5 | CORRIDOR 2 | 88-115 | 34-52 |
| 51 | 6 | CRYOGENICS | 71-91 | 48-59 |
| 52 | 7 | CORRIDOR 3 | 51-69 | 37-51 |
| 53 | 8 | CORRIDOR 4 | 142-179 | 24-53 |
| 54 | 9 | GRAV. CONTROL | 178-200 | 46-59 |
| 55 | 10 | CORRIDOR 5 | 202-230 | 29-48 |
| 56 | 11 | BATTLEPOD 1 | 233-251 | 23-35 |
| 57 | 12 | CORRIDOR 6 | 244-273 | 33-43 |
| 58 | 13 | BULB ROOM 1 | 262-288 | 46-57 |
| 59 | 14 | CORRIDOR 7 | 248-261 | 55-70 |
| 60 | 15 | RECHARGE UNIT | 227-244 | 49-72 |
| 61 | 16 | CORRIDOR 8 | 202-228 | 51-68 |
| 62 | 17 | BULB ROOM 2 | 33-59 | 82-98 |
| 63 | 18 | CORRIDOR 9 | 52-74 | 71-86 |
| 64 | 19 | STORES ROOM | 74-90 | 66-75 |
| 65 | 20 | CORRIDOR 10 | 91-115 | 69-86 |
| 66 | 21 | DROID FACTORY | 116-142 | 81-94 |
| 67 | 22 | CORRIDOR 11 | 86-118 | 89-108 |
| 68 | 23 | BATTLEPOD 2 | 65-89 | 102-117 |
| 69 | 24 | CORRIDOR 12 | 53-71 | 93-106 |
| 70 | 25 | CORRIDOR 13 | 139-172 | 85-106 |
| 71 | 26 | GENERATOR | 174-199 | 101-115 |
| 72 | 27 | CORRIDOR 14 | 197-231 | 85-104 |
| 73 | 28 | STORES ROOM | 229-248 | 81-92 |
| 74 | 29 | CORRIDOR 15 | 245-268 | 87-108 |
| 75 | 30 | BULB ROOM 3 | 260-287 | 100-116 |
| 76 | 31 | CORRIDOR 16 | 245-258 | 110-126 |
| 77 | 32 | BATTLEPOD 3 | 224-243 | 120-133 |
| 78 | 33 | CORRIDOR 17 | 197-227 | 106-123 |

Note the overlaps: the first hotspot in list order wins (F_B6E4 and F_B758 both stop at the first), and the
rectangles are rough boxes on the isometric picture (e.g. 47 BATTLEPOD 0 and 48 CORRIDOR 1 share x 90-91).

## 5. The icons (F_BCB6)

F_BCB6 draws, for the current mode, the list at table $C0E2 (modes 0-2 share the list $C130; modes 1 and 2 are
the only ones of the three that call it): words (icon number, back buffer offset), $FFFF ends, $FFFE skips an
entry. Each icon is 16 by 16 from the table $C1A4 (128 bytes: per line the plane 0-3 words), written over
whatever is there in all four planes: opaque, colour 0 included. At an odd offset the icon straddles two
16-pixel groups (8 pixels each).

| Entry | Variable | Position | Icon numbers | Hotspot |
|---|---|---|---|---|
| ? | $C130 | (224, 7) | 1 normal; 3 (red) in mode 2. Set by F_BA70 (1, opening the map), F_BB8C (3, opening mode 2), F_BB12 (1, View Droid on from mode 2 drops back to mode 1) | 30: 224-240, 8-24, groups 1-2 |
| > | $C134 | (248, 7) | 2 normal, 4 (red) while picking a room (group 2); for slot 0 'M': 22 normal, 23 (red) picking. Set by F_BC1A (2 / 22, and group 1), F_BBBE (4 / 23, and group 2), F_B7CA | 31: 248-264, 8-24 |
| V | $C138 | (200, 7) | 24 normal, 25 (red) while View Droid is on (F_BB12, F_B7CA) | 32: 200-216, 8-24 |
| Q | fixed | (272, 7) | 0 | 13: 268-288, 8-24 (always) |

So the "pressed" look is a state, not a press: '?' red for the whole of mode 2, '>' (or 'M') red for the whole
of the room picking, 'V' red while viewing; clicking the same icon again turns it back (and '>' again cancels
the picking). The icons do not change when disabled: F_B7CA only clears the hotspot group bytes ($BEA3 for '>',
$BEAF for V): V for slot 0 or a vacant slot; '>' while the droid is floating (8), out of control ($11), being
built (7), or in states 3-6 (shut down, out of commission, riding, waiting for the elevator; droids.md 3.3).

icons.png has all 35 icons of the table (0 Q, 1 ?, 2 >, 3 ? red, 4 > red, 5 <, 6 OK, ... 22 M, 23 M red, 24 V,
25 V red, the rest belong to the factory, the bulb console and the game control menu); screens.json says which.

## 6. Text drawing (both screens)

### 6.1 Small font (F_12F68 / F_12F84 / F_12FD6): the map screen's speech and the room name

- Glyphs (font-small, $13468: 6 bytes each, the row in both nibbles) are 4 pixels wide, two to a byte, drawn
  opaque: the 4 by 6 cell gets colour 15 ($EEE) for ink and colour 0 for the rest (all four planes cleared then
  set). Over the plan this leaves black cells.
- Position: the given offset is the byte before the first character's: the first glyph goes 7 bytes on (the
  next 16-pixel group's left byte, left nibble), then right nibble, then the odd byte's left and right nibbles,
  and so on: 4 pixels apart. So the speech offset $4B19 (= (56, 120)) puts the first character at (64, 120), and
  the room name's $7B9 (= (120, 12)) at (128, 12).
- $48 (from '#' or the speech wrap) starts a new line 7 lines down ($460) at the same first-character x.
- The end: $FF; or the character count running out (d0 + 1 characters drawn, line breaks not counted).

### 6.2 Large font (F_13038 / F_130B0): the info screen

- Glyphs (font-large, $13564, 8 by 8) 8 pixels apart, only the ink drawn (planes set or cleared per the colour
  through the mask table $133C4; the rest of the cell left alone). The first character is at the offset itself.
- $48: a new line 10 lines down ($640) at the first character's x. A byte of $80 or more ends.

### 6.3 The typing cursor

When $13465 is set (only for the speech, F_12608; the room name and the info texts clear it): if the count runs
out before the end, glyph 38 (the block: small font a 3 by 4 block in the cell's columns 1-3, rows 1-4; large
font a 6 by 6 block, rows and columns 1-6) is drawn where the next character would go, always. If the end
($FF) is reached first (the whole line is shown), the block is drawn there only while bit 2 of the tick
counter ($3807D) is set: 4 ticks on, 4 off.

### 6.4 The speech's timing and wrap (F_12608, mode 1 and mode 2)

- Wrap (F_127F2, before drawing): from the start, look 33 characters on (mode 1; 24 in mode 2); if the text has
  not ended there, the last space at or before that point becomes a line break ($48), and the search goes on
  33 (24) characters past that break. So a line holds at most 33 (24) characters.
- Counter $12426, each tick: while typing, +2 per tick, characters shown = counter / 2 + 1 (the count is d0 + 1):
  2 on the first tick, then one more a tick; after 64 ticks (all 64 characters, more than any line) the counter
  becomes $FF (64 shown), then it falls 4 a tick: 62, 60, ... 2 characters (31 ticks), then one tick with 1
  character, and the next tick the next line of the list starts: 96 ticks a line. Shorter lines simply show whole (with the blinking
  cursor) until the count falls below their length, then are taken back two characters a tick.
- Sounds (from the code): a voice sample $84-$87 (random) on channel 3 at a random period ($4C240 - 16 + 0, 16,
  32 or 48) when a line starts (not while View Droid is on) and after each tick whose last drawn character is a
  space while typing (in mode 1 not while View Droid is on; in mode 2 always).
- Mode 1: small font, offset $4B19, first character (64, 120), lines 7 apart (120, 127, 134: a third line would
  show only its first row, line 134 being the view's last; the speech lines seen fit in two). Mode 2: large font,
  colour 15, offset $16A1 = first character (72, 36), lines 10 apart.
- Confirmed by the redraw (section 2) at many ticks of typing, holding and taking back (tools/screens_check.py).

## 7. Mode 2 layout (the droid information screen)

Confirmed by the redraw (0 pixels differ, droid and officer, many ticks), except the noise (random).

| Part | Where (screen) | How |
|---|---|---|
| View | (32, 7), 256 by 128 | cleared to colour 0 every tick (F_6528) |
| Speech (droid slots only) | first character (72, 36), lines 10 apart, 24 a line | large font, colour 15 ($EEE), typed with the cursor (6.3, 6.4) |
| Face | (32, 32), 32 by 32 | F_B1F6 / F_B22A, masked |
| Icons | as in mode 1; '?' red (icon 3) | F_BCB6 |
| Labels | x 40; y 65, 75, 85, 95, 105, 115, 125 | large font, colour 14 ($EE0): NUMBER, TYPE, LOCATION, ORDERS, HEALTH, POWER, MORALE (texts 8-14) |
| Values | x 120; y 65, 75, 85, 95 | large font: number word (text 15 ','), colour 13 ($C80); model name (16 '-'), 13; location (17 '*'), colour 12 ($C42); orders (the state's text, droids.md 7), 12 |
| Bars | x 112; y 104, 114, 124; 9 lines high | F_FF8A, below |

Texts (F_12CC4 then F_12D72 on the lists $26D8A, the labels, then $26D70, the values; entries are (text number,
colour, offset), drawn with no cursor). Label y and value y are the glyphs' top rows (7 ink rows, 6 by 7).

Bars (F_FF8A, F_10000 with the stats $1011C + 8 slot: health, power, morale):
- Length: the shown length ($1027C, 3 bytes, shared with the officer dossier's bars, F_FFCC) steps each tick
  towards value / 2 (0-127): by 4 while more than 8 away, by 1 when 1 away, otherwise by 2. So the bars grow (or
  shrink) from wherever they were last shown, a few pixels a tick, when the screen opens or the slot changes.
- Drawn from x 112 rightwards, the shown length in pixels (whole 16-pixel groups, then the last group masked
  by the table $10238; the rest of that last group is cleared to colour 0), rows 0-8 (9 lines; line 9 of each
  10 is not touched, leaving a 1-line black gap). Rows 0-2 in the top colour, rows 3-8 in the lower colour
  (table $10208, 16 bytes a bar: plane words for rows 0-2, then for rows 3-8):
  - HEALTH at y 104: top 10 ($0A0), lower 9 ($080) (green).
  - POWER at y 114: top 12 ($C42), lower 11 ($820) (red-brown).
  - MORALE at y 124: top 8 ($00E), lower 4 ($00A) (blue).

Slot 0 (the officer, F_12CC4 for $B5EB = 0): no speech; the officer's portrait as the face; labels NAME (116),
RANK (117) in place of NUMBER and TYPE; values text 59 (the officer's name) and 61 (his rank) in place of the
number and the model, LOCATION '*' his zone, ORDERS "IN COMMAND" (118); his own health, stamina and morale
bars. (Texts 59 and 61 show "PAUL TWEDDELL", "PILOT OFFICER" in control.state; F_1ED5A rewrites them per
officer, ui.md.)

### 7.1 A vacant slot (entity state $FF): noise

Instead of everything above (F_B148 $B16A): the view's 128 lines x 16 groups get one random word each (F_D704:
seed $D71A, d0 = rol16(((seed EOR $29C7) + 7) & $FFFF, 7)), the same word in all four planes, so each pixel is
colour 0 or 15 ($EEE) at random, new every tick; sound $21 started on channel 1 unless it is already the
effect there ($1C65); then the icons (drawn over the noise). No face, no text, no bars. Selecting a vacant slot
from play or the map goes to the officer instead (mode 1, F_B7CA); only a slot click or F-key while in mode 2
shows the noise. Confirmed: build/screens/mode2-vacant-noise.png.

## 8. View Droid (V, $B5ED)

- Mode stays 1; F_649C reloads the station's tile map (F_2503C, once) and the view becomes the station, drawn
  as in play (F_506E tiles, then F_A4E2, play's overlay: sprites, occluders, cars), and then the same common
  part as the map: speech (small font at (64, 120), but no voice sounds), face at (32, 102), icons
  (V red), no markers, no score box. Characters are streamed around the camera (the droid runs its on-screen AI).
- Camera (L_642E, each tick):
  - while the droid has no character record (entity state bit 7 clear, off screen): set at once to
    x = max(mapX - 120, 0) rounded down to 8, y = max(mapY - 96 + shake, 0) (F_4FF8 with a0 = entity - 6, so the
    entity's map position +$A/+$C is read as a record's screen position +$10/+$12), and the target x $4EDC = x;
  - once it has one (found by F_7FD0: a record with that id in records 0-10, state below $20): the entity's
    state, zone and destination are refreshed from the record and the play camera (F_4F2A) runs on that record:
    y = screen y - 96 (+ shake), clamped to 0-$780, every tick; x only re-targeted when (screen x - 120) & ~7 is
    88 or more pixels from the current x, then moving 8 pixels a tick towards the target (play moves 16 when far,
    View Droid always 8); clamped to 0-$F00.
  - if bit 7 is set but no record is found: the view is drawn with the camera left as it was.
  Measured (control.state, droid 1, V on the map): the first tick snaps to (888, 136) = ((1008 - 120) & ~7,
  232 - 96); the droid then has a record and the camera y follows it a pixel a tick as it walks (136, 134, ...),
  x staying at 888.
- Turning V off (V again, or F_BB70 from '?' / '>', or a slot) reloads the plan (F_25094) and the map returns.
  From mode 2, V switches to mode 1 with View Droid on.

## 9. Exports (build/screens/export) and how the remake should use them

- screens.json: palettes; icons (positions in modes 0-2, the numbers for each look); markers (sheet layout,
  selected colour cycle, size, offset); faces (positions); rooms (the 34 room hotspots: zone, x0, x1, y0, y1,
  inclusive, screen coordinates); zones (the $DC9A rectangles in screen coordinates); the icon hotspots (13, 30,
  31, 32); the info texts (labels and values: text number, colour, offset, x, y); bars (colours, x, y, height).
- icons.png: the 35 icons of $C1A4 in a row of 16 by 16 cells (index = icon number), opaque.
- markers.png: the 11 marker images, 8 by 8, transparent background. markers-selected.png: 33 cells, the 11
  silhouettes in colour 11, then 12, then 13.
- faces.png: 11 faces of 32 by 32, transparent background: droid models 1-8, then officers 0-2.
- map-screen-top.png: lines 0-134 of mode 1 with nothing on the plan (overlay and alien recolouring switched
  off): the frame without the score box and the plan in the view. info-screen-top.png: the same for mode 2 (the
  view black). corner-no-scorebox.png: the 96 by 48 corner without the score box, the view's part transparent
  (to lay over the play HUD in modes 1 and 2).
- build/screens/*.png: reference shots (full 320 by 200, palette A above line 135, B below): mode1-droid1,
  mode1-orders-room8, mode1-orders-room6, mode1-vacant-is-officer, mode2-droid1, mode2-officer, mode2-vacant-noise,
  mode1-view-droid.
- The remake already has font-large.png and font-small.png (build/ui), map-screen.png and the zone rectangles
  (map-screen.json), slot-faces and messages.json. tools/screens.py compose() is a complete, checked
  description of the drawing (mode 1 without View Droid, and mode 2) to port.

## 10. What is confirmed, what is from the code only, what is unknown

Confirmed in the emulator (control.state; tools/screens.py redraws lines 0-134 from the game's state and compares
every pixel with the emulator's screen, 0 differences; tools/screens_check.py: 193 consecutive pictures in mode 1
and 113 in mode 2, three speech lines each typed, held and taken back, 0 differences):
- Mode 1: plan at (32, 7); markers (positions, images, the officer's, the selected colour cycle 11/12/13/12 per
  2 ticks); alien dots (colour 10, injected entities); alien recolouring (injected counts: colours 14/10/9 on
  plane-3 pixels); room highlight (colour 15 - (tick & 7)); room name at (128, 12); speech at (64, 120) with
  wrap, typing and cursor; face at (32, 102); icons at y 7 (V 200, ? 224, > 248, Q 272) and their red looks
  ('>' while picking, 'M' for the officer); a vacant slot selecting the officer.
- Mode 2: cleared view; speech at (72, 36); face at (32, 32); labels and values (positions, colours); bars (x 112,
  y 104/114/124, 9 lines, colours, the shown length); '?' red; the officer version; the noise for a vacant slot.
- View Droid: the station view with face, speech and icons (V red); the camera snap ((mapX - 120) & ~7, mapY -
  96) then play's camera on the droid's record.
- The top left corner without the score box in modes 1 and 2 (pixels x 1-71, y 0-43 differ from play).
- Pace in the emulator: one main loop pass (tick) every 3 frames in mode 1, 4 in mode 2.

From the code only: the voice sounds and the noise sound $21; the icon disabling by state (hotspot groups
$BEA3, $BEAF); the camera's x hysteresis and 8-pixel steps in View Droid (only the y following was seen); the
marker hotspots' one-line offset; the bars' stepping rule (seen at a value of 20, mid-way, but not stepped
through); the 'M' picking doing nothing for the officer but showing the room names.

Unknown / not looked at: how the frame rate maps to real hardware (the emulator's CPU timing decides the
passes per frame); the highlighted '+' (destination) in the info texts (ui.md: when the destination equals the
current zone); the emptied line 134 if a speech line ever wraps to three lines (none seen).
