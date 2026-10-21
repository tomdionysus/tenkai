# The belt, the asteroids and the scenarios

What the remake needs of the sector, its asteroids, the six scenarios, the start of a game, the random events and
the clock. Addresses are the emulator's (notes/program.md); names of routines in `notes/program-names-belt.txt`.
Data: `tools/export/belt.py` writes `remake/data/belt.json`, `remake/data/scenarios.json` and
`remake/data/races/*.png`. A literal reading of the intricate parts is `tools/reference/belt.mjs` (the random
generator, the distance, an asteroid's appearance, the movement round, collisions, the nullifiers' hold, the
collision warning), checked against the original (below, "Checked").

Text numbers here are the game's own (english.mgl numbered from 1, as F_c0fec8 takes them). The brief's numbers
are one lower in places: the races are texts 427-447, the last-minute intelligence 541-546 (547 its title), the
events 272-306 and 331-341.

## The clock

- The vertical-blank interrupt (50 Hz) counts $C0955E down from 100 while the game is not held ($C36E0C, set while
  any message window, menu or the copy-protection screen is up: the belt's time stops then). It sets flags in
  $C36E0E: bit 4 at 75, 50, 25 and 0 (a quarter day), bits 3 and 5 at 50 (midday), bits 3 and 4 and the new-day
  flag $C36E0D at 0. **A day is 100 frames, 2 seconds.**
- The screen loops (main view F_c1a1dc, sector view F_c1a502, fleets F_c1aec4) call F_c1c4e6 each pass (a pass
  waits 2 frames and draws, about 4.2 frames in the main view). Each call does:
  - **one turn of the asteroid movement round** (F_c1b444), whatever the flags: measured 24 turns in about 100
    frames in the main view, so each asteroid moves about once a day (the remake: a turn every 100/24 frames, or
    each asteroid once a day);
  - each quarter day (bit 4): the magnetic storm's countdown $C36E08, or else the fleets' navigation (F_c154d2 on
    the two fleet lists); every 32 quarter days (8 days) the **sensor discovery** (F_c1bd92);
  - at midday (bit 5): F_c220de, the comet (F_c1b05c), F_c207f4, every 8th day F_c1c93a, F_c1ca0e, **the random
    events** (F_c1de40), the end-of-war countdown $C368B9, the Imperial transporter (F_c1e53c);
  - on a new day (F_c1c8c0: the day $C36E0F counts 1..99, then the year $C36E10 + 1 and the day 1; the date
    text at $C36E12 "E2.380.01" kept in step): F_c220de, the comet again (so it moves 2 a day), F_c1da20, every
    colony's buildings (F_c1c756), F_c20798, five day countdowns ($C36E0B, $C36E24-27), every 6 days F_c17e2a,
    **the meteor shower's countdown** $C36E0A (F_c1e426 when it ends), **the start nullifier's countdown**
    $C36E09 (254 days: then the first asteroid keeps its hold only if it has a gravity nullifier), every 21 days
    **the collision warning** (F_c1b340), every 32 days the **stasis release** (each asteroid in stasis leaves it
    with chance 30 in 100), on day 1 of each year the ore prices (F_c1e4c4).
- Single player: the original's rule is that a message window stops time ($C36E0C); the sector view and the
  other screens run it on.

## The random generator

F_c095b4: three state bytes ($C09605-7) shifted through the extend flag; the answer is the word at $C09606 modulo
d0 by a signed 16-bit division (`divs.w`): d0 is read as a signed word, an overflow answers 0, and a "negative" d0
(a high word below a low one in a table) gives the remainder of division by its magnitude. Literal:
`OriginalRandom` in tools/reference/belt.mjs. Seeded at the start (F_c0cfa2) from a counter running while the
title waits (so a scripted boot gives the same belt every time). Saved and restored around some screens
(F_c1ad0a: the star field uses its own draws and puts the state back).

## The sector

- 320 x 200 positions, whole pixels plus a fraction in 1/256 (`x`, `y` at +$1A/+$1C, fractions +$1E/+$20).
- **40 sectors** of 40 x 40 (8 across, 5 down), numbered 1-40, their centres in $C27C1A (`belt.json` `sectors`):
  the scouts' "GO TO SECTOR n" and "EXPLORE SPACE" target a sector's centre (ship +$23 the sector number).
- **24 directions** ($C2807A, `directions`): (dx, dy) in 1/256 pixel a step, not of one length: (0,-8),
  (8,-24), (8,-16), (8,-8), (16,-8), (24,-8), (8,0), ... clockwise from up. A 25th, (257, 257), is read past the
  end by spawn region 1 (below).
- **Speeds** ($C280DA, 16 bytes: 1,1,1,1,1,1,2,2,2,2,2,3,4,4,3,3): an asteroid makes speed + 1 steps a move;
  speed 255 (-1) is stationary. The engines window sets -1..4 (shown as 0-5).
- **40 spawn regions** ($C27DFA, 16 bytes each, `spawnRegions`): a 40 x 40 box that must hold no asteroid, the
  point an asteroid appears at, 8 directions to pick from. Regions 0-21 are on the top, bottom and left edges
  (15-21 repeat 0, 1, 10, 14, 13, 12, 11), 22-39 inside (a 6 x 3 grid from x 40, y 40). **A load-time overwrite**:
  F_c0ab72 copies 28 words into the 24-record asteroid-kind table $C27D0A, so the last four land in this table:
  region 0's first two directions become 0 and 20, region 1's box y 22 and directions 5-6 become 0 and 24 (past the
  table, (257, 257)), region 2's point y 24. `belt.json` holds the regions as the game uses them.
- **Asteroid kinds** by asteroid number 0-23 ($C27D0A, `asteroidKinds`): the radius (6-10) and its square (the
  collision test) and the picture's height in the sector view (filled at load from the graphics records).

## The asteroid record

24 slots of $2EE bytes at *$C08F02 (allocated). The slot index also picks the asteroid's surface (below), its
building list (*$C08EFA + slot * $578: 100 records of 14 bytes) and its building counts (*$C08F16 + slot * $50:
a word per building type 1-40). F_c1c28e answers all three (a6 surface, a5 buildings, a4 counts).

| offset | size | meaning |
| --- | --- | --- |
| +$00, +$08, +$10 | lists | three lists of objects at the asteroid (ships in orbit, ships landed, and a third: satellites or missiles; all destroyed with it) |
| +$18 | byte | speed (steps a move = speed + 1); 255 stationary |
| +$19 | byte | the asteroid's number 0-23 (unique: a bit each in $C36804); 255 the slot is free |
| +$1A, +$1C | word | x, y in the sector |
| +$1E, +$20 | word | x and y fractions (1/256) |
| +$23 | byte | direction 0-23 |
| +$24 | word | the sector-view picture's height (by number) |
| +$26 | word | radius squared (by number) |
| +$28 | 12 | the name, "AST:" three letters "-" three digits, 0-ended (renaming writes here) |
| +$38, +$3A | word | velocity (dx, dy) of the direction |
| +$3C | 10 words | ore deposits, SELENIUM ... NEXOS (texts 107-116) |
| +$50 | word | cleared on the first asteroid (unknown) |
| +$51 | byte | radiation (events +1) |
| +$54, +$56, +$57 | | +$54 rises 2 a day for each of air, food, water short (unrest?), the security centre takes 100 off; +$57 a countdown |
| +$59 | byte | bits 0-1 owner (0 none, 1 alien, 3 the player's colony; $33 is or-ed in when a colony builds), bit 2 gravity nullifier active, bit 3 driven by engines (alien; exempt from holds), bit 4 known to the player, bit 5 (set with a colony, meaning unread), bit 6 alien, bit 7 in stasis |
| +$5A | byte | bit 0 and 7 alien states, bit 1 held by a nullifier, bit 2 virus outbreak, bit 3 colony with a ... (counted by F_c1b1f0), bit 4 cloak generator (scenario 6 outposts), bit 5 surface changed (redraw), bit 6 |
| +$5B | byte | bit 0 collision-warning latch (one warning a pair a round), bit 1 alien homing, bits 3-4 alien |
| +$5C | byte | the colony's status bits worked out daily (F_c1d6..) |
| +$60, +$61 | byte | (unknown; +$61 halves power for a time) |
| +$B6.. | | colony sub-records (F_c1c93a) |
| +$CA | word | a colony value (the Imperial transporter's warp gate opens over the colony with the most; meaning unread) |
| +$2AC | word | population |
| +$2AE, +$2B0 | word | (people-related, unknown) |
| +$2B4 | word | 500 on the first asteroid, 80 the alien home, 40 the outposts; cleared when the C.P.U. completes (meaning unknown) |
| +$2B6/+$2B8/+$2BA | word | power made / used / stored |
| +$2BC/+$2BE/+$2C0 | word | air made / used / stored |
| +$2C2/+$2C4/+$2C6 | word | food made / used / stored |
| +$2C8/+$2CA/+$2CC | word | water made / used / stored |
| +$2CE | word | power failures (buildings without power): 1 stops the engines window, 3 the nullifier (and turns it off daily), 11 the yards, 12 the large sensor range, 23-25 stop food, water, air |
| +$2D0 | word | alien colony value |
| +$2D2, +$2D4, +$2D6 | word | air, food, water from the C.P.U. (300, 250, 250 when it completes, each - 1 a day; production = C.P.U.s x these) |
| +$2D8, +$2DA | | a countdown and a long cleared with it (F_c1b444: 20 or more clears at once) |
| +$2DE.. +$2EA | | the colony's yards/orders (another topic) |

The survey state, the stasis time, the asteroid's engines and the nullifier are bits above and building counts;
there is no separate "surveyed" flag found (the GEOLOGICAL SURVEY screen keys on the scout's survey report).

## The surface

- **Fixed, not generated.** $C295A0 holds 24 surfaces in the program's data, one per slot, 17 columns x 33 rows of
  4 bytes ($8C4 bytes each): an isometric diamond (rows are staggered; the screen-cell map $C24072 turns screen
  cells into cell offsets). An asteroid takes the surface of the slot it lands in. `belt.json` `surfaces`.
- The first word: low 4 bits the edge piece (0 inside, 1-13 the rim's pieces), bit 8 "far from the edge",
  bits 4-5 a building's damage picture (0-3), bit 7 a screen generator's cover (F_c1dd96).
- The second word: the tile. 0 space; 45-47 bare ground, chosen at random at the start of a game (F_c0cda2 and
  F_c0aa26 rebuild every tile that is a building or 61 and over as 45 + random(3)); 48-60 rocks and craters. With
  bit 15 a building stands there (bit 14 while it is being built, the low bits its index in the building list).
- **Building** (F_c0f372, the site test F_c0f346): space -> "YOU CANNOT BUILD IN SPACE!" (65); a building there ->
  nothing; tile 45-47 -> free; anything else -> "YOUR SITE IS OBSTRUCTED." (64). Types 21-26 (C.P.U., seismic
  penetrator, asteroid engines, powerplant, command centre, construction yard) take 4 cells (the cell, the next
  row's two neighbours and the one below), all tested. The landing pad (27) needs bit 8 of its cell, else "LANDING
  PAD TOO NEAR EDGE OF ASTEROID!" (284). A construction yard needs one of 64 yard slots (else text 165). At most
  100 buildings an asteroid (text 448). The cost (table $C24D9C, 10 bytes a type: name text, description text,
  cost, armour, build time, damage pictures) comes from the building fund $C36820.
- A building completes (F_c1c35e, daily): its state counts down; the damage picture follows the remaining time
  in quarters; at 0 the counts go up and some types act: 21 C.P.U. (population 50, reserves 300/250/250: the colony
  is established), 40 security centre, 11 screen generator, 25 command centre, 13 gravity nullifier (bit 2 on).
- When an asteroid is destroyed (F_c1b81e) its surface keeps its shape: buildings are cleared and their tiles set
  back to 45.

## Movement and collisions (the round, F_c1b444)

Each turn (about 24 a day):

1. Nothing if $C25E6B. With no asteroids, only step 6.
2. The cursor moves to the next slot; past slot 23 it returns to 0 and **the holds are worked out** (F_c1b2be):
   every asteroid with a nullifier active (+$59 bit 2) is held, and so is every other live asteroid not in stasis,
   not engine-driven and not already held, closer than **45** (the distance below) to it.
3. If the slot is live and not in stasis: the countdown +$2D8 (20 or more: cleared; else - 1, clearing +$2DA at 0).
4. If its speed is not 255: speed + 1 **steps** (F_c1b6d2): nothing if $C36A52, the slot is free, in stasis or held;
   x fraction + dx: below 0 add 256 and x - 1, 256 or more subtract 256 and x + 1 (once, so direction 24's
   fraction creeps up a step at a time); the same for y. **It leaves the sector** when x <= 0 or x >= 312 or
   y < 0 or y >= 200: destroyed, with "A COLONY ASTEROID HAS COLLIDED WITH ANOTHER ASTEROID!" (277) if it was a
   colony.
5. **Collision** (F_c1b754, even when stationary): against every other live asteroid, dx^2 + dy^2 (whole pixels)
   below radius^2 + radius^2: both destroyed (277 for each colony).
6. If anything was destroyed since the last time ($C369C2, set by every destruction, missiles included):
   random(4) - 1 asteroids (none to three) try to arrive (F_c1b7be: each F_c1b4dc in a region 0-21, the edges).

Distance (F_c1a4de): the whole square root of dx^2 + dy^2 by Newton's method from 16 (at most 11 rounds), the
square taken as 65535 when 65536 or more. Literal in the reference.

**The comet** (event 16/22, F_c1e274 and F_c1b05c): if none is crossing, it starts at x = -32, y = 8 +
random(180), and moves 1 right at midday and at the new day; past x 320 it is gone. It hits an asteroid when
x + 32 equals the asteroid's x - 8 and |(y - 8) - asteroid y| < 8: the asteroid is destroyed ("A COLONY ASTEROID
HAS BEEN OBLITERATED BY A COMET!", 72, for a colony). Its picture: graphics records $83-$86 cycled.

**The collision warning** (F_c1b340, every 21 days): for each colony of the player's without a nullifier active
and not held, the first other live asteroid within **26** that has no nullifier, is not held and not yet latched:
"COLLISION WARNING!! ASTEROID IN PROXIMITY OF COLONY ASTEROID:" (290) naming the colony; the other asteroid becomes
known; both latched until the end of that pass.

**Engines** (F_c120fe, the colony needs asteroid engines and no power failure): speed -1..4 with the arrows, a
direction by clicking the nearest of 24 points on the dial; on leaving, the velocity of the direction and the
fractions cleared. They draw power: speed + 2 each (F_c1d88c). The alien's engines (scenario 4 and others: +$59 bit
3) steer at speed 7 toward the nearest colony (F_c1b178 picks the direction from a table at $C2859E by |dx|/8,
|dy|/8).

**Gravity nullifier** (type 13): toggled ACTIVE/INACTIVE in its window (F_c1202c, needs fewer than 3 power
failures); daily it turns off with 3 or more power failures; it uses 4 power when active.

**Stasis** (+$59 bit 7, the stasis missile): no movement, no building ("THIS ASTEROID IS IN A STASIS FIELD.", 105);
released every 32 days with chance 30/100.

## Asteroids appearing and their names (F_c1b4f6)

Given a spawn region: if any live asteroid lies in its box (x in [bx, bx+40), y in [by, by+40)) nothing appears
(the routine answers that asteroid). Else, in the first free slot (the record cleared), in this order of draws:
x = point x + random(16) - 8 (clamped 0..319), y likewise (0..199); direction = the region's directions[random(8)];
speed = speeds[random(16)]; the number = random(24), stepping down (wrapping 0 -> 23) to the first unused;
the name **"AST:" + 3 x (A + random(26)) + "-" + 3 x (0 + random(10))**; owner none; the count + 1; then the ore
deposits (F_c1b698): for each of the 10 ores, if random(100) < chance, low + random(high - low + 1) (signed
division: SELENIUM's 500..100 gives 500 + random-remainder-of-399, 500..898).

| ore | chance | low | high |
| --- | --- | --- | --- |
| SELENIUM | 80 | 500 | 100 (500..898) |
| ASTEROS | 80 | 250 | 500 |
| BARIUM | 60 | 250 | 500 |
| CRYSTALITE | 80 | 250 | 750 |
| QUAZINC | 70 | 10 | 100 |
| BYTANIUM | 50 | 10 | 100 |
| KORELLIUM | 50 | 1 | 50 |
| DRAGONIUM | 50 | 10 | 100 |
| TRAXIUM | 30 | 1 | 10 |
| NEXOS | 20 | 1 | 6 |

Random appearance (F_c1b4dc): none if 24 exist; region random(22), plus 18 at the start of a game (regions 18-39).

**Discovery** (F_c1bd92, every 8 days): the sensor cover is drawn into a 320 x 200 bitmap (F_c1ab82): each colony
of the player's puts the small shape (64 x 43, offset -32, -22) if it has 12 or more power failures or neither a
sensor array nor IMPROVED SENSORS, else the large one (96 x 87, offset -48, -44) (`sensorRanges`). Each live
asteroid not known whose position is covered becomes known with "SENSORS REPORT DISCOVERY OF A NEW ASTEROID AND
HAVE NAMED IT:" (289) and a **bonus of 5000**, or, for an alien asteroid, "... OF AN ALIEN ASTEROID ..." (308) and
**10000** (except scenario 6's main asteroid while its cloak stands). One discovery a pass (the routine returns
after the first).

**Scouts exploring** (F_c15dd0, twice a day while flying to a sector's centre): the first sector box (centre
+-20) holding the scout; every live asteroid in it neither owned by the player, known, nor flagged ($59 & $32) is
made known and counted; on finding any (or arriving) the scout turns back, and the report "A SCOUT REPORTS FINDING 1
ASTEROID." (73) or "... x ASTEROIDS." (74) pays **5000 an asteroid**.

**Renaming** (text 312, 218): writes the name at +$28 (11 characters); the window was not read.

## The start of a game

F_c0cb72 (the setup screen's END, "NOW LOADING STAR CHARTS FOR AN UNEXPLORED REGION OF SECTOR K240", 600): the
scenario chosen (1 if none) is loaded (F_c0cd92: the race's files), the state reset (F_c0cda2), the belt made
(F_c0aa26), then the briefing: "YOU ARE GIVEN THE FOLLOWING EQUIPMENT:" (223) and the race's equipment (marked
owned), "LAST MINUTE INTELLIGENCE..." (547) and the race's text (540 + scenario), "PRESS A MOUSE BUTTON".

The reset (F_c0cda2): money 250000; the Imperial transporter in 150 days; the date E2.380.01; the start nullifier
254 days; the random-event countdown 1 day and the forced event 1 (that is event 0, nothing); every surface's
building tiles back to bare ground; every slot free; the F-key building choices (30, 1, 15, 9, 27, 5, 2, 7, 26, 25).

The belt (F_c0aa26), with draws in this order:
1. every surface tile with bit 15 rebuilt (none on a fresh start);
2. row = random(17); **the player's asteroid** appears in region 22 + row (always succeeds: the field is empty);
   it becomes the current and home asteroid: owner 3 with bits $37 (colony, nullifier active, known), speed 255
   (stationary), +$2B4 = 500, the ores [250, 300, 300, 100, 50, 50, 25, 28, 0, 0];
3. a C.P.U. placed (F_c0fa6c, type 21) at 1 day from done, and a transporter (ship type $37) at the asteroid;
4. **the alien's home**: the region alienHomeRegions[row][random(8)] (F_c1b4f6; the pointer to the next entry is
   kept for scenario 6's outposts); if that region's box is occupied the asteroid there becomes the home;
5. the scenario's flags and number from the race's data file; the alien set up (F_c200c6, below);
6. 16 random appearances in regions 18-39 (occupied boxes skip: 11 succeed in the scripted boot).

The alien home (F_c200c6): stationary, +$59 = $45 (owner 1, nullifier active, alien), +$2B4 = 80, power used /
stored and air made from the race file's header; then per scenario (table $C20128; `alienStart` in
`scenarios.json`): building layouts placed (F_c204b0: 4 building types from the race file's layout table, each
placed if under its most, or beyond with the race's chance) and units made (F_c21a9c, object types $3C-$4B):

| scenario | layouts | units | other |
| --- | --- | --- | --- |
| 1 | 1, 3, 7 | $3F, $42 | first event 17 (reinforcements) in 60 days, money 400000 |
| 2 | 1, 0 | $42, $3F, 6 x $3D, 4 x $3E | first event 17 in 60 days, money 300000 |
| 3 | 1, 4, 2 | $3F, $42, $42, $43, 5 x $3D | |
| 4 | 1, 2 | $3F, $42, $40, $41 | |
| 5 | 1, 2, 5 | $42 | |
| 6 | 0, 1, 2 | $41, 5 x $3C | two outposts in the next two regions of the row: each stationary alien, +$2B4 40, layouts 0, 1, 4 x $3C, cloak bit (+$5A bit 4) and unit $4B |

## The scenarios and their files

The choice screen (F_c0d0e0, "SELECT 'ALIEN' AND CHOOSE A SCENARIO...", 69) cycles the scenarios 1-6, showing the
race's portrait and turning planet and four texts. Scenario number = the order; the files:

| scenario | race (texts) | home | difficulty | portrait | planet | data | equipment | intelligence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | KLL-KP-QUA (438) | TAU CETI III | EASY | alienp5 | planet3 | a1data1-4 | GRAVITY NULLIFIER | 541 the pattern |
| 2 | LAK'MAJ'TRAAL (ORE-EATERS) (431) | M53 GALAXY | EASY | alienp3 | planet5 | a2data | GRAVITY NULLIFIER | 542 taking over |
| 3 | AX-ZILANTH'S (427) | BETA HYDRAE IV | MEDIUM | alienp2 | planet1 | a3data | GRAVITY NULLIFIER, SHIELD X40, SOLAR MATRIX | 543 positions |
| 4 | TYLARAN EMPIRE (442) | DENEB MIRA III | MEDIUM | alienp6 | planet6 | a4data | ASTEROID TRACKER, MISSILE GUIDANCE SYSTEM, POWERPLANT | 544 engines |
| 5 | THE RIGELLIAN CONFEDERATION (434) | RIGEL SYSTEM | HARD | alienp4 | planet4 | a5data | BUILDING ARMOUR, CONSTRUCTION DROIDS | 545 spy sensors |
| 6 | SWIXARANS (445) | CORE SYSTEMS | HARD | alienp1 | planet2 | a6data | CONSTRUCTION DROIDS, PLASMA TURRET, SCREEN GENERATOR | 546 cloaking |

(Equipment: Sci-Tek catalogue records at $C23C32, 10 bytes: name text, description text, page, slot, price.)

**scenario/planet<n>.mgl** (packed; the turning planet): 16 frames, each `frameBytes` = 3 planes of h rows x 8
bytes: bitplane 0, bitplane 1, then the mask. Record $C23A0A by scenario: mask offset (2 x 8h), height, frame
bytes, x, y on the screen, colours 1-2. Blitted cookie-cut 64 wide (F_c0d3e4), its third plane from a blank area:
colour numbers 0-3; the frames advance as the choice screen loops.

**scenario/alienp<n>.mgl** (packed; the portrait): 3 bitplanes then the mask, each h rows x w words. Record
$C23A9A: mask offset, height, width in words, x, y, colours 3-7 (written to the screen's colours 3-7). Blitted
cookie-cut (F_c0d4ba) with its fourth plane from the screen's own fourth plane (the hologram background shows
through in colours 8-15). The planet and portrait are exported as `races/<race>-planet.png` (the 16 frames side by
side) and `races/<race>-portrait.png`, colour numbers with 255 outside the mask.

**aliens/a<n>data1** (610 bytes, raw, to $C26A02): 61 graphics records of 10 bytes (two pointers into
a<n>data2 relocated by F_c0ad4a by the five offsets at chip $30904 + 24 x (scenario - 1), a word): the alien's
building pictures (32, 16, 2 and 11 records). **a<n>data2** (raw, to *$C08EE2): those pictures. **a<n>data3** (raw,
to chip $168EC): 40 records of 10 bytes relocated by +$190 (the pictures following the table): the alien's
ships and units in the sector and in orbit. **a<n>data4.bin** (1928 bytes, raw, to $C28CB4: "the scenario"):

| offset | meaning |
| --- | --- |
| 0 | long: $768, made a pointer to +$768 (the tail table) |
| 4 | the scenario number (to $C368B6) |
| 6-$9 | AI parameters (60/70/50 and 0) |
| $A, $C, $E | the home's power used, power stored, air made |
| $10 | chance in 100 a layout building is built past its most |
| $12-$1F | AI parameters (read by the alien routines F_c1f..-F_c22..: $C28CC6 .. $C28CD4) |
| $21 | flags (to $C36E41; bit 2 the cloak, scenario 6) |
| $22 | 40 building records of 10 bytes, types 80-119 (the game's building table continues here, $C250B2): name text, second text, cells (1 or 4), most (bit 7: never past it), armour, build time, damage pictures, last |
| $1B2 | 8 layouts of 4 building types (F_c204b0) |
| $1F2 | 66 bytes (AI tables, $C28EA6..; not read) |
| $234 | 96 words copied to $C27004 (AI) |
| $2F4 | 64 + 2 + 5 records of 16 bytes: two chip pointers relocated by $2EC12 and two words (the alien's object pictures and animation) |
| $768 | 32 bytes: a byte table (1,1,1,1,2,2,3,3,4,4,5,-6,-1,6,-3,7,5,4,3,2,1,0,-2,0...) the alien's ... |

The AI parameters belong with the alien helper; `scenarios.json` keeps them as `headerWords` and `tables`.

## The random events (F_c1de40, daily at midday)

A countdown ($C36E06, days): when it reaches 0, if no transporter (ship type $37) exists the next event is forced
to 20 (a new transporter); the countdown is set to **60 + random(140)** days; the event is the forced one ($C36E07
- 1) if any, else **random(24)**. Until the manual's code has been given ($C238C8) the first trigger runs the
copy-protection screen instead (and sets the countdown to 10 + random(30); the forced event waits). A failed code
destroys the program. The remake skips the protection; to match timings, treat the first trigger as no event. The
draws, in order (checks.md): the countdown's random(140), the event's random(24) unless forced, then for the screen
random(30) and its place in the manual random(100).

Each number 0-23 has chance 1/24 (comet, more ore and reinforcements appear twice: 2/24). Targets "a random
colony" are random(n) among the player's colonies (F_c1df8c); with none the event does nothing.

| n | event | text | effect |
| --- | --- | --- | --- |
| 0 | nothing | | |
| 1 | magnetic storm | 293 | $C36E08 = (random(80) + 20) x 2 quarter days: deep-space ships do not navigate |
| 2 | scout lost | 294 | the first scout (ship type 4) in the fleet list destroyed |
| 3 | radiation leak | 295 | a random colony: radiation + 1 |
| 4 | solar flare | 296 | all 24 slots: radiation + 1 |
| 5 | alien asteroid found | 297 | the last alien asteroid not yet known becomes known; bonus 10000 (scenario 6: not the cloaked home) |
| 6, 21 | more ore | 298 | a random colony: ores 1-8 each + random(200, 200, 200, 100, 50, 50, 20, 10) |
| 7 | less ore | 299 | with 2+ colonies, a random one: ores 1-8 each - random(half those), not below 0 |
| 8 | powerplant burnout | 300 | a random powerplant (type 24) of the player's destroyed; radiation + 1 |
| 9 | gravitational anomaly | 301 | a random asteroid engines (type 23) destroyed; radiation + 1 |
| 10 | pressure valve | 302 | a random colony: air store 0 |
| 11 | ruptured pipeline | 303 | a random colony: water store 0 |
| 12 | computer failure | 304 | a random colony: power store 0 |
| 13 | gravitational vortex | 305 | all 24 slots: direction random(24), its velocity, speed speeds[random(16)] (stationary asteroids start moving) |
| 14 | virus outbreak | 306 | a random colony, if (population + 50) / 100 > its medical centres: virus (+$5A bit 2) |
| 15 | bribe | 309 | bonus (random(10) + 1) x 10000 |
| 16, 22 | comet | (558) | a comet, if none |
| 17, 23 | reinforcements | 331 | a random colony: 6 + random(6) ships (the loop counts down to 0), each of types 2, 3, 4, $35, $36 at random with fittings drawn (`F_c17402`: random(8), then random(16) but 8 and 9), arriving from near a point at the top (x random(300) + random(8) - 4, y random(8)) |
| 18 | meteor shower | 332 | a random colony; in 7 days 5 + random(15) meteors fall on it (F_c1e426) |
| 19 | ore prices fixed | 335 | 3 + random(4) times: a random ore's price held for 2 + random(4) years |
| 20 | new transporter | 287 | a random colony: a transporter (type $37) arrives |

Messages go through F_c11978 (d0 text, d1 the asteroid named, d2 a bonus added to the money $C3681C, d3 1 normal /
5 alien discovery / 6 loud, d4 a speech number) or are queued by F_c11926 (shown 70 passes later). Other dated
happenings that are not this table: the Imperial transporter every 150 + 10 x random(20) days (338, 339, 341:
another topic), security reports (342-353), population warnings (259, 355, 449, 450).

## Checked against the original

- `OriginalRandom` against the game's own routine run in the kit's 68000 machine: 240 draws agree
  (`tools/reference/random_check.py`, then `node tools/reference/belt.mjs --check-random build/random-check.json`).
- The scripted boot (scenario 1) stopped at F_c0aa26 (state e5 f8 09 f6): random(17) = 1 and `appear` in region 23
  give AST:OHC-955, number 7, at (106, 66), direction 6, as the game made. Stopped before the 16 random appearances
  (state e5 e7 d6 b6, with the two homes placed): `appearAtRandom` x 16 gives exactly the game's 11 asteroids
  (slots 2-12: names, numbers, positions, directions, speeds and all ten deposits).
- Over 10 days asteroids moved 10 moves each (speed 2: 30 steps; speed 3: 40 steps); the cursor turns about once
  every 4.2 frames in the main view. The holds (+$5A bit 1) at day 29 matched the distance-45 rule.
- The load-time overwrite of the spawn table: seen in memory.

## Unknown

- The exact pass rate of the movement round in each screen (the remake should pick one turn per 100/24 frames).
- Several record fields (+$50, +$2AE, +$2B0, +$2B4, +$2D8/+$2DA, +$5A bits 0/3/6/7, +$5B bits) and the three
  object lists' exact roles; the renaming window; meteors' damage (F_c1e426 onward); the alien AI parameters in
  a<n>data4 (another topic).
- The surface screen-cell map ($C24072) for drawing the isometric grid (the client's topic).
