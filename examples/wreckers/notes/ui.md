# The on-screen interface (HUD, text, messages, modes)

Work in progress; addresses are in the main program (build/game.bin, $7DC-$398F2). Screen coordinates are the
game's 320 by 200 screen (the emulator's screenshots are 320 by 256 with the picture starting 25 lines down:
screenshot y = screen y + 25, because DIWSTRT is $4581).

## Screen, palettes and frame timing

- Screen at $70000, 4 bitplanes of 8,000 bytes (40 bytes a line). The back buffer ($1D5C points at a pointer to
  it) is word-interleaved, 160 bytes a line (planes 0-3 for each 16 pixels), laid out like the screen.
- Two palettes per frame. The level 3 interrupt ($1AEC) loads colours 0-15 from $1A46 at the vertical blank and
  from $1A86 at the copper interrupt on beam line 204 ($CC, copper list $37EEC), which is screen y 135. So
  screen lines 0-134 (top HUD and the view) use palette A ($1A46) and lines 135-199 (the bottom HUD) palette B
  ($1A86). In play (control.state):
  - A: 000 000 ccc 600 00a aaa 888 666 00e 080 0a0 820 c42 c80 ee0 eee
  - B: 000 00c ccc 600 2a2 aaa 888 666 024 046 268 48a c00 c80 664 242
  Both are rewritten by mode set-ups and flashes ($176A8-$17906, $1EBF0, $1EF68, $1F380).
- The vertical blank half of the interrupt also reads the mouse and joystick (F_12A0), positions the pointer
  sprites (F_13E0), and, when the mode is 12 or below 8 and $38086 is clear, runs the per-frame HUD work:
  F_FCA6 (score roll), F_1E484 (status line ticker), F_F80C, F_E050, then (unless paused, $1D70) F_1E32E
  (the clock) and F_EF9E. So the ticker and the score roll run at 50 Hz, independent of the logic ticks.

## Fonts

All text uses one glyph numbering (glyph index), mapped from ASCII by the 96-byte table at $13404:
'0'-'9' -> 0-9, 'A'-'Z' -> 10-35, space -> 36, '.' -> 37, "'" -> 39, '_' -> 40, '?' -> 41, '#' -> $48 (72,
a line break), everything else -> 36 (space). Glyph 38 is a solid block, the typing cursor. No lower case.

- Large font, $13564: 42 glyphs of 8 bytes, 8 rows of 8 pixels (MSB left), ink in 6 by 7 (row 7 empty).
  LCD/seven-segment style capitals. Drawn by F_130B0 (one glyph, one colour, any 8-pixel column, with movep
  into the interleaved buffer; colour d1 0-15 turned into four plane masks by the table at $133C4) from
  F_13038 (a string of glyph indices at $13244, $FF ends, $48 moves down 10 lines (+$640) and back to the
  start column; d0 = maximum characters, d2 = buffer offset of the first character).
  Export: build/ui/font-large.png (16 glyphs a row, 8 by 8 cells, white on transparent) and font-large.json.
- Small font, $13468: 42 glyphs of 6 bytes (6 rows), 3 by 5 ink in a 4 by 6 cell. Each byte holds the row
  in both nibbles, so it can be drawn at either half of a byte. Drawn by F_12FD6 from F_12F68 (string at
  $13244, $48 = line break of 7 lines (+$460)), always in colour 15 (all four planes OR'ed), two characters
  per byte. Export: build/ui/font-small.png, font-small.json.
- Score digits, $10284: 11 cells (0-9 then 0 again) of 8 rows; each row is a mask byte then a digit byte.
  Export: build/ui/score-digits.png (white digit, black outline), score-digits.json. See "Score".
- Typing effect: when $13465 is set, F_13038 / F_12F68 draw the cursor block (glyph 38) after the last
  character, blinking with bit 2 of the frame counter $3807D (on 4 frames, off 4).

## Text decoding (strings and placeholders)

Strings are ASCII bytes ending in $FF. A byte of $80-$FE is a token: substring number (byte - $80) from the
word table at $26C48 (74 pointers), expanded recursively. '#' is a line break on screens. Two decoders:

- F_1E28A (status line, base table $26278): ',' becomes token ($A5 + parameter), that is word 37 + parameter
  ("ZERO".."TEN"); exception: message 30 ("DROID , IS RETREATING") with parameter 0 backs up six characters over
  "DROID " and uses word 48 + current officer ($1F738), "PAUL TWEDDELL" etc., giving "PAUL TWEDDELL IS
  RETREATING".
- F_13106 (screens; decodes into $13244): ',' = word ($25 + selected droid slot $B5EB) (the slot's number as
  a word); '*' = the selected droid's current location: word (zone = droid record word +2, $8E16 + 16 * slot),
  zones 0-$22 directly, $23-$26 become word $44 ("ZIPPWAY"), above $26 word zone + $20; '+' = the droid's
  destination, word (record byte +$E) (and if destination = current position +3, the text is drawn
  highlighted); '-' = text (droid model $101A4[slot] - 1) from the text table $26368, i.e. the model name.

### Tables

| Address | Entries | What |
|---|---|---|
| $26C48 | 74 | Words: zone names 0-34 (rooms, and "CORRIDOR n" as word 36 + number), "FIGHTER ", numbers "ZERO"-"TEN" (37-47), officer names (48-50, 60-62), ranks (51-58), disk error, "DECEASED", serial numbers, "ZIPPWAY", confirmation prompts, "OUTSIDE", "BATTLEPOD". Word 63 is rewritten at run time to (rank, surname) of the current officer (F_1ED5A). |
| $26278 | 60 | Status line messages (message id = index). |
| $26368 | 568 | Screen texts. Entries 0-135: general (droid types, droid info labels and orders, factory, terminals, game control menu, commander selection, promotion letter, archive header, disk prompts). Entries 136-535: droid speech, 50 per droid model 1-8; 536-567: speech of a droid out of control. |
| $26250 | 10 | Start of each speech group inside $26368: [0] = $26368 (index 0), [1..8] = models 1-8 (indexes 136, 186, ... 486), [9] = $26BC8 (index 536, used when the droid's state is $11). |

All decoded in build/ui/messages.json.

## The status line (message computer)

A ticker tape, not a fixed text: messages scroll right to left through a window 128 by 7 pixels at screen
(32, 145)-(159, 151), in colour 12 of palette B ($C00, red). Confirmed in the emulator
(build/shots/ui-ticker-120.png, ui-ticker-270.png).

- Posting: F_1E2F6 with d7 = parameter << 16 | message id (ids index the table $26278, see messages.json
  "status"). A post equal to the last one accepted ($1E718, the whole long) is ignored; otherwise it goes into a
  16-entry queue at $1E6CA (4 bytes each: id word, parameter word; count in bytes at $1E70C; posts beyond 16 are
  dropped). $1E718 is reset to -1 whenever the queue is found empty, so the same message can come again later.
- Starting a message (F_1E204, from the main loop each frame, only when $1E821 says the ticker wants text):
  take the queue head, decode it (F_1E27E/F_1E28A, placeholders above) into the glyph buffer $1E71E, append
  glyph 37 ('.') and five glyph 36 (spaces) and $FF, play sound 8, log it in the archive (F_1E3E2), clear
  $1E821 and the read index $1E71C.
- Scrolling (F_1E484, every vertical blank, so 50 pixels a second): the 8 words of each of the 7 lines in the
  back buffer (offset $5AB4, line 145, x 32-159, plane 3, mirrored into plane 2) are shifted left one pixel,
  the new right-hand column coming from a 7-row bit buffer ($1E6B8). Every 8 frames the next glyph's 7 rows
  (large font, $13564 + 8 * glyph) are loaded into that buffer; at $FF it loads blank columns and sets $1E821
  (ready for the next message). The 7 lines are copied each frame to screen planes 2 and 3 ($7552C, $7746C),
  so the text shows in colour 12 over the HUD's planes 0-1 there (which are 0).
- So a message of n characters takes (n + 6) * 8 frames to enter; the next queued one follows straight on (the
  trailing ". " and five spaces separate them); a message stays visible for 128 more frames as it scrolls out.
- Pause (key P, F_0EEC): saves the ticker buffer ($1E71E -> $1E7A0), clears the window, shows message 47 "GAME
  PAUSED", then waits in a loop for P again and restores (F_1E63C, F_1E664).
- Clock (F_1E32E, each vertical blank unless paused or in mode 6): six digit bytes $1E710-$1E715, H H M M S S
  (tens of hours, hours, tens of minutes, minutes, tens of seconds, seconds), one second per 50 frames.
- Message archive (F_1E3E2): each message, as it starts, is stored at $5D440 + 128 * n: the six clock digits
  then 124 bytes of glyph codes; 7 entries, the oldest dropped (the block moved up 128 bytes) when full; $1E70E
  is the index of the last (-1 = none). Mode 12 shows them (F_1E44E -> F_129E0, rows from the table $1E472).
- Who posts what: see "Message posts" below.

## Score

- Kept as 6 BCD digits in 3 bytes at $10281-$10283. Added by F_D6D0 (d7 = 4 BCD digits, abcd), but only while
  at least one of the three officer words $1F726-$1F72B is non-zero. Callers and amounts: $3110 (25),
  $85E6 (15), $1814A (25), $1845C (950), $1AF7A (15), and the promotion screen $1EC62 (625 for each rank step,
  rank+1 times). (What each caller rewards belongs to the other topics.)
- Drawn by F_FC4E/F_FCDE (main loop, F_EF48) into the back buffer each frame, only while the score box is shown
  ($6584): six digits at x 16, 24, 32, 40, 48, 56, y 20-27, from the strip $10284 (score-digits.png): for each
  row, clear all four planes where the mask byte is set, then set planes 1-3 where the digit byte is set, so
  digits are colour 14 of palette A ($EE0 yellow) with a colour 0 (black) outline.
- The odometer: each digit has a target row offset ($FE4E, $FE52 ...: digit * 16) and a shown offset ($FE4C,
  $FE50 ...). F_FCA6 (vertical blank) moves the shown offset 2 bytes (one pixel row) towards the target on
  every other frame (bit 0 of $38089 clear), wrapping at 160 to 0, so a changing digit rolls upwards through the
  digits in between at 25 rows a second (8 rows a digit).
- The score box itself: two 32 by 32 masked pieces ($11834, $11A34, scorebox.png) drawn at buffer offsets $A10
  and $A20 (x 32 and 64, y 16) by F_B22A. F_6342 also redraws the top-left corner of the frame (3 columns of 16
  pixels, 48 lines, from $66EA with the score box or $6DAA without) for 3 frames when the box is shown or hidden:
  it is shown in play (mode <= 0) and in modes 9-11, hidden in modes 1-8 and 12.

## The bottom HUD panels

Positions are screen pixels; all of these draw straight to the screen planes at $70000 (except where noted),
in palette B.

| Panel | Where | Routine | What |
|---|---|---|---|
| Droid command slots 1-10 | slot 1 (8,136), 2 (8,160), 3 (24,176), 4 (40,160), 5 (56,176), 6 (72,160), 7 (88,176), 8 (104,160), 9 (120,176), 10 (136,160), 16 by 16 each | F_EFEE (main loop) | Image = droid model ($101A5 + slot, 1-8) from $10334 (slot-faces.png), or the slot's empty image (9 or 10, word at $101CC + 6*slot + 2) when empty. Screen offsets in $101CC (6 bytes a slot: last image, redraw counter, empty image, offset). Recoloured as a whole: the selected slot (in modes 1, 2, 4) in plane 1 only (colour 2, $CCC); a droid whose health, power or morale ($10124 + 8*slot, bytes 0-2) is below $60 blinks (drawn blank while bit 3 of the frame counter is set); the first $101A2 / 32 slots are drawn in colour 4 ($101A2 grows while the factory malfunctions, $1018F, F_F5A6, which also posts 54 "droid n is out of control" for each 32); a slot whose droid is not active (record +1 = $FF) or whose model has bit 7 set is drawn as a silhouette in colour 6. Redrawn only when the image changes. |
| Message line | (32,145)-(159,151) | F_1E484 | The ticker, above. |
| Long range scanner | (176,160), 32 by 31 | F_E050 (vertical blank) | Animation: every 4 frames the next of 8 frames (table $E124: images 1-7 then 1) is copied to the screen; 7 images at $E148 + $200 n (scanner.png): four arrows pulsing outwards. |
| Status indicators | three LED columns at x 224, 232, 240, bottom at y 185, 12 LEDs of 3 lines (36 lines) | F_F2B2 | Values: generator $1018C, atmosphere $1018D, gravity $1018E (in the spacesuit, $5C9F6 set: $10190-$10192, suit values). Lit LEDs = value >> 4, at most 12. The bottom 4 use pattern 0 (red), the next 4 pattern 1 (orange), the top 4 pattern 2 (green); unlit LEDs pattern 3 (dark red); patterns at $F4AC (status-leds.png), one byte per plane per line. A column is redrawn for 3 frames after its value changes ($F494: 4 bytes a column: last value, counter, screen offset $1D04/$1D05/$1D06). |
| Lifeforce (pulse) | (256,149), 32 by 19 | F_F80C (vertical blank), F_F8CC, F_F930 | Background $11C34 (lifeforce-bg.png) redrawn in the back buffer (+$5DA0) for 3 frames when the level changes. Level A = 0 if the officer's health ($1011C) is 0, else health/32 + 1 (1-8). F_F930 builds a path of points (buffer offset, bit) starting at line 158, x 269: 9-A flat steps right, A steps up-right, 2A steps straight down, A steps up-right, 9-A flat, then 6 blank points; each frame 16 consecutive points are plotted, colours by age from $F9DA: newest 5 colour 2 ($CCC), then 5 colour 5, 5 colour 6, the oldest colour 15 (the background, erasing the tail); the start advances one point a frame, wrapping. The 19 lines are then copied to the screen (F_F80C). Clicking it opens the game control menu. |
| Countdown (Samson) | x 288-319, from y 154 upwards, 44 lines | F_F2B2 (second half) | Level $10195 (0-44). For the bottom `level` lines, plane 0 is set where plane 3 is set (from the screen's own plane 3 at $775F4); above, cleared: the graphic changes colour upwards as the count rises. Driven by F_EF9E while $10194 (countdown on): $1019A counts frames (50), $1019B seconds (60), $1019C minutes left; one line every 80 seconds ($10198), so 44 lines take 58 min 40 s. When $1019C goes negative the game ends ("AUTO STERILISATION PROCEEDING"). F_F3F2 posts message 58 every ten minutes ("40 MINUTES TO SELF DESTRUCT", digits patched) and every minute below ten ("MINUTE" when 1). |
| Score | (16,20) | see Score | |

## Pointer and hotspots

- Sprites 0 and 1, attached (16 colours, colours 16-31, which hold palette A's values), 16 by 16, data at $1BD6
  and $1C1E (pointer.png). F_13E0 (vertical blank) positions them from ($1582, $1584): HSTART = (x + $80) / 2,
  VSTART = y + $45, VSTOP = y + $55, so the image's top left is at screen (x, y). Hidden (control words cleared)
  when the mode is negative (play without pointer), 10 or 11, or $17B70 is set.
- Pointer position: the mouse counters move $169C/$169E (x 0-312, y 0-188). The joystick moves it too (F_147C):
  a speed per axis ($1586, $1587) changes by 1 a frame in the pushed direction up to 6 (table $1588: up -y, down
  +y, left -x, right +x), stops at x 8-319, y 0-193 ($16A0-$16A6) and drops to 0 at an edge; with the joystick
  centred the pointer follows the mouse.
- Pointer on and off (F_0ADA, each frame): Space, or the left mouse button while the mode is negative, turns the
  pointer on (mode 0: play goes on, the joystick drives the pointer instead of the officer). Space in any
  screen mode 1-7 or 12 returns to play (mode $FF). A click in the view (x 32-291, y 7-133) in mode 0 also
  returns to play.
- A fallen officer (F_B5EE, before the clicks; only while `$1D68` and `$1D6A` are clear): in a mode 0-5 or 7,
  if record 0's state (`$25F31`) or entity 0's (`$8E17`) & $1F is $0E (collapsing) or $0F (lying dead),
  F_backToPlay ($B9AC) returns to play. A data terminal open when he is killed closes at the end of that tick.
- Clicks (F_B698/F_B6E4, from F_B5EE each frame): on a press of either mouse button (once per press, latch
  $B5E9), the first hotspot that contains the pointer and whose group mask AND $B5EA is non-zero runs its action
  (sound $29, then the routine from the table $B8B8 with a0 = the hotspot record, so +0 is its parameter).
  Hotspot records are 12 bytes: parameter byte, group mask byte, x0, x1, y0, y1, action (words). Two lists:
  $BD2C (count - 1 in the first word, set per screen: 12, 13, 14, $20, $2C or $4E) for modes 0-7 and 12, and
  $1F684 for modes 8-11. $B5EA is the active group: 1 normal, 2 room picking (orders), 4 factory, 8 bulb
  sliders, $10 game control menu, $20 its yes/no.

| # | Rectangle (x, y) | Group | Action | What |
|---|---|---|---|---|
| 0-9 | the 10 droid slots (16 by 15 each, as above) | all | F_BA28 | Select slot 1-10: map screen (mode 1); in the factory (mode 4), select that command port. Keys F1-F10 do the same. |
| 10 | 178-207, 160-190 | all | F_B966 | Long range scanner: battlepod view (mode 3); again cycles battlepods 0-3 ($E0BE). Key B. |
| 11 | 267-287, 149-168 | all | F_1F770 | Lifeforce: game control menu (mode 6). Key G. |
| 12 | 34-164, 143-151 | all | F_1E396 | Message line: message archive (mode 12); again returns to play. Key M. |
| 13 | 268-288, 8-24 | all | F_B9AC | Quit icon (top right of the view): back to play. Key Q. |
| 14-16 | 264-280: y 31-48, 55-71, 79-96 | 4 | F_B914, F_B93A, F_1CA2E | Factory: next / previous droid type (cycling 1-8, $1CE9F), OK (commission). |
| 17-18 | 144-160 and 160-176, y 12-108 | 8 | F_1D8FA, F_1D902 | Bulb room: the two frequency sliders. |
| 19-27 | 216-280, y 27-109 | $10 | F_1F8BA (parameter 0-8) | Game control menu buttons: NEW, RS, RL, S, L, F, ?, HS, HL. |
| 28-29 | 224-240 and 256-272, y 93-109 | $20 | F_1FA1C, F_1F9C2 | Confirm: N and Y (keys N, Y). |
| 30 | 224-240, 8-24 | 1, 2 | F_BB8C | '?' icon: droid information (mode 2); again back to the map. |
| 31 | 248-264, 8-24 | 1, 2 | F_BBBE | '>' icon: program orders (mode 1, group 2: pick a room). |
| 32 | 200-216, 8-24 | 1, 2 | F_BB12 | 'V' icon: view droid (TrackerCam: $B5ED toggled, the view follows the droid). Key V. |
| 33-44 | the slot rectangles again with parameters 0-10, and the scanner with 11 (group 0) | all but 2 | F_BA28 | Duplicates that are never reached, since 0-10 come first. |
| 45-78 | 34 rectangles over the map picture | 2 | F_BC3E | Rooms 0-33 (parameter = zone): set the selected droid's destination (droid record +$E) and order; F_B758 highlights the room under the pointer and F_13216 prints its name (word table) below the map. |

Modes 8-11 ($1F684, 6 records): for officers 0, 1, 2 (parameter), a '?' button at x 68-84, 172-188, 276-292
(F_1ED0E, dossier: mode 9; again back to 8) and a select button at x 36-52, 140-156, 244-260 (F_1EE46), all at
y 176-192. Entering mode 9 enables only the chosen officer's pair, moved to the right-hand position.

## Game modes (byte $B5E8, per-frame routine table $63E0)

Negative modes are play without the pointer: $FF normally; $FE right after returning from a full-screen mode
(F_1EF4C: fade in, then behaves as $FF). In play the main loop runs the whole game; in modes 6 and 8-11 the
game is frozen (the main loop's short path L_0A80), in modes 0-5, 7 and 12 the station keeps running while the
screen shows.

| Mode | Routine | Screen | Entered by | Left by | Shot |
|---|---|---|---|---|---|
| 0 | F_51D6 | Play with the pointer on (the view as usual) | Space / mouse button in play | Space, click in the view, Q | build/shots/ui-play.png (pointer sprites are not drawn by the emulator) |
| 1 | F_649C | Map screen: plan of both decks in the view area (a 256 by 128 picture copied from $4808A after F_25094 loads it), droids and officer marked (F_D5FE), the selected droid's face and its speech typed out below (F_12608). Sub-states: $B5EA = 2 program orders (pick a room); $B5ED set: View droid, the normal view centred on that droid (L_642E). | Droid slot (click, F1-F10) | Quit icon, Q, Space | ui-mode1-map-droid.png, ui-mode1-program-orders.png, ui-mode1-view-droid.png |
| 2 | F_6528 | Droid information: number, type, location, orders, bars for health, power, morale, and its speech | '?' icon | '?' again (back to map), quit | ui-mode2-droid-info.png |
| 3 | F_DFD8 | Battlepod long range scanner: grid with range 0-4000, "BATTLEPOD n" | Scanner panel, B | Q, quit icon | ui-mode3-battlepod-scanner.png |
| 4 | F_1CAAC | Droid factory control desk: command port n, droid type, specification, status (COMPLETED / bar / VACANT / ACCESS DENIED) | Walking into the factory desk (rectangle type 12, F_27EC -> F_1C9FA) | Quit icon | ui-mode4-factory.png, ui-mode4-factory-empty-port.png |
| 5 | F_1D940 | Bulb room desk: unstable and control oscilloscopes, two sliders, temperature gauge, "BEACON n" | Rectangle types 13-16 (F_27AE -> F_1D8C0), one per bulb 0-3. (03d-wreckers.md calls these lifts; they are the bulb consoles.) | Quit icon | ui-mode5-bulb.png |
| 6 | F_1F7AC | Game control menu: RESTART NEW, RAM RS RL, DISK S L F ?, HISCORE HS HL | Lifeforce panel, G | Quit icon, Q | ui-mode6-game-control.png |
| 7 | F_1E882 | Data terminal: officer name, rank, number; location, status lines of the room's equipment (text chosen per room by F_1E8DA's routines, e.g. texts 62-92) | Consoles (rectangle types 17, 18: eight pushes) -> F_1E822 | Quit icon | ui-mode7-terminal.png |
| 8 | F_1F438 | Select commander: three portraits, names, '?' and select buttons | Game start (F_1F2F2, from $88A), or the current officer dead | Select (F_1EE46 -> play, mode $FE) | ui-mode8-commander.png |
| 9 | F_1EDAE | Officer dossier: portrait, name, rank, number, age, clearance, status, service, bars, biography typed out | '?' under a portrait | '?' again (mode 8), select | ui-mode9-officer-info.png |
| 10 | F_1EC7E | Promotion letter ("MESSAGE FROM SYSTEM COMMAND ... PROMOTED TO THE RANK OF ...") with portrait and badge; adds 625 points per rank | A data terminal while a promotion is pending for this officer ($1F735, $1F736 = $1F738) | Click, Space, Q (F_1EF4C) | ui-mode10-promotion.png |
| 11 | F_23BE4 | High score table (with name entry when the score qualifies, 6 characters at $1632), over a view of the station | End of the game (L_23A34, called from the end sequence at $17774) and from the game control menu code at $1FAC2 (after clearing the score) | (waits for a key or name entry) | ui-mode11-hiscore.png |
| 12 | F_1E432 | Message archive: clock and the last 7 messages with their times | Message line, M | M or the message line again, quit icon | ui-mode12-archive.png |

## Keys (F_0D8E, the table at $F3E)

The level 2 interrupt (F_1196) turns the Amiga raw code into a PC-style scan code through the table $1220
(bit 7 kept: a release is the code + $80) and stores it at $1698. Once per pass of the main loop, in every mode
the loop runs (play, modes 0-10 and 12; not the high score table of mode 11, which has its own loop, nor the
front end), F_0ADA first handles Space and the mouse button (below), then calls F_0D8E: a non-zero $1698 is
cleared (so one key per pass; releases and keys not in the table are dropped) and looked up among the 22 codes at
$F3E; a match runs the routine from the long table $F58 with d1 = the code. The routine's flags are returned:
in play inside, a pass whose key routine returns Z set (F1-F10, a refused key) skips F_0ADA's joystick read
for the officer (L_0C16), so he keeps last pass's command for one pass.

| Code | Key | Routine | What it does | When it does nothing |
|---|---|---|---|---|
| $3B-$44 | F1-F10 | F_0E10 | $F55 = code - $3A (1-10), used as a one-byte hotspot record; the mouse position is set to the pointer's ($169C = $1582); F_BA28 (F_selectSlot): in mode 4 the factory's command port n; in mode 2 the same slot does nothing and another slot shows that droid's information; otherwise slot n is selected and the map (mode 1) replaces whatever mode shows (play, the menu, the scanner, a terminal, the archive ...). Returns Z set. | F_0DBE refuses |
| $10 | Q | F_0E58 | Allowed: F_B9AC (F_backToPlay), mode $FF from any mode (also in play, where it only restarts the hum $16 on channel 2, clears the joystick byte and recentres). Refused: in mode 10 F_1EF4C leaves the promotion letter (so Q always leaves the letter); otherwise nothing. | F_0DBE refuses, except in mode 10 |
| $22 | G | F_0E7C | F_1F770: the game control menu (mode 6), afresh if it shows already. | modes 8-11 only. G does not call F_0DBE: it works in a door sequence, in a pod, drifting, dead. |
| $15 | Y | F_0ECC | con_yes (F_1F9C2) | unless a confirmation waits (`$1FD65`, conmode) |
| $31 | N | F_0EDC | con_no (F_1FA1C) | as Y |
| $19 | P | F_0EEC | Pause: `$1D70` set (the vertical blank's clock and Samson countdown stop), F_1E63C (the ticker saved, GAME PAUSED), then a busy loop until `$1698` = $19 (P again; any other key in between is lost), F_1E664 (the ticker back), `$1D70` cleared. The main loop stands still, so the whole game and the screen modes stop; only the interrupts run (music, pointer). | never (in any mode the main loop runs, 8-10 included) |
| $1F | S | F_0EC0 | In mode 6: F_0EA2, the menu's S button (F_1F8BA with parameter 3 through $F55), also while a confirmation waits. | other modes |
| $62 | Help | F_0E9A | nothing (rts) | |
| $1F | S | F_0EA2 | never reached: the first S entry matches first | |
| $26 | L | F_0E9E | In mode 6: the menu's L button (parameter 4). | other modes |
| $30 | B | F_0E48 | F_B966: the long range scanner (mode 3) from any mode; in mode 3 the next battlepod (`$E0BE` + 1 and 3). | F_0DBE refuses |
| $2F | V | F_0F16 | Calls F_0DBE but ignores its answer (only its dead-officer branch matters); then in mode 1 or 2 with `$BEAF` set (vmode_fl: the selected slot holds an active droid, F_B7CA) F_BB12 toggles View Droid. | not mode 1 or 2, or no droid in the slot |
| $32 | M | F_0E38 | F_1E396: the message archive (mode 12) from any mode; in mode 12, F_B9AC back to play. | F_0DBE refuses |

Not in the table: Space ($39, F_0ADA), Escape, the digits, the cursor keys (in $1220 as $48, $50, $4D, $4B, but
nothing looks them up here).

F_0DBE (F_keysAllowed), in this order:

1. `$1D6A` (lock_fla) set: refused. He is in a door sequence: set by F_283C as he steps into an open hatch or
   bay door, by F_1AAFE as he docks the Battlepod (walking back out of the bay), and by F_0CD8 (L_0D6C) once he
   has been lowered into an airlock; cleared by F_31D8 (into the
   Battlepod or outside), F_318E (back inside), F_1F2F2 and F_1EE46.
2. `$26B3` (cryoflag) set: he stands in an open cryo pod's rectangle this tick (set by F_25FE in any state, cleared
   at the start of F_1D72 each tick). Then allowed if `$26B4` (selflag: woken there and not moved yet), and the
   tests below are skipped; refused otherwise (standing in the pod, counting down to sleep, or asleep, state $0D).
3. The word `$1D68` (spacein, spaceout) non-zero: refused. He is drifting out of an airlock (F_0CD8 raises him
   until Z & $7F = $38) or being lowered back into one.
4. Mode 8, 9 or 10 (the commander screen, the dossier, the promotion letter): refused.
5. Record 0's state (`$25F31`) & $1F = $0F: F_1F2F2 (the commander screen, or the high score table when all
   three are dead) and refused. That is the officer lying dead after the collapse (state $4F, also once the
   corpse has risen as a plasmozomb, since record 0 stays in state $4F) or dead outside (F_1FA8). Not during the
   collapse (state $4E: & $1F = $0E), when the keys work as in life; not after a death off screen (L_86EE sets
   the population entry `$8E17`, and record 0's +1 is $FF).
6. Otherwise allowed (Z clear).

So F_0DBE does not refuse during a lift ride (no lift flag is tested), while flying the Battlepod (`$1B27E`), or in any
screen mode other than 8-10: F1-F10, B and M work from the menu, the scanner, a terminal or a console, and Q
leaves each of them. The keys it guards are F1-F10, Q, B and M; V runs it only for the dead-officer branch; G, Y,
N, P, S and L never run it.

Space is not in the table: F_0ADA (see "Pointer and hotspots") takes Space ($39), in play also the left mouse
button, and in mode 10 either mouse button. It is refused by the pod rule alone (`$26B3` without `$26B4`), not by
`$1D6A` or the airlock flags. In play it turns the pointer on (mode 0) and, if the current officer's alive word
is 0, runs F_1F2F2; in modes 0-7 and 12 it returns to play (mode $FF, with the camera F_0C46 and the hum $16);
in mode 10 F_1EF4C leaves the letter; in modes 8 and 9 it does nothing. The remake keeps Space as fire and has no
pointer mode.

## Message posts (who calls F_1E2F6)

| Site | Message (parameter) |
|---|---|
| F_1FA8 ($2022) | 43 officer dead |
| F_27EC ($27FE), F_2818 ($2830) | 7 at the factory desk, 6 at a battlepod door, when power is too low |
| F_80F2 ($821E) | 28 droid destroyed (droid number) |
| F_851A ($86E6, $8702) | (id from $74EA, droid), 43 |
| F_D3B0 ($D3DC, $D460, $D47A, $D4B2), F_D4CC ($D4F0) | 31 scanners detecting, 27 self destruct aborted, 56 plasmozombs vulnerable, 32 wave on sector n, 33 wave ended |
| F_F3F2 | 58 minutes to self destruct |
| F_F46C (from F_F258 and others) | for a system level crossing $A0, $60, $18: base id + 0, 1, 2 (falling; generator 8-10, atmosphere 14-16, gravity 20-22, droid factory 48-50) or base + 3, 4, 5 when rising (11-13, 17-19, 23-25, 51-53). F_F258, every 8 frames, moves each level ($1018C-$1018F) down 1 while the system's room (zones 26, 4, 9, 21, table $101B6) holds more than 12 infestation ($5D05A + zone), up 1 (to $D0) while it holds 8 or less. $A0 is skipped in the spacesuit |
| F_F4DC | 43, 44 suffocation |
| F_F5A6 | 54 / 55 droid out of / back under control (droid) |
| F_FAF2 | 4 bulb unstable (bulb), 59 stabilised; 5 approaching meltdown |
| F_FE84 | 26 sterilisation sequence initiated |
| F_1826A | 28, 43, 29, 30 (droids) |
| F_1C940 | 3 droid completed (droid) |
| F_1EE46 | 46 activating cryo chamber (number patched into the string at $2B860) |
| F_1F594, F_1F62C | 45 loss of human lifeform, 0 message from system command (promotion) |

## Exports (build/ui/)

- font-large.png/.json, font-small.png/.json, score-digits.png/.json: the fonts (see Fonts).
- messages.json: words, status messages, screen texts and droid speech (with groups), game over reasons.
- slot-faces.png, scanner.png, lifeforce-bg.png, scorebox.png, status-leds.png, hud-graphics.json: the
  HUD's dynamic graphics with positions, timings and palettes.
- pointer.png: the mouse pointer.
- Scripts that made them: fonts.py, messages.py (strings.py), hudgfx.py, pointer.py; drive.py drives the
  game's interface in the emulator (keys into $1698, clicks, calling a routine from the main loop, posting a
  message), used for the screenshots build/shots/ui-*.png.

## Oddities

- The crack changed texts: Cleaner speech 450 reads "YO HO HO ... CRACKED BY CLASSIC....", and the high score
  table's first lines read "CRACKED BY CLASSIC / IF YOU LIKE THIS / GAME, PLEASE BUY / THE ORIGINAL".
- Text 334 lacks its terminator and runs on into 335; texts 279 and 329 point at $FF bytes with text after them
  (unused).
- Status messages 52 and 53 share one string; texts 86/87 and 91/92 too.
