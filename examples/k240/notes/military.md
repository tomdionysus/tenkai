# Ships, fleets, missiles, intelligence and combat

What the original does with ships, fleets, missiles, satellites and fighting, read from the listing
(`listings/game/*.asm`) and checked where cheap in the running original (port 8084). Addresses are the emulator's;
they stay here and in `notes/program-names-military.txt`, never in `remake/`. The data is exported by
`tools/export/military.py` into `remake/data/military.json`; the aliens' side is in `notes/aliens.md`. Intricate
calculations have literal reference functions in `tools/reference/military/*.mjs`.

The costs, ores and build days of ships, weapons and missiles are also in `remake/data/rules.json` (the rules
helper reads the same tables); `military.json` adds what fighting needs.

Text numbers below are the game's own (1-based, `remake/data/texts.json`). The brief's numbers were one off in
places: the ship orders are texts 174-183, the fleet window 211-216, the large alien ship 536-537, the ghost fleet
538-539, the cloak 540, the end texts 250 (lost), 251 (Swixarans beaten), 310 (other races beaten), 316 (an enemy
asteroid destroyed).

## The clock (what drives everything below)

The vertical blank (50 a second) counts a byte from 100 down to 1 while no window is open (a window, `$C36E0C`
set, stops all of this: the original's single-player pause). It raises flags in `$C36E0E`, consumed once by the main
tick `F_c1c4e6`:

| when (frames into the 100-frame cycle) | flag | what runs |
| --- | --- | --- |
| 25, 50, 75, 100 | bit 4 ("quarter day") | the objects in space (`F_c154d2` over the player's and the aliens' space lists); every 32nd: `F_c1bd92` |
| 50, 100 | bit 3 ("half day") | lets slow movers step (ships flying alone, scouts exploring) |
| 50 | bit 5 ("strategic") | fleets `F_c220de`, comet `F_c1b05c`, the aliens `F_c207f4`, missiles built `F_c1c93a`, satellites built `F_c1ca0e`, `F_c1de40`, `F_c1e53c` |
| 100 | day (`$C36E0D`) | day counter `$C36E0F` 1..99 then the year `$C36E10`; fleets `F_c220de` again, comet, the player's colonies `F_c1da20`, the player's buildings' behaviours `F_c1c756` (turrets, yards, silos, repair), the cloak check `F_c20798`, virus spreading every 6 days `F_c17e2a`, stasis release every 32 days |

So **a day is 100 frames (2 seconds)**; checked in the emulator: the day byte advanced 1 per 100 frames, the
aliens' decision counter 1 per day. "Every n days" below means "when `day & (n-1) == 0`" on the tick named.

The main loop (`F_c1af2a`..) calls the tick, draws, then waits 2 frames: it is not paced to a fixed rate. Every
pass it runs the objects (`$C15ba0` verbs) of the asteroid on screen (all three of its lists), six of the 24
asteroid records in rotation (`F_c15520`, `$C156FA` the next index: each record every 4th pass), and the space
battles not on screen (`F_c156fc`). Measured in the emulator at the start of a game (race 1): a pass took 4
frames (the transporter's fire countdown fell by 1 every 4 frames, 12.5 a second), and an alien ship on an asteroid
not on screen counted down once every 16-17 frames. So objects on the asteroid not shown run 4 times slower, and
everything object-driven (ships' fire, fires, vortices, a missile's launch and fall) runs at the loop's speed, not
the day's. The remake should fix a rate (one pass per 4 frames matches the measurement) and decide whether to keep
the 4-times-slower rotation for asteroids not shown (it changes combat speed on unwatched asteroids); the checks
must say which.

## Records

### Objects (`$C08EF6`, 700 records of $36 bytes; `F_c1660c` finds a free one, `$C36A56` counts them)

Every ship, missile, explosion, fire, vortex and landing animation is an object, linked into one of an asteroid's
lists (+$0 the player's ships, +$8 the aliens' ships, +$10 effects and missiles) or a space list (`$C36890` the
player's, `$C36898` the aliens'), or a battle's lists (`$C368BA` + 32 x fleet: +$0 the player's, +$8 the aliens').

| field | meaning |
| --- | --- |
| $0 | next in list |
| $8 | type: 1 shuttle, 2 assault fighter, 3 combat eagle, 4 scoutship, $35 destructor, $36 terminator, $37 transporter, $38 fleet battleship, $39 orbital space dock; aliens' ships $3C-$43 (from the race file; $42 the large alien ship of race 6, $43 counted as "battleships" by intelligence); $2B missile in flight, $2A/$44 missile launch animation, $2D warhead falling, $27/$2F fire (napalm), $26/$2E/$33 explosions, $34 vortex, $44 the race-12 crawler, $48 a ship crashed, $4A, $4B special |
| $9 | frame/facing |
| $A,$B | map cell (column 0-16, row 0-32) on an asteroid; in space $A,$C are words: the position (0-319, 0-199) |
| $C,$D | target cell |
| $12,$13 | animation index, frame |
| $14 | flags (bit 7 immune to nukes, bit 6 drawn, bit 5 returning, bit 4) ; ships: their speed (type byte 1) |
| $15 | bit 7 the aliens' ; bit 6 fired this cycle ; bit 5 deflector on ; bit 4 ; bit 3 seen by sensors ; bit 2 disabled (static inducer) ; bit 1 warp shield on |
| $16 | fire countdown (see combat) |
| $17 | layer |
| $18,$19 | verb (1-based into the 45 verbs at `$C15BA0`) and its index; verb 4 runs the script at $1C from index $19 |
| $1A | missiles: accuracy then "shot down" ; scouts: survey state |
| $1B | missiles: warhead 0-10 |
| $1C | script |
| $20,$21,$22 | target asteroid index, home asteroid index, target asteroid id (checked on arrival: a changed id means it was destroyed) |
| $23 | scouts: the sector to explore (1-40) |
| $24,$26 | linked object, altitude/counter |
| $2A-$2F | the six hardpoints: equipment 0-15 or -1 |
| $30 | fleet number 1-8, 0 none |
| $31 | race 6's large ship: the superheat countdown |
| $32 | armour (hit points) |
| $34 | warp generator phase counter |

### Fleets (`$C08F0A` the player's 8, `$C08F0E` the aliens' 8; $124 bytes each)

| field | meaning |
| --- | --- |
| $0 | state (below) |
| $1 | destination asteroid id |
| $2,$4 | position in space |
| $6 | where it is: an asteroid (orbiting), -1 in space, -2 in battle, 0 nowhere |
| $A | destination asteroid |
| $E | home asteroid (where it came from: the retreat goes there) |
| $12 | the other fleet (intercept target, battle opponent) |
| $16 | ships in it (up to 65; $5555 marks a ghost fleet) |
| $18 | retreat percentage (default 100 = never) |
| $1A | the losses that make it retreat: ships x retreat% / 100, taken at the start of each battle or arrival |
| $1B | ships lost so far |
| $1C | the state it had before a battle |
| $1D | its battle record number |
| $1E | bit 7 seen by the player's sensors ; bit 6 ; bit 5 guard order |
| $20 | 65 longs: its ships (objects) |

Player fleet states (`$C2216A`): 0 idle, 1 deploy `F_c22254`, 2 attack `F_c2236c`, 3 intercept `F_c22462`, 4 guard
`F_c2219a`, 5 battle `F_c225bc`. Alien fleet states (`$C22182`): 0 idle, 1 go home `F_c22652`, 2 attack
`F_c227a0`, 3 intercept `F_c22a0c`, 5 battle `F_c22b44`.

### On the asteroid record ($2EE bytes, 24 at `$C08F02`), the fields this topic uses

$0/$8/$10 the object lists; $19 the id (-1 none); $1A,$1C position in space; $51 fallout (nuclear +7 up to 7,
anti-virus -1); $52 damage taken; $58 the anti-missile pods' flashes to show; $59 bit 7 stasis, bit 6 the aliens',
bit 4 known (visible on the tactical view), bits 0-1 owner (3 the player, 1 the aliens); $5A bit 7 virus, bit 0 the
ore-eaters' virus, bit 5, bit 4 has a space dock; $5D/$B2 the missile target (id/pointer; -1 the comet); $61
spy/attention count (+1 per intelligence report bought on it); $64 11 words the missiles in store; $7A 11 words the
missiles to launch; $90 11 words the missiles ordered; $A6 missiles to launch in all; $A8 ships waiting at the
landing pad; $AA satellites ordered; $AB satellites built; $AC hits from ships' surface weapons (20 on the player's,
15 on the aliens': a random building takes 120); $AE/$5E the satellite's target; $B6 10 words the ores in store, $CA
their sum; $CC the hangar: 3 x 20 slots of 8 bytes (type, speed, hardpoints x6 as long+word... see `F_c1d134`);
$2AC population; $2B4 sleep counter; $2CE (the power shortfall: turrets stop at 13, yards at 11, repair at 19, pods
at 5); $2DE.. the orbital space dock's job.

Per asteroid there is also a block of 40 words (`$C08F16` + $50 x i): the count of each building type (type n at
(n-1) x 2; the aliens' types 80-119 at (n-80) x 2).

## Ships

### The ship types (`$C26EFC`, 24 bytes each; 0-8 the player's, 11-18 the race's, copied from its file)

| byte | meaning |
| --- | --- |
| 0 | armour |
| 1 | speed - 1 (shown as SPEED n FN.) |
| 2 | hardpoints |
| 3 | build days (per ship) |
| 4,5 | ore A, amount |
| 6,7 | ore B, amount |
| 8 | the object type it becomes |
| $A | name text (aliens: their default weapons, 6 bytes at $A) |
| $C | cost (-1 means 200000) |
| $E | length in metres |
| $10 | space dock: animation step period; $12,$13 where it appears |
| $14 | space dock: the construction animation |

The player's: ORBITAL SHUTTLE (10 armour, speed 2, 0 hardpoints, 10 days, 2 selenium + 1 crystalite, 3000),
ASSAULT FIGHTER (20, 3, 1, 20 days, 2+2, 6000), COMBAT EAGLE (30, 3, 2, 30, 4+4, 8000), SCOUTSHIP (5, 2, 1, 20,
4+2, 3000), DESTRUCTOR (40, 2, 3, 48, 8 sel + 6 crys, 15000), TERMINATOR (50, 1, 4, 80, 8 sel + 2 dragonium, 34000),
TRANSPORTER (40, 1, 2, 114, 6 sel + 1 drag, 24000), FLEET BATTLESHIP (70, 1, 6, 114, 8 sel + 6 drag, 60000),
ORBITAL SPACE DOCK (120, 1, 4, 86, 10 bytanium + 20 dragonium, 200000). All in `military.json`.

### Equipment (hardpoints): `$C261CA` prices, `$C2715C` armour bonus, texts 135-150

| # | name | price | effect when the ship fires (each hardpoint, each fire cycle) |
| --- | --- | --- | --- |
| 0 | ION CANNON | 1000 | over an enemy asteroid: 50% a hit on a random building cell, 5 damage |
| 1 | DISRUPTOR | 6000 | over an enemy asteroid: 20%: four hits (a 2x2 block), 5 each |
| 2 | NAPALM ORB | 4000 | over an enemy asteroid: 20%: napalm on a random building cell |
| 3 | CHAOS BOMB | 12000 | over an enemy asteroid: 20%: napalm on a 2x2 block |
| 4 | VORTEX MINE | 5000 | over an enemy asteroid: 20% (aliens' 10%): a vortex (see missiles) |
| 5 | LASER | 1000 | 30%: a random enemy ship takes 2 |
| 6 | PHOTON CANNON | 4500 | 30%: 8 |
| 7 | PLASMA CANNON | 9000 | 30%: 5 |
| 8 | STATIC INDUCER | 4500 | 10%: a random enemy ship is disabled: skips its verbs and its next 100 fire countdown |
| 9 | WARP GENERATOR | 9000 | toggles the ship's warp shield: on for 3 fire cycles, off for 2; while on, the aliens' hits do 1 |
| 10 | DEFLECTOR | 12000 | sets the deflector: every hit on the ship is halved (arithmetic shift) |
| 11-15 | SHIELD X10..X50 | 1500, 3000, 5000, 6500, 8000 | armour +10..+50 (no effect when firing) |

"Over an enemy asteroid" means: not in a space battle (`$C36E29` clear) and the asteroid the ship is at is owned by
the other side (player ships: owner 1; alien ships: owner 3). Surface hits (`F_c1881c`) count +1 on the asteroid's
$AC (20 on a player asteroid, 15 on an alien one: one random building takes 120 and the count restarts).

The aliens use the same codes 0-10 (their own laser/photon/plasma damages from the race file: see aliens.md), and
11-15 are theirs alone: 11 lands troops (switches the ship to the landing script when over a player asteroid), 12
a crawler (10%: object $44, verb 41: wanders like a vortex, 4 damage), 13 raises the asteroid's radiation $61 by 4
every 4 days, 14 a quake (10%: $2AC -5 on a player asteroid: population), 15 the large ship's superheat.

A ship's armour when built = type armour + the equipment's armour bonuses (`F_c1982c`).

### Combat between ships (the ships' fire, `F_c19184`; reference `tools/reference/military/combat.mjs`)

Each object pass decrements the ship's $16: when it reaches 0 the ship fires every hardpoint in order (player ships
codes 0-10, aliens' 0-15); it goes on decrementing to -7, then is reset to 16 (and "fired" is cleared). One cycle is
23 passes. A new ship starts at 0 (fires on its first pass after -7... it starts at $16 = 0: the first decrement
gives -1, so its first shot comes after 6 + 16 passes).

Hitting a ship (`F_c197e4` the player's shots at the aliens' list +8, `F_c19792` the aliens' at the player's list
+0): the target is chosen by walking the list `n` nodes, `n = (seed byte $C09607) >> 4`, wrapping to the head at
the end; the seed byte is then increased by 7 (this is the random generator's own state byte, so it shifts the
next random numbers too). A one-ship list gives that ship. Damage `d`; if the target has its deflector on, `d >>=
1`; for the aliens' shots, if the target's warp shield is on, `d = 1`. Armour -= d; at 0 or less the target's verb
becomes 13 (explode, `F_c16f26`) and it is removed (its fleet's losses $1B + 1).

The random numbers (`F_c095b4`, `rand(n)`) are the game's one generator (another helper's: notes on the random).

### Space battles

A battle starts when an intercepting fleet comes within 8 (|dx|+|dy|) of its target fleet in space: both get state
5, `$6 = -2`, remember their state in $1C, point at each other ($12), compute their retreat thresholds, and their
ships move into the battle record `$C368BA + 32 x (the player's fleet index)` (+0 the player's, +8 the aliens'),
each placed at a random cell with the battle script `$C2733E` (move about: verbs 9, 8, 1, 5). The battle runs as
objects: the ships fire as above (`$C36E29` set: no surface weapons). Message 317 (to the player).

Each strategic/day tick, a fleet in battle (`F_c225bc`, `F_c22b44`): if its losses > its threshold (and its
retreat isn't 100%) it retreats: state 1 to its home asteroid, its ships back to its space list. Else if the other
fleet left the battle, it goes back to what it was doing ($1C), or home if that was intercept.

When the player watches a battle (`F_c1aec4`), the battle view runs it; when both lists are empty the view ends.

### Fleet movement (`F_c18b88`, reference `fleetStep` in `tools/reference/military/space.mjs`)

One step moves a position one unit toward a target, the first step of a Bresenham line from the position to the
target (recomputed each time, so it bends as the target moves): if |dy| > |dx| it always moves in y and in x only
when `2|dx| - |dy| >= 0`; otherwise always x and y when `2|dy| - |dx| >= 0`.

How often a fleet steps (the fleet update runs on the strategic tick and on the day tick, twice a day):

| who | steps a day |
| --- | --- |
| the player's deploy (state 1: "can use hi-speed powerplant") | 2 |
| the player's attack, intercept | 1 (strategic tick only) |
| the aliens' go-home (state 1) | 2 |
| the aliens' attack, intercept | 1; 2 for races 3 and 4 |

Arrival is within 8 (|dx|+|dy|) of the destination asteroid's current position.

### Player fleet states

- **deploy (1)**: if the destination's id changed (destroyed) or it is not known (bit 4 of $59 clear): idle. If it
  is an alien asteroid (bit 6) or has alien ships on it (+8 list): the order becomes attack (2). Steps; on arrival:
  speech 17 (FARRIVE), orbit there ($6 = destination), guard (4) if the guard flag is set, else idle; each ship goes
  from the space list to the asteroid (`F_c17706`: landing animation; ships below type $37 get the orbit script
  `$C272C8` from index 5).
- **attack (2)**: in space: steps on the strategic tick; on arrival as deploy, but computes the retreat threshold
  first and clears the losses. Orbiting: if retreat isn't 100% and losses > threshold: retreat home (state 1, the
  ships leave the asteroid into space).
- **intercept (3)**: if the target fleet isn't in space any more: go home (state 1). Steps toward it; within 8: if
  it is a ghost ($16 = $5555): message 539, the ghost record cleared, go home; else battle (above).
- **guard (4)**: (text 216; needs the fleet orbiting, text 134) sets the guard flag, follows the asteroid's
  position; each tick looks for an alien fleet in space and moving whose position is within 40 in x and in y of the
  asteroid: intercept it (state 3, home = the guarded asteroid; the ships leave the asteroid), message 317.

The orders (fleet window `F_c145c2`, texts 211-216): DEPLOY, ATTACK (an alien asteroid), INTERCEPT (CLICK ON
TARGET FLEET, text 311), GUARD; RETREAT % set in the window; "FLEET IS NOT ORBITTING THE CURRENT ASTEROID" (554).

Joining a fleet (`F_c21ede`): at most 65 ships; a fleet's first ship sets its retreat to 100. A ship leaving a fleet
(`F_c21e8c`) gets the orbit script.

### Single ships: orders (ship inventory `F_c13678`, texts 174-183)

Up to three orders are chosen; the combination selects one of 16 scripts (`$C27274` scripts, `$C27592` the order
triples), run by the ship's object as verbs:

| orders | script (verbs) |
| --- | --- |
| PATROL ASTEROID | take off, then circle: 3 8 1 8 1 17 8 1 8 1 9, goto 1 |
| LAND ON SURFACE | 3 9 7 1 2 (pick a free cell, move, land) |
| LAND IN HANGER | 3 9 22 1 2 (into the hangar: "HANGER BAY FULL" 172 when 20 there) |
| JOIN FLEET (n) | 29 |
| GO TO (asteroid) [+ PATROL] | 3 18 16 9 then patrol |
| GO TO + LAND ON SURFACE / IN HANGER | 3 18 16 9 7 1 2 / 3 18 16 9 22 1 2 |
| GO TO + GEOLOGICAL SURVEY + RETURN TO | 3 18 16 9 39 7 1 2 19 3 18 16 9 20 38 |
| GO TO + SPY MISSION + RETURN TO | 3 18 16 9 42 38 (verb 42 the spy report, `F_c14e7e`) |
| EXPLORE SPACE (sector) + RETURN TO | 3 18 23 24 16 9 38 |
| GO TO + START NEW COLONY / START NEW COLONY (the transporter's bar alone) | 3 18 16 27 1 28 / 27 1 28 |

Verbs used: 3 take-off/landing animation, 18 leave into space, 16 fly to the target asteroid (`F_c1756c`: steps
only on half-day ticks, 2 a day), 9 move to the orbit edge, 7 choose a landing cell, 2 land, 22 into the hangar,
29 join the fleet, 39 survey, 42 spy report, 23 explore (flies to the sector centre `$C27C1A`: 40 sectors of 40 x
40, centres (20 + 40c, 20 + 40r), c 0-7, r 0-4; marks every unowned asteroid inside the sector's box known, counts
them), 24 the scout's report (texts 73/74), 38 home again, 27 the approach (`F_c161dc`: over column 0 a point
drawn, random(6) + 10 column, random(4) + 8 row; else on at once), 28 found a colony (`F_c1624e`: only on an
asteroid without buildings, else nothing; costs 30000 from MONEY or text 286; text 285, a C.P.U. placed by
`F_c0fa6c` (none on an asteroid of the aliens'), the asteroid's sleep $2B4 = 500; the ship stays).

### Building ships

- **Construction yards** (building 26, `F_c1cd2e`, each yard each day): stops when the asteroid's power shortfall
  $2CE >= 11 or there is no WEAPONS FACTORY; with bit 3 of $5C clear only 40% of days. The yard's job (10 bytes at
  `$C36B3E` + 10 x yard: count, type, 6 hardpoints, days left): pays `(cost + equipment) / build days` from the
  VEHICLES fund each day (no fund: no progress; "VEHICLE CONSTRUCTION FUND RUNNING LOW!" 169); ores: on a day when
  `days left <= amount B` (and `<= amount A`) it takes one unit of each ore (none in store: no progress). (When
  `amount A < days left <= amount B`, the original uses a stale register for ore A: a bug; the remake takes ore B
  only.) When the days reach 0: a ship into the hangar (`F_c1d134`, armour with the shields' bonus), days reset,
  count - 1. A batch is 1-3 ships, 1-6 with CONSTRUCTION DROIDS (the only effect of that blueprint). The
  yard window (`F_c12440`) offers ship indices 1-3 only: ASSAULT FIGHTER, COMBAT EAGLE, SCOUTSHIP. Nothing makes an
  ORBITAL SHUTTLE (object code 1): every maker of ships was read (checks.md, item 24); its record exists, unused.
- **The orbital space dock** builds the big ships (types 4-8, `F_c1cea4` daily per asteroid with a weapons factory
  and a job at $2DE): same daily payment and ore rule, and a construction animation (`$C26EFC` bytes $10-$14); the
  ship appears at the dock's position. Only one space dock per asteroid (text 156; bit 4 of $5A).
- **The hangar** (`$CC`): three blocks of 20 slots of 8 bytes, one block each for ASSAULT FIGHTER, COMBAT EAGLE and
  SCOUTSHIP (`F_c1d134`: block = ship index - 1; any other index is not stored), a slot: armour, speed, the 6
  hardpoints. Ships leave it from the ship inventory.
- **The repair facility** (building 16, `F_c1e786`): every 8th day, while $2CE < 19: every building +1 health up to
  its type's health (+10 with BUILDING ARMOUR), and every ship in the hangar +1 armour up to its type's armour.
  Several repair facilities repair several times.
- **The landing pad** (building 27): lands one waiting ship (verb 26) each day.

### The transporter and the ore (`F_c1160e`, texts 279-283)

Up to 10 transporters (`$C29440`: object, its cargo of 10 ore words). The cargo holds 2000 units in all ("TRANSPORTER
CARGO BAY FULL!" 282); the asteroid's stores hold 300 x (STORAGE FACILITY + 2 x (STORAGE TOWER + PROTECTED STORAGE
TOWER)) ("ASTEROID STORES FULL!" 283). A click moves one step of `$C260E4` per ore: 50 of the common ores (selenium,
asteros, barium, crystalite), 5 of quazinc, bytanium, korellium, dragonium, 1 of traxium and nexos. The transporter
is the player's object $37 (the empire gives one at the start, text 287, armed with a laser and SHIELD X20).

## Missiles

### The table (`$C26016`, 8 bytes each, in the window's order; warhead = index)

name text, description text, cost, ore, amount: EXPLOSIVE 1000 (1 selenium), AREA EXPLOSIVE 8000 (2 barium),
NAPALM 6000 (1 quazinc), HELLFIRE 20000 (3 quazinc), NUCLEAR 50000 (5 asteros), SCATTER 10000 (3 selenium),
VIRUS 30000 (1 traxium), MEGA 65500 (1 nexos), STASIS 40000 (2 korellium), VORTEX 9000 (3 crystalite),
ANTI-VIRUS 10000 (4 barium). The blueprint each needs (`$C2606E`, Sci-Tek index; 0 none): NUCLEAR 17, VIRUS 33,
MEGA 14, STASIS 30, ANTI-VIRUS 4.

### Building them (`F_c1c93a`, strategic tick, every 8th day)

For each player asteroid not in stasis with a WEAPONS FACTORY (with bit 4 of $5C clear only 40% of the time): for
each type with an order ($90[i] > 0): if the store $64[i] is below the limit (10, 20 with MISSILE BAY EXTENSION) and
the MISSILES fund has the cost and the ore is there: take the ore, take the cost, order - 1, store + 1. One of each
ordered type per pass. Ordering in the window: + 1 at a time up to the limit (texts 100 and 413).

### Launching (`F_c10cfe` the window, `F_c1ca96` each MISSILE SILO each day)

The window needs a player asteroid and a silo (text 160). It moves missiles from the store ($64) to the launch
queue ($7A) and sets the target ($B2, CLICK ON TARGET ASTEROID 103; or the comet, text 558). Each silo each day:
when there are missiles to launch ($A6) and the silo is free, 70%: takes the first type with a queued missile,
makes a missile object ($2B; on the asteroid on screen a launch animation $2A first), warhead = type, $A6 - 1.

When the launch animation ends (`F_c172a4`): the missile leaves; its accuracy is set from the distance to the
target (reference `accuracy`):

    d = sqrt(dx^2 + dy^2)    (integer, Newton's method, F_c1a4be; squares at 65536 or more give 255)
    d = clamp(d, 25, 225)
    accuracy = (225 - d) >> 1        0..100 %

The window shows TARGET ACCURACY only with the MISSILE GUIDANCE SYSTEM blueprint; the accuracy itself is the same
without it.

### Flight (`F_c1756c`, verb 16)

A missile in space steps one unit toward its target asteroid's current position each time the space lists run
(the quarter-day ticks: 4 a day; ships flying alone step only on the half-day ones: 2 a day), aborting if the target's id changed
(destroyed: removed) or (the player's missiles, except against race 4) the target is no longer known. The aliens'
missiles seen by the player's sensors (the sensor bitmap `$C08EE6`, a bit per pixel of space) raise INBOUND (speech
7, again after 8 days at the earliest). Arrival: within 8.

### Arrival (`F_c17706`, `F_c17a8c`)

1. `rand(100) < accuracy` or the missile is lost (a miss: no effect, nothing shown).
2. The anti-missile pods: (the player's missile at an alien asteroid, except ANTI-VIRUS) with `n` pods (building 4,
   or the race's own counted in the same slot), chance `20 + 4(n-1)` %; (an alien missile at a player asteroid,
   unless the power shortfall $2CE >= 5) `20 + 2(n-1)` %; both capped at 70. If `rand(100) <= chance` the missile is
   shot down (explodes at altitude 50, no effect). The pods flash 2n times ($58).
3. The warhead falls (object $2D, verb 14) from altitude 200 at 8 per pass onto a random occupied cell (SCATTER and
   ANTI-VIRUS: the centre (8,16)) and does its effect (`$C17BE0`):

| warhead | effect |
| --- | --- |
| EXPLOSIVE | 2x2 block (offsets (0,0),(1,0),(1,1),(0,1)): 10 damage on each building cell |
| AREA EXPLOSIVE | 25 cells (5x5, spiral `$C27536`): 10 each |
| NAPALM | 25 cells: napalm each (5 damage, 8 against race 6; and a fire that burns 1 a loop) |
| HELLFIRE | 9 cells (3x3): napalm, with spreading fires (below) |
| NUCLEAR | every building 7 damage (10 when race 5's own); every ship on the asteroid not immune: 25% destroyed; fallout $51 + 7 (if < 7); the screen flashes |
| SCATTER | an explosion at the centre, then 25 random occupied cells: 10 each |
| VIRUS | 9 cells (3x3): 120 each, and ground tiles there become virus tiles; the asteroid's virus flag set |
| MEGA | the asteroid is destroyed (text 272; bonus 100000 and text 316 if it was the aliens') |
| STASIS | the asteroid's stasis flag: it does nothing (no colony, AI, building, missiles); each 32nd day 30% chance it ends |
| VORTEX | a vortex object (below) |
| ANTI-VIRUS | every virus tile becomes neutralised (reverts to ground 1 in 8 per spreading pass); fallout - 1 |

Building damage (`F_c0f6f2`): if the cell is screened (bit 7 of the map cell: SCREEN GENERATOR's field) the damage
is halved (at least 1); `health -= damage`; at 0 or less the building is destroyed (its count - 1, rubble tiles).
Unless a ship's weapon did it, the damage is added to the asteroid's $52.

Fires (`F_c16c7c`, objects $27 small and $2F large): each time the animation loops, 1 damage (2 against race 6) to
the building under it; HELLFIRE's fires at each `$FD` frame: `rand(20) < 4` spreads a new napalm hit to a
neighbour (offsets `$C27582`).

Vortex (`F_c180ec`, object $34, verb 15): every step `r = rand(100)`: 99 splits (a new vortex); 51-98 if on a
building: 2 damage (5 against race 5); 48-50 the vortex dies; 0-47 moves to neighbour `r / 6` (8 directions, the
offsets depend on the row's parity, `$C271AC` / `$C271BC`).

Virus spreading (`F_c17e2a`, every 6th day): for each asteroid with the virus flag, not in stasis, each virus tile:
picks one of 4 neighbours (up, left, right, down) at random: 120 damage there and that ground becomes virus; the
ore-eaters' virus (bit 0 of $5A) instead moves 1 unit of a random ore deposit (of 10). Neutralised tiles revert 1
in 8. With no virus tile left, the flags clear. Against race 3 only the player's first VIRUS missile works (later
ones only explode).

The race-specific alien warheads (VIRUS, ANTI-VIRUS, VORTEX, STASIS, NUCLEAR fired by the aliens) jump to the
race's own routines: see aliens.md.

The comet (texts 558, 72): a missile at the comet that arrives within 4 destroys it if NUCLEAR or MEGA
(`F_c1b0d2`).

## Turrets and other defences (the player's buildings, `F_c1c756` daily; table `$C1C7EE` by type)

| building | each day |
| --- | --- |
| LASER TURRET (28), the PROTECTED buildings (32-34, 37) | countdown from 5; at 0 a random alien ship on the asteroid takes 2 (deflector halves) |
| PLASMA TURRET (18) | same, 5 |
| PHOTON TURRET (19) | same, 8 |
| (TURRET OPTIMISER) | doubles all three |
| ANTI-MISSILE POD (4) | shows the flashes; the shooting down is the chance above |
| MISSILE SILO (15) | launches (above) |
| REPAIR FACILITY (16) | repairs (above) |
| CONSTRUCTION YARD (26), LANDING PAD (27) | above |
| C.P.U. (21) | counts down $2D2, $2D4, $2D6 |
| GRAVITY NULLIFIER (13) | clears bit 2 of $59 when $2CE >= 3 |
| MINE, DEEP BORE MINE, SEISMIC PENETRATOR, ASTEROID ENGINES | the economy's (rules helper) |

Turrets stop while the power shortfall $2CE >= 13. The aliens' turrets: aliens.md.

## Intelligence (`F_c0b51e`, texts 471-501)

The window needs a spy satellite at the asteroid (SELECT A SPY SATELLITE 501, "NO SPY SATELLITE ORBITTING" 502).
Satellites: ordered in the satellite window (`F_c10ac4`, text 476) at a player asteroid; built every 16th day
(`F_c1ca0e`, strategic tick) at a player asteroid with a weapons factory: 10000 from the INTELLIGENCE fund and 2
barium ("MORE BARIUM NEEDED" 477), ordered - 1, built + 1; the target asteroid set by clicking.

Each time the window opens, each report is "accurate" with 80% (`rand(100) < 80`) for that visit. A report is
paid once a visit (from the INTELLIGENCE fund; "INSUFFICIENT FUNDS FOR THAT REPORT!" 594) and adds 1 to the
target's $61.

| row | report | price | accurate | inaccurate |
| --- | --- | --- | --- | --- |
| 0 | POPULATION | 8000 | the population & ~15 | rand(1000) & ~15 |
| 1 | MISSILE INVENTORY | 15000 | the store summed into low/medium/high/other by the race's class table | each class + rand(8) - 4, at least 0 |
| 2 | NUMBER OF ENEMY ASTEROIDS | 30000 | the aliens' asteroids | rand(4) + 1 |
| 3 | OUR ASTEROIDS KNOWN TO ENEMY | 40000 | up to 6 from the aliens' target list | each player asteroid (up to 4) with 50% |
| 4 | BUILDING INVENTORY | 8000 | the buildings summed by class (general, defence, offence, power: byte 9 of the race's building types) | each + rand(12) - 6, at least 0 |
| 5 | MAKEUP OF DEPLOYED FLEET | 25000 | the asteroid's fleet ($2DA): battleships ($43) and others | battleships + rand(4) - 2 (>= 0); others + rand(20) - 10, at least 5 |
| 6 | DESTINATION OF DEPLOYED FLEET | 25000 | its destination | a random asteroid |
| 7 | DESTINATION OF MISSILE STRIKE | 25000 | the asteroid's missile target ($B2) if missiles queued ($2D8) | a random asteroid |

The scout's spy mission (verb 42, `F_c14e7e`, SCOUT SPY REPORT 472-474) counts the buildings, ships, transporters
and battleships at the asteroid, free.

## End of the game (`F_c1bcea`, called when a colony is lost or destroyed)

Counting the existing asteroids with any of $59's bits 0, 1, 6: if none is the aliens' the player has won: text
310 (race 6: text 251), the end screen after 4 strategic ticks. Else if none is the player's: lost, text 250.
A colony whose population reaches 0 (`F_c1bb4e`) loses every building (120 damage each), its counts and terrain;
if it was the aliens', bonus 100000 and text 316. An asteroid destroyed (MEGA, collision, comet, the large ship)
goes through `F_c1b81e`: its ships, fleets and objects removed, the record cleared, then the end check.

## Unknown, not read

- The battle view (`F_c1aec4`, `F_c158c6`) and the ship movement verbs in a battle (only their effect on combat
  timing matters: the fire cycle does not depend on movement).
- Leaving the hangar, and where the orbital shuttle is made.
- The guard check uses the alien fleet's flag $1E != 0 as "moving"; what sets/clears every bit of $1E.
- The yard job table's filling from the window (`F_c13266`).
