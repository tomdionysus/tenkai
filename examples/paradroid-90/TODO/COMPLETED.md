# Paradroid 90 on Tenkai: completed

## The evaluation (2026-10-15)

- The disk: `Paradroid 90 (1990)(Hewson)[cr Angels].adf`, the Angels crack ("Cracked by Malzam" in the program's
  text). A standard OFS AmigaDOS disk of 39 files, all in the file system (nothing on raw tracks): `S/startup-sequence`
  (38 bytes: `256`, `type angels.txt`, `intro`, `paradroid90`), `angels.txt` (1,776), `intro` (16,860, the
  cracker's intro), `Paradroid90` (315,584: one code hunk of 315,548 bytes, any memory, 0 relocations, 0 symbols),
  and about 100 KB of stock CLI commands.
- The game executable is unpacked (no packer signatures; entropy by 16 KB runs 3.1 to 7.5, one stretch at 160 KB
  reaching 7.5, the samples). It takes the machine over at once (sets the `trap #0` vector and traps into
  supervisor mode), makes no OS call, addresses the custom chips absolutely (`$DFF000`, 27 times), uses `movep` for
  the planes (68 times), has copper lists at two places. It reads joystick port 1 (JOY1DAT once, CIA-A PRA nine
  times); the options text offers "Joystick in Port 0", "Joystick in Port 1" and "Keyboard" (F1 to F10). It has
  its own MFM trackloader at file offsets `$1D00` to `$2200` (DSKPTH, DSKLEN, the `$4489` sync, "Disk Request",
  "Loading droid library", "Retrieving blueprints"); the crack's only visible part is the DOS wrapping.
- Text: spaces are `*`. The droid library's descriptions are token-compressed against a dictionary of words at file
  offsets `$310E4` to `$31640` (cleaner, servant, messenger, maintenance, sentinel, battle, security, command, raider,
  cyborg, humanoid, anti-grav ...). Ship "USF Dejavuja" with the decks Engineering, Starboard, The bridge, Crew's
  quarters, Shuttle bay, Cargo hold; the Hall of Fame's five names. Credits in the program: Andrew Braybrook;
  graphics Michael A. Field, John Cumming, John W. Lilley; music and sound Jason Page.
- The kit's A500 (Kickstart 1.3, DF0 only) boots the disk: the cracker's text and intro (a click leaves it), the
  title in about 2,400 frames with its attract pages. The code runs from low chip memory (`$1000` on; pc seen at
  `$2F4F2` to `$49E96`), its stack and some data in slow memory (`$C7D7AA`, `$C749BE`). The title's palette: 16
  playfield colours, 17 to 31 for hardware sprites, per-line copper changes on colours 2 and 3 (the logo's gradient)
  and on the sprite colours. The frame-table scanner of Wreckers' shape found nothing: Graftgold's sprite format
  came from the drawing code.
- The two emulator gaps found: joystick port 1 (JOY1DAT and fire on CIA-A PRA bit 7: `joy <dir>`, `fire 0|1`),
  and whether the game reads the disk after loading (settled below: it does not).

## The plan (2026-10-15)

Goals in order: a faithful remake on Tenkai checked against the original, server-authoritative from the first line
(the game in plain classes ticked by Node, the page a client); archive it (a tag and a branch, as Wreckers' 1.0.0
and `original`); then the trimmings (display, players, comforts, improvements). Rules: no 68k addresses in the
code, one class per file, collaborators injected, one composition root per side, mechanisms into `lib/` with specs
and docs, a commit per step, the game tried on a private port. Ports: the user's server on 8070, test servers on
8071 to 8075. The tick rate was expected at 50 a second and found to be the original's logic pass every three
frames (below), which the server runs at 25 a second.

## The program read (2026-10-15; the detail is in `notes/`)

- `Paradroid90` relocates itself where AmigaDOS loads it (adding `$1000` to every longword a byte-delta table lists),
  copies a stub to `$FF4` that copies the program to `$1000`-`$4D2F8`, and jumps to `$257C`. `tools/image.mjs` runs
  the emulator to the stub's last instruction (`$FFA`) and saves that image for the listing (`build/image.bin`).
- The game never touches the disk afterwards: a watch on DSKLEN sees only Kickstart's write at frame 104.
- `$257C` sets the stack to `$1000`, probes memory (chip, slow at `$C00000`, the "GARY" test word), makes a heap,
  installs interrupt and trap handlers (vectors `$64`-`$7C`; traps 0-15 from a table at `$2464`), jumps to `$9824`.
  a5 is `$1000` throughout. An object system: a6 the object, a4 its class's method table, `jsr (a4,d7.w)`. Traps 5
  and 6 are interrupts off and on, 3 and 4 the same around the blitter.
- The logic runs once every three frames (`tools/hotspots.mjs`: 167 passes in 500 frames). The play loop is at
  `$9B64`; the objects' update at `$2F46A` is the heaviest routine. The stick is read at `$B8EA` (the checks stop
  the emulator there).
- Decks: one ship layout at `$29800` with six decks (0-5) in one of six palettes (at `$5618`, 32 bytes each, differing
  in colours 10-14). A deck is a bit stream of 12-bit and 10-bit codes with a pair dictionary, expanded cell by cell
  into 40 x 192 cells; `tools/export/DeckReader.mjs` decodes it and deck 3 (the start) equals the map in play memory.
- Graphics: 320 wide, four planes interleaved by line, the deck scrolls only vertically from a ring of 256 lines.
  Tiles 8 x 8, 32 bytes each (table at `$1212`); a map cell is two words (tile times 32 with flags, an overlay chain
  through a table at `$56F8`). Object frames: a table of 12-byte entries at `$3B416` (address, height less one, y
  offset, width code `$10` for 16 pixels else 32, x offset), each row the mask then the four planes; 406 frames
  (`tools/export/frames.py`).
- Sound: Jason Page's driver at `$36CE`-`$3EA2`, channels at `$1FC4` (`$6C` bytes each), requests written as `F_3744`
  does, the music word as `F_37C6`; `tools/export/sounds.mjs` plays each effect and tune alone, logs Paula and mixes it
  through the kit's model to FLAC.

## The first remake: the scripts run, then lifted off memory (2026-10-15)

The first remake ran the original's object scripts (160 operations, `ObjectEngine` over `scripts.json`) on a copy of
the original's memory, checked byte for byte against the emulator every pass (flow checks on plans: lift, transfer,
transfer-lost, consoles, high-score). Then, pass by pass, each concept was moved off memory onto a class, with a
census of the original's memory compared with the remake's and a `LiftedGuard` throwing on any read of a lifted
place; every gate (`tools/checks/gates.sh`) green before each commit.

| Passes | Concept | Classes |
| --- | --- | --- |
| 1-4 | the census; random; player; flags; controls and clock | `OriginalState`, `Random`, `Player`, `Flags`, `Controls`, `Clock` |
| 5 | mobs (numbers kept in the pool's storage: the original reads fields it never set) | `Mob`, `Mobs`, `MobLink`, `MobPool` |
| 6-7 | the deck's map and overlays; the ship's tables, stream header, robot counts, raiders | `Deck`, `Ship` |
| 8-9 | the view and the screen ring; the fade and palettes | `View`, `Fade`, `Palettes`, `ScriptGlobals` |
| 10-13 | the text cursor; the transfer game; high scores and consoles; the scripts' shared words | `TextCursor`, `Transfer`, `TransferBoard`, `TransferSide`, `HighScoreTable`, `ConsoleState`, `Bcd`, `ScriptState`, `FlowState` |
| 14-20 | contact strips; the map decoder; furniture groups; the display bookkeeping dropped; the decks' listed things' bits; the texts; the data never written | `ContactStrips`, `MapBuilder`, `BitReader`, `Furniture`, `FurnitureGroup`, `Music`, `DeckListings`, `TextStore`, `MobPool` |
| data | robot classes, ship and deck records, waypoints, fonts and inks, lift stops, the sine table, contact boxes, weapons, small tables, bar frames and clip boxes, the database's picture and words, palettes, cell pictures | `RobotClasses`, `ShipRecord`, `DeckRecord`, `Waypoints`, `Font`, `Ink`, `LiftStops`, `ContactBox`, `Weapons`, `DataTable`, `BarFrame`, `ClipBox`, `DatabasePicture`, `WordList`, `ColourPalette`, `CellPictures` |
| scripts | operations named, instructions decoded, the scripts walked from the game's roots and exported (`tools/export/scripts.mjs`), init lists and animation lists decoded | `Operation`, `Instruction`, `ScriptBook`, `InitList`, `Animation` |

- The scripts' export walks from the roots through the operands each operation documents as places, switches' cases
  and loops' ends; a place the gates never reach is in the export only if the walk finds it. Its walk of class
  bodies stops at `robotLast`, 0 in the start image, so the six form bodies (9722, 9748, 975e, 977c, 97aa, 97e0)
  are missing and the scripts build cannot take a form.
- The client gained `IndexedSheet` frames with shadows by the new `IndexedSurface.shade`, the deck laid by an
  `IndexedTileMap`, letters a row at a time through their ink's table (`ObjectPainter`, `DeckPicture`,
  `LetterPainter`); sound from the driver's render on `SoundVoices` over `SoundManager`.
- Its remaining memory image (the title snapshot at `remake/data/start/`) was exported once by `tools/export/state.mjs`
  (`start.json`) and `data.mjs` (`tables.json`, `texts.json`); the game then started from its own state. The
  original's readers moved to `tools/original/` for the checks and the exporters.
- The build was retired at the tag `scripts-final` and kept as the reference at `build/scripts-build`.

## What the scripts make the original do (2026-10-15; decoded from `scripts.json` and the start image)

Found first: `droidScript` (33c16) is not the droid but the per-deck controller (it makes the alert light at 341f2,
fades the deck in and adopts the spare objects the row task made); `panelScript` (724e) is the droid (its first
instruction marks itself mark 0). Headings are 256 a turn, 0 along +x, 64 down the screen; a pass is a logic tick.

### The droid (724e, class 0 = 001)

- Arriving not by lift: wait 17, a fan of 9 "PR" sparks (out at speed 16384 for 4 passes, back at 3072 for 20
  dropping two "PP" particles a pass), sound 35 twice, a 9-frame materialise; by lift as 001 an 8-frame arrival; in a
  form the arrival with its body. Then 17 passes of steering before fire is read, up to 51 more until fire.
- Main loop: drain (alert falls 1 every 16 passes; the form's max energy by its class's rate: 123/296/302 every
  64, 476/614/683 every 32, 742/783 every 16, 734/852/821/999 every 8), target check, ship-cleared check, steer,
  move among walls (box 0..15 as 001, -5..20 in a form), scroll (the droid kept between screen lines 78 and 114),
  countDown then fire (counter = the class's fireDelay).
- Steering: the stick sets the aim; facing and heading turn toward it by class.turn a pass; the stick straight back
  slows by class.slowDown, else speed rises by class.speedUp to class.topSpeed; speed 0 snaps the heading. Fire held
  with the stick still for 7 passes enters transfer mode (the probe child 767a: sound 58, 6 passes extending at
  +2048 a pass, then a TRANSFER contact of box 24, a crackle and a "fired" flag 1 pass in 4; walls hide it a pass);
  letting go leaves it.
- Firing: as 001 or in a form whose weapon is direct (821) a shot from the 001's shot places along the aim; in
  other forms the body's turret fires along its own heading (which lags toward the droid's facing by class.turn);
  forms without a weapon (123, 296, 302) fire the 001's shot.
- Harm (not during a transfer): a robot's shot (shotWeight + 3 - formWeight + 1) x 8 if positive, else a clang
  (sound 0x2e); a blast 5 a pass; a robot's body: bump, heading set to the contact angle, speed + 2 x slowDown,
  harm (robotWeight - formWeight + 2) x 2 if the robot is heavier; an energiser +1 a pass. Energy 0: the next pass
  dies as 001 (sound 48, a 9-frame explosion that is a droid-side shot of weight 3 with box 152 for 4 passes, 16
  particles, hidden 17 passes, the end screen) or loses the form (the body blows up, a shrink animation, back to the
  001 with full energy).
- Transfer: on a target the deck is left for the transfer game; afterwards with a target still set the droid flies
  to it (the game paused, 8 passes of turning then speed 1024 until within 2 px) and takes over (form = the robot's
  class, max energy = class energy, energy = the robot's remaining, placed on the robot facing its way, +value/2
  if the game was played); lost as 001 it dies; lost in a form it shrinks back to 001.
- Leaving a cleared ship (from a transmit pad): the body explodes, a shrink, sound 65, 9 sparks, the materialise
  in reverse, 17 passes hidden, the ship-cleared fade and the high scores.

### The robots

- Made by the row task once a visit from the type's list (types 42 to 76, even, keyed by class), placed on the
  cell facing the listed way, hidden until the droid has line of sight (`sightInTurn`, one pass in four by kind: a
  Bresenham line through walls and solid overlays; hidden robots are not drawn, cannot see, take no blast harm and
  die without an explosion).
- The common patrol: at a waypoint pick the next at random among its links (not back if another draw helps); pause
  by link count (0 links a short random pause, 1 a long one, 2+ none: masks 123/296/302 0-3 / 0-31; 783/683/476
  0-7 / 0-63; 614 and 742 0-3 / 0-31; 999 0-3 / 0-15; 821 10 fixed; 734/852 0-15 at dead ends only; raiders 0-3 /
  0-15); turn by class.turn until facing it; walk by speedUp to topSpeed, snapping within 3 px.
- Attack (the droid in the head's sights, or a hit by the droid): the head tracks; aim passes of facing, fire passes
  of facing and firing every fireDelay (restarted while the droid stays in sight), cool-down passes, back to patrol.
  476/783/683 (839a): aim 10, fire 5, no cool-down, arc 32, range 90. 614 (88a6): 0, 10 then 15, 15, arc 48, range
  100 (150 walking); the 614 sentry (8a82) never walks, fires 15. 742 (8d6c): aim 7, one shot, cool 4, arc 48,
  range 120, will not look for 16 passes after. 999 (8bae): 0, 10 then 15, 15, arc 64, range 100 (110 pausing),
  a recoil animation, hums. Raider 500 (8596): 0, 10 then 15, 15, arc 32, range 100. 999 and raiders also attack
  when the droid fires while they are visible.
- Others: 123/296/302 (944c, no weapon) turn back when the droid is within 100 px and 16/256 ahead (302 plays
  sound 74); 734 and 852 (9338) never stop: when the droid is visible they walk and fire every pass (734 drops
  mines, 852 sets off its flash); 821 (9070) patrols while its head (9122) tracks for 5 passes and fires for 15 with
  the turret weapon; 729 (8f06) is a gun emplacement: walks once to its next waypoint when the droid is seen, then
  freezes; its head (8fd0) tracks and answers the droid's fire with 25 passes of firing (countDown 6).
- Heads (9696, 95bc, 9206, 9122, 8fd0): with the parent at +8,8, one band further, idle sweeps (9696: 0 for 30
  passes, 0xd0 for 5, 0x30 for 10; 95bc: 0xe0 and 0x20 for 20 each; 9206 fixed 0), the aim turned up to 16 a pass
  toward the droid when engaged; on the body's death the head flies off (927a: speed 8192 at a random heading,
  rising to band 28, falling to 12, then explodes) when the body set flag bit 10, else ends.
- Harm: the probe makes the robot the target (frozen until the transfer is decided; won it vanishes, lost it is
  destroyed); an energiser heals 2 a pass; a shot (shotWeight + 3 - robotWeight + 1) x 16 if positive, a droid's
  shot also raising the attack; a blast while visible 15; a body (otherWeight - ownWeight + 2) x 2 if heavier, a
  head-on hit stepping back and turning round. Points (class value, 50 for a ram) when a droid-side contact takes
  the last energy.
- Death: alert += (weight + 2) x 2, the deck or ship cleared (palette, 1000 / 1500 points), then by kind: 123, 296,
  302, 821, 734, 852 explode at once; 476, 783, 683 berserk 10 x 5 passes (random aim, firing; any contact ends it)
  then explode, the head flying off; 614 and 742 one in three each of explode, berserk 5 x 3 with the head off,
  berserk with the head kept; 999 berserk 5 x 3; raiders berserk 4 x 2; 729 freezes 30 passes then explodes. The
  common explosion (94f4): a random noise, 9 frames, a weight-1 shot of its side (box 144) for 4 passes with 4 x 4
  particles, a white palette flash one pass.
- Raiders (84cc, class 13): every 64 passes while the deck has fewer than the ship's level + 2 (5 at most) the
  raider clock counts down (warning sound 0x54 at 100; the bonus pickup adds 50); from then one comes when the clock
  is at or below a random 0-127, at a random waypoint with 2+ links; it leaves at once if it lands on a body; a hit
  while materialising (6 frames) makes it leave; at each waypoint 1 in 8 it stops, turns to 0x40 for 15 passes and
  dematerialises.

| class | number | script | head | weapon, shot | energy | value | weight | turn | top | fireDelay | box |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 001 | droid | form body | 0 FI | 128 | 0 | 0 | 16 | 5120 | 9 | 32 |
| 1 | 123 | 944c | none | none | 112 | 100 | 1 | 8 | 4608 | 0 | 152 |
| 2 | 296 | 944c | none | none | 96 | 100 | 1 | 16 | 5120 | 0 | 152 |
| 3 | 302 | 944c | none | none (sound 74) | 128 | 150 | 2 | 16 | 6144 | 0 | 152 |
| 4 | 476 | 839a | 9206 | 32 FL | 144 | 200 | 3 | 16 | 5632 | 8 | 152 |
| 5 | 614 | 88a6 / 8a82 | 9696 | 96 B2 | 160 | 250 | 4 | 16 | 5120 | 3 | 152 |
| 6 | 683 | 839a | 95bc | 64 SM | 176 | 250 | 4 | 8 | 4096 | 1 | 152 |
| 7 | 729 | 8f06 | 8fd0 fires | turret 288 B1 | 208 | 300 | 6 | 8 | 2048 | 10 | 176 |
| 8 | 742 | 8d6c | 9696 | 128 L beam | 176 | 300 | 5 | 16 | 4096 | 15 | 152 |
| 9 | 783 | 839a | 95bc | 32 FL | 192 | 300 | 5 | 8 | 4352 | 10 | 152 |
| 10 | 734 | 9338 | none | 192 MI mine | 224 | 400 | 7 | 16 | 4608 | 15 | 152 |
| 11 | 852 | 9338 | none | 256 DI flash | 208 | 400 | 6 | 16 | 5120 | 25 | 152 |
| 12 | 821 | 9070 | 9122 fires | turret 160 SP | 208 | 500 | 6 | 16 | 5632 | 10 | 152 |
| 13 | 500 raider | 8596 | 9696 | 224 SC spread | 64 | 600 | 3 | 8 | 4608 | 11 | 152 |
| 14 | 999 | 8bae | 9696 | 320 GH | 224 | 750 | 7 | 16 | 5632 | 13 | 152 |

Contact masks: most 0xb7ff; 729 0xb3ff and raiders 0x13ff leave out TRANSFER (not takeable); 852, 821, 999 0x17ff
leave out BLAST (immune to the flash). Contact kinds: robot body 0x08, droid body 0x10 (weight in the low bits),
robots' shot 0x100, droid's 0x200, the probe 0x400, an energiser 0x1000, the droid in transfer mode 0x4000, a blast
0x8000 (the droid's 0x2000).

### Shots, explosions, particles

- Every shot: a child at the class's muzzle for the direction with the shooter's velocity, a contact kind by side
  with its weight in bits 5-7, bursting on a body, a shot or a wall (956c: sound 67, 3 x 3 small particles), ending
  off the deck or the screen. FI (7e16, the 001): weight 1, speed 2048, 4 moves a pass each dropping an "FP" spark.
  FL (7fde, 476 and 783): weight 4, speed 1536, 8 x 8 moves. SM (79ee, 683): weight 2, an 8-frame sprite, push
  8192. B2 (7b74, 614) and B1 (7a50, 729): weight 3, push 12288 / 8192. L (80ac, 742): a beam of segments (8240,
  4 passes each), weight 5. SP (7c8c, 821): weight 6, push 12288, 3 particles a pass. MI (7ac0, 734): a mine rising
  to band 12 then a weight-0 shot any body sets off, exploding after 34 passes anyway. SC (7b54, raiders): a fan of
  3 "B3" shots 12/256 apart, weight 2, push 9216, 13-frame life. DI (82da, 852): no sprite; sound 95, 10 passes,
  sound 32, then 8 passes of the shared blast bit while the palette steps to full (the droid 5 a pass, a visible
  robot 15). GH (7d02, 999): waits beside its shooter 5 frames, sound 83, weight 7, speed 2048, two bursts of 4
  "GP" particles a pass.
- Particles 7ee2 (big) / 7f60 (small): scattered within 16 (8) px at up to 8192 (4096), slowing 448 (256) a pass,
  rising one (two) bands a pass to band 12, a 4-frame fade.
- Points go through `scoreToAdd`, counted into the score ten a pass.

### The furniture (listed by row; made as the view's rows come in, packed up 128 above or 328 below the view)

- Doors (HD type 0 box 120, VD type 2 box 136): open to any body, 4 frames at one a pass (sound 61), stay open while
  anything touches, close the pass after (sound 62, 3 frames in 3 passes). Lift (SH type 6, box 24): four frames of
  light at 2 passes each; taken by the droid in transfer mode (the lift stop, the droid's offset remembered).
  Energiser (SH type 8, box 32): a glow child at -8,-8 with waits 3,3,2,2,1,1,1,0,0,0, sound 49 a pass, +1 energy
  a pass to the droid, +2 to a robot; shot it dies (sound 100, 10 frames as a robots' shot, gone for the ship).
  Consoles (TC 10, BC 12, LC 14, RC 16; boxes 72, 80, 88, 96; depth 8): a hidden sprite that appears on touch
  (sound 69, 3 frames on), the console menu for the transfer-mode droid with energy, off the pass after contact
  ends (sound 70). Transmit pad (TR 20, box 144): invisible; with no robots left the ship-cleared leave. Shot trap
  (Sh 22, box 136): two hidden emitters at +189,-12 and +189,+52, each a robots' shot of weight 2 looping 3 frames
  with sound 64, disarmed 10 passes after contact ends. Touch light (ST 24, box 136): shown 10 passes on any contact.
  Fragile thing (AN 26, box 8): any body or shot, sound 67, a small explosion. Containers (C3 28 energy 208 box 104;
  C2 30 energy 160 box 32; C7 32 and C4 34 energy 240 box 112): wounded by a shot's weight, for one pass a shot of
  their own side, then the big explosion with the screen flashed. Breakable fixture (CU 36, done 37): two overlays
  replaced by a broken third, 5 points for the droid's shot. Bonus pickup (KE 38, box 8): to the droid the bonus bit
  and 50 passes on the raider clock, sound 93. Explosive fixture (SH 4, box 32): the energiser's death with another
  picture set.

### The screens

- Typed text: each pass one letter object flies in by its hook's entrance (0-9) and is painted for good when it
  lands (a shadow 2 px down-right on the title and end). Backdrops: a framed window (SW, clipped to 32..288 x
  32..176) and a tiled field (HE, 24 x 32 of three pictures at random). Fades 16 levels a pass. Messages: five lines
  printed twice in two inks, fire or 150 ticks.
- Title (P1 at 48,20): the logo in seven 32 px pieces with shadows 6,6 away; one of two tunes; "by / Andrew
  Braybrook / Angels 1990 / Press fire to play" (MODA, white); 35 + 160 passes; the logo slides 135 px (speeds
  1,2,3 x 43,2,1) for the credits, the graphics and music credits, the Hall of Fame, 200 passes each; loops.
- Get Ready: the title's tune fades by 4, "Get Ready" at (116,72) until fire or 150 ticks, a random ship palette;
  two panel pictures at y 32 (M1 frame 7, M2 frame 6 at x 0x90, cycling with waits 4,3,2,1).
- The alert light (AL): colour by alert / 64 (green 0x0f0, yellow 0xff0, orange 0xf90, red 0xf00); pulses of
  fourteen 3-pass steps and a 17-pass peak at level 0; 2-pass steps, peak 13, beep 71, 5 points a pulse at 1;
  1-pass steps, peak 9, beep 72, 10 points at 2; eight 1-pass steps, peak 5, beep 73, 15 points at 3. The deck hums
  (its hum + 12) every pass.
- Ship clear of droids (CM): 16 passes, sound 43, typed at (40,32) with entrance 4. The droid's end (ES): sound
  0x2c, 32 x 20 blocks of static, the view shaken 23 lines a pass for 80 ticks, "Transmission / Terminated" at
  (84,80) and (96,112), 225 passes or fire. High score entry (HD): 28 letters by the stick (sound 0x53), fire
  confirms each of three, 512 ticks at most; rails at y 80 and 112, tune 2, seven patrol droids released 28 passes
  apart at y 18 (82 passes far at depth 12, a half turn in sixteen steps, 82 back at depth 8).
- Transfer game (TC): "Attempting transfer" with sound 0x4b; a board of 140 cells, circuits made at random; the
  side chosen by the stick (a cycle every five frames: two and three ticks in turn); the contest until the timer
  ends, then 32 ticks for the signals to settle; the lamp at (152,17); draw replays (sound 0x2b), won 0x4c/0x4d,
  lost 0x28/0x29. The timer marker (frame base 0x134) at x 144 from y 188 rises 2 px a pass for 70 passes (sound
  78 alternating channels 2 and 3), then falls 2 px every 5 passes for 60 steps, then 10 more with sound 79.
- Console menu (LO): five lights at x 0, y 60 + 22 n; up/down every fourth pass (sound 0x32), fire (0x33); Log off,
  Ship data (deck plans: the ship's name at (64,16), the plan, sixteen deck names marked by robots left and the
  droid), Deck data (the map a pixel a cell at (8,8), robots, raiders, robots on ship, the alert in words), Droid
  library (classes stepped left/right, the description typed from the word list with capitals after full stops,
  lines broken at x 310, a page past y 175 waiting for the stick), In-game statistics (ships entered, shots fired,
  robot hits, accuracy %, transfers, robots and raiders destroyed at (64,16), margin 8).
- Lift ride: stars, lift sound 0x3f, sixteen deck names printed one a cycle, "From" and "To", up/down between the
  stops the lift serves (sound 0x2d), fire leaves; the droid arrives at the stop's cell plus its offset.

## The rewrite (2026-10-15 to 2026-10-18)

The user's decision (2026-10-15): "The whole game has to use the framework and appear TO THE PLAYER as being the
same." The game was rewritten as behaviour classes: few, whole, each a thing a designer would name, parameterised
by the class records; the scripts kept in `scripts.json` as reference only. Steps, each gated: the checks first
(proved on the scripts build, every play green), the deck and the actors on the server, the furniture and the
phases, the client on Tenkai pixel-exact on the plays' shots, then tidy. Done by 2026-10-16: the droid, every robot
kind and head, shots, explosions, particles, raiders, the forms; every furniture kind and every screen's logic; one
live ship for up to four players; every thing with the original's picture, each player a scene, a display and its
sound; the scripts build out of the tree (`scripts-final`), the original's memory models in `tools/original`, the
data by name (animations, typing, alert, overlay pictures, fonts, texts).

- The ship live (the user, 2026-10-16): all decks instantiated and modelled; the world never freezes (a player at a
  lift ride, a console or the transfer game leaves its droid standing on its deck; empty decks patrol, raiders
  included). `Voyage` (the ship, the `Voyager`s, the shared dice and data; a tick is every player's flow, then the
  ship's pass while anyone is aboard unless all have paused), `Voyager` (one player: record, stick, flow, screens,
  fade, its deck, droid and view; `away` at a screen), `Ship` (live from the first droid's arrival to the last
  player's leaving), `Deck` (map, waypoints, things, contacts, furniture groups, raiders, its own dice, a view per
  player on it; "the droid" for a thing is the nearest droid, "the screen" the nearest view), `DeckKeeper`, `Panel`.
  Harm is put down to the player who did it (a droid's side thing leads back to its player; with none, the nearest
  droid's). A robot's end raises the alert of every player on its deck.
- Random draws: a deck draws from the game's dice while a player plays on it, else from its own (made from the
  game's first generator, turned); so one player on its start deck draws exactly as the original, and a deck nobody
  watches never moves the game's sequence.
- Each `Voyager` has a `Scene` (what its clients are sent: screen mode, the deck on its view, cells' tiles and
  overlays, the panel, the colours) and a `Display` (what the original's drawing leaves on its screen: letters and
  pictures that stay, the colour bars, the last pass's pictures). A thing is placed on each player's screen where
  that view stood at the end of its last turn; sparks and sparkles move on the screen itself.
- The checks: at each checkpoint of a play (an input read number) the screen (the emulator's `shot`, 320 x 200,
  with the frame check's one-pixel sprite allowance; the original shows a pass's drawing one to three reads later,
  so the best of the next three frames is taken with its lag), the facts (the droid's deck, x, y, heading, energy,
  form, score, the alert; every robot's class, place, heading, energy, sighted or firing; doors open and consoles
  lit; the screen's mode and the transfer board; read from the original by `tools/original/OriginalWitness` through
  `names.json` alone) and the events (sounds, music, screens entered and left, with their read numbers). Not
  compared: the order of work within a pass, the generator's state, memory of any kind. `PlayCheck` drives the
  remake only through a `stick` source, `witness()` and `viewOf(snapshot())`.
- Plays in `tools/checks/plays/`: start, lift, pause, consoles, ship-report, transfer, transfer-lost, transfer-won,
  deck2, deck4, deck5, take, take-long, raiders, shoot, hunt, hunt-783, hunt-deck4, high-score, ship-clear, and
  crew-two (two players, one dying and rejoining, both on deck 3, raiders, to read 8000). `explore.mjs <name>
  <route> [reads] [hunt|take|stand|transmit]` makes a play by the shortest way over the deck's cells to a lift
  (`LIFT=<n>`, `SIDE=1`, `CLEARED=1`, `hide`); `hunt.mjs` too. Fire on the title at read 1100 starts on deck 4.
- Against the scripts build: `versus.mjs` (witnesses and random draws every read), `looks.mjs` (screens every read
  by the client's own painters, `ScreenShooter`; diffs in `build/looks/<play>/`), `sounds.mjs` (each sound matched a
  read apart at most, the tune every read). Every play agrees on all three to its last checkpoint (`consoles` on
  to 1500). Where they part by the decisions: `ship-report` from read 657 (the deck ran on during the console),
  `transfer` from 571 (the choosing's backdrop: the new game waits the original's five frames a cycle, the scripts
  build copied the screen a read later), a deck reached by lift laid a frame before the original's, the droid's
  flight to a won robot (the original pauses the deck), the ship cleared (the original stops the deck two frames
  before the fade: `ship-clear` is checked to read 410).
- Records not cleared: the original makes an object by copying a template over a record from its free list, and the
  template does not set speed, heading, vx, vy, aim, facing, counter or the waypoints, so a new object keeps those of
  whatever last used the record. Seen in `deck5` at read 1712 (four robots facing 128, 192, 96, 192, the 852 off at
  a leftover speed) and in `raiders` (188 of 194 checkpoints agree; the six others a raider's facing while it
  materialises). Not copied: plays are checked against the original only up to the first deck change that meets
  it (`deck5` to read 1700).
- The deck's palettes (2026-10-18): the original makes three when a ship begins (code at $a1ae): the deck's, the
  flash's (colours 10-15 blended a quarter toward white) and the cleared deck's (colours 10-15 darkened by weights
  $af to $ff); `remake/src/ShipColours.js`. Neither build's client had shown the deck's fade, the explosions' flash,
  the cleared deck or the 852's glare before.
- Plays that change the start (2026-10-18, checked against the scripts build alone): `high-score` (hunt's input
  with a table of 10 to 50 points so the droid's end at 100 is entered: letters chosen, fire ends, the table
  rewritten, the fade) and `ship-clear` (`cleared: true`, `ClearedShip.mjs`: the ship's robots counted as none so
  the droid may leave by a transmit pad; made by `CLEARED=1 explore.mjs ship-clear - 1500 transmit`). Found so: the
  decks' typing uses the font the title leaves set (the original's one text cursor keeps it); a deck's drawing shows
  on the next read (`Display` holds a frame's marks to the next frame's end); the high score screen keeps what the
  droid's end left at its top (its box clears from line 8 down); a message printed over the deck while its player is
  away ("Attempting transfer") is not held.
- The overlay pictures by number (2026-10-18): the sheet in the order of their places in the original
  (`overlays.json` keeps the places and the kinds' runs; `state.mjs` numbers the start state's). The texts by name
  (`texts.json`: blocks of codes, each text its block and start; fonts TRAN, SIDE, MODA by name).
- The Tenkai survey (`tenkai-map.md`, 2026-10-15) found the client's 13 classes and the pattern to follow (Dune
  II's client and server: a composition root, screens shown while the state says so, a `Roster` of entities; the
  original's scripts kept as a reference build as `duneii-unit` is); `Facings` counts 0 north where `Geometry`
  counts 0 along +x (offset 64); `Palette.scale` reproduces the original's fade (a level 0-255 by 16 a pass);
  `CommandList` is the animation lists almost exactly; `Camera` lacks the band-follow rule; `IndexedTileMap` scrolls
  by whole tiles where the deck scrolls by lines.

## Archived: 1.0.0 (2026-10-18), bug fixes (2026-10-19)

The rewrite, the same to the player as the original, tagged `1.0.0`; bug fixes since on `main`, tagged `original`:
a transfer broken off when the droid is attacked (nobody harmed, a form kept), the title without the crack's words
and with the remake's credit, the lift no longer taking the droid again as it comes back, the away droid standing
with fire let go. Checked: every play against the original through the emulator and against the scripts build at
every read, the high score entry and the ship cleared, two players on one ship. Knowingly different: `raiders`' six
checkpoints; where the world never freezes; the title's splash picture (not on the cracked disk); two furniture
kinds never reached by a play.

## Library gaps filled

- `SoundManager.play` takes a duration: it plays that many seconds from the offset, its end kept through a seek
  (the original's sounds come one file to many effects; `SoundPlayer` uses it).
- `IndexedSurface.shade`: the pixels under a shape put through a colour table, for shadows that darken what they
  fall on (`ObjectPainter`, `LetterPainter`).
- From K240, not this port, but wanted by the rewrite plan: `IndexedScreen` (a Screen in palette numbers with its
  own surface and palette), `Typewriter` (letters out one at a time with a call for each) and `IndexedFont.fromSheet`
  (a font from a picture sheet). What they leave open is in `ACTIVE.md`.
