# The screens, windows and controls

What the player sees and does in the original, for a client rebuilt pixel for pixel. Read from the listing and played
in the emulator (2026-10-19). The layouts themselves are exported by `tools/export/screens.py` into
`remake/data/screens.json` (the window descriptors, frames, text blocks, button lists and hit boxes read from the
program image; the code's fixed text positions listed by hand there, each checked against its instruction). Text
numbers are english.mgl's, as `remake/data/texts.json` keys them (557 is GAME PAUSED.; the brief's 150-152 and 160 are
151-153 and 161 here). Addresses are the emulator's (`notes/program.md`); names in `notes/program-names-screens.txt`.

Shots: `sh tools/checks/original-ui.sh` (about 20 s) boots the original and opens every window the first game screen
allows, saving `build/screens/ui-NN-<name>.png` (list at the end). The other shots named here (`w_*.png`,
`info*.png`, `map4*.png`, `scitek*.png`) came from a longer hand-played session (the session's commands are in this
file where they matter); `build/` is not committed, so what matters is written here.

## The machinery (all screens share it)

- **The screen**: 320 x 200, five bitplanes (32 colours), in the 320 x 256 shot from the top line. Coordinates below
  are screen pixels. Two screen buffers: windows are drawn into the back one and copied.
- **Text**: a proportional font, glyphs 9 rows high, rows 10 pixels apart (`$FF` in a text is a line break, 10 down,
  back to the start x). Text colour n (the font colour variable, 0-15) is palette entry 16 + n: 7 yellow (titles,
  names), 11 green (numbers, titles of windows), 12 white (labels), 6, 9, 13, 20 seen too. The setup screen and
  Sci-Tek use a second, bold font (colours 30 and 28), as do the alien choice, the intelligence reports and the
  outros; every window uses the first (graphics.md, Fonts). A "typewriter" mode draws a character a frame with a click
  (sound 3) on consonants, skipping A E I O U (the setup screen, Sci-Tek, the authorisation code).
- **Frames**: every window, title bar, button bar and pop-up is a map of 16 x 8 tiles (tile string: 1 top left,
  2 top right, 3 top, 4 bottom, 5 bottom left, 6 bottom right, 7 left, 8 right, 25 inside (black), 0 nothing, `$FD n`
  a run of inside tiles, `$FE` next row, `$FF` end). The tiles' pictures (4 planes and a mask, `$60` bytes each, at
  chip `$15AA6`) are the graphics helper's. A frame's size is its tile string's, not the descriptor's width (which
  bounds the area saved and cleared). In JSON: `frames` (rows of tile numbers) and each placed frame's
  `frameX/frameY/frameWidth/frameHeight`.
- **Icon buttons**: one number is both the picture and the button. Ids 1-50 are 32 x 15 (4 planes + mask, `$F0`
  bytes each from chip `$30AC0`), 52-55 are 64 x 30 (from `$30AC0 + $2EE0`, `$3C0` each). A button list is (icon, x,
  y) words to a negative icon; 0 is an empty place. The hit test (`F_c19e22`) takes the first button with
  x <= px <= x + 32 and y <= py <= y + 15 (64 and 30 for the big ones; both ends inclusive). On a hit: the button is
  drawn pressed (green, `F_c19f48`), sound 4, and the game waits for the release; released within 50 frames the
  button acts; held 50 frames (1 s) it is "extracted" instead (below) and does nothing.
- **Windows** (`F_c103b2`, 28 descriptors of `$26` bytes from `$C37080`): title bar (x, y in 8-pixel units, text,
  width; x < 0: no title bar) 24 high with the title in colour 11 at y + 7, centred on the bar; the body frame; the
  button bar (x, y, w; 40 high) with its button list. Opening one saves the screen, draws the frames and title, sets
  the window flag; the window's own code then fills it with one or more **text blocks** (`F_c0ff22`) and loops on the
  left button with the hit test. Closing (`F_c1030c`) restores the screen. Several windows patch their descriptor
  before opening it (another button list or frame: noted per window).
- **Text blocks** (41, exported by name): an origin (x, y), a width and height (for centring and wrapping), then
  items: plain strings, or commands with a position word (x = origin + column * 8 + the command's low byte,
  y = origin + row * 10): text by number, text by a variable's number, a string, a number right-aligned in n + 1
  places for its operand n (the operand picks the highest divisor, 10^n; at most 7 places; leading zeros as spaces;
  JSON's `digits` is the places), the colour, centring on/off (within the block's width), word-wrap on/off, a pen
  position (`at`) for the plain strings that follow (the ship yard's "(  )"), and two flags that stop or skip the rest
  (the information window's bonus line, the intelligence menu's blinking line). A block starts in colour 12 and leaves
  the colour at 12 when it ends. Centring (`F_c0fc76`): x = block x + (width >> 1) - (text width >> 1) + a shift
  (`$C254A8`); wrapping (`F_c0fbd4`): the advances summed from where the text starts, broken at the last space once the
  sum reaches width - 5 - an indent (`$C254AA`). Both are 0 except where a caller sets them before the block (JSON
  `centreShift`, `wrapIndent`): engineering and weaponeering 16 and 36, the gravity nullifier's indent 36. The values
  are named in JSON: `money`, `fund.*`, `param1`..`param6` (six slots each window fills before drawing: their meaning
  per window below), `rows[i]` and `second[i]` (the ten rows' two columns), `prices[i]`, `yard.*` (named by what the
  ship yard shows: length, armour, shielded, speed, days, oreA/oreAText, oreB/oreBText, cost, equipment, total,
  hardpoints, count, name; the queue window reuses them: days the total time, the ores times the count, equipment the
  cost of one, total of all, nextShip its own), `hardpoints[i]`.
- **Bars** (`F_c1105a`): the gauges in the fund status, missile control, ship inventory, survey, ore windows: a step
  is 4 pixels wide and 7 high, at most 20 steps (80 pixels); green (`$C2607A`) for the base, orange (`$C2609D`) laid
  over for a selection, a third colour (`$C260C0`) for the middle ores. Ore bars step by the ore's unit: 50 for
  selenium, asteros, barium, crystalite; 5 for quazinc, bytanium, korellium, dragonium; 1 for traxium, nexos (also
  how many units a click moves). In JSON: `bars`.
- **Pop-up menus** (`F_c19a88`): a descriptor (x/8, y/8, frame tiles, button list). All pop-ups sit at the screen's
  centre, (96, 96) for 3 x 3, the frame 112 x 64 (3 x 2: 80 x 40 from (96, 96)), wherever the pointer is. They wait
  for a press; a button that opens a sub-menu opens it on top; EXIT (10) in a sub-menu goes back to its parent, in
  the top menu closes it; any other button acts and closes everything. Buttons 37/38 (the overlay toggle) act
  without closing (the icon swaps).
- **Text menus** (the full screens: setup, Sci-Tek, alien choice): one text line of choices, hit by rectangles
  (x0, x1, y0, y1 inclusive; `textMenus` in JSON).

## Time: what stops the belt

The game's clock is counted in the vertical blank (`F_c09334`): every 100 frames a day tick (with sub-ticks at 25, 50
and 75 frames). **While the window flag is set nothing advances**: every window, every pop-up menu, the setup,
Sci-Tek, intelligence, alien choice and load/save screens, a message on the message line (50 frames) and a building
held under the pointer set it. Only the asteroid views (modes 1-3), the belt map and the spy map run the belt. The
pause (`F_c0af84`, icon 32) stops everything until a key or a button; after 7200 frames (2.4 minutes) it dims the
palette (the second palette at `$C239CA`) as a screen saver until a key or a button, then restores it.

## The input

- **The pointer**: an input handler (`F_c09016`, on input.device) adds the raw mouse counts to the pointer, clamped
  to 0..315 x 0..195; the hotspot is the pointer's (x, y). The left button is bit 0 of the button byte, the right bit
  1; a raw key's code (key-downs only; a key-up clears it) goes in the key byte and a 16-key buffer for typing. The
  main loop polls levels, not edges: a press must last until the loop looks (in the emulator 5 frames for a left click
  and up to 30 for the right one after a window has closed).
- **Pointer shapes** (two attached sprites, 16 wide, `$90` bytes each, from chip `$14D04`): in the asteroid views and
  the spy map the shape follows the click mode: 0 the blue ship-hand (build), 1 demolish, 2 a white arrow (select
  ships); elsewhere shape 0. Its colours cycle every 14 frames (two sprite colours swapped). Hidden while a full-screen
  picture loads.
- **Left button on the asteroid view** (`F_c0e652`): first the main view's buttons (the slot button and the extracted
  ones); then, by the click mode (`$C36E40`): 0 build, 1 demolish, 2 select ships.
  - Pressed on a building (pixel-exact on its sprite's mask, `F_c0ef4e`): while held, the building's name on the
    message line, "( n DAYS )" (560/559) at (254, 190) if it is being built, its picture bottom right (296, 106); time
    stops. Released: build mode opens the building's window (by type, below); demolish mode opens DEMOLISH.
  - Pressed on free ground in build mode: builds the selected slot's building on the tile under the pointer
    (`F_c0f372`); the tile: X = x/16, Y = y/8 with fractions, a = X + Y - 6, b = X - Y + 6, column = (a + b)/2 (0-16),
    row = a - b (0-32), tile = row * 17 + column; only for 43 <= y < 179 and x < 288. Refusals on the message line: 64
    YOUR SITE IS OBSTRUCTED, 65 YOU CANNOT BUILD IN SPACE!, 154 BUILDING CONSTRUCTION FUND RUNNING LOW!, 420 COLONY
    NOT YET ESTABLISHED!, 448 ASTEROID STRUCTURE TOO WEAK!, 165 (too many yards). Big buildings (types 21-26) take 2 x 2
    tiles.
  - Select-ships mode: a ship under the pointer opens its orders.
- **Right button**: the main pop-up menu (asteroid views; the belt map has its own); in windows with rows it is the
  other direction of a left click (load / add, below); it cancels the save/load prompts.
- **Keys** in the asteroid views (raw codes): cursor right `$4E` / left `$4F` rotate the view a quarter (four views);
  `1`-`9` select building slot 1-9 (`0` selects slot 0); space toggles the overlay view (mode 1 <-> 2); `D` toggles
  demolish mode; `S` toggles ship selection; `V` shows "K240 - VERSION 2.000,  7-6-94 11:15" and "CLICK MOUSE TO
  CONTINUE GAME..." at (16, 16) until a button; F1-F10 jump to the asteroid stored in that key (quick selection).
  While the engineering section is open, `1`-`9` copy the shown building into that slot. Typing (rename, save name,
  authorisation): letters and digits from the key buffer, Backspace `$41`, Return `$44` / Enter `$43` ends.
  In the setup screen's DOS prompt, `Y` quits to DOS.

## The main view (modes 1 and 2) and what is drawn each frame

- **Mode 1, the asteroid**: the current asteroid's isometric surface and buildings (one of four rotations), ships and
  missiles flying, the stars; nothing scrolls (the asteroid fits the screen; the rotation and the overlay are the only
  view changes). Bottom right: the selected building's picture above the slot button.
- **Mode 2, the overlay** (space, icon 37): the same surface flattened to its tile map (grey levels, blue for the
  buildings' tiles) to see free ground. `ui-11-overlay.png`.
- **Mode 3, the space view** (icon 43 from the view menu; 43 again returns): the space around the asteroid without the
  asteroid, the pointer in ship-selection mode (the white arrow) to pick ships in orbit. `ui-12-tactical-map.png`.
- **The slot button** (icon 9 at (288, 174)): the selected building slot's digit (0-9) in its blue box; a click steps
  to the next slot (9 wraps to 0). The ten slots hold building types (start: resiblock, living quarters, missile silo,
  mine, landing pad, solar panel, power store, solar generator, construction yard, command centre); the engineering
  section changes them. The slot's building picture at (296, 106)..(296+, 106+68).
- **Extracted buttons**: holding a pop-up menu's button for a second copies it into the first empty place on the main
  view: the right column x = 288, y = 91, 74, 57, 40, 23, 6 and the bottom row y = 174, x = 252, 216, 180, 144, 108,
  72, 36, 0 (14 places). Messages 66 BUTTON ALREADY EXTRACTED, 67 NO MORE SPACE FOR EXTRACTED BUTTONS, 68 BUTTON
  SUCCESSFULLY EXTRACTED, 70 YOU CAN'T DO THAT! (EXIT, or on the belt map). Holding an extracted button on the main
  view removes it (not the slot button). They then work as in the menu.
- **The message line** (`F_c101ca`): a text at (0, 190), the line cleared first (40 characters), sound 17; held 50
  frames with time stopped (another variant leaves it for 50 frames without stopping).
- **The status line**, bottom right at y = 190 in colour 12, alternating: the money "CD: nnnnnnn" (561) at x = 252, or
  the date string ("E2.380-29": year and day) at x = 268. When the asteroid is in a stasis field: "-- IN STASIS --"
  (106) at (200, 4) in colour 11.
- **Top left**: the asteroid's orbital space dock / the parked transporter picture (a ship sprite, not a button).
- **GAME PAUSED.** (557) at (16, 190) while paused.

## The pop-up menus (all at (96, 96); `popups` in JSON)

| menu | opened by | buttons (icon at x, y) |
| --- | --- | --- |
| main | right button, asteroid view and space view | 1 setup (102,104), 8 reports (136,104), 3 military (170,104), 4 view (102,121), 39 belt map (136,121), 7 demolish mode (170,121), 6 engineering (102,138), 32 pause (136,138), 10 exit (170,138) |
| reports | main 8 | 30 spy report (103,104), 29 colony analysis (137,104), 28 geological survey (103,121), 16 Sci-Tek (137,121), 14 blueprints (103,138), 10 (137,138) |
| military | main 3 (3 x 2 at (96, 96)) | 5 fleets (103,101), 20 ship selection (137,101), 17 missile control (103,117), 10 (137,117) |
| view | main 4 | 36 rotate left (103,104), 35 rotate right (137,104), 43 space view (103,121), 39 belt map (137,121), 37 overlay (103,138), 10 (137,138) |
| beltMap | right button on the belt map | 26 options (102,104), 27 quick selection (136,104), 46 colony summary (170,104), 17 missile control (102,121), 32 pause (136,121), 5 fleets (170,121), 22 asteroid view (102,138), 18 asteroid engines (136,138), 10 (170,138) |
| spyMap | right button on the spy map | 21 (103,101), 39 belt map (137,101), 32 pause (103,117), 10 (137,117) |
| options | beltMap 26 | 12 asteroid names on/off (103,101), 10 (137,101) |
| optionsTracker | beltMap 26 after buying the asteroid tracker | 44 (103,101), 11 (137,101), 12 (103,117), 10 (137,117) |

Shots: `ui-01-menu-main`, `ui-02-menu-reports`, `ui-06-menu-military`, `ui-09-menu-view`, `ui-15-menu-belt-map`,
`ui-17-menu-options`.

## The windows (`windows` in JSON; frames and buttons there)

Each: where it is, what opens it, what it shows (text numbers; `param` slots), what its buttons do. EXIT (10)
closes every window. Rows are 10 pixels apart.

- **INFORMATION** (title 288 at (48, 8) 112 wide; body (32, 40) 176 x 72; EXIT at (232, 61)). An event's message
  from the queue (`F_c11978`; events queue a text, an asteroid, a bonus, a speech sample; shown when their delay
  runs out, and only when no window is open). Block `information`: the text (param1) wrapped at (48, 50) in white,
  the asteroid's name (param2) at (48, 80) in yellow, "BONUS: n CD." (307) at (48, 90) in green if any (the bonus is
  added to the money). The speech sample plays as it opens. `w_information.png`, `info1-3.png`.
- **SECURITY REPORT** (title 347 at (80, 0); body (0, 32) 320 x 136; EXIT top right (264, 5)). Each incident hands
  the window a block of its own (`F_c1d4xx`), all 304 wide from (0, 32): 348 REPORT FROM: at (16, 42) white and the
  asteroid's name (param1) at (96, 42) yellow, then wrapped from (16, 62): `securityTheft` 349 with the sum (param2, 7
  places) at (24, 92); `securityIncident` the text param2 (350 strike, 351 deserters); `securityMissiles` 352 and the
  warhead's name at (16, 122); `securityShip` 353 and the ship's name at (16, 102); `securityBlueprint` the blueprint's
  name at (16, 62) yellow and 419 wrapped from (16, 82). Plays speech 15. `w_security_report.png`.
- **COLONY SUMMARY** (title 204 at (80, 8); body (16, 32) 208 x 160; bar (224, 56): 2 rename (232,61), 6 building
  counts (232,76), 10 (232,91)). Opened by clicking living quarters, life support, a CPU, a resiblock (and the alien
  living buildings), or belt-map icon 46; needs an active CPU (else 391 YOU HAVE NO ACTIVE CPU ON THIS ASTEROID!),
  plays speech 10. Block `colonySummary`: the asteroid's name (param1) at (32, 42) yellow; 205 POPULATION / SURPLUS
  / RADIATION at (32, 62) with population (param2) at 92, max (param4) at 176, surplus (param5, signed) at (92, 72),
  radiation % (param3) at (92, 82); 206 RESOURCE PROD USAGE SURPLUS at (32, 102); POWER AIR FOOD WATER (327-330) at
  (32, 112..142) green with production, usage, surplus at x = 86, 129, 177 (rows[0..11]); 211 SECURITY: / FLEETS: at
  (32, 162), the security text (param6: 342-345) at (88, 162), the fleets list at (96, 172). Rename (2): block
  `rename` replaces the body: 312 RENAMING ASTEROID... centred, 218 OLD NAME: / NEW NAME: at (32, 72), the old name at
  (96, 72), the typed name with a cursor at (96, 102); 2 again (or EXIT) stores it. `ui-21-colony-summary`,
  `ui-23-rename`, `w_colony_summary.png`.
- **BUILDING COUNTS** (title 467 at (64, 8); body (0, 32) 320 x 136; bar (144, 168): 36 previous page, 35 next page,
  10). From the colony summary's 6 (after it closes). 468 BUILDINGS ON: and the name at (16, 42)/(104, 42), 418
  PAGE: n / m at (232, 42), ten rows from y = 62: the count at x = 16 (3 digits) "=" at 40, the building name at 56;
  the footer block `buildingCountsFooter`. `ui-22-building-counts`.
- **COLONY ANALYSIS** = the financial fund status (title 159 at (64, 8); body (0, 32) 320 x 136; EXIT (184, 173)).
  Reports menu 29. Block `colonyAnalysis`: 325 FINANCIAL FUND STATUS at (8, 42), the scale 162 "5K 100K 1M" at
  (112, 62), MONEY (326) at (8, 72) and CONSTRUCTION / VEHICLES / INTELLIGENCE / MISSILES (161) at (8, 82..112), each
  amount at x = 272 (7 digits): money, fund.construction, fund.vehicles, fund.intelligence, fund.missiles. Each row
  has three bars at y = 72 + 10 * row: 5K steps (0-19) at x = 112, 100K steps (0-9) at 192, 1M steps (0-10) at 232.
  Clicking (or dragging with the left button) in rows 1-4 sets that fund: x 108..187 -> (x - 108)/4 fives of
  thousands, 188..227 -> (x - 188)/4 hundreds of thousands, 228..271 -> (x - 228)/4 millions; the difference comes from
  or goes back to the money (all the money if short), sound 2. `ui-03-colony-analysis`, `w_analysis2.png`.
- **ENGINEERING SECTION** (title 18 at (64, 8); body (16, 32) 224 x 128; bar (224, 144): 35 next (232,149), 36
  previous (232,165), 10 (232,181)). Main menu 6. The building chooser: one of the 39 buildable entries at a time
  (those whose blueprint is owned): its name centred at (32, 42) yellow (param1), the slots holding it "(1,2)" at
  (48, 62), COST = n (319) at (80, 82), the description wrapped from (32, 112) (param2), its picture at body + (176,
  72) (6 higher for the big ones). The name is centred 16 to the right and the description wraps at 183 (the block's
  centring shift and wrap indent, above): checked against `ui-18-engineering`. Keys 1-9 copy it into that slot; EXIT
  puts it in slot 0 and selects slot 0. `ui-18-engineering`, `ui-19-engineering-next`.
- **WEAPONEERING SECTION** (title 77 at (64, 0); body (16, 24) 224 x 144; bar (240, 80): 36 (247,86), 35 (281,86),
  19 build one (247,104), 41 clear (281,104), 10 (281,122); a strip frame at (0, 168)). Click on a missile silo. The 11
  warheads (78-99) one at a time: name, picture, cost, description (block `weaponeering`), "n BEING BUILT" (320) at
  (32, 154); 19 queues one more (at most 10, 20 with the missile bay extension: 100 / 413), 41 empties this type's
  queue. As in engineering the name is centred 16 to the right and the description wraps at 183; the warhead's
  picture's top left is (192, 82 - height). The strip line at (8, 175): 155 CONSTRUCTION REQUIRES A WEAPONS FACTORY!,
  or 157 MISSILE PODS NEED MORE + the ore name at (140, 175), or 104 MISSILE CONSTRUCTION FUND RUNNING LOW!, or 170
  CONSTRUCTION PROCEEDING NORMALLY.
- **MISSILE CONTROL** (title 101 at (48, 8); body (16, 32) 224 x 168; bar (240, 56): 17 launch (246,61), 45 target
  (281,61), 41 clear (246,77), 10 (281,77)). Military menu 17; needs a CPU (391) and a missile silo (160 NO MISSILE
  SILOS ON ASTEROID). The 11 warhead names at (32, 52..152); per row at y = 54 + 10i a bar at x = 98 of all there is
  (red) with the loaded count over it (green), "loaded/all" at (178, 52 + 10i) green. Left click in a row
  (y 54..163) unloads one, right click loads one (sound 2). 321 TARGET ACCURACY : n % (n only with the guidance
  system, else "??") at (32, 172), 322 CURRENT TARGET : and the target's name (param1) at (136, 182). The counts are
  "%3d/%2d". The accuracy is one number for the whole
  game (`$C36A42`): 100 from the start, worked out from the distance when a target is picked (`c10dd2`: (225 -
  clamp(distance, 25, 225)) / 2) and kept, so it shows 100 with no target yet. 45 goes to the
  belt map to click the target (103 <<< CLICK ON TARGET ASTEROID >>>), then back; 17 launches the loaded missiles
  (only with a target). `ui-08-missile-control-refused` (the refusal).
- **SATELLITE CONSTRUCTION** (title 475 at (64, 16); body (48, 48) 176 x 64; bar (240, 56): 49 build one (247,62),
  41 clear (281,62), 50 launch (247,80), 4 target (281,80), 10 (281,98); a strip at (0, 120)). Click on a satellite
  silo. 476 NUMBER SATELLITES / BEING BUILT / TARGET at (64, 58) with the counts at (192, 58/68), the target's name at
  (112, 88). 49 queues one (at most 30); 50 launches one at the target; 4 picks the target on the belt map. The strip
  line at (8, 127): 155, 477 MORE BARIUM NEEDED FOR CONSTRUCTION., 478 INTELLIGENCE FUND RUNNING LOW!, or 170.
- **GEOLOGICAL SURVEY** (title 117 at (48, 8); body (16, 32) 208 x 160; EXIT (232, 61)). Reports menu 28 (also after
  a scout's survey). Not surveyed: block `surveyNone` (118, 119 wrapped); destroyed: `surveyDestroyed` (164).
  Surveyed: the name (param1) at (32, 42), 279 DEPOSITS ANALYSIS at (32, 62), the ten ores (107-116) at (32, 82..172),
  a bar each at (96, 84 + 10i) (deposit / unit, at least one step), the amounts at (184, 82 + 10i).
  `ui-04-geological-survey`.
- **SCOUT SPY REPORT** (title 472; layout as the survey). 473 REPORT ON: + name, 474 NUMBER OF BUILDINGS / SHIPS /
  TRANSPORTERS / BATTLESHIPS with the counts at x = 176. Sound 1 as it opens.
- **STORAGE** (title: the building's name, at (80, 8); body (64, 32) 144 x 152; EXIT (232, 61)). Click on a storage
  facility, tower or protected tower. The name, the ten ores with amounts at x = 160, 323 TOTAL : n / capacity at (80,
  162) (capacity = 300 per facility, 600 per tower).
- **COMMAND CENTRE** (title 25 at (64, 0); body (64, 32) 144 x 152; bar (224, 56) with 48 (232,61), 20 transport
  locations (232,76), 10 (232,91); with a space dock ordered or in orbit 20 (232,61) and 10 (232,76)). Click on the
  command centre. Block `market`: 334 PRICE PER UNIT: at (80, 42), the ore names at (80, 52..142), each price at
  (136, 52 + 10i) (6 digits), "H<n>" at (188, ...) on a price the treasury has fixed (335), 336 TRANSPORT IN n 337
  DAYS at (80, 162). 20 replaces the list with 590 TRANSPORT LOCATIONS: at (78, 44) and up to ten transporters'
  asteroid names from (78, 64) (555 IN SPACE for one in flight). 48 is not the market: it closes the window and opens
  the ship yard's layout for ordering the ORBITAL SPACE DOCK itself (the ship yard's pictures come from disk 3, so
  DISK OPERATION asks for it first if it is not in a drive; `w_space_dock_order.png`). The ore transportation with
  the Imperial transporter comes from its arrival, not from here.
- **ORE TRANSPORTATION** (title 280 at (80, 0); body (0, 32) 240 x 144 (patched to 320 wide with the price column);
  EXIT (216, 13)). Ship orders 33 (a transporter at an asteroid) or the market. 281 ASTEROID STORES SHIP at (80, 42);
  the ores at (16, 52..142); per row (y 56..155) a bar of the asteroid's stock at x = 80, the stock at 160, the ship's
  cargo at 198; with the imperial transporter 340 PRICE/UNIT at (256, 42) and the prices at 264. Right click in a row
  loads one unit onto the ship (282 TRANSPORTER CARGO BAY FULL!, at most 2000), left click unloads (283 ASTEROID STORES
  FULL!); sound 2.
- **ORE TELEPORTER** (title 12 at (80, 0); body (0, 32) 240 x 144; bar (256, 32): 4 destination (264,37), 10
  (264,53)). Click on an ore teleporter. "FROM: <here> TO <there>" (588, 589) at (16, 42); the ores with this
  asteroid's stock (x 160) and the destination's (x 198); per row (y 66..165) right click sends a unit there, left
  brings one back; 421 NO DESTINATION TELEPORTER SPECIFIED!, 422 DESTINATION HAS NO ORE TELEPORTER!, 423 / 424
  stores full. 4 picks the destination on the belt map.
- **GRAVITY NULLIFIER** (title 13 at (80, 8); body (16, 32) 224 x 128; bar (224, 144): 24 toggle (232,149), 10
  (232,165)). 120 GRAVITY NULLIFIER IS: at (40, 72) and 121 ACTIVE. / 122 INACTIVE. at (168, 72) yellow, 123 / 124
  wrapped at (40, 112). Refused with 210 BUILDING WITHOUT POWER! when power is short.
- **ASTEROID ENGINES** (title 23 at (64, 8); body (16, 32) 224 x 128; bar (224, 144): 35 faster, 36 slower, 10). Belt
  map 18 or the building; needs engines (52 NO ASTEROID ENGINES ON THIS ASTEROID!) and power (210). 24 direction marks
  (yellow dots, `$C260F8`) round (166, 87); a green line from the centre to the course held, dashed (pattern `$8888`:
  the second pixel from the centre, then every fourth), and a solid one to the course chosen; then an asteroid's
  picture (space table entry 40, the same whatever the asteroid) with its top left at (150, 80), over the lines'
  inner ends. A click anywhere off the buttons picks the nearest direction. 324 SPEED : n at (40, 112), 125 SELECT
  NEW DIRECTION AND SPEED. at (24, 132). EXIT applies the new direction and speed. `w_asteroid_engines*.png`.
- **DEMOLISH BUILDING** (title 224 at (48, 8); body (32, 40) 176 x 72; bar (224, 56): 41 abort (232,61), 10 demolish
  (232,76)). A building clicked in demolish mode. 235 YOU ARE ABOUT TO DEMOLISH: at (48, 50), the building's name
  yellow at (48, 60), 333 CLICK 'EXIT' TO DEMOLISH, ELSE CLICK 'ABORT'. at (48, 80). `ui-24-demolish`.
- **POWER FAILURES** (title 207 at (64, 8); body (0, 32) 320 x 136; EXIT (184, 173)). Click on a power building
  (store, solar panel, generator, matrix, powerplant). 208 THERE ARE NO POWER FAILURES / 209 ALL BUILDINGS ARE
  FUNCTIONAL. centred, or the list of unpowered buildings.
- **BLUEPRINTS** (title 415 at (64, 8); body (0, 32) 320 x 136; bar (144, 168): 36, 35, 10). Reports menu 14 (417
  YOU OWN THE FOLLOWING BLUEPRINTS:) or the imperial transporter's delivery (416). The heading wrapped at (16, 42), the
  names from (16, 62), 418 PAGE: n / m at (232, 152). `ui-05-blueprints`.
- **QUICK SELECTION** (title 151 at (64, 8); body (48, 40) 144 x 144; EXIT (232, 61)). Belt map menu 27. 153
  FUNCTION KEYS centred at (64, 50); F1..F10 (152) at (64, 70 + 10i); each key's asteroid name (or "--- NONE ---") at
  (96, 70 + 10i), coloured by its state. A click on a row (y >= 70) picks that key, closes, and the next asteroid
  clicked on the belt map is stored in it. `ui-16-quick-selection`.
- **SHIP INVENTORY** (title 171 at (80, 0); body (0, 32) 240 x 144; bar (144, 176): 20 launch (150,181), 41 clear
  (184,181), 10 (218,181); joining a fleet: 41, 10 only). Click on a landing pad. The name at (8, 42); the ship types
  127-133 (with 75 (HANGER) under the three small ones); per row (y 64..163) bars at x = 106 (count, green; selected,
  orange) and "selected/count" at (186, 62 + 10i), built as "%3d/%2d" (leading places as spaces). Right click selects
  one more, left one less; 20 launches the selection into the ship orders.
- **SHIP ORDERS** (title: the ship's name (126-133) at (176, 0); body (0, 0) 128 x 120 with the ship's picture frame
  at (144, 32); bar (144, 120): 40 patrol (150,128), 42 land on surface (184,128), 47 land in hanger (218,128), 31 go
  to (150,145), 34 join fleet (218,145), 41 clear (150,162), 10 (218,162); transporters and scouts get other lists
  (33 ore transport, 28 survey, 30 spy, 23 explore, 13 colony)). Block `shipStatus`: 76 ARMOUR n/m, SPEED n FN.,
  FLEET n, HARDPOINTS at (16, 10..40) and the six hardpoints from (16, 50). The orders typed so far (174-184) at
  (155, 50 + 10i), the destination at (198, 50), the return asteroid at (218, 70), a sector at (248, 50) and (260, 50).
  Each icon adds an order; a sequence not among the 18 legal ones gives 185 INVALID INSTRUCTION - YOU CAN'T USE THAT
  HERE!; orders needing a place go to the belt map; EXIT sends the ship. The orders and the names after them are white
  (the status block leaves colour 12). A transporter's bar: 13 (150,128), 33 (184,128), 31 (150,145), 34 (184,145),
  41 (150,162), 10 (184,162).
- **FLEETS** (no title; a panel (0, 0) 320 x 56 and a bar (0, 64) 144 x 112 with big buttons: 52 move (7,69), 53
  attack (7,101), 54 intercept (74,69), 55 guard (74,101); 36 (7,137), 35 (40,137), 34 join (74,137), 15 disband
  (106,137), 41 (7,154), 24 page (40,154), 10 (106,154); the fleet's picture frame at (176, 56)). Military menu 5;
  needs a command centre (426 YOU HAVE NO COMMAND CENTRES!). Block `fleets`: 212 POSITION / DESTINATION / FLEET n/m /
  RETREAT n % at (8, 6..16) with the description of the order (213-216) wrapped at (8, 26). 36/35 step through the 8
  fleets; the big icons set the order and go to the belt map for the place; clicks in the ship list (x >= 184, rows
  y >= 62) left toggle a ship, right open its orders; the retreat value top right (x >= 240, y < 32) left -10, right
  +10 (10..100). `w_fleets.png`.
- **SHIP YARD** (no title; body (0, 0) 320 x 136; strips at (0, 136) and (176, 176); bar (208, 136): 36 (214,141), 35
  (282,141), 25 count (248,141), 24 page (214,157), 41 (248,157), 10 (282,157)). Click on a construction yard. The
  wire plan at (16, 8); eight equipment pictures per page; the chosen piece's name at (182, 183) and its price at
  (282, 183) green. Block `shipYard` (`$C39270`, in the image: it starts with a pen position and the plain string
  "(  )"): the ship's name (yard.name) at (120, 10) yellow, "(" count ")" at (232, 10) (the count, 2 places, at 233),
  text 163 LENGTH / ARMOUR / SPEED / BUILD TIME / ORE NEEDED / COST / HARDPOINTS from (120, 20) white, in green:
  length (196, 20), armour (196, 30) and with the shields (228, 30), speed (196, 40), build days (190, 50), ore A's name
  (208, 60) and amount (264, 60), ore B's (208, 70) / (264, 70), COST: cost (144, 80) + ( equipment (216, 80) ) = cost
  of one (272, 80), the hardpoints' count (192, 90), the six fitted pieces' names in orange from (120, 100) and (224,
  100). 25 cycles how many (0-3, 0-6 with the construction droids), 24 the page; clicks on the pictures choose, on a
  hardpoint fit; EXIT orders them. A yard already at work opens the queue instead (`shipYardQueue`): 166/167
  BUILDING n SHIPS / NEXT SHIP n DAYS / TOTAL TIME n DAYS / TOTAL ORE (both ores, times the count) / COST (EACH) /
  COST (TOTAL) / HARDPOINTS, EXIT at (216, 165), the strip at (0, 136) with 155, 168 YARDS NEED MORE + the ore at (109,
  143), 169 VEHICLE CONSTRUCTION FUND RUNNING LOW! or 170 CONSTRUCTION PROCEEDING NORMALLY. (green) at (8, 143).
  The space dock's order and its own ships use the same layout. `w_ship_yard*.png`, `w_ship_yard_queue.png`.
- **DISK OPERATION** (title 357; body (32, 40) 176 x 72; no buttons). 356 PLEASE INSERT K240 GAME DISK x IN ANY
  DRIVE... wrapped at (48, 60) yellow, until the disk is there (`ui` shots: before Sci-Tek, `m30.png`).
- **SHIP STATUS** (`shipStatus` window: the ship orders' layout without orders; EXIT (184, 61)).

Which building opens which window (by type): living quarters, life support, C.P.U., resiblock, protected resiblock
and the alien living types: colony summary; power store, solar panel, solar generator, powerplant, solar matrix,
protected solar matrix: power failures; storage facility, storage tower, protected storage tower: storage; satellite
silo: satellite construction; ore teleporter; gravity nullifier; missile silo: weaponeering; asteroid engines;
command centre; construction yard: ship yard; landing pad: ship inventory; the rest (pods, mines, turrets...) nothing.

## The full screens

- **Language** (`F_c0cfa2`, before the game; lang.mgl): three flags. A click anywhere: y < 70 English, 70 <= y < 116
  French, y >= 116 German (only y counts); the click's frame seeds the random generator. `language.png`.
- **Setup** (`F_c0b98e`, main menu 1, and at the start; tetra.mgl, the large font in colour 30, typewriter). 562
  WELCOME TO TETRACORP....... at (16, 16) (563 PRESENTING TETRACORP.... at the start); without a scenario 69 SELECT
  'ALIEN' AND CHOOSE A SCENARIO... at (16, 32); after 120 frames the menu 593 at (16, 182): LOAD (9-44), SAVE
  (53-86), ALIEN (95-133), FX (142-163), SPEECH (173-216), DOS (226-251), END (264-288), all y 180-194. Every 400
  idle frames an advert (358-365 at random) at (16, 40) under 563. FX toggles the effects (566/567 at (16, 16)); SPEECH
  the speech (564/565; without chip memory for it the code shows text 601, the "mission aborted" warning: a bug, 602
  was meant); DOS shows 576 and waits for a key, Y quits; LOAD/SAVE below; ALIEN the alien choice; END back to the
  game (69 again if no scenario yet). `setup.png`, `ui-26-setup`, `ui-27-setup-fx`.
- **Save / load** (setup SAVE / LOAD, on the setup picture): 568 / 580 at (16, 10) and waits 150 frames, 569
  ANALYSING DISK.... at (16, 10), 572 SCANNING FOR SAVED GAMES.... at (16, 22), the directory 573 at (24, 16) with
  the four names from (100, 36) (574 NONAME), 575 at (24, 86): left click on a slot's line, right to abort; saving over
  a game asks 577 at (24, 16); 605 ENTER A NAME FOR THE SAVED FILE: at (40, 16), the name typed at (40, 40); 578
  SAVING... at (16, 16), 579 SAVE SUCCESSFUL. at (16, 36); loading: 581 / 582 at (24, 16) wait for a press, 583 at (16,
  10), 584 at (16, 10). Errors: 570 DISK ERROR! (16, 10), the error 366-370 at (16, 36), 571 at (16, 66). Files
  df0:k240.1-4.
- **Alien choice** (`F_c0d0e0`, setup ALIEN; hologram.mgl and the alien's picture, alienp1-6): the hologram picture
  with the alien at left, its block at (176, 24) 144 wide in colour 13: the race's name (427/431/434/438/442/445) at
  (176, 34), the home (428...) at (176, 64), the description at (176, 84), the difficulty (430/437/441) at (176, 164);
  591 NEXT PLAY END at (16, 172): NEXT (12-42), PLAY (52-85), END (95-124), y 170-182. NEXT shows the next race; PLAY
  starts that scenario (601 asks to confirm if a mission is running: left yes, right back); END returns (597 YOU HAVE
  ELECTED TO CONTINUE WITH YOUR MISSION... at (16, 32), 598). `ui-28-alien-choice`, `ui-29-alien-next`,
  `ui-30-continue-mission`.
- **Mission start / last-minute intelligence** (`F_c0cb72`): 600 at (16, 32) while the star charts load, then 547 LAST
  MINUTE INTELLIGENCE... at (16, 16), the scenario's hint (541-546) at (16, 42), 223 YOU ARE GIVEN THE FOLLOWING
  EQUIPMENT: at (16, 92), the blueprints given, one a row, 599 PRESS A MOUSE BUTTON TO CONTINUE at (16, 180).
  `intelligence.png`.
- **Sci-Tek** (`F_c0c3da`, reports menu 16; disk 3; scitek.mgl, colour 28, typewriter). 585 WELCOME TO SCI-TEK at (24,
  16) with speech 18, 60 frames; then each blueprint for sale: block `sciTekItem` (name at (24, 20), 319 COST = at
  (192, 20), 411 MONEY = at (192, 40), the description wrapped from (144, 60), [PURCHASED] (412) at (40, 140)) and its
  research picture (shop1-6.mgl, not the wire plans: `F_c0c6e8` loads the item's shop file and blits its picture at
  (32, 36)) at left; 592 PREV NEXT PURCHASE CLEAR END at (40, 182): PREV (35-67), NEXT (77-107),
  PURCHASE (119-172), CLEAR (184-220), END (232-256), y 180-195. PURCHASE takes the price (sound 17 if short), CLEAR
  refunds this one, END: if anything was bought 586 THANKYOU FOR ORDERING FROM SCI-TEK... at (40, 20) for 100 frames.
  The blueprints come with the next imperial transporter. `ui-31-scitek`, `ui-32-scitek-next`. Read from `F_c0c3da`:
  it does nothing when every blueprint is owned; the items are the research table's 34 in order, owned ones skipped,
  PREV/NEXT wrapping (34 <-> 1); whenever the next item is in another shop file 587 LOADING FROM DATABASE.... is typed
  at (24, 16) on the bare picture first (also for the first item); sound 17 also for PURCHASE on an item already
  ordered and CLEAR on one not ordered; "anything bought" at END means anything on order, from this visit or an
  earlier one (the ordered flags stay until the transporter brings them). The welcome, the loading line and the
  thank-you are typed; the item's block is drawn at once. The description wraps at the block's width less 5 (the
  original's wrap width is the block's width - 5 - an indent most windows leave 0, measured from where the text
  starts), not at the block's right edge.
- **Intelligence reports** (`F_c0b51e`, after picking a spy satellite: reports menu 30, then the spy map; satpic.mgl).
  Block `intelligenceMenu`: 480 INTELLIGENCE CONTROL... FUND: n CD. at (16, 20), eight reports (482, 484, 486-491) at
  (48, 40 + 10i) each with its price at 240 and CD. at 280, EXIT (481) at (272, 190). A click on a row (y 40..119)
  buys that report (594 INSUFFICIENT FUNDS FOR THAT REPORT! if short): the row blinks for 100 frames, then the report
  block (492-500, 595, 596) at (16, 136..176) in colour 20. A click at y >= 180 leaves.
- **The encoded message / outros** (`F_c0b7fc`, mode 10): the outro picture, 318 INCOMING, ENCODED MESSAGE FROM
  TETRACORP... at (16, 16), after 100 frames the message at (16, 56), until a press. Won: 310 with outro1; won against
  the Swixarans (scenario 6): 251 with the third table entry, which names outro1.mgl again (outro3 is never shown);
  lost (no asteroids left): 250 with outro2.
- **Authorisation code** (`F_c0c90e`, once, at the first random event): the main view's stars cleared; block
  `authorisation` (550 at (40, 26) yellow; 548 wrapped at (40, 46); 549 at (40, 126); PAGE n LINE n WORD n at (40-184,
  136)), the typed word with a cursor at (128, 156). Return or Enter checks it: 604 AUTHORISATION CODE ACCEPTED... or
  603 INVALID!! at (80, 90) (typewriter), 80 frames. Three failures wipe the program. This crack accepts any word.
  `protect.png`, `protect2.png`, `w_authorisation.png`.
- **Belt map** (mode 4, main menu 39): the sector of the belt; the known asteroids as discs with their names (option
  12), a crosshair (one orange, one grey line) through the pointer, the asteroids' paths with the tracker; no slot
  button. Pickers (targets, destinations, quick selection keys) use it: a click on an asteroid. `ui-14-belt-map`,
  `map4.png`.
- **Spy map** (mode 5): the belt map for picking a spy satellite (501 <<< SELECT A SPY SATELLITE >>> at (88, 24);
  502 / 479 if there is none at that asteroid).

## The flow (modes, the main loop `F_c0a814`)

The top loop runs one mode at a time and switches on what it returns: 1 the asteroid view (2 its overlay), 3 the
space view, 4 the belt map, 5 the spy map, 6 the setup screen, 7 Sci-Tek, 8 the alien choice then the mission start,
9 the intelligence reports, 10 the encoded message, `$45` quit. It starts in 6. Windows are called from inside the
views and return to them; requests from windows (the belt map to pick something) set the next mode and a flag the
view acts on when it comes back (the picked asteroid then reopens the window: missile target, satellite target,
teleporter destination, fleet destination, ship orders).

## The play script and the shots

`tools/checks/original-ui.sh [out-dir]` (or `--print` for the commands alone, to replay into a session at the first
game screen): deterministic, about 20 s. It shoots, from the first game screen: 00 main (+ palettes), 01 menu-main,
02 menu-reports, 03 colony-analysis, 04 geological-survey, 05 blueprints, 06 menu-military, 07 fleets-refused, 08
missile-control-refused, 09 menu-view, 10 view-rotated, 11 menu-view-overlay, 11 overlay, 12 tactical-map (space
view), 13 tactical-menu, 14 belt-map (+ palettes), 15 menu-belt-map, 16 quick-selection, 17 menu-options, 18
engineering, 19 engineering-next, 20 paused, 21 colony-summary, 22 building-counts, 23 rename, 24 demolish, 25
version, 26 setup (+ palettes), 27 setup-fx, 28 alien-choice (+ palettes), 29 alien-next, 30 continue-mission, 31
scitek (+ palettes), 32 scitek-next, 33 back. Coordinates: the centre of each button (x + 16, y + 7). Clicks are held
5 frames, right clicks 30.

Not reachable from the first screen without building and waiting (seen in the long session, `w_*.png`, and with
the pokes below): satellite
construction, weaponeering, ore teleporter, storage, market, ship inventory, ship orders, fleets (needs a command
centre: building one takes 36 days, about 21000 frames, with the funds set first), ship yard, information, security
report, authorisation. The long session's way: set the funds in the colony analysis (click (196, 85)), key 9 (the
command centre slot) and a click on free ground, run 25000 frames clicking EXIT (245, 68) / (278, 12) whenever the
window flag (`$C36E0C`) is set.

## The windows set beside the original (2026-10-19)

The windows the first screen does not reach were shot from one emulator session (the boot of `original-commands.sh`,
then the commands over HTTP as `session.mjs` takes them) with a check's patch instead of a long play, all on the first
asteroid (slot 0, record `$C53690`) of the scripted boot's game, from day 29:

- Pokes: MONEY and the four funds (`$C3681C`, five longs) 2000000 each; every blueprint owned (`$C36DE2`-`$C36E03`
  `$FF`); the function keys' buildings (`$C29530`, ten words) set to the types wanted, then each put up by its key
  and a click on its cell (the screen point as in checks.md); every building record under construction given 1 day
  (byte 2 = `$81`) and a day run. Cells (row, column): command centre (6, 12), construction yard (14, 13), asteroid
  engines (6, 5), satellite silo (22, 10), ore teleporter (20, 12), missile silo (18, 9), landing pad (12, 9),
  weapons factory (21, 7), storage facility (22, 4), solar generators (4, 10), (4, 11), (5, 10), power stores (3, 8),
  (5, 7). For some states: the missiles held (`$64`, 11 words: 10 5 3 2 1 0 4 1 2 3 6), the ore in store (`$B6`, 10
  words: 300 250 200 100 50 40 20 20 5 2, `$CA` 1027). The dock order's days (`$2E6`) were poked to 1.
- The windows opened by clicking the buildings (a few pixels above the cell's point), the military menu (missile
  control), the command centre's 48 (the dock order; disk 3 inserted in DF1), the landing pad's inventory, its 20 and
  the transporter's 33, the days run to the authorisation screen (day 61). Shots `build/screens/w_<name>.png`:
  satellite, satellite2 (two ordered), weaponeering, weaponeering2 (one queued), weaponeering3 (HELLFIRE),
  missile_control, missile_control2 (stock and some loaded), ore_teleporter, command_centre, transport_locations,
  space_dock_order, ship_yard, ship_yard2 (ION CANNON fitted, two), ship_yard_queue, ship_inventory,
  ship_orders_transporter, ship_orders_transporter2 (START NEW COLONY typed), ore_transportation, asteroid_engines,
  asteroid_engines2 (another direction, speed 2), asteroid_engines3 (a course held), authorisation.
- The remake's: `tools/checks/look-window.mjs`'s `WindowLook` with the same set-up made in the remake's game (the
  same funds, blueprints and buildings on the same cells, their days set to 1 and a day run; stores and missiles set
  the same), the window opened with the same building and the same clicks. Compared pixel by pixel (both RGB; the
  dimmed view behind ignored), then by eye on 2x crops.

What matched as it was: satellite construction (both states), the ore teleporter (no destination), the command
centre (market and transport locations, both bars), the ore transportation, the ship orders' layout and bar, the
information window, missile control's frame, rows, bars and counts.

What differed and was changed (the exporter where the data was missing, else the client):

- Every centred text was a pixel left of the original's when the text's width was odd: the original halves the
  width and the text's width separately (`TextPainter`).
- Engineering and weaponeering: the names centred 16 pixels too far left and the descriptions wrapped 36 too wide
  (the callers' shift and indent, now exported as `centreShift` / `wrapIndent` and used by `TextBlock`); the gravity
  nullifier's indent likewise.
- The ship yard's block (`$C39270`) was not exported (the exporter's plain-string slice was wrong, and its values had
  no names); the remake had drawn a guess (with a BUILDING line, the ores the other way round, other places). Now
  exported as `shipYard`, drawn by `ShipDesignWindow` (the space dock's order and ships too); `TextBlock` draws the
  pen position and plain strings; the `yard.*` names now say what each is (the queue window's values renamed).
- Missile control showed accuracy 0 with no target: the original keeps one accuracy, 100 until a target is picked.
- The ship inventory's counts "0/0": the original's "%3d/%2d".
- The asteroid engines: the asteroid picture over the dial was missing (exported as the window's `picture`), and the
  held course's dashes were a pixel off.
- The ship orders: the orders were orange; the original's are white.
- The security report: one free layout; now the five incidents' blocks (exported), the label white and the name
  yellow, the text wrapped at the block's width.

Still different: the view behind the windows (the remake's ground tiles, building pictures and the parked
transporter differ in places, and the slot box under a strip is not dimmed as the original's is); the remake has no
authorisation screen (by design: the crack takes any word); its block `authorisation` matches the shot's positions.

## Still unknown

- Not shot yet: the space dock in orbit and its window for deep-space ships (ordered, with a check's poke of its days,
  it was not seen in orbit: the poke skipped the build animation that puts it there; the layout is the ship yard's,
  checked through the dock's order), the ore transportation with the Imperial transporter (its PRICE/UNIT column),
  missile control with a target picked, the ore teleporter with a destination, the ship inventory with ships in the
  hangar, the satellite construction with satellites built.
- What icons 11, 21, 44 and the fleets window's 15/24/41 do exactly; the optionsTracker menu's 44 and 11 toggle two map
  options (`$C369C3` bits 0 and 7), probably the tracker paths and the sector grid.
- The space view (mode 3) draws ships and satellites in orbit (`F_c169b0`): not read.
- The colours' RGB: `palettes.json` and the shots' palettes (`ui-*.json`) have them.
