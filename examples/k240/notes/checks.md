# Checks against the original

What was compared with the running original, how, what was found and what was changed. Addresses are the
emulator's (notes/program.md); they stay in `notes/` and `tools/`, never in `remake/`.

## The tools

- The kit's emulator has a `calls <addr[,addr...]> <path> [longs] [mem]` command (`../amiga-tools/native/a500/main.c`,
  uncommitted there): every time one of up to eight instructions runs, a line with the frame, the line, d0, d1, sr,
  the top longs of the stack (the callers' return addresses), the long at `mem`, and with several addresses the
  address and a6. Nothing stops: a whole game is logged at full speed.
- `tools/checks/OriginalRun.mjs`: the original booted by `original-commands.sh`, the language click moved by a delay
  (each delay another game), the days let run, windows closed as they come (the information EXIT, the security
  report's, the colony summary's, a word for the authorisation screen); a hook on each new day.
- `tools/checks/original-draws.mjs <dir> [days] [delay]` logs every call of the generator `F_c095b4` (its n, its
  callers, the state `$C09604` before it), the new dates (`F_c1c8c0`), the main loop's working passes (`$C1C4FA`),
  the quarter and half days inside them (`$C1C54C`, `$C1C57C`), the turn of the slots the other asteroids' ships are
  seen to (`$C15532`, d0), the ships' script steps (`$C165AE`) and small steps (`$C166FC`), with a6 the ship.
  `remake-draws.mjs <dir> [days]` logs every `Random.next` of the remake with its callers; `REPLAY=1` runs the remake
  on the original's passes (each pass with its quarter, half day, new day and slots' turn, from `passes.json`), so the
  two are compared without the original's pass rate (`remake-days.json` keeps each day's money and the first
  colony's population, crime, food, water and air). `compare-draws.mjs <dir>` (`SEED=` for a seeded run) follows the original's chain of
  states from `f8 09 f6` (the star field's draws, made from a seed of its own and put back, are left out; the ships'
  target pick moves the state's last byte on by 7 without a draw: "nudges"), lines the draws up, shows where they
  part; `BYDAY=` counts each side's draws by caller on days, `DAYWORK=` compares each day's draws but the passes'.
- The replay's timing (`compare-draws.mjs` writes it, `remake-draws.mjs` follows it): each quarter's `moves` (the
  half day's flag, bit 3 of `$C36E0E`, which lets ships in space make way: raised with the quarter's at 50 and 100,
  so a new day that came while a pass was held, by a warp's wobble or a message, makes way at the next quarter, not
  this one); `beat.json`, the frame of four the interrupt's screen wobble comes on (the remake runs the frames between
  the original's passes, a step of the wobble on each fourth); `interrupts.json`, where on the chain the interrupt
  drew. With `INTERRUPTS=1` the replay makes the wobble's steps exactly there: inside a pass the interrupt lands
  between any two of the game's draws by the machine's timing (in the middle of a ship's step and its volley), which
  no frame count follows. The ships' target pick is caught too, so a step due before it comes first.
- `PLAY=tools/checks/plays/scripted-1.json` (both sides): a scripted player, the CONSTRUCTION fund set to 200000 on
  day 29 and nine buildings put up on days 30-42 (one refused: its cell is rock in both). `OriginalPlayer.mjs` does
  it through the original's screens (the menu, the colony analysis, a quick slot's key held 10 frames, a click on the
  cell: x = 16 column + 8, half a cell more on odd rows, y = 4 (row + 12) + 2); `PlayActions.mjs` gives the remake
  the same orders.
- `monte-original.mjs`, `monte-remake.mjs`, `monte-compare.mjs` (below), with `OriginalAliens.mjs` reading the
  aliens' facts from memory.

## 1. The draws, one by one (scenario 1)

### What holds now

- **The start**: from the original's state where it lays the belt out (`f8 09 f6`) the remake makes the original's
  381 draws in the same order with the same n: the player's asteroid, its C.P.U. and transporter, the alien home's
  three plans and two ships, the sixteen tries at more asteroids. The generator then stands at `ac 80 fd` as the
  original's does (spec `NewGame_spec.js`).
- **The game, idle** (the player reading messages only), with the original's passes replayed: draw for draw to the
  end of the original's log (`build/draws/d0`, 7272 of 7272, day 256: the colony's population rolls, the transporter's and the aliens' guns rolling every 23
  passes with no enemy near and moving the state on a hit, the alien scout's waypoints and its whole flight cell by
  cell, the aliens' turrets' picks, the attack rolls, the market's new year, the event countdown and the
  authorisation screen's draws, the reinforcements' event, their fittings, their flight from the top of the sector,
  their arrivals and their comings and goings over the colony, the Imperial transporter's visits, flash and wobble,
  and on day 253 the colony starved: the C.P.U. blown up, then three days more until the end is shown).
  The player's money is the same every day the original's log has (225 days, through day 253).
- **With the scripted player** (`build/draws/p1`): draw for draw to the end of the original's log with `INTERRUPTS=1`
  (4933 of 4933, day 256, the ten buildings blown up on day 253: the buildings
  put up, the mine's draws every fourth day, the Imperial transporter's gate flash, ship and wobble, the alien
  scout's flight out to its sector, back, out to the side, the landing place drawn and its landing, its next trip);
  through day 199 (2929 draws) without, where a step of the wobble falls inside a pass. The money is the same every
  day but the day the fund is set (read before it in the original).
- **Seeded 3c6ef3** (`build/draws/c1`, 320 days of the original logged): the original was logged with the **fed** play
  (`PLAY=tools/checks/plays/fed-1.json`: its colony never starves, its money rising 300 a day through day 320), so
  the remake is replayed with it too: `REPLAY=1 PLAY=tools/checks/plays/fed-1.json remake-draws.mjs build/draws/c1
  330 3c6ef3`, `SEED=3c6ef3 compare-draws.mjs build/draws/c1`. Draw for draw through day 290 (5414 draws of 7063).
  (Replayed idle, as it was before, the remake's colony starved from day 197 and its crime reached 40 on day 210,
  drawing an incident's countdown the fed original never drew: that was the play, not the crime rules.)
- At the remake's own pace (a pass every 4 frames) the draws part on day 1-2: the original's pass takes 4 to 6
  frames (22-25 passes a day, by what is drawn), and its first day begins at once after the briefing. The kinds and
  numbers of draws a day still agree (`DAYWORK`): the differences left are of values (an event drawn on another day).

### Where it parts, and why (not fixed)

- Seeded 3c6ef3 (fed), day 291: the aliens' scout, sent out from their home on day 290 after it had landed there
  (`F_c20f24`), leaves into space in the original on the half day of day 291 (`F_c17460`: its two offsets drawn); the
  remake's is still flying out to the side then (it heads down the grid, row by row, from its landing cell; it
  leaves about a day later), and a ship's volley is drawn in their place. Not read further: how the original's ship
  flies out from a landing (which row it keeps, how often a ship over an asteroid out of view is seen to).
- The wobble inside a pass: without `INTERRUPTS=1` the scripted replay parts on day 199 (above).
- **The pass rate**: the remake cannot follow the original's sequence at its own pace (above); exactness needs the
  original's passes, so it is a check, not a property of the game.
- **The authorisation screen** (day 60): the original's clock runs on while the screen waits; a pending new day comes
  at once when it closes and the next comes at the clock's phase, so the half day of that day is lost when the screen
  is closed in the first half of the clock's cycle (in the scripted runs always: one alien tick, one event countdown,
  one transporter day fewer). The remake has no screen and loses nothing; on average the original loses half a day's
  work there.

### Found and changed

1. **The aliens' nameless building kinds**: the race files hold records with no name (most 0, size 1 or 4) that
   the plans name (race 1's plan 7 starts with type 83). The original rolls the over-build chance for them and builds
   them (an invisible building) when it comes up. `tools/export/belt.py` now exports them (`name: null`);
   `scenarios.json` changes. `Aliens.plan` counted buildings still going up: the original counts completed ones.
2. **New ships**: every new ship draws its picture's turn (random(8)); the first transporter waits over the cell
   (12, 6) without a draw. The aliens' ships: below 64 one in five parks on a landing pad (random(5), random(pads)),
   the others (and 64, 65) appear over a cell drawn at random (random(16) column, random(32) row); 66 and up over
   (8, 8); the special ship 75 over (21, 3) (`Space.alienShip`).
3. **Guns**: every armed ship's volley comes round every 23 times it is seen to, with or without an enemy, each gun
   rolling random(10); the target pick moves the state's last byte on by 7 even with nobody to hit. The remake fought
   only when both sides were there (`Space.pass`, `Combat.pick`). The surface weapons: ion cannon, disruptor, napalm,
   chaos bomb random(10) < 5 / 2 / 2 / 2, drawn only over an enemy; the vortex mine random(100) < 20 (the aliens' 10)
   drawn always; the aliens' crawler random(100) < 10, their population hit random(10) drawn always.
4. **The ships seen to**: each pass the ships over the asteroid in view, then the ships over the asteroids of one
   slot turn of four (none in stasis), the player's before the aliens', each taking its step then counting to its
   volley (`Space.pass`).
5. **Ships over a surface** (`OrbitFlight`, new): the original's flight from cell to cell (eight directions, small
   steps, speed steps a time, the turn toward the waypoint at each cell's centre, the scaffolds at their last stage
   avoided by the small ships, the gradual turn of the large ones, the wrap at the grid's edges); the aliens' small
   ships' script (two waypoints, out past the rim, two more, round, again); the reinforcements' (out into space and
   back, then the same); every ship arriving from space put over a random cell; a ship leaving rises from the ground
   (26 times seen to) and flies out past the rim before it leaves, drawing its offset in space (random(10) - 5 twice).
   The remake drew random(16) and random(8) for every ship every pass instead (3000 draws in 100 days; the original
   about 40).
6. **The random events**: when the countdown runs out the next countdown is drawn first (random(140)), then the event
   unless forced, then, the first time, the manual's word: random(30) + 10 days and random(100) its place; the forced
   event waits (spec `Draws_spec.js`). **Reinforcements**: 6 to 11 ships (the original's loop counts down to 0), each
   of a kind drawn, its fittings drawn (random(8) the first, random(16) but 8 and 9 the others), coming from near a
   point at the top of the sector (random(300), y random(8), x random(8) - 4); the remake made 5 to 10 ships with
   fixed fittings in orbit.
7. **The Imperial transporter**: its gate's arrival and leaving over the asteroid in view flash 24 frames
   (random(4) each) and wobble the screen 16 times (n 8, 8, 7, 7 ... 1, 1, drawn in the interrupt); its arrival
   makes a ship (random(8)). `World.warp`.
8. **The aliens' attacks** (all races read): one day in five is random(5), not random(100) < 20; Kll-Kp-Qua: on a
   missile alarm each colony one time in four fires a quarter of its store; the attack's cooldown is set before the
   fleet is formed; the target is drawn after the fleet. Ore-eaters: the timer's salvo ends the day; the near check
   ends it when it finds something; the "near" salvo never fires (the original tests a draw for a negative) but each
   colony still draws random(10); the stocked salvo only with a target known. Tylaran: the target known first, then
   random(5). Swixaran: the spotted salvo ends the day; the ghost fleet goes to the first other target. The salvos:
   the quarter salvo draws kinds until one in store comes up; the "some" salvo 99 draws at most, never the mega
   warhead; the table salvo draws the count first, then the chance (taken when the roll is at most the chance), and
   needs a missile bay; all aim afterwards at a known target drawn at random (or the caller's). The alarms' quiet
   counts down at each look, the ranges are strict. The near check fires a mega warhead only from the store.
9. **Kll-Kp-Qua growth**: the hibernation pool fills only when the hives are full; without a protein plant the colony
   starves and does nothing else that day.
10. **The aliens' turrets**: power is the power converters or a power store for every race; the countdown at nought
    picks a ship as the guns pick (no draw, the state moved on) whether one is there or not.
11. **Countdowns from the first day**: the sensors' sweep on the first quarter day and every 32 after (the remake: the
    32nd), the viruses' spread on day 1 and every 6th, the collision warning on day 1 and every 21st (the remake used
    the day of the year).

12. **The comet** destroys the first asteroid in its path and is gone with it (the remake's went on through the belt).
13. **The aliens' colony ships**: the nearest free asteroid is the nearest by the belt's own distance, wherever it
    lies (a later slot wins a tie; the remake measured across plus down and left out the edge); the ship leaves by
    flying out past the rim (about 11 days for the slow colony ship), and over its target it comes in from the left on
    a row near the middle to a point drawn there (random(6) + 10 column, random(4) + 8 row) before it founds the colony;
    it stays there, empty, afterwards (the remake removed it, so the race never had a colony ship again). The pool
    gives min(pool, 200) colonists (at least 50 carried).
14. **The plan a colony wants** (the power or protein plan every 16 days) stays wanted until a plan is built; the
    remake forgot it the next day.
15. **The nameless kinds** have no build time: put up, they stand at once but are never counted as finished (the
    original's countdown wraps past its "under construction" bit), so the Kll-Kp-Qua have no "defence batteries".
16. **Ships in space** (`SpaceFlight`, new; `F_c154d2` over the two space lists from the quarter day, `F_c1756c`):
    at every quarter day (none in a storm) the player's ships in space, then their missiles, then the aliens' ships
    and missiles, each in the order it went out, each a step of its orders a time; flying to an asteroid (or home) a
    unit toward it only at the quarters of the half day and the new day, over it once within 8: last in the
    asteroid's list, over a cell drawn at random, its next step taken when the ships there are seen to. The remake
    moved them at the half day and new day marks themselves (`ShipOrders.move`, after the quarter's work and the date)
    and every pass took their instant steps. A ship keeps its turn in space (the remake turned it toward its course,
    which changed the large ships' gradual turn on arrival). `Space.ships` keeps the original's lists' order: a ship
    goes last when it is made, arrives or goes out (`Space.relink`), so the ships over an asteroid are seen to in the
    order they came (the remake: the order they were made). Spec `SpaceFlight_spec.js`.
17. **The row a ship arrives on**: the cell drawn on arrival is its waypoint, of which the column is let go and the
    row kept (`$C`, not `$D`, set to -1); flying out to a side it keeps to that row. The remake headed for no row and
    wrapped over the top or bottom, changing sides early.
18. **The climb takes a time of its own** (verb 3 then verb 18): a ship flying high enough spends one pass on the
    climb before it flies out; from the ground 26 passes turning, then one more; where nobody watches (`$C36E1C`, set
    for the space lists and the other asteroids) it is off the ground at once. The landing (verbs 9, 7, 1, 2, ported
    for LAND ON SURFACE and the aliens' scout): out to the side behind, a place drawn (column, row, up to 100 times,
    bare ground with nothing on it, or a finished building of kind 27, the landing pad, or 107: the original tests
    107, one past the aliens' landing pad 106), the flight there coming down to 26, then down a unit a pass (at once
    where nobody watches). Each ship's height is counted as the original's (`Ship.altitude`, 50 new). The remake
    landed on a free cell drawn among all at once.
19. **The aliens' scout** (`F_c20f24`): the first scout over the colony whatever it is doing, sent to sector
    random(40), 0 being the place before the table (319, 160); its script (`$C27346`: 3 18 23 16 9 7 1 2) has no
    report: home, out to the side and land. It explores toward the centre until it is exactly there (finding the
    player's colonies closer than 32 across and down); the player's scout too stops at the centre or on finding, and
    finds in the box of the sector it is in (above and left of it not counted). The remake drew 1 + random(40), took
    only an idle scout, reported, and came home to nothing.
20. **The screen's wobble** (`World.wobble`): the transporter's arrival waits for the whole wobble (its 16 steps
    drawn before anything else, as before); its departure does not: the steps come one every fourth frame in the
    interrupt after the flash (24 frames) and two more, between the game's own draws (`World.shake`). The remake drew
    them all at once.
21. **The player's scout reports** whatever it found, none or more (text 74 for 0). The remake reported only finds.
22. **A colony lost** (`F_c1bb4e`, idle and scripted day 253): each building in turn takes a blast of 120 (`F_c17f8c`,
    `F_c17f9c`; half in a screen generator's field, `F_c0f6f2`), is destroyed when its armour is gone (the ground's
    look drawn, random(3)), and explodes whether watched or not (the day's work runs with `$C36E1C` clear): the sound
    random(3) + 8 (`F_c22ea2`), then a large building's four pictures (`F_c18724`: the first from frame 0, the others
    random(6)) or a small one's one (random(6) at `c18036`; the big picture or the small one by word 8 of the kind's
    entry at `$165D6`, 25 or more the big: the remake marks the large buildings' as big only). Then
    every cell with a building still on it or a tile past the rocks is bare ground again (random(3) each). The remake
    drew only the ground (`Explosions`, `World.emptied`, `Surface.scatter`; the happenings carry the cell, the frame
    and the sound). Spec `Colonies_spec.js`.
23. **The end shown later** (`F_c1bcea`, `c1c594`): a game won or lost sets a count of 4 (again at each loss after);
    each half day counts it down, and at nought the end screen comes (`$C36E3C` = 10). The world goes on meanwhile:
    the original's logs run to the half day of day 256. The remake stopped at once (`World.ending`).
24. **No orbital shuttle**: nothing in the original makes one. The ships made are the start's transporter (`$37`),
    the construction yards' fighters, eagles and scouts (the yard window offers ship indices 1-3; `F_c1d134` keeps
    those three only), the space dock's types 4-8, the hangars' launches (`F_c1d160`: codes 2-4), the reinforcements
    (`$C28B0D`: codes 2, 3, 4, `$35`, `$36`), the Imperial transporter (`$37`), and a key handler (`c23244`, keys 1-8:
    codes 2-4 and `$35`-`$39`); none is code 1. The ship inventory lists texts 127-133 (not 126, the shuttle), and
    START NEW COLONY (icon 13) is on the transporter's bar alone (`F_c13678`: the bar `$C36FDC` for type `$37`; the
    default bar `$C36FB0`, scouts `$C36F9E`, destructor and terminator `$C37002`, battleship `$C37022`). So a colony is
    started only by a TRANSPORTER. Its verb 28 (`F_c1624e`): nothing when the asteroid has any building; else 30000
    from MONEY (text 286 when short), text 285, the C.P.U. placed (`F_c0fa6c`, not on an asteroid of the aliens'),
    the founding mark 500; the transporter stays. The remake let a yard build shuttles, let a shuttle start colonies,
    said 185 over an owned asteroid and removed the ship (`Orders.yard`, `Orders.ship`, `Space.colonise`).

## 2. The aliens, statistically

`monte-original.mjs <dir> [runs] [days] [first] [every]` runs the original run after run, reading every day the
decision counter, every 5 days the aliens' facts (`OriginalAliens`: colonies, population, buildings by type standing
and going up, ships by code, ships away from their colonies, missiles in store and queued, the player's money, whether
the first colony is known to them), and logs the run's seed (the generator's state at the layout); `monte-remake.mjs
<dir> [days]` runs the remake from the same seeds with the same play; `monte-compare.mjs <dir> [bucket]` sets them
side by side (mean and spread over the runs, Welch's t > 3 marked).

**Seeds.** Moving the language click (13 k frames for run k, as asked) gives states that lie close together in the
generator's one cycle: the runs' later draws are alike, so their 20 runs are far fewer independent samples (the plan
picks on the first decision day came out the same in most runs). `SEEDED=1` instead puts a scrambled state in where the
belt is laid out (`runto` the layout's first draw, the state poked), which the remake takes as its seed: the start is
then still the original's draw for draw (checked on one: `SEED=daa66d original-draws.mjs`).

**Plays.** Idle; the scripted player (`scripted-1.json`); and `fed-1.json`: idle, but the first colony's C.P.U. given
its first rates again every 100 days in both (a check's patch, so the colony does not starve on day 253 and the aliens
can be watched for 500 days: colony ships, a second colony, more ships, the player found).

| runs | days | measures differing (Welch t > 3) |
| --- | --- | --- |
| `build/monte/m1`: idle, click delays, 20 + 20 | 253 | population on day 100 |
| `build/monte/p1`: scripted, click delays, 20 + 20 | 253 | population on day 100 |
| `build/monte/f1`: fed, click delays, 20 + 20 | 500 | population on day 100, going up on day 300, types 96 and 101 on day 300 (correlated runs) |
| `build/monte/s1`: fed, **seeded**, 20 + 20 | 500 | population on day 100, going up on day 300 |

The seeded runs, mean ± spread, original | remake:

| day | 100 | 200 | 300 | 400 | 500 |
| --- | --- | --- | --- | --- | --- |
| alien colonies | 1.0 / 1.0 | 1.0 / 1.0 | 1.0 / 1.0 | 1.9 / 2.0 | 1.9 / 2.0 |
| alien population | 95 / 100 * | 321±143 / 282±117 | 429±207 / 417±212 | 741±255 / 687±279 | 864±251 / 929±364 |
| buildings standing | 11.2 / 11.2 | 16.9 / 16.9 | 20.8 / 21.0 | 29.8±3.3 / 32.1±2.4 | 39.0±3.5 / 40.1±3.4 |
| buildings going up | 0 / 0 | 0.5 / 0.9 | 0.1 / 2.2 * | 0.7 / 0.5 | 1.5 / 1.3 |
| alien ships | 2.0 / 2.0 | 2.1 / 2.1 | 3.2±1.6 / 3.3±1.9 | 4.9±2.8 / 5.0±4.0 | 6.5±4.3 / 6.9±6.2 |
| away from their colonies | 0 / 0 | 0.8 / 0.7 | 1.9 / 2.0 | 1.2 / 0.9 | 0.7 / 0.9 |
| missiles in store | 0 / 0 | 4 / 4 | 8 / 8 | 11.4 / 11.6 | 14.2 / 14.3 |

Decision days 8.0±1.2 / 7.5±1.5 (the first on day 60 in every run); the player's first colony known to the aliens
in 9 runs of 20 on each side (day 286±62 / 303±88); the second colony founded on days 325-340 / 310-335; the game
lasted 496±65 / 480±86 days (the player's colony lost in 6 runs on each side, the cause not read in the original;
once in the remake the alien home was struck by a comet, a game won).

The two measures that differ are the authorisation screen's lost half day (above): the alien colony wakes and grows a
day later (95 against 100 colonists on day 100, exactly, in every run), and its decisions fall a day later (the plan
put up on day 300 in the remake is still to come in the original). Nothing else differs beyond chance. What these runs
do not test: the aliens' attacks and salvos (the player is found late and rarely: no salvo was queued in any sample of
either side), the other five races, and a player who fights.

**Rerun after the ships in space were ported** (the remake's side only; the original's runs are the same): `s1` now
differs in population on day 100 and going up on day 300 (as before) and type 109 on day 400 (0.5±0.5 against
0.0±0.0 in the 17 runs that reached it, a spread of nought making Welch's t large; 0.1-0.3 when single changes are
undone, so taken as chance); `m1`, `p1`: population on day 100 only; `f1`: population on day 100, going up on day
300. The aliens' population on days 200-500 came out lower than in the first remake runs (264, 333, 576, 699 against
the original's 321, 429, 741, 864; t below 3 each), the first remake runs' being 282, 417, 687, 929: run by run the
same game in most runs to day 200 (13 of 20), then higher in some, lower in others (day 400: 5 higher, 7 lower), so
other games drawn rather than a lean; more runs would say. Ships, ships away from their colonies, missiles,
buildings: as before.

## Corrections to the notes

- aliens.md "20%" attack rolls are random(5) == 0 (above); the Ore-eaters' fleet-alarm salvo never fires; the alien
  turrets' power is types 103 + 81 for every race; the hibernation pool fills only when the hives are full.
- belt.md: the first event's countdown and event are drawn before the authorisation screen's own draws; the
  reinforcements are random(6) + 6 ships with drawn fittings.
- rules.md: the sensors' sweep comes on the first quarter day of the game, the viruses' and the collision warning's
  on the first day, then by their periods counted from there, not by the day of the year.
- military.md: ships in space move at the quarter days that carry the half day's flag (above), not on the half-day
  and day ticks; the spy script turns home on its first arrival in space (`F_c1756c` at `$C2731E`: the asteroid made
  known, the counts kept on the ship, target and home swapped) and reports at home; the aliens' scout's script is
  `$C27346` (above); a new ship's height is 50; off screen the climb and the landing are at once.
- rules.md, military.md: START NEW COLONY is the transporter's order, not a shuttle's; no orbital shuttle is ever made
  (item 24). checks.md itself: `build/draws/c1` was logged with the fed play, not idle.

## Not ported yet (found reading the scripts)

- The colony's surface hits (`$AC`): the original counts them and, at the colony's day (`F_c1da20`, 20 for the
  player's; `c20870`, 15 for the aliens'), blasts the first building found row by row (`F_c16214`, no draw) with 120
  through `F_c17f8c` (the explosions as a colony lost). The remake blasts a building drawn at random at the hit itself
  (`Combat.surfaceHit`). The surface damage's other building losses do not draw the explosion either.
- START NEW COLONY's approach (verb 27, `F_c161dc`): a transporter over a column other than 0 founds at once; over
  column 0 it draws a point (random(6) + 10 column, random(4) + 8 row) and flies there first. The remake founds at
  once (the large ships' arrival, which would put it on column 0, is not ported either).

- The spy mission's turn at its target in space (above): the remake still lands there, reports, and comes back.
- The large ships' arrival (`F_c17706`: types $37, $38, $42, $43 get the script `$C272C4`, 27 1: a point drawn
  near the middle when they come in on column 0, `F_c161ea`) and the aliens' colony ship's (`$C2734F` ends 27 1 28:
  over a column other than 0 it founds the colony at once; the remake always draws the point and flies there).
- The player's patrol (`$C272C8`: 3 8 1 8 1 17 8 1 8 1 9 25): waypoints drawn and flown; the remake's patrolling
  ships keep still. The climb (verb 3) for orders without GO TO; the hangar landing (verb 22); the survey's steps.
- Missiles and ships share a side's space list: the remake runs a side's ships, then its missiles.
- The fleets (`F_c220de`) were not checked against the original; their ships turn to their course in space.
