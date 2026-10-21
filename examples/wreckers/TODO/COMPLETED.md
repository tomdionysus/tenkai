# Wreckers on Tenkai: completed

The record of what was found in the original and what was built, by date. The notes per subject in `notes/` hold
the detail; `notes/sources/<Class>.md` links each class's rules to the original's routines; `tools/names.txt` names
the addresses.

## The reverse engineering, up to 1.0.0 (2026-10-11)

The goal: a remake, not an emulation, from the original's graphics, sound, maps and rules, recovered from the Amiga
version; and a better Tenkai, with whatever an isometric game needs added to `lib/` as general features that leave
the 2D games working as they do. The general tooling (disk reading, a recursive-descent disassembler, unpackers, a
small emulated Amiga: Musashi 68000, copper, bitplanes, blitter, trapped disk loaders, save states, coverage,
profiling, watchpoints) is the Amiga kit, kept apart from this game; the game runs in it from boot through the
title, commander selection and play.

### The disk

`Wreckers (1991)(Audiogenic)[cr CLS].adf`, a cracked copy, no AmigaDOS file system: everything is read by sector.

- Bootblock: loads 0x2800 bytes from disk offset 0x400 to `$40000` and calls it (the cracker's intro,
  ByteKiller-packed, "TETRAGON" signature); then 0x8C00 bytes from 0x3EC00 into chip memory, disables the system
  and jumps there.
- Title program: copies 0x8158 bytes of itself to `$440` and runs there (loading screen, title pictures, credits,
  music) through its own sector loader (`$7D16`, standard MFM, able to write too) and a ByteKiller 1.3 unpacker with
  checksum (`$54A`). Its file table at `$6F6` (start sector, count, load address):

  | File | Sectors | To | Contents |
  |---|---|---|---|
  | 0 | 182-231 | `$AFB2` | title picture, 320 by 200, 16 colours (ByteKiller) |
  | 1 | 593-622 | `$AFB2` | second picture, the station in space (ByteKiller) |
  | 2 | 232-486 | `$4F480` | the main program: a self-unpacking LZ format, 233,766 bytes to `$7DC`, run at `$800` |
  | 3 | 754-863 | `$140B2` | music player and music |
  | 4, 5 | 142-181, 22-101 | `$25482` | preloaded only on machines with more than 512 KB |

- Main program (`$7DC` to `$398F2`): hand-written assembly (no `link`/`unlk` frames, no C library), about 65 KB of
  code and 170 KB of data. Its own file table at `$244D8`: the interior tile set (sectors 22-101, ByteKiller, to
  `$3808A`), sectors 102-141 to `$5E81C`, sectors 142-181 to `$3808A`, sectors 624-753 to `$4C12A`. Unaccounted
  for: sectors 487-592, 623, and 864 on (filler, by the look of them).
- The program still holds its assembler's symbol table: 477 names at `$37EEC-$39902` (`seqproc` for `F_1D72`,
  `place_ef` for `F_1C68`, `collisio`, `fix_hero`...), now in `tools/names.txt`.
- The disassembly: `build/game.bin` run through the kit's `rd.py` (`7dc 800 1aec 1196`, with the coverage and the
  names), routine labels `F_xxxx`, branch labels `L_xxxx`, callers listed after each routine, data regions with
  detected routine tables; split by address range into `listings/game/`.

### How the station is modelled

The original keeps two models of the station, one for drawing and one for the game; that split is what the remake
and Tenkai carry.

Drawing, a flat map of pre-drawn isometric tiles:

- 256 tiles of 32 by 16 pixels, four bitplanes, at `$3808A`; a tile row is four longwords, one per 8-pixel column.
- The map: 128 by 128 tiles at `$4808A`, one byte each: a 4,096 by 2,048 pixel picture of the whole interior, both
  decks in one plane (the upper deck in the top half, the lower about 900 pixels below). The isometric look is all
  in the art.
- The renderer (`F_506E`) draws an 8 by 9 tile window (256 pixels wide) into a back buffer with bitplanes
  interleaved by word, 160 bytes a line, with `movep`; horizontal scrolling is coarse, 8 pixels, by four routine
  variants (`$505E`) drawing a whole tile or its last 24, 16 or 8 pixels at the left edge. `F_16B0` copies the back
  buffer to the screen.
- Changing scenery (`F_1F7A`): doors and the like are shown by patching the map from a table of (offset, tile) pairs
  at `$2954`.
- Camera (`F_0C46`): scroll x = player screen x - 120 rounded down to 8; scroll y = player screen y - 96.

The game, world coordinates, zones and typed rectangles:

- Every character has X, Y and Z (height). The lower deck is at Z 0, the upper at Z 896 (`$380`); Z 792 or more
  counts as the upper deck.
- Projection (`F_2440`): screen x = 2(Y - X + 1024), screen y = 3072 - X - Y - Z, in map pixels (2:1; one unit of
  height is one pixel). `F_2468` is the inverse from a screen position and a height.
- Zones (`F_2490`): each deck has 17 rectangles in X and Y (`$2D60` upper, `$2E0A` lower), each naming one of 34
  zones (rooms and corridors); a character's zone is kept in its record.
- Collision (`F_24F4`): each zone has a list of typed rectangles (pointers at `$44EA`; 222 in all); a move into one
  runs the type's handler (32 types, table `$2562`); outside every rectangle a move is free. The first rectangle at
  a point decides (a hatch sits inside a wall rectangle). Characters block each other within 4 units in X and Y
  and 32 in Z (`F_2B2A`). A handler's result is the zero flag: set lets the move happen.

  | Type | Handler | What it does |
  |---|---|---|
  | 0 (176) | `F_28BE` | Wall: stops the player; other characters turn. |
  | 1, 3-11 (1 each) | `F_2918`-`F_294E`, `L_297C` | The ten lift stops (stop 0 is type 1, stops 1-9 types 3-11). Never in the way; standing still in one 24 ticks boards the car when it is at that end; the door tile shows open while he waits (table `$2954`). |
  | 2 (4) | `F_2818` | The Battlepod bay doors: with power (`$1018C`) above $80 they open (`F_283C`) and the officer goes to the Battlepod; otherwise "POWER LEVELS ARE TOO LOW TO DRIVE BATTLEPOD". |
  | 12 (1) | `F_27EC` | The Droid Factory: with power above $80 the construction screen (mode 4); otherwise "CONSTRUCTION MODULE SHUT DOWN UNTIL POWER LEVELS INCREASE". |
  | 13-16 (1 each) | `F_27AE` | The consoles of bulb rooms 0-3, used facing +X: mode 5, tuning the bulb. |
  | 17 (13), 18 (2) | `F_276C`, `F_2770` | Consoles: in the way; eight pushes in a row by the player facing them (animation 1, respectively 0) open the console screen (`$1E822`); one shared push counter (`$27AC`), reset by a push that does not count. |
  | 19 (8) | `F_274E` | The hatches of the four Battlepod bays and the eight airlocks (doors at `$6262`): centres the officer and opens the door; he walks in and goes to the Battlepod or outside. |
  | 20-27 | | Re-entry points, in the outside zones only: the original comes back in through the airlock it left by. |
  | 28 | `F_25FE` | Cryogenic pods, set at run time on empty pods: standing still 16 ticks puts the officer to sleep there. |
  | 30, 31 | `F_2A78`, `F_2A92` | The floor of the elevator shaft: only while boarding or riding. |

- Movement is scripted: a character's (animation, direction) picks a script (table `$333E`), a list of 8-byte steps
  (a change in X, Y and Z, and the frame); each step is tried at a candidate position (`$5C9EE`) through the
  collision test (`F_23FE`) and taken only if allowed; a script's end can trigger an event (table `$2EB4`).
- Four directions along the isometric axes; the joystick's diagonals fold onto them (table `$CB8`): "up" is +X,
  "left" is -Y.
- Characters: up to 19 records of 40 bytes from `$25F30`, the player first: type, state flags, direction, animation
  and step, X, Y, Z, screen position, current script, zone. Record +0 is an identity: 0 the officer under control,
  1 to 10 droids (class in `$101A4`), 11 to 13 the three commanders' jelly monsters, 14 and up plasmodians.

### The screen

- One 320 by 200 screen of four bitplanes at `$70000`, planes 8,000 bytes apart, holds the HUD and the view; the
  copper list (`$37EEC`) sets the planes, points sprites 0 and 1 at the mouse pointer (`$1BD2`, `$1C1A`) and raises
  a copper interrupt at line 204 that paces the game. The game's logic runs about 11 ticks a second under load, 14
  when quiet.
- The view is 256 by 128 at (32, 7); `F_16B0` copies lines 0 to 134 of the back buffer (columns 0 to 288 for the
  first 44 lines, 32 to 288 after). The camera holds the officer 120 pixels across and 96 down from the view's
  top left.
- The frame and score box over the view are drawn each frame (`F_B22A`, `F_FCDE`, after the sprites); the HUD below
  is static but for its gauges. `remake/data/hud.png` is the screen outside the view plus the overlay pixels inside
  it, found as the pixels unchanged across eight screens taken at different places; it was cut by hand and has no
  tool. In the emulator the play display is lines 25-224 of its 256-line frame.
- Text offsets in the screen buffer: 160 bytes a line, 8 bytes per 16 pixels (x = (b >> 3) x 16 + (b & 1) x 8).

### Characters and objects on screen

- Occlusion by occluders (`F_136C2`, `F_13846`): each zone has a list (`$13B3A`, 404 records of 16 bytes) of a map
  rectangle, X and Y thresholds and a mask shape (`$15870`, a grid of 16-pixel cells two to a byte, from 32 by 16
  patterns at `$15B5E` whose 0 bits hide). A character in that zone whose sprite overlaps the rectangle and who
  stands beyond the thresholds (X > tx and Y > ty; 0 is always) has the mask cut from its sprite before it is drawn;
  nothing is redrawn after the sprites. `tools/occluders.py` renders the masks over the map: they sit on the near
  walls, railings and arch legs. (An early reading said there was no occlusion; its trace had the officer where
  nothing covered him.) The cryo pods' own occluders (`$1410C + 16p`) are switched off while a pod is open by bit
  14 of the record's x0.
- Depth order (`F_A6D6`): farthest first by X + Y over three lists: the 19 characters, 32 projectiles (`$19C20`, 14
  bytes each) and 5 objects (`$1C400`, 16 bytes each); a car is taken before a character at the same X + Y.
- Sprites: a character's frame table (record +$1C) has 6-byte entries (width, height, graphics address); rows
  word-interleaved like the screen, colour 0 transparent, the mask the inverted OR of the planes (`F_AC00`);
  frames facing the other way mirrored at run time through a byte-reversal table (`$A9B0`) and shifted to the pixel
  (`F_A922`); the draw (`F_AD12`, `F_AC42`) a masked AND/OR blit clipped to the view.
- Sprite sets (`tools/findsprites.py`; `tools/sprites.py` writes each as a sheet): the officer (`$34770`, 28
  frames of 32 by 34, the spacesuit included), droids in red, yellow and blue with damage states (`$2B9F4`,
  `$2DE78`), blue robots (`$2FD2C`), crew poses (`$30968`), the aliens from spores to grown jelly creatures
  (`$317B0`, 71 frames), smoke (`$3372E`), shots and spray (`$B498`), items and explosions (`$19DE0`), the cryo
  pod and a machine (`$1C45E`).

### Lifts (`notes/lifts.md`)

Five cars (`$1C400`): car 0 the elevator, the only way between the decks inside, and cars 1-4 shuttles along a deck
(Atmo. Control to Battlepod 1, Cryogenics to Grav. Control, Droid Factory to Stores, Battlepod 2 to the Generator),
each between ends A and B on a path (`$1C32E`): the elevator 8 units of Z a tick between 0 and 896 (112 ticks), the
shuttles 4 units of X and Y a tick (92-104 ticks). Idle cars come to the player (`F_1BFB4`: by map y > 1144 for the
elevator, map x > 1960 for the shuttles); there is no call button. Boarding: standing still 24 ticks in a stop's
doorway (counter `$2A76`) with the car at that end sets the officer walking to the boarding point (`$791E`, X first,
within 4); riding (`F_7E4A`) places him at the car plus a rider offset (`$1C388`, per car and direction, with the
riding animation and command), up and down reversing the elevator and left and right a shuttle even mid-journey;
arrival (`F_1C1C8`) snaps the car to its end and puts him off with X and Y rounded down to 4 and Z to 16 (so 899
lands at 0). Drawing: the elevator frame 0 of `$1C45E`, a shuttle two pieces (frame 1, then frame 2 32 pixels
right, from `$1C450`), hidden by the occluders of the car's own zone (34 + car); a rider takes his car's zone and
has zone 0 on arrival until his next step (so a shuttle at the far end of its track can put him off inside a wall).
Checked: boards after 24 ticks, rides down in 112, put off at (800, 768, 0) in zone 25; a shuttle ride against the
emulator's pictures (`build/shots/lifts-shuttle-*.png`). Tenkai's `IsometricScene` entities gained `sortOffset`.

### The aliens (`notes/aliens.md`)

Character +0 indexes a 256-entity master table (`$8E16`, 16 bytes); the 19 records are the entities near the
camera (records 11-18 the on-screen alien slots), streamed in and out.

- Waves (`F_D3B0`, table `$D726`): wave 1 is 192 spores then a 4,096-tick lull; from wave 13, 1,024 and 1,280; the
  first 512 ticks into a game. A 1-in-16 chance a tick launches a spore (`F_D4CC`, 64 in flight at `$D786`); after
  43-128 ticks one in three lands as an alien at one of 32 entry points per side of the hull (`$D896`-`$DB96`).
- Life: falling 4 units a tick, eating through the hull 510 ticks, dropping 48 units; wandering (a new direction
  with a 1-in-16 chance a tick, walls turn it), migrating, hunting; the big spitting form when the officer is within
  56 units, the small crawler otherwise; spit at the officer or droids in line every 5 ticks. Zones with more than 4
  aliens send them to the system rooms. Death: one shot (25 points), the suit's spray outside, cleaner droids.
- Systems (`F_F258`, every 8 ticks): generator, air, gravity and droid factory levels (`$1018C`-`$1018F`, 1-208)
  fall with 7 or more aliens in their room, rise with 4 or fewer. The first alien inside starts a 60-minute
  self-destruct clock; clearing every alien and spore during a lull aborts it.
- The plasmozomb: a dead officer lies 16 cycles of his lying script (about 128 ticks) while the aliens in his zone
  gather, then rises as his plasmozomb (frames 34-40 of the alien set, with the officer's own face, frames 34, 41,
  42): stunned 10 ticks by a shot, hurt only once a lull finds no aliens or spores (message 56), 32 a shot from
  255, then bursting into eight big aliens for 950 points; its tread shakes the view. Its grab: aliens are not
  solid; the bump (`F_2B2A`, within 4, 4 and 32) and command 5 hold the officer through event 10 and damage him.
- The remake (`aliens.json`, `aliens.png`): the entity table and the on-screen records, the wave clock and spores
  with the original's random generator, the on-screen AI, the off-screen rules six entities a tick (patrol points,
  the zone graph walk to the system rooms), zone counts, system wear with the original's messages, the
  self-destruct and its abort. Checked headless: a spore falls 1020 to 944 in 19 ticks, eats 510, drops 48 and grows
  near the officer, spitting every 5 to 6 ticks; with the officer away the first wave swarms to gravity control and
  closes it down after about 4,600 ticks; the plasmozomb rises 135 ticks after death and bursts on the 8th hit.

### The HUD and the screens (`notes/ui.md`, `notes/screens.md`, `notes/menu.md`)

- The status line is a ticker: messages scroll left a pixel a frame (50 a second) through a 128 by 7 window at
  (32, 145) in the large LCD font, red, each followed by ". " and five spaces, queued 16 deep with a repeat of the
  last dropped; the messages are the table at `$26278`. The score is six BCD digits at (16, 20) rolling like an
  odometer, a row every other frame.
- Gauges: three LED columns for generator, air and gravity (12 LEDs, lit = level >> 4; red, orange, green from the
  bottom); the lifeforce pulse, a beat of height health / 32 + 1 traced 16 points at a time; the self-destruct
  countdown, lit at the start and darkened a line from the bottom every 80 seconds (plane 0 cleared under plane
  3); the long range scanner's 7 pictures, a step every 4 frames. The information panel's three bars are value / 2
  pixels long.
- The map screen (mode 1, `F_649C`): a 256 by 128 plan of both decks packed at `$5F594`, unpacked into `$4808A` in
  place of the tile map (reloaded on return); zones holding aliens recoloured by count (`F_D5FE`, rectangles at
  `$DC9A`): where the plan has plane 3 set, colour 14 up to 8 aliens, 10 up to 16, 9 beyond. Opened with F1 or Tab;
  droid and officer markers; View Droid.
- The game clock (H.MM.SS, 50 frames a second); the message archive (M: the last 7 messages logged with the clock as
  each starts, rows 16 lines apart from line 48, the time in the large font, the text in the small font wrapped at
  44 characters, under header text 107); pause (P: everything stops but the status line, which holds "GAME PAUSED").
- The bulbs (`notes/lifts.md` section 3): each drifts to a new tuning every 256 x 64 ticks (twice as fast with 4 or
  more aliens in its room), heats a step every 64 ticks while out of tune, warns at 36 and from 56, and at 72
  explodes and ends the game with the texts at `$2386E`. Its console (facing +X) shows the original's own picture,
  captured per bulb and title with the moving parts off (`tools/bulbscreen.py`), and over it the two Lissajous
  figures (centred on line 60, turning once a logic tick, not once a frame), the knobs (at 110 - 16f), the heat
  bar and the blinking CRITICAL label; the sliders take a click (the original's formula) or the arrow keys.
- The map and information screens, the menu and the scanner are checked against the emulator's pictures in headless
  Chrome (`tools/screens_verify.py` then `tools/screens_probe.mjs`; `tools/menu_scanner_*`): the menu and scanner
  159 pictures (39 differing, as from the start), the map and information screens 124 (none).

### The officers (`notes/officers.md`)

A new game starts on the commander screen (the original's, captured, with a DECEASED label per dead officer) with
all three asleep in the cryo pods; the chosen one wakes in his pod (1020, 348 + 16p, 896), standing 32 ticks, with his
own stats, damage per hit, rate of fire and colours (shared frames recoloured: Tweddell 3/11, Hambleton 9/10, Knight
4/8). Standing still 16 ticks in an open pod puts him to sleep and 24 ticks later the commander screen opens.
Sleepers recover a point a stat every 64 ticks while Cryogenics holds 8 aliens or fewer, and lose 4 health (dying in
the pod, message 45) while it holds more. Promotion comes once a lull finds the station clear, rank up to AIR
MARSHAL, message 0, with the letter and its points at the data terminals (`notes/terminals.md`). The pods change the
map: their tiles (closed or open, `$1F746`), their rectangles (type 28 or a wall) and their occluders. The officer
dossier (mode 9) is from `tools/dossier.py`'s capture (`remake/src/Dossier.js`), added after 1.0.0.

### Sound (`notes/sound.md`)

The in-game driver (David Whittaker's replayer, by its structure) and its data are on sectors 624-753, loaded at
`$4C12A` with a jump table (init tune, play from the 50 Hz interrupt, stop, resume, start effect, cut effects, fade).
47 synthesised effects ($00-$2E: a slice of a wave table stepped in period, alternated, enveloped) and 8 samples
($80-$87); the game starts them through `F_1C68` (id, channel), which refuses every effect while a tune plays and
lets a sample on channel 3 finish. Four tunes by Warren Cann (0 for screens, 1 promotion, 2 death, and the title's),
selected by `curtune` (`$1C62`). Channel 2 carries the station hum ($16), restarted every frame; the alien noise
($23, level min(4 x aliens in the zone, 48)) is cut by the hum at once in the original, a flaw the remake fixes by
playing the noise instead. Everything was rendered through the driver itself in the emulator (`tools/sounds.py`, the
kit's `paula.py` capturing Paula's registers through a DMA model) and checked against the game's own register
stream: tune 2, 1,588 of 1,588 frames equal; 119 effect calls. The Battlepod's retuned hums are `tools/hum_retunes.py`.
Tenkai's `SoundManager` gained loop regions (`loopStart`, `loopEnd`) and a playback rate for them.

### Droids and the factory (`notes/droids.md`, `notes/droidlift.md`)

Ids 1-10 are the HUD slots; eight models (FIGHTER 1-6, CLEANER, DR DROID) share scripts, each with its own frames,
damage, rate of fire and build time; the only order is a room to go to, where the droid patrols. On screen a droid
walks 1 unit a tick and fights what it sees along its lines (ahead, the sides, behind for models 4-6; friends block
a line); off screen one droid is updated a tick (16 units each 11 ticks) and fights the aliens of its zone by
numbers. Crossing the decks goes through the elevator queue (the head and 11 places at `$A4A4`, zone 34 the step
for the other deck). Gravity at 24 or less floats every droid but cleaners (bobbing, drifting a fixed way); above 32
they stand by. A failed droid factory sends droids out of control one by one (messages 54, 55: they hunt the officer
off screen and shoot their own side on screen). The doctor links to a damaged droid and repairs it (+8 an update off
screen, +1 a tick on screen, to above 192); the cleaner turns the aliens of its zone to fly into it (25 points
each, 6/4/6 off the cleaner); the recharge pad. Droid speech (`F_1246C`) emulates the original's memory block. Droid
fire hurts the officer and the officer's fire hurts droids (`F_1809C`, `F_1826A`; added after 1.0.0).

The factory: walking into the desk with the generator above $80 opens it (the desk captured bare per vacant or
occupied port, `tools/factoryscreen.py`, with the pictures per model and the texts, description and progress bar
from the layout table `$26DEC`); a slot or F1-F10 picks the command port; the arrows browse the models and OK
commissions one (FIGHTER 4-6 refused below their rank, ACCESS DENIED blinking); builds step every 8 ticks while the
factory system is above 96 (build times 1,224 to 1,968 ticks). Checked: a cleaner at port 4 appears at (1002, 778,
0) in zone 21 and reports "DROID FOUR COMPLETED" 16 steps later, as in the emulator. The advanced droids need the
rank of the officer at the desk.

### Weapons and health (`notes/weapons.md`)

- Firing (`F_17B78`): no ammunition; while the button is held the officer fires from his scripts' events (every
  tick standing, event 1; after every step walking, events $71-$74). A cooldown per shooter (`$18F4A`): Tweddell 4
  ticks, Hambleton 3, Knight 5 (`$19C16`); droids 5 or 3; aliens 5. Muzzle offsets per class and facing at `$18E5A`.
- Shots (32 at `$19C20`, 14 bytes): officer and droid shots move 8 units a tick for 15 ticks; alien spit 5 a tick
  after holding still one tick, for 22. They hit a character within 4 units in X and Y (spit only the officer and
  droids), stop on the rectangle types listed at `$17FBA` (tested as a short segment across the line of travel), then
  a 4-tick burst on the wall face. Frame table `$19DE0` (4 classes x 4 directions, then orange and green bursts).
- Damage (`$1011C + 8 x id`: health, stamina, morale, cause): each hit takes a per-class amount of each, and the
  first to run out decides: health is death, stamina "shut down", morale "retreating". Tweddell 255/192/255 taking
  16/4/4 a hit, Hambleton 192/255/192 taking 10/2/3, Knight 255/224/192 taking 12/2/4. Jellies take 32 a shot once
  the plasmodians are gone and release 8 plasmodians when killed; plasmodians die in one shot, 25 points.
- Checked headless: shots at ticks 1, 5, 9, 13; X + 13 at the end of the first tick; a burst at X 1048, Z 910 from
  the start position. `tools/overlay.py` draws the zones and rectangles over the composed map (`build/data/logic.png`).

### The outside and the Battlepod (`notes/outside.md`, `notes/battlepod.md`)

Through an airlock hatch (type 19: the hatch opens on a push, the next push takes the officer in, it closes, and 16
ticks later he is out) the officer drifts up above the roof (28 ticks), then flies with a jetpack: screen-relative
eight directions, the velocity stepping 1 every other tick towards 8, turning 45 degrees a tick, clamped to the
map, switching between the upper and lower outside zones (39, 40) with a coordinate swap that keeps the picture
still. The view is the station's map with a starfield behind black (1/4 parallax), the camera a dead zone across
and a slide. The suit has power (-3 a 16 ticks while thrusting), oxygen (-2 a 16 ticks; out is death, a 96-tick
struggle, no plasmozomb) and spray fluid (-1 every 4 ticks of spraying); the spray (7 particles a tick) lands on
the hull and kills aliens still eating through it, 25 points. Checked against the emulator: out at (1028, 846, 952)
after the drift (the original 842), full speed after 16 ticks, the drains, the spray catching a planted hull alien
at the first landing, death and the float, re-entry to (1028, 814, 896). The twelve bay and airlock doors are
`Doors`. The Battlepod (the pod on its tether, the tractor beam, the catch boxes, the starfield, the retuned hum)
was built from the notes and checked for its hum retune and spore clipping in the emulator, not traced in a full
run; once docked it cannot be left, as in the original.

### Checking against the original

- `tools/movetrace.py` runs the original in the emulator under a seeded random command sequence, a logic tick at a
  time (each call of `F_1D72`), each tick's command coming in through the game's own input path (the
  joystick-to-direction routine `F_0CC8` replaced); `tools/movecheck.mjs` runs the remake on the same commands and
  reports the first tick where position, animation or frame differ. It caught a wrong assumption about how input
  arrives.
- `tools/stationtrace.py <ticks> [--seed n]` records the whole station; `tools/stationcheck.mjs` compares.
  `WATCH`, `MAPS`, `HITS` and `DEBUG` in the environment print more; `check.html` draws both sides' characters on
  the map as they go.
- 1.0.0: all 12 recorded station traces identical, the movement traces for seeds 11-14 identical, covering the
  station simulation (aliens, spores, waves, the plasmozomb and its grab, droids with targeting, orders, the elevator
  queue and speech, bulbs, the factory), movement, lifts, the airlock and the outside, the HUD (ticker, score, slots
  and their palette split), the map and info screens with View Droid, the terminals and promotion letters, the front
  end (title, credits, ending, high scores), the menu with save and load, the scanner, the key rules (`F_0DBE`), and
  the sound (FLAC, lossless).
- Deliberate differences: no pointer mode (Space fires, the mouse is the pointer); save and load used the browser's
  files with no disk listing, name entry or confirmation (later removed altogether). Known differences: the officer
  comes out of an airlock 4 pixels off in Y; the Battlepod hum changes pitch at once rather than at the driver's next
  reset. Not reproduced: a bay door that once did not open, and droid heads drawn solid green in the Battlepod.
- Monte Carlo runs (many new seeds against the emulator) were tried on 2026-10-11: ten recordings at once finished
  none in 30 minutes.

### Tenkai for isometric games

Two layers kept apart: a world model independent of the art (positions in x, y, z; a projection; regions; typed
colliders; movement scripts) and a view. Added to `lib/`: `IsometricProjection` (world to screen and back, the
ratio, units, origin and height), `IsometricWorld` (regions, colliders by region with a type and a handler, which
region a point is in, what a move hits, `firstCollider`, characters blocking each other with a box, overlap),
`IsometricScene` (a projection, a world, entities with world positions, a pluggable ground, depth-sorted sprites by
X + Y, `sortOffset`, occluders drawn over each entity clipped to its box, live from the map's own art with the
`source` option and `invalidateOccluders`, `seeThrough` silhouettes). Also on the way: `SoundManager` playback rate
and loop regions, the start screen's subtitle and logo, in-browser spec runs (`spec/browser/`).

## 1.0.0 and the first improvements (2026-10-11)

- Released as 1.0.0 (tag `1.0.0`, branch `original`, commit 4f4531d of the folder's own repository of the time).
- Fidelity closed by the user. Done after: droid fire and the officer's fire hurting each other as the original's;
  the officer dossier (mode 9), which 1.0.0 lacked.
- The factory desk's description text starts at x 80, lined up with the headings (the original: 72); the desk no
  longer covers the HUD's slot 1 (its captured picture is drawn whole only over the view, lines 0-134, and below
  that only from x 40), so no stale white face after choosing an empty port; the droid faces in the slots sit one
  pixel right of the original's place (`Slots.js`, `NUDGE`).

## The remake's own architecture (2026-10-12)

Wreckers 1.0.0 was built by reading the 68000 code and reproducing it: the source spoke in addresses (about 1,450
references of the forms `F_1D72`, `$18F6A` and `0x...` in 62 files), three classes did most of the game (`Wreckers.js`
1,895 lines and about 85 members, `Droids.js` 1,054, `Aliens.js` 858, `Screens.js` 651), and the state was spread so
that only the page could run it (`SaveGame` gathered 25 fields). The end goal set by the user: multiplayer over
WebSockets, up to three players, one per officer, a game able to hold several stations.

- Step 1, the addresses out (commit 44bd282 of the old repository; the sources tables from 98e0c29): every comment
  says what its rule is; the links to the original's routines and tables are in `notes/sources/<Class>.md`, written
  by `tools/sources.mjs`; `tools/noaddresses.mjs` keeps `remake/src` clean and `tools/samecode.mjs` showed the pass
  changed comments only. Tables typed in from the disassembly became named members (the jetpack's target velocity per
  stick direction, the order a droid checks its lines of sight...).
- Step 2, agents and a station: pause, quick save and load, file save and load and the menu's RS, RL, S and L went
  (features of one player at a controllable clock), 1.0.0's save format with them. The logic tick reads one command
  (`GameKeys`, `Stick`, `Geometry`); the officer is `Officer`; `Station` (a `Place`) owns and ticks everything in
  the station (`MapTiles`, `MapScreenState`, `ScreenMode`, `Speech`, the score, the game being over, the
  self-destruct clock) and raises events instead of calling the page; every part has `snapshot` and `restore`;
  `tools/checks/roundtrip.mjs` restores a running station through JSON into a fresh one and runs both on, identical
  at every tick; the client changes the station only through `Station.act`. Two couplings fixed: streaming
  depends on each officer's view computed by the station, and the station noise (which drew from the aliens'
  random generator while drawing) is decided in the tick and reported as state.
- Step 3, the engine behind a socket in the page: `Sector` (a `GameState`) holds the station, run by a `GameServer`
  in the page; the page a `GameClient` on a `LocalSocket` (strings both ways, delivered on a later task, so nothing
  is shared by reference), sending what the player holds as input and the rest as actions, drawing from its own
  `Station` restored from the JSON sent after every tick. Played through every frame script headless and live
  (`frames/podflight.json` was added: the old `battlepod` script's walk never reached the bay).
- Step 4: `?server=worker` ran the server in a Web Worker on its own clock, `?server=ws://127.0.0.1:8053/game` under
  Node (`remake/server.mjs`, a WebSocket server with no dependencies); the page draws between ticks by the time since
  the last one. Under a server on its own clock, frame-counted key holds end a few ticks on; goal-based scripts end
  where they do in the page. Later the same day the in-page and Worker servers were removed (the user: "the game
  logic lives in node ... the frontend is just a client now"): every page is a client of `remake/server.mjs`, browser
  checks need it running and play in real time (`tools/frames/live.mjs`), and the virtual-clock frames runner no
  longer drives the game.
- Step 5, three players, with the rules settled in the user's play-testing: a crew of three `Officer`s each with his
  own mover, outside and lift rider state; a `PlayerSeat` per player with its own screens, map and speech; aliens
  and droids go for the nearest officer and stream near every player's view (each page tells the server its window;
  every alien and droid in it and 64 round it is on screen, `StreamArea`, the aliens' records no longer limited to
  eight; the off-screen simulation still moves aliens between rooms); events carry the officer who raised them. The
  commander screen is the lobby: an officer another player plays shows PLAYER and their number and cannot be woken;
  a player who leaves frees his officer where he stands. `Sector` takes three players and refuses a fourth; the
  game holds only while every player's screen holds it (the menu, the commander screen, the letter). Friendly fire
  stays; a dead officer stops being solid, dies under fire without a restarted collapse, and rises as his
  plasmozomb only when a plasmodian reaches his body; a left dead officer leaves the body lying; plasmozombs go
  for the living, are hurt by every shot (24 to kill) and say nothing of being vulnerable; a dead player's view
  stays on the body and follows the plasmozomb until a click takes him to the commander screen; the last officer
  alive is warned. All three dead or the game lost goes to the commander screen, where a choice starts a new game;
  a player joining an ended game, or the last player leaving, gives a new numbered station; an empty game does not
  run; stopping the server ends the game in every page. Outside, back in through any airlock (an arrow over each
  while anyone is outside); every officer's spray and jet drawn for every player. Officers behind the cryo room's
  front wall are drawn as faint silhouettes through it (`seeThrough`; later turned down by the user). Gone: the
  high score table, the score, the menu's dead buttons. Checked by `tools/checks/players.mjs` (four clients on one
  sector: joining, refusal, the lobby, walking apart, holding, leaving and taking over, deaths, rising, the warning,
  the game's ends, resets, streaming), the station and move checks (identical but for the intended change in
  station-s32, a fallen officer no longer restarting his collapse when hit), the roundtrip, the frame scripts, and
  live with `frames/two.json` and `tools/checks/second-player.mjs`.
- Section 2 continued: `Droids` lost its elevator queue (`DroidLift`, `DroidStates`); `Aliens` its waves
  (`AlienWaves`) and the systems (`StationSystems`); `Wreckers` its characters (`CharacterView`), the spray
  (`SprayView`) and the recolouring: 1,374 lines to 1,182. The elevator jam (records 8-10) and the promotion letter
  crash were fixed.
- The server hardened for days of play, after the lag the user found minutes into play (`remake/server/README.md`):
  `TickClock` keeps to the wall clock without drift and catches up at most 4 ticks at once; one snapshot a tick
  shared by every player's view (`GameState.viewOf`; the Battlepod's drawing only to its pilot); backpressure (a
  socket's buffer over 1 MiB is not sent more, its next delta made from the last view it was sent; stuck 10 s and it
  is closed); permessage-deflate, late-game deltas about a tenth; limits (16 connections, 64 KiB a message inflated
  too, masked frames only, 64 queued commands and 30 actions a second per connection; bad messages dropped and
  logged with repeats counted); a ping every 15 s, a client silent 45 s closed so its officer is free; errors in a
  tick or a message logged and the game going on; `/status` (players, tick, the clock's times, connections, memory,
  uptime); `node --expose-gc tools/checks/soak.mjs [minutes]` plays three clients and prints the tick cost, what is
  sent and the heap every 500 ticks (the heap flat at about 9 MB over 20 minutes; what is sent grows with the aliens).
- The page a pure client: keys and HUD buttons go to the server (`SeatKeys`), which applies the original's guard
  and opens each player's screens; the terminal's STATUS is the server's. Every screen that filled the original's
  frame is an overlay over the live game (`ScreenFrame`); a death closes the overlays.

## The client on Tenkai (2026-10-12)

The line drawn: Tenkai is a client-side framework (the user: "The only work is the clientside, tenkai isn't a
serverside framework"), and a game engine, not a remake kit. The server-side classes added to `lib/` during the
steps above (`GameServer`, `GameState`, `Place`, the Node `WebSocketServer`, `LocalSocket`; `WorkerSocket` removed)
moved into `remake/server/` and `remake/src/` with their specs; Tenkai's index exports `GameClient` and `StateDiff`
(`docs/api/GameClient.md`), and `Motion`, `IsometricWorld` and `IsometricProjection` stay as a library the server
imports. Dropped as logic and not Tenkai's: `Agent`, `Actor`, `StateMachine`, `Behaviour`, a `World` with contact
events, `Projectile`, `Population`, a seeded `Random`.

What Tenkai gained from the client, each with specs and docs, the other games checked after each:

- Screens: `Screen` and the engine's stack (`showScreen`, `hideScreen`, `topScreen`, `screenStack`), a `Screen`
  taking keys and clicks first while on top; `GameEngine.drawOver` (drawing between the scenes and the screens, where
  Wreckers draws its HUD); a `Screen` option `under` (the console and the factory desk drawn under the HUD). The data
  terminal, the scanner, the menu, the map and information screens and the letter are `SeatScreen`s shown while the
  seat's state says so; `Wreckers.click` is down to the panel's slots and buttons.
- The block layout: `GameEngine` options `block` and `maxScale` (fullscreen with a fixed-size block centred whole at
  the largest whole scale), `fitBlock()`, `windowRect`; Wreckers' `Layout` keeps its panel, view and the officer's
  focus. The page fills the window: the view as large as the window, the frame round it gone, the HUD's bottom
  panel cut from the captured HUD at load, split into two halves at the window's bottom corners and cleaned of the
  pipes, the green lines and the black backing; the static screens centred at the original's size; their fades at
  twice the original's speed; the title taking a click from 300 ms after it shows. No atlas, tool or frame builder
  was needed.
- Drawing between ticks: `Trails` (where things were at the last two ticks, by key; `between` for a frame) and
  `GameClient.fraction()` from a `tickTime`; `CharacterView` draws officers, cars, droids and aliens through it.
- Finding a server: `ServerFinder` (the URL's address, the page's own path, the last chosen; `find` asks until one
  answers, `lost` asks again) and `ServerConfig` (the HTML form), with the game's storage key, path and suggestion
  as options.
- Indexed drawing: `PaletteFade` (component steps, wait, every, speed, `level`, `apply`, `fadeRGBA`),
  `IndexedSurface.line`, `bits` (ink-only bit rows, or with a paper colour), `fromImage`, `remap`, `toCanvas`,
  `blit` with a colour table, `toRGBA` over a band of rows, `IndexedScene` `regions` (palettes from a line down) and
  transparency, `Palette.fromCSS`, `clone`, `setLevels`; Wreckers' `Fade`, `SnapshotFade` and `IndexedGlyphs` gone;
  the dossier an `IndexedSurface` with palette B from line 135; `ViewPicture` (the menu's and scanner's picture) on
  an `IndexedSurface`; the officers' sprites one indexed picture and a palette each (`OfficerSheets`), the thaw's
  grey a tinted palette; the HUD's countdown remapped through palettes A and B. `PixelRegions` (flood fill, islands
  and hollows for cutting art out of captures) was made and then moved to the kit's `js/`, as remake tooling; the
  HUD panel's cutting and the screens' outside clearing use it.
- Fonts: `BitmapFont.fromBits` and `readBits` (a font sheet as rows of bits, drawn white so it recolours);
  `FontCleaner` (the large font's one-pixel gaps through its strokes filled at load, in the picture and the bit rows)
  went to Tenkai and then to the kit; `GlyphLabel` gone. `OriginalFont` (the glyph order and line heights) stays
  Wreckers' data. The cleaned font is the only one; the high score table, whose line colours blanked the last row,
  is gone.
- Hotspots with groups (`group`, `setGroup`, `groupOn`, `click`) and a `Screen`'s `hotspots` option; the commander
  menu's and the dossier's buttons a group each; later the console's, terminal's and factory desk's buttons too.
- Sound voices: `SoundVoices` (a voice per sound, replaced unless held or of a higher priority; a claim takes every
  voice); `GameSound` keeps the driver's rules on top (its tables, samples held on channel 3, the hum on channel 2,
  retuned effects).
- Every picture compared pixel for pixel against the old code as it was rewritten; the emulator checks unchanged
  (menu and scanner 159 pictures, map and information screens 124). Monkey2's glyphs drawn with the colour-table
  blit on the way; `tools/smoke.mjs` loads every game headless after each change.

## Tenkai 0.4.0, the third pass and the client as objects (2026-10-14)

- Wreckers on Tenkai 0.4.0, the game unchanged: a `Page` given to `Wreckers` (`main.js`), which loads the 22 data
  files and the front end's pictures through it (`FrontendAssets.load(page)`), reads its clock, address, session
  storage and reload from it, and makes its scratch canvases on its document; `ServerLink` made before the server
  is found and its `GameClient` connected later (`connect(socket, address)`); the click where it happened
  (`pointAt`); the screens' and the front end's keys from the engine's `Input` (the raw `keydown` listeners gone;
  `Input.pressedAny` and `releasedAny` new in Tenkai for the title's any key); the HUD panel's buttons and every
  screen's hotspots as Tenkai `Hotspots` by box (the group masks as `enabled`; inclusive `x0..x1` lists as boxes a
  pixel wider). Found and fixed on the way: the menu's and the scanner's quit icons did nothing on a click (a click
  now sends `{ key: 'quit' }` as Q does), and the HUD's scanner panel did not step to the next battlepod while the
  scanner showed (the user: "Scanner doesn't cycle through the battlepods"); the panel's click now does what B does.
- The third pass, what Wreckers gave the engine, each additive: `FrameClock` (Wreckers' `Clock`, which `Ticker`,
  `Archive`, `Hud`, `Title`, `Ending` and the menu's passes each repeated); `Ticker` (the status line, with the font,
  window, colour and gap injected; the archive logs each message through `onStart`); `Page.download` and
  `Page.pickJson`; `Screen.shown()` (visibility read from the seat's state) and `through(x, y)` with `Screen.covers`,
  asked before the top screen gets a click (the HUD's panel live over every screen; `SeatScreen` is the frame and
  the draw callback only, and `modal`); `IsometricScene.glide` (the camera between two scrolls on the device-pixel
  grid, for the outside and View Droid); `Palette.map` (`FrozenTint` is the colour function only). Not taken:
  `Snapshot.copy` (server side), the start screen's leaking click, `Layout`, `OutsideClear`, the sound driver's rules.
- The client as objects (the pass made for Dune II, for Wreckers): `Wreckers.js` from 1,190 lines to 330 (the
  engine's options, `init`, the window and the server, the getters the frame scripts read, what the parts ask of the
  game, and the frame: `update` as its order, `draw`, `drawOver`). `ClientAssembly` is the one composition root
  (`build` returns the parts, `seatScreenList` the screens over the play view); the ports `Orders` (every action's
  shape, over `GameClient.act`), `PlayerView` (this player's view of the station through the link), `StatusText`
  (the messages by number, the rank title, the ticker's `say`), `FactoryDesk`, `ScreenModePort`, `CommanderLobby`;
  the parts `FrontEnd` (the title and the end sequences, input held 300 ms, the tunes), `PlayInput` (the keys of
  play), `SeatScreens` (the server's word opening and closing each screen, a result's sounds and quit),
  `StationEvents` (a switch over the event's name), `ViewCamera` (the glide from the last tick's scroll; the shake),
  `StationGround`, `StarField`, `AirlockArrows`, `PanelButtons`, `ConsoleControls`, `Gauges`; `Pictures` and
  `Tables` name the files; `Fonts` makes the three fonts once (the screens had each made their own `OriginalFont`s).
  `Hud.css`, `Archive.wrap`, `Ending.glyphs` and `Ending.wrap` are statics. A second pass: the server's free
  functions as statics (`Aliens.floorOf`, `Droids.floorOf` and `queuePoint`, `Outside.struggleFrame`,
  `TerminalStatus.signed`); `Station.act`'s map actions and `GameMenu`'s keys and clicks switching on their value;
  the letter's keys a table; the drawing classes (`Dossier`, `FactoryScreen`, `PromotionLetter`, the front end's
  `Screen`, `Slots`, `Layout.panel`) given the document instead of reaching for the global; `CharacterView`'s clock no
  longer defaulted to the global; the screen classes keep their picture bags (a bag of exactly what a class draws
  with is the explicit dependency, where a `Pictures` lookup would be a locator). 60 specs.
- The lesson of the pass: turning `Hud`'s `css` helper into a static, two of its three call sites were changed and
  the third (`drawLifeforce`) threw on every frame: a black screen after the officer select (the user: "You broke
  it"). The headless frame scripts had "played to the end" over it, because `tools/frames/live.mjs` prints page
  errors as lines among the rest and a `tail` of its output hides them. So the gates now include a lint with
  `standard` from inside the folder (from the Tenkai root its ignore pattern skipped `local/`) for `no-undef` and
  `no-unused-vars`, the frame scripts' whole output read for `page error`, and the four test pages loaded without
  errors (they are from before the fullscreen window and the split HUD, the user: "Be careful. We changed to
  fullscreen and split the HUD since then"; the game in a tab is the only picture of how it looks).
