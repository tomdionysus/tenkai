# Data terminals and the promotion letter

Addresses are in the main program (build/game.bin, $7DC-$398F2). Screen coordinates are the game's 320 x 200
screen (emulator screenshots: y + 25). The back buffer is word-interleaved, 160 bytes a line: a buffer offset o
is line o / 160, and byte b = o mod 160 is x = (b / 8) * 16 + (b odd ? 8 : 0). Logic tick = one pass of the main
loop (one F_1D72). Frames are 50 Hz vertical blanks.

Scripts (all local, run with `../../tools/amiga/.venv/bin/python -I`):

- tools/terminals_data.py: static data (consoles, per-zone status routines, layouts, lines, texts) ->
  build/terminals/data.json.
- tools/terminals_walk.py: walk from control.state to the cryogenics terminal, log per tick
  (build/terminals/walk.log), save build/terminals/cryo-open.state (terminal open).
- tools/terminals_counter.py: the push counter survives walking away (build/terminals/counter.log).
- tools/terminals_screens.py: every status text, by holding the officer's zone and station values before each
  draw (build/terminals/screens.log, build/shots/terminals-z*.png).
- tools/terminals_leave.py: leaving by Space, Q and the quit icon, and reopening (build/terminals/leave.log).
- tools/terminals_promotion.py [rank]: promotion, the letter and the way back (build/terminals/promotion*.log,
  build/shots/terminals-letter*.png).
- tools/terminals_export.py: portraits, badges, seal, desk, monitor strip as PNG, the letter texts
  (build/terminals/*.png, letter.txt, graphics.json).

Names: notes/terminals-names.txt.

## 1. Where the terminals are and how they open

### The rectangles

Collision rectangles (10 bytes: X0, X1, Y0, Y1, type; one list per zone, pointers at `$44EA`) of type 17 (13
of them) and 18 (2). The handler wants the officer's animation byte (record +8) to be exactly 1 (type 17) or
0 (type 18). Animation 0 = facing +X (joystick up), 1 = facing +Y (joystick right). Any other animation
(the other facings, 4 and up) does not count.

| Zone | Room | Deck | X | Y | Type | Push with |
|---|---|---|---|---|---|---|
| 2 | BATTLEPOD 0 | upper | 1340-1350 | 716-728 | 17 | +Y (right) |
| 4 | ATMO. CONTROL | upper | 988-996 | 796-824 | 17 | +Y |
| 6 | CRYOGENICS | upper | 1036-1056 | 396-408 | 17 | +Y |
| 9 | GRAV. CONTROL | upper | 588-620 | 860-876 | 17 | +Y |
| 11 | BATTLEPOD 1 | upper | 580-608 | 1204-1212 | 18 | +X (up) |
| 13 | BULB ROOM 1 | upper | 252-262 | 1196-1216 | 17 | +Y |
| 15 | RECHARGE UNIT | upper | 276-300 | 884-895 | 18 | +X |
| 17 | BULB ROOM 2 | lower | 1308-1318 | 428-464 | 17 | +Y |
| 19 | STORES ROOM | lower | 1340-1350 | 716-736 | 17 | +Y |
| 21 | DROID FACTORY | lower | 1004-1014 | 812-824 | 17 | +Y |
| 23 | BATTLEPOD 2 | lower | 1020-1030 | 396-412 | 17 | +Y |
| 26 | GENERATOR | lower | 604-644 | 876-908 | 17 | +Y |
| 28 | STORES ROOM | lower | 572-582 | 1228-1244 | 17 | +Y |
| 30 | BULB ROOM 3 | lower | 284-294 | 1196-1212 | 17 | +Y |
| 30 | BULB ROOM 3 | lower | 252-262 | 1196-1212 | 17 | +Y |

No terminal in bulb room 0, battlepod 3, the corridors or the elevator. (These are separate from the bulb
desks, types 13-16, and the factory desk, type 12.)

### The push counter `$27AC` (F_276C type 17, F_2770 type 18, shared tail L_2772)

The collision test runs the type's handler for the character whose step is tested (a0 = character record,
a1 = rectangle):

    d2 = $27AC; $27AC = 0
    if record +0 (identity) != 0 (not the officer) or record +8 (animation) != required (1 / 0):
        F_28BE (wall: refuses the step; other characters turn)
    d2 += 1
    if d2 >= 8: F_1E822 (open), F_27D0 (clear input), refuse the step     ($27AC stays 0)
    else: $27AC = d2, refuse the step

- One push = one logic tick in which the officer's step into the console rectangle is tested. The step is
  refused, so with the joystick held he stays against it and pushes again every tick.
- The terminal opens on the tick of the 8th counted push; the counter is left at 0.
- The counter is touched only by these two handlers. It is reset to 0 by any call that does not count: any
  other character (droid, alien) bumping any console rectangle anywhere, or the officer pushing one with the
  wrong facing. Walking away does not reset it, nor does time: a count of 3 left on one console carries on at
  the next console push (any console).
- F_27D0 clears the key code `$1698`, `$169A`, the left mouse button byte `$1696` and the joystick fire byte
  `$1697`, so the push does not also act on the new screen.

Confirmed (walk.log): from control.state, joystick up to X 1044, then right; ticks 19-26 call F_276C with
`$27AC` = 0..7 (officer at X 1044, Y 396, Z 896, animation 1, frame 132); on tick 26 F_1E822 runs and tune 0
starts; from tick 27 mode 7, command $80 (stand), button bytes 0, `$27AC` = 0. counter.log: 3 pushes (ticks
19-21), 6 ticks walking -Y, 10 standing, back: the count goes on 3, 4, ..., 7 and opens on the 5th push
(tick 48).

### Opening: F_1E822

    if $1F735 (letter pending) and $1F738 (current officer) == $1F736 (promoted officer): L_1EBB8 (section 4)
    if curtune $1C62 != 0: curtune = 0, start tune 0 (driver entry 0, $4C12A)
    mode $B5E8 = 7
    hotspot count $BD2C = $0D (hotspots 0-13: droid slots, scanner, lifeforce, message line, quit icon)
    hotspot group $B5EA = 1; selected droid slot $B5EB = 0
    $8E18 = the officer's zone $25F54 (the zone word of record 0 of the droid table $8E16, which is what the
    '*' placeholder prints with slot 0 selected)

No fade and no wait: the station keeps running (mode 7 is one of the modes that run the whole game) and the
next tick draws the terminal screen in the view.

## 2. The terminal screen (mode 7)

### What is drawn, every tick

The view area is redrawn from scratch each tick, in two parts of the main loop:

1. F_4EE0 -> mode table `$63E0`[7] = F_1E882:
   - F_6528: clear the view (256 x 128 at (32, 7), buffer +$470).
   - F_BCB6: the mode's icons (list `$C13C`: icon 0 at buffer $4E8): the quit icon at (272, 7), 16 x 16.
   - F_1EA4A -> F_1DB9C with the line list `$1EB5C` (count - 1, then 8 bytes: length, x, y in view
     coordinates, colour byte, direction byte; bit 7 = vertical, F_DEF4 one pixel a line, else horizontal,
     F_DF78 16-pixel words). In screen coordinates:

     | Line | From | Length | Colour |
     |---|---|---|---|
     | horizontal | (80, 9) | 192 px (12 words) | 8 |
     | vertical | (270, 9) | 121 lines | 8 |
     | vertical | (80, 9) | 39 lines | 8 |
     | horizontal | (32, 129) | 240 px | 8 |
     | horizontal | (32, 47) | 240 px | 8 |
     | vertical | (32, 47) | 83 lines | 8 |
     | vertical | (271, 9) | 121 lines | 0 (clears x 271, trimming the word-wide horizontals) |

     So: a header box x 80-270, y 9-47 (open at the bottom where it meets the main box) and a main box x
     32-270, y 47-129.
   - F_1CD12 (shared with modes 4, 5 and 6): the operator at his desk, four 32 x 32 masked pieces from `$1D062`
     (+$200 each) at x 96, 128, 160, 192, y 103 (F_B22A), then the monitor: 9 rows of the 32-row strip at
     `$1CEA2` (16 x 32, 8 bytes a row) at (128, 116), starting at row (`$1CD98` & 31); `$1CD98` goes up 1 per
     call, so the picture on the monitor scrolls up one row per tick (a 32-tick loop). Masked (colour 0 shows
     through). Exports: build/terminals/desk.png, monitor.png.
2. F_A4B0 -> table `$AE8E`[7] = F_1E89C:
   - F_12AC0: the text layout list `$26E3E` through F_12D72 (count - 1 word; then per entry text number,
     colour, buffer offset; large font, F_130EE decode + F_13032). The count is set to 6 (7 entries), or 8 (9
     entries) while the self-destruct countdown runs (`$10194` set); then the time is patched into text 74
     (`$27BBF`: minutes `$1019C` and seconds `$1019B` as two digits each, "MM.SS").

     | Text | Shows | Colour | At |
     |---|---|---|---|
     | 58 | NAME / RANK / NUMBER (three lines, 10 apart) | 12 | (88, 14) |
     | 59 | officer's name (word 48 + officer) | 13 | (152, 14) |
     | 61 | officer's rank (word 51 + rank) | 13 | (152, 24) |
     | 60 | officer's number (word 65 + officer: 30389, 20493, 29876) | 13 | (152, 34) |
     | 10 | LOCATION | 10 | (40, 52) |
     | 17 | '*': the zone name of `$8E18` (zone at opening) | 15 | (136, 52) |
     | 29 | STATUS | 10 | (40, 62) |
     | 76 | DESTRUCT (countdown only) | 10 | (40, 111) |
     | 74 | the time left, " MM.SS" (countdown only) | 14 | (40, 121) |

     (Texts 59-61 are tokens patched by F_1ED5A whenever the officer changes or is promoted.) DESTRUCT and the
     time are drawn over the desk picture, which was drawn first.
   - F_1E8AA: the status text for the officer's current zone `$25F54` (worked out again every tick from his
     position), drawn by F_12B18 at (40, 72) in colour 12, large font, up to 4 lines 10 apart, all at once (no
     typing effect: `$13465` is clear).

All text is the large font (8 x 8 cells, ui.md). Colours (palette A, unchanged from play, confirmed by
sampling the screenshot): 8 = $00E (lines), 10 = $0A0 (LOCATION, STATUS, DESTRUCT), 12 = $C42 (labels,
status), 13 = $C80 (values), 14 = $EE0 (time), 15 = $EEE (location name). The bottom HUD (palette B) goes on as
in play: droid slots, ticker, scanner, LEDs, lifeforce, score, countdown graphic.

Screens: build/shots/terminals-cryo-later.png (the real walk), build/shots/terminals-z*.png (every text).

### The status texts (F_1E8AA, table `$1EA58`)

`$1EA58` has 2 bytes for each zone 0-33: a parameter and a routine number for the table `$1E8DA`; the routine
returns the text number in d0. (Zone 34, the elevator, would run off the table; no console there.)

| Routine | Zones | Rule | Texts |
|---|---|---|---|
| 0 F_1E8FE | all corridors, 19 and 28 (stores rooms) | infestation of zone `$8E18` (`$5D05A` + zone) zero? | 84 IMMEDIATE VICINITY FREE / OF INFILTRATORS; else 85 PLASMODIANS IDENTIFIED / IN <zone name> |
| 1 F_1E916 | 0, 13, 17, 30 (bulb rooms 0-3, parameter = bulb) | bulb record `$1D868` + 2 * bulb: +0 unstable flag, +1 heat (8 = cold) | flag set: 64 THE BEACON IS UNSTABLE. / TRANSMITTER TEMPERATURES / ARE INCREASING TOWARDS / CRITICAL THRESHOLD; else heat 8: 62 BEACON IS STABLE AND / RUNNING AT OPTIMUM / TEMPERATURES; else 63 BEACON IS STABLE. OPERATING / TEMPERATURES ARE DECREASING / TOWARDS OPTIMUM |
| 2 F_1E932 | 2, 11, 23, 32 (battlepods 0-3) | generator `$1018C` > $18 (unsigned) | 65 <zone name> IS FULLY / POWERED AND READY FOR USE; else 66 THE STATION GENERATOR IS / OVERSTRETCHED AND CANNOT / POWER <zone name> |
| 3 F_1E942 | 4 | atmosphere `$1018D` > $60 | 67 ATMOSTPHERE WITHIN VIABLE / PARAMETERS (sic); else 68 RECYCLING UNIT UNDER STRESS / DIOXIDE LEVELS INCREASING |
| 4 F_1E952 | 6 | cryo pods `$1F730` | all three $FF: 69 CRYOGENIC MODULES ARE VACANT; else 70 CRYOGENIC MODULES / HOLDING <n> LIFEFORMS (+ 71) |
| 5 F_1E9A4 | 9 | gravity `$1018E` > $60 | 72 GRAVITY UNIT MAINTAINING / TERRAN COMPATABILITY (sic); else 73 GRAVITY UNIT IS FAILING / ACCELERATION AT 0.<d>0 G |
| 6 F_1E9D8 | 21 | factory | infestation of zone 21 (`$5D06F`) >= $10 (signed): 78 WARNING. CONSTRUCTION UNIT / MALFUNCTIONING CANNOT / GUARANTEE THE INTEGRITY OF / ANY DROIDS PRODUCED; else generator <= $30: 77 CONSTRUCTION MODULE / TEMPORARILY CLOSED DOWN / TILL POWER LEVELS INCREASE; else 75 CONSTRUCTION MODULE OPERABLE / <n> DROIDS UNDER CONSTRUCTION |
| 7 F_1EA2A | 26 | generator > $60 **signed** | 79 RUNNING AT OPTIMUM PARAMETERS / CURRENT CAPACITY 16 MW / CURRENT DEMAND   08 MW; else 80 POWER UNIT IS UNDER STRESS / SUGGEST LIMIT USE OF FACTORY / AND BATTLEPODS |
| 8 F_1EA3A | 15 | generator > $60 (unsigned) | 82 DROID RECHARGE UNIT AT / FULL POWER; else 83 DROID RECHARGE UNIT AT / LOW POWER LEVELS |

"/" is a line break ('#'). The rooms' own terminals: battlepods 0-2 -> 2, atmosphere -> 3, cryogenics -> 4,
gravity -> 5, battlepod 1 -> 2, bulb rooms 1-3 -> 1, recharge unit -> 8, stores rooms -> 0, factory -> 6,
generator -> 7. The officer's zone decides, but he is always in the console's room when it opens.

Run-time patches (persist in the text table):

- Cryogenics: n = pods not $FF (dead sleepers included); word $A5 + n ("ONE".."THREE") at `$27B3C`; the 'S'
  of LIFEFORMS at `$27B46` is 'S', or '$' (drawn as a space) when n = 1; `$27B48` = $FF (end) while the
  chamber is clean (`$5D060` <= $10, sls), else 0, which is drawn as a space and lets the text run on into
  text 71: a third line " CONDITION DETERIORATING".
- Gravity: `$27BB7` = '0', `$27BB9` = '0' + (max(0, gravity - $18) >> 3): "0.<d>0 G", d 0-9 (gravity $40 ->
  "0.50 G", confirmed).
- Factory: n = droid slots `$101A5`..`$101AE` whose model byte is $80-$FE (bit 7 set: ordered, not built yet);
  digit '0' + n at `$27BE2` (one digit; n = 10 would be ':', which the font table draws as a space), and the S of DROIDS at `$27BE9` is a space when
  n = 1 ("1 DROID  UNDER CONSTRUCTION"). n = 0 shows "0 DROIDS UNDER CONSTRUCTION".
- Text 81 is the tail of 79 (shared bytes, never chosen on its own). Texts 86-92 are droid orders, not terminal
  texts.

A quirk to keep: the generator terminal compares signed (bgt), so the station levels, which run up to $D0,
read as negative from $80: text 79 shows only for generator $61-$7F, and a full generator ($80-$D0) reads
"POWER UNIT IS UNDER STRESS". Confirmed: $D0 (start of game), $80, $60 -> 80; $70, $7F -> 79.

All confirmed in the emulator (screens.log; zone and value held before each draw): z02 65 / 66 (gen $18),
z04 67 / 68 ($60), z06 70 (two), 69 (vacant), 70 (one), 70 + 71 (infested $11), z09 72 / 73 ($40, $10),
z11 65, z13 62 / 64 (flag) / 63 (heat 7), z15 82 / 83 (gen $60), z17 62, z19 84 / 85, z21 75 (0, 1, 2 building)
/ 77 (gen $30) / 78 (infestation $10), z23 65, z26 80 / 79, z28 84, z30 62, countdown shown (DESTRUCT 49.42).
The status is live: it is chosen again every tick, so it changes while the terminal is open.

### What the player can do in the terminal

Nothing specific to the terminal: no pages, no keys, no clues beyond the status text. The screen is read only.
The pointer is on (mode >= 0: the joystick drives the pointer, not the officer). The officer stands: each tick
F_0ADA sets his command to $80 (stand) while the mode is not negative. The station keeps running (aliens can
attack him; droids work; the countdown counts).

- Hotspots 0-13 (group 1): droid slots (-> map, mode 1), long range scanner (mode 3), lifeforce (game control
  menu, mode 6), message line (archive, mode 12), quit icon (268-288, 8-24). Keys: F1-F10, B, G, M likewise;
  P pauses.
- Leaving to play: the quit icon or Q (F_B9AC: curtune $FF, cursound $2F2F2F2F, driver stop (entry 2), view
  recentred F_2503C, F_27D0, sound $16 (the hum) on channel 2, mode $FF, group 1), or Space (F_0ADA L_0B9A:
  F_0C46 recentre, driver stop, cursound reset, F_2503C, mode $FF, sound $16 on channel 2, `$1A48` = 0, group
  1). No fade: the next tick is play. Confirmed (leave.log): Space, Q and a click on (276, 14) all give
  mode $FF on the next tick, the hum ($16 ch2), curtune $FF (the icon click also plays the click sound $29
  ch1 first); pushing the console again opens it with tune 0 restarted.
- Fire and the left mouse button do nothing in mode 7 except clicks on hotspots (the "pointer on" path is for
  negative modes only).

### Sound

Tune 0 (sound.md: the terminal / menu tune, loops every 2,560 driver ticks, 51.2 s) starts when the terminal
opens, unless it is already the current tune. It stops (driver stop) when the terminal is left to play.

### Timing

- Opening: tick n (8th push); the terminal is drawn by tick n + 1's loop and shown at its end (F_16B0).
- In the terminal the game runs at its normal tick rate (about 4.4 frames a tick in these runs).
- Leaving: immediate; the tick after the key is play.

## 3. The texts

All in the screen text table `$26368` (build/ui/messages.json "text"), decoded by F_130EE / F_13106 (tokens
$80+ = words of `$26C48`; '*' the zone name of the selected droid's record, here record 0 = the officer's zone
at opening; '#' line break). The full list of status texts and the rules are above; build/terminals/data.json
has them all ("statusTexts", "zoneStatus", "terminalLayout").

## 4. The promotion letter (mode 10)

### Promotion (recap of officers.md 4, F_1F62C)

Once per lull (latch `$1F734`), when the station is clear: the current officer's rank `$1F72C`[k] + 1 (not
past 7: at rank 7 nothing happens), word 51 + rank patched into text 61 (`$27971` = $B3 + rank), F_1ED5A,
message 0 "MESSAGE FROM SYSTEM COMMAND RECIEVED. PLEASE CONSULT MONITOR" (the monitor is a data terminal),
`$1F735` = $FF (letter pending), `$1F736` = the officer. Confirmed: after F_1F62C, rank 1, `$1F734-$1F737` =
FF FF 00 00, text 61 token $B4 (FLYING OFFICER); message 0 starts on the ticker one tick later (sound 8).

### L_1EBB8: the letter

Reached from F_1E822 when a letter is pending for the current officer (an eighth push on any terminal); runs
inside that tick, so the game is suspended through the fades:

    $1696 = 0 (left mouse button and fire bytes)
    if curtune != 1: curtune = 1, tune 1 (driver entry 0)          (the fanfare, 4.1 s, ends itself)
    F_23952: fade palettes A ($1A46) and B ($1A86) to $1F706 (all black): wait a frame, then 16 steps, each
             moving every R, G, B nibble of each colour 1 towards the target and waiting 4 frames
    $38086 = $FF (vertical blank HUD work off), mode = 10
    F_1EC7E (draw), $1D6E = $FF (copy the whole screen), F_16B0 (copy to the screen), F_1EC7E again
    F_2392C: fade palette A to $1F6E6 (the letter palette): wait a frame, then 16 steps of one nibble per
             component, each followed by F_239EC (A into the colour registers and copied into B, so the whole
             screen uses it) and a wait of 3 frames
    F_1E68E: reset the status line ticker (the message 0 still scrolling is cut off, the window cleared)
    $1F735 = 0
    score: F_D6D0 with 0625 (BCD) called rank + 1 times     (only while an officer is alive, as always)
    $B5EA = 0 (no hotspots), $1696 = 0

Measured (promotion.log, rank 0 -> 1): L_1EBB8 at frame 2299, fade out to 2363 (64 frames), draws, fade in
2376-2423 (47 frames), then the score 0100 -> 0725 -> 1350 (2 x 625). From the 8th push to the full letter: 124
frames (2.5 s), all in one tick. promotion-r6.log (rank 6 -> 7, AIR MARSHAL): 8 x 625 = 5000 (0100 -> 5100),
same timings. Palettes A and B in mode 10 both = `$1F6E6`: 000 444 026 248 46A 68C 8AE ACE 00E 080 0A0 820
C42 C80 EE0 EEE (0-7 the portrait's blue greys, 8-15 as play).

Score per promotion: 625 x (new rank + 1): FLYING OFFICER 1250, FLIGHT L'TENANT 1875, SQUADRON LEADER 2500,
WING COMMANDER 3125, GROUP CAPTAIN 3750, AIR COMMODORE 4375, AIR MARSHAL 5000.

### The screen (F_1EC7E, the mode 10 routine; redrawn on every pass of the frozen main loop, about 7 frames)

- F_6414: clear the whole back buffer (all 200 lines, so no HUD: the letter is a full screen).
- Portrait: F_1F520 with `$20268 + $1200 * officer` to buffer +$A00 (x 0, y 16): six strips (table
  `$1F6CE`: buffer offset, rows - 1) of 32 x 64 pixels, 3 bitplanes (12 bytes a row: plane 0-2 words for
  pixels 0-15, then 16-31; plane 3 written as 0), at x 0, 32, 64, y 16, then x 0, 32, 64, y 73. The second row
  starts 57 lines down, so it overwrites the first row's last 7 lines: 96 x 121 pixels in all (y 16-136).
  The frame around the face is part of the picture. Export: build/terminals/portrait-0/1/2.png (Tweddell,
  Hambleton, Knight; letter palette).
- Text (F_12A7A): the name token (`$2796D`, word 48 + officer) is copied into text 102's first byte (`$27E86`),
  the rank token (`$27971`) into text 103 (`$27EF2`); then the layout `$26DBE` (large font):

  | Text | Colour | At | Reads |
  |---|---|---|---|
  | 101 | 13 ($C80) | (96, 16) | MESSAGE FROM SYSTEM COMMAND. / TO COMMANDER OF BEACON 4523N |
  | 102 | 12 ($C42) | (96, 46) | <NAME> IN VIEW OF / YOUR OUTSTANDING PERFORMANCE / IN PROTECTING TRANSMISSION. |
  | 103 | 14 ($EE0) | (96, 86) | YOU HAVE BEEN PROMOTED TO / THE RANK OF <RANK>. / (blank) /         CONGRATULATIONS. |

  and text 104 in the small font (F_12F68, colour 15, lines 7 apart) at buffer $5699 (x 184, y 138): ISSUED ON
  BEHALF OF / "   THE CHIEF OF STAFF" / "      SIGNALS DIVISION". All drawn at once (no typing). All letters
  for each officer and rank: build/terminals/letter.txt.
- Seal: F_B22A (32 x 32 masked, 4 planes) from `$1FB02` at buffer $4CC8 (x 272, y 122). Export: seal.png.
- Badge (F_1ECF8, 16 x 16 blocks, 4 planes, 8 bytes a row, copied unmasked) at y 136: the left wing `$1FD68`
  at x 64, the right wing `$1FDE8` at x 96, and the rank emblem `$1FE68 + $80 * rank` at x 80. The emblem shows
  the digit rank + 1 (1 for PILOT OFFICER .. 8 for AIR MARSHAL). (officers.md's "2 blocks of 8 x 16 from
  $1FD68 + $80 * rank" should read: three 16 x 16 blocks, wings fixed, emblem from $1FE68 + $80 * rank.)
  Export: badge-0..7.png (48 x 16 composed), badge-parts.png (wings and the 8 emblems as stored).
- The score box and pointer are not shown (sprites hidden in mode 10; the HUD per-frame work is off).

Screens: build/shots/terminals-letter.png (Tweddell, FLYING OFFICER), terminals-letter-r6.png (AIR MARSHAL),
terminals-letter-fadeout.png (half way down), terminals-letter-fadein.png, terminals-letter-leaving.png.

### Leaving the letter

F_0ADA: in mode 10 a press of the left mouse button or joystick fire (word `$1696`: `$1696` left button,
`$1697` fire, both set on a press edge by F_12A0's CIA read), or Space -> F_1EF4C, then F_0C46 (recentre the
view). Q too (F_0E58: in mode 10 -> F_1EF4C). Other keys are refused in modes 8-10 (F_0DBE); G does nothing.
There is no time-out: the letter stays until dismissed (confirmed: 300 frames, still mode 10).

F_1EF4C (shared with commander selection):

    driver entry 6 (fade the tune out: master volume - 1 every 3 driver ticks)
    $38086 = $FF, mode = $FE, group 1
    F_2392C: fade palette A (and B, via F_239EC) to black, 1 + 16 x 3 frames
    F_6414 clear, F_25014 (redraw the play screen), $38086 = 0, $1D6E = $FF, F_16B0
    two silent ticks of the game (F_1F038: input-less movement, drawing)
    fade both palettes up to play's A ($1CDC) and B ($1D1C): 16 steps, 3 frames each
    curtune = $FF, cursound reset, driver stop (cuts the fading fanfare), $10197 = 3, hum ($16) on channel 2,
    and sound 0 on channel 0 if $26B4 is set

Measured: Space at frame 2754 (read at the next loop pass, 2758); fade to black 2758-2806 (48 frames); redraw
to 2835; silent ticks 2835 and 2838; fade in to 2890 (52 frames); hum at 2890; play from tick 31. About 136
frames (2.7 s) from the key to play. The letter is shown once: `$1F735` is clear, so the next terminal opens
normally.

### When the letter does not show

- `$1F735` set but another officer under control: F_1E822 opens the normal terminal; the letter waits until
  the promoted officer is back in control and uses a terminal.
- Promotion from rank 7: nothing (no message, no letter, no score).

## 5. Anything else

- No gadgets, no saving, no map or hints in the terminals: they only report. "PLEASE CONSULT MONITOR"
  (message 0) means a data terminal: the letter appears only there.
- The terminal is the only way to get the promotion score; a promotion whose letter is never read pays
  nothing (the score is added in L_1EBB8).
- `$8E18` (record 0's zone) is left at the last terminal's zone after leaving.

## 6. For the remake

- Console: shared push counter as described (resets only on non-counting handler calls; not on walking away);
  open on the 8th counted push, clear input, officer stands, station runs.
- Terminal screen: fixed frame, quit icon, desk picture with the scrolling monitor (1 row per tick), header
  (name, rank, number), LOCATION (zone at opening), STATUS (officer's zone, rechosen every tick), DESTRUCT and
  MM.SS during the countdown. Tune 0. Leave with Q, Space, the quit icon (to play at once) or the HUD hotspots.
- Letter: if pending for this officer, instead of the terminal: tune 1, fade out 64 frames, full-screen letter,
  fade in 47 frames, score 625 x (rank + 1), wait for fire / left button / Space / Q, fade out 48, two
  silent ticks, fade in 52, back to play with the hum.

## Summary

Confirmed in the emulator: console positions (cryogenics walked; the rest from the rectangle data), one push
per tick, 8 pushes, counter survives walking away, input cleared, officer stands, mode 7, tune 0; every status
text and its rule (including the signed generator compare and the cryo run-on), the countdown lines, text
colours; leaving by Space, Q and the quit icon (instant, hum, curtune $FF); promotion via F_1F62C, message 0,
the letter on the next terminal, fade timings (64 / 47 frames in, 48 + 52 out), 625 x (rank + 1) for ranks 1
and 7, palettes, the letter screen for Tweddell; leaving with Space; the letter waits until dismissed.

Read from the code only: the counter reset by droids/aliens and by a wrong facing; the letter waiting while
another officer is in control; leaving the letter by mouse button, fire or Q; zone 34 off the table; the
F_1EF4C details beyond the measured frames (tune fade cut by the stop); the hotspots in mode 7 leading to
other screens.

Unknown: what F_25014 redraws exactly (the play screen after a full-screen mode; not needed here); the
emblem digits are read off the exported picture, not from code.
