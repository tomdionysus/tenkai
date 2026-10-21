# The rules data and the colony economy

What the original's colony simulation does, read from the listing (`listings/game/`) and the image
(`build/image/slow.bin`), with the tables exported by `tools/export/rules.py` into `remake/data/rules.json` (and the
texts into `remake/data/texts.json`, `french.json`, `german.json`). Addresses are the emulator's; they stay here.
Literal reference functions for the intricate parts are in `tools/reference/` (`random.mjs`, `colonyDay.mjs`,
`buildingsDay.mjs`, `market.mjs`). Names of routines and variables: `notes/program-names-rules.txt`.

Related exports by the other helpers: `remake/data/belt.json` (the belt, the clock's other counters, the random
events, comets) and `remake/data/scenarios.json` (the races, their scenario files: the alien buildings and ships).

**Checked against the running original** (session on 8082, scenario 1, the starting CPU colony, days 29 to 69 of
year 380 and 29 to 69 of 381): `colonyDay.mjs` run from the record and the random state read at the colony
routine's entry gives, at its exit, the same money, population, air/food/water/power made, used and stored, crime,
radiation, CPU rates and random state, every day (40 days and 39 days, no difference). Not yet checked live:
buildings (construction, mines, power shortfalls, workers), yards, missiles, the market and the transporter (they
need building and ordering through the windows).

## The texts

- `english.mgl` (and french, german), unpacked: a word table of offsets (the first is the table's length, 605
  texts), each text ends at 0, `$FF` is a line break (exported as `\n`). Text n is `F_c0fec8(d0 = n)` (from 1).
- French and German use the font's own codes for accented capitals: 1 = Ç, 2 = Ü, 3 = Ä, 4 = Ö (exported as
  Unicode). English text 493 holds `$` and `&` inside "HIGH $YIELD" and "&WARHEADS": kept as they are (probably
  colour or tab codes of the window text runner; not checked).
- The numbers in the brief were off by one in places: buildings are texts 1-34 and 186-203 (the player's 35-40 are
  186-202 even numbers), ships 126-133, weapons 135-150, ores 107-116, missiles 78-99, blueprints 371-386 (Sci-Tek
  also sells buildings, ships and weapons under their own names).

## The clock and pausing

- The vertical blank interrupt (`c09334`, 50 a second) counts `$C0955E` down from 100. At 75 and 25 it sets bit 4
  of `$C36E0E` (a quarter day), at 50 bits 3, 4 and 5 (bit 5: the half-day work), at 0 bits 3 and 4 and the flag
  `$C36E0D` (a day), and reloads 100. **A day is 100 frames, 2 seconds.**
- While `$C36E0C` is set the interrupt does not count at all: **the game's time stops**. Every window and message
  sets it on opening and clears it on closing (the building menu, Sci-Tek, the funds, the ore windows, every
  message box `F_c11978`, the yards, the reports...). So in single player the belt stands still whenever a window
  is open; the remake's single-player rule is exactly that.
- `GAME PAUSED.` (text 557, `F_c0af84`) is a modal loop drawn over the view that waits for a key or a mouse button
  (or a countdown `$C28338` of frames); nothing of the game runs meanwhile.
- The day flag is a flag, not a count: if the main loop were held longer than 100 frames a day would be lost
  rather than queued (never seen in normal play).
- The date: `$C36E0F` the day of the year 1-99 (`F_c1c8c0`: +1 each day; at 100 it becomes 1 and the year
  `$C36E10` +1), the text `E2.380.01` at `$C36E12`. **A year is 99 days.** A new game starts at year 380, day 1.
  "Every N days" in what follows always means "on the days of the year divisible by N" (`$C36E0F & (N-1) == 0`),
  so the rhythm restarts each year (day 99 is followed by day 1).

### The order of things in a day (`F_c1c4e6`, called from the main loop)

At the half-day mark (bit 5, frame 50 of the 100), in this order:

1. `F_c220de` fleets (both sides), `F_c1b05c` the comet's move.
2. `F_c207f4` the alien colonies (their buildings, F_c1dd96 for their screens).
3. `F_c1c93a` missile building (every 8th day), `F_c1ca0e` satellite building (every 16th day).
4. `F_c1de40` the random-event countdown (`belt.json` randomEvents).
5. `$C368B9` countdown; `F_c1e53c` the Imperial Transporter.

At the day mark (the flag), in this order:

1. `F_c1c8c0` the date +1.
2. `F_c220de` fleets, `F_c1b05c` the comet again.
3. `F_c1da20` **every player colony's day** (below), asteroid 0 to 23.
4. `F_c1c756` **every colony's buildings' day** (below), asteroid by asteroid, record 0 to 99.
5. `F_c20798` (scenario 6 only: the cloak check, text 540).
6. Countdowns: the message cooldown `$C36E0B` (the "rapidly declining" warning), `$C36E24`-`$C36E27`; every 6th
   day `F_c17e2a`; the meteor countdown `$C36E0A` (then `F_c1e426`, the shower); the start nullifier `$C36E09`
   (254 days at the start: then the first asteroid's free gravity field ends unless it has a nullifier); every
   21st day `F_c1b340`; every 32nd day each asteroid in stasis is freed with chance 30 in 100.
7. On day 1 of a year: `F_c1e4c4` the new ore prices.

Every quarter day (bit 4): the magnetic storm countdown `$C36E08`, the fleet/alien timers (`F_c154d2`), and every
32 quarters `F_c1bd92`.

## The asteroid record (`$2EE` bytes, 24 of them from the pointer at `$C08F02`)

Beside it, per asteroid: the building records (`$578` bytes: 100 records of 14 bytes, from `$C08EFA`), the
completed-building counts (`$50` bytes: a word per type 1-40, from `$C08F16`) and the surface grid (`$8C4` bytes:
17 x 33 cells of 4 bytes, from `$C295A0`). Known fields:

| offset | size | what |
|---|---|---|
| 0 | long | the first ship at this asteroid (a list through each ship's long 0) |
| $18 | byte | speed ($FF: engines off) |
| $19 | byte | negative: destroyed / not in play |
| $1A, $1C | word | position |
| $28 | text | the name (`AST:OHC-955`) |
| $3C | 10 words | the ore deposits in the ground |
| $50 | byte | the radiation level 0-10 (shown x 10 %) |
| $51 | byte | radiation added by events (leaks, flares, burnouts) |
| $54 | word | the crime level 0-310 |
| $56 | byte | days to the next incident |
| $57 | byte | days of strike left |
| $58 | byte | incoming missiles (for the anti-missile pods) |
| $59 | byte | bits 0-1: 3 the player's colony, 1 an alien one; bit 2 gravity field on; bit 3 engines on; bit 4 known to the player (aliens); bit 6 an alien colony; bit 7 in stasis |
| $5A | byte | bit 1, 2 virus outbreak, bit 4 a space dock in orbit, bit 5 redraw the shields, bit 6 ... |
| $5C | byte | the work bits (workers, below) |
| $60, $61 | byte | (aliens) / days of halved power |
| $62, $63 | byte | meteors left to fall, days between them |
| $64 | 11 words | missiles held, by type |
| $90 | 11 words | missiles ordered |
| $A6 | word | missiles loaded |
| $AA, $AB | byte | satellites ordered, satellites built |
| $AC | byte | a counter (20 reached: `F_c16214`, not read) |
| $B6 | 10 words | the ore in store, by ore |
| $CA | word | the ore in store, in all |
| $CC | 3 x 20 x 8 | the hangars: fighters, eagles, scouts (armour, ...) |
| $2AC | word | population |
| $2AE-$2B3 | | the deep-space ship's build animation |
| $2B4 | word | non-zero while the colony is being founded (500 for the player) |
| $2B6, $2B8, $2BA | word | power made, used, stored |
| $2BC, $2BE, $2C0 | word | air made, used, stored |
| $2C2, $2C4, $2C6 | word | food made, used, stored |
| $2C8, $2CA, $2CC | word | water made, used, stored |
| $2CE | word | the power shortfall (0, or 40 - the place in the power order where power ran out) |
| $2D0 | word | spare workers (may be negative) |
| $2D2, $2D4, $2D6 | word | the CPU's air, food and water per day (300, 250, 250, falling 1 a day) |
| $2DE-$2EA | | the deep-space ship order: count, ship, 6 weapons, days left, ore A left, ore B left, travel step |

A building record (14 bytes): type (0 empty), armour, build counter (bit 7: under construction, the rest the days
left), 0, the cell offset (word: row x $44 + column x 4 in the grid), the other three cells' offsets for a 2 x 2,
the yard slot (byte 12).

## The player's buildings (`$C24D9C`, 40 records of 10 bytes, by type - 1)

`name text (w), description text (w), cost (w), armour (b), build days (b), scaffold stages (b), 0`. Exported as
`rules.json` `buildings` keyed by name, with `id` the type. Type n is named by text n for 1-34 except type 6
(DECONTAMINATION FILTER, 186; text 6 SCAFFOLD is the building-site's name), 18 (PLASMA TURRET, 188) and 19
(PHOTON TURRET, 190); types 35-40 are MEDICAL CENTRE, ENVIRONMENT CONTROL, PROTECTED ENV/CTRL, HYDROPONICS,
HYDRATION PLANT, SECURITY CENTRE (texts 192-202). The same names and the power order are in `$C28A60`.

- **Footprint**: types 21-26 (C.P.U., SEISMIC PENETRATOR, ASTEROID ENGINES, POWERPLANT, COMMAND CENTRE,
  CONSTRUCTION YARD) take 2 x 2 cells; all others one cell (`c0f3c6`). A cell can be built on when its grid word
  2 is a ground tile $2D-$2F; 0 is space ("YOU CANNOT BUILD IN SPACE!"), a building or another tile is "YOUR SITE IS
  OBSTRUCTED.". The landing pad needs room from the edge (text 284).
- **Placing** (`F_c0f372`): only on a colony with people (else text 420 "COLONY NOT YET ESTABLISHED!"); at most
  100 buildings an asteroid (text 448 "ASTEROID STRUCTURE TOO WEAK!"); a construction yard takes one of 64 yard
  slots in the whole game (text 165); the cost comes from the CONSTRUCTION fund (text 154 when it is short, nothing
  happens). The record gets armour from the table (+10 with BUILDING ARMOUR), build counter = build days | $80.
- **Building** (`F_c1c35e`, every day): the counter falls by one; the scaffold picture is stage 0-3 by the quarter
  of the build time left (never more than the scaffold stages); at 0 the building is done and its type's count
  goes up. On completion: the C.P.U. founds the colony (population 50, CPU air 300, food 250, water 250 a day, the
  founding mark cleared); a SECURITY CENTRE lowers crime by 100 and resets the incident timer; a SCREEN GENERATOR
  redraws the shields; a COMMAND CENTRE adds to the global count `$C36A5E`; a GRAVITY NULLIFIER turns the field on.
- **The build menu** (`$C25F2A`, 39 entries: type, blueprint needed or 0), exported as `buildMenu`. The C.P.U. is
  not in it (a colony's C.P.U. comes with the colony). Needing a blueprint: SOLAR MATRIX and PROTECTED SOLAR MATRIX
  (SOLAR MATRIX), POWERPLANT, SEISMIC PENETRATOR, ORE TELEPORTER, PLASMA TURRET, PHOTON TURRET, ANTI-MISSILE POD,
  SCREEN GENERATOR, GRAVITY NULLIFIER, REPAIR FACILITY, ASTEROID ENGINES. The ten function keys hold a building
  each (`$C29530`); a new game starts with F1-F10 = RESIBLOCK, LIVING QUARTERS, MISSILE SILO, MINE, LANDING PAD,
  SOLAR PANEL, POWER STORE, SOLAR GENERATOR, CONSTRUCTION YARD, COMMAND CENTRE (`quickKeys`).
- Another list of the 40 types in a different order is at `$C25FC6` (purpose not read; perhaps the building
  counts window).

## A colony's day (`F_c1da20`, for each asteroid that is the player's colony, not destroyed, not in stasis, not being founded)

Reference: `tools/reference/colonyDay.mjs` (checked live, above). Word arithmetic throughout.

```
if population == 0: F_c1bb4e (the colony is lost) ; next asteroid
money += population * 2 + 100                       (the colony's income, every day)
if counter $AC >= 20: $AC = 0; F_c16214             (not read)
F_c1dd96   shields: when the redraw bit is set, clear every cell's shield bit, then, if the power reaches the
           screen generators (shortfall < 21), set it on the 48 cells around each (offsets at $C289D8)
radiation  F_c1d21a
population F_c1d264
air        F_c1d720
food       F_c1d794
water      F_c1d810
power      F_c1d88c
workers    F_c1d6ba
crime      F_c1d342
deep-space ship construction F_c1cea4
meteors    F_c1fcae (one falls every 5 days while some are due)
```

**Radiation** (0-10):
```
level = asteros deposit / 100 + ((traxium deposit's low byte >> 1) | 1) + nexos deposit's low byte + events  (bytes)
if shortfall < 20: level -= 3 * DECONTAMINATION FILTERs; below 0 -> 0
if level >= 11: level = 10
```
(The deposits' low bytes, not the deposits: a quirk; with the usual 0 deposits of traxium the term is 1.)

**Population**:
```
most = CPUs * 100 + LIVING QUARTERS * 50 + (RESIBLOCKs + PROTECTED RESIBLOCKs) * 150
if population <= 30 and no warning in the last 10 days: warning (10 days): text 450 if no food stored, else
    259 if no water, else 449 if no air, else 355
if random(10) < 6: population + 1
if random(10) == 0: population - 1
if virus: if (population + 50) / 100 > MEDICAL CENTREs: population - 2, else the virus is over
i = radiation - (MEDICAL CENTREs, or 0 when shortfall >= 16); below 0 -> 0
if deathPercent[i] >= random(100): population - 1           deathPercent = 0 10 11 13 14 17 20 25 33 50 100
population = min(population, most), not below 0
```

**Air, food, water** (each colonist uses one of each a day):
```
air made   = (LIFE SUPPORT, 0 if shortfall >= 25) * 500 + CPUs * cpuAir
food made  = (HYDROPONICS,  0 if shortfall >= 23) * 400 + CPUs * cpuFood
water made = (HYDRATION PLANT, 0 if shortfall >= 24) * 500 + CPUs * cpuWater
left = stored + made - population
if left < 0: stored = 0; crime += 2; population -= deficit (air), deficit / 10 + 1 (food), deficit / 5 + 1 (water)
else stored = min(left, CPUs * 1000 + (ENVIRONMENT CONTROL + PROTECTED ENV/CTRL) * (5000 air, 600 food, 600 water))
```
The C.P.U.'s own rates start at 300 / 250 / 250 and **fall by one every day** (the C.P.U.'s daily routine
`F_c1c890`), so a colony must build life support, hydroponics and hydration within a year or two. Events zero the
stores (valve failure: air; pipeline: water; computer failure: power).

**Power**:
```
made = SOLAR PANELs * 2 + SOLAR GENERATORs * 4 + (SOLAR MATRIX + PROTECTED SOLAR MATRIX) * 8   (all x 2 with POWER AMPLIFIER)
if asteros deposit > 0: (every 4th day the deposit falls by one, POWERPLANTs or not) made += POWERPLANTs * 32
made += CPUs * 8
if halved-power days > 0: days - 1; made = made / 2
have = made + stored
use, in the power order (rules.json power.order, the table $C28A60): each type's completed count x its daily use
    ($C28A38), except SCREEN GENERATOR 7 each, GRAVITY NULLIFIER 4 each while the field is on, ASTEROID ENGINES
    (speed + 2) each; the counting of those three walks 101 records (one past the asteroid's own: an overrun)
each use is taken from `have`; the first one that makes it negative fails: shortfall = 40 - its place (0-39) and
    stored = 0 (that type and all after it go without; their use is still added to "used" for the display)
if none failed: shortfall = 0; stored = min(have, CPUs * 50 + POWER STOREs * 200 (x 2 with HI-ENERGY POWER STORES))
```
A building works only while the shortfall is below a threshold, which is 40 - its own place in the order (for
the plasma and photon turrets the laser turret's place): life support 25, hydration 24, hydroponics 23,
decontamination 20, screen generator 21, repair 19, medical 16, turrets 13, yard 11, mine 9, deep bore 8, seismic
6, anti-missile pod 5, gravity nullifier 3, engines 1. The order is C.P.U., POWERPLANT, LIVING QUARTERS, RESIBLOCK,
POWER STORE, STORAGE FACILITY, SOLAR PANEL, SOLAR GENERATOR, SOLAR MATRIX, PROTECTED SOLAR MATRIX, STORAGE TOWER,
ENVIRONMENT CONTROL, PROTECTED ENV/CTRL, LANDING PAD, MISSILE SILO, LIFE SUPPORT, HYDRATION PLANT, HYDROPONICS,
COMMAND CENTRE, SCREEN GENERATOR, DECONTAMINATION FILTER, REPAIR FACILITY, PROTECTED RESIBLOCK, PROTECTED STORAGE
TOWER, MEDICAL CENTRE, PHOTON TURRET, PLASMA TURRET, LASER TURRET, SENSOR ARRAY, CONSTRUCTION YARD, WEAPONS
FACTORY, MINE, DEEP BORE MINE, SECURITY CENTRE, SEISMIC PENETRATOR, ANTI-MISSILE POD, SATELLITE SILO, GRAVITY
NULLIFIER, ORE TELEPORTER, ASTEROID ENGINES.

**Workers** (`F_c1d6ba`): 8 people per working building, served in this order, each group's work bit cleared when
the people run out (and every group after it):
```
spare = population
spare -= MINEs * 8                                   bit 1
spare -= (DEEP BORE MINEs + SEISMIC PENETRATORs) * 8 bit 2
spare -= CONSTRUCTION YARDs * 8                      bit 3
spare -= MISSILE SILOs * 8                           bit 4 (missile building)
spare -= COMMAND CENTREs * 8                         bit 5
spare is shown as SURPLUS; during a strike all bits are cleared (and the strike's days fall by one)
```
A building whose bit is clear works only 4 days in 10 (`random(10) < 4`), rolled each time it would work.

**Crime and security** (`F_c1d342`; the colony summary shows text 342 + (crime >= 40 ? crime / 100 + 1 : 0):
ASTEROID SECURE / LOW MORALE / SOCIAL UNREST / MAJOR CRIMINAL ACTIVITY / SECURITY ALERT!):
```
if population > 50 and (population - 50) / 100 > SECURITY CENTREs: crime + 1   else crime - 1 (not below 0)
crime = min(crime, 310)        (+2 more for each air, food or water shortfall, above; -100 per security centre built)
if crime < 40: timer = 0; done
timer - 1: if it was 0, timer = random(30) + 30 and done; if not now 0, done
incident by crime (rolls in this order):
  < 100: random(2) != 0: strike random(20)+10 days (text 350); else theft random(90)*100 + 1000
  < 200: random(3): 0 theft random(400)*100 + 10000, 1 strike random(70)+30, 2 desertion random(10)+5 (only if population >= 50; text 351)
  < 300: random(4): 0 theft random(500)*100 + 50000, 1 desertion random(20)+10, 2 missile theft, 3 ship theft (ASSAULT FIGHTER or SCOUTSHIP)
  else:  random(5): 0 theft random(400)*1000 + 100000, 1 desertion random(20)+10, 2 ship theft (FIGHTER, EAGLE, SCOUT or TRANSPORTER), 3 missile theft, 4 blueprint theft (text 419)
theft (F_c1d612): from MONEY, then CONSTRUCTION, VEHICLES, INTELLIGENCE, MISSILES funds in turn; the report (text
    349) shows what came out of the last purse touched (not the total) unless all ran dry (then the total of all)
missile theft: a random type of the first 9 (or the next one or two held): all of that type gone, text 352
ship theft: the first ship at the asteroid of those kinds is flown off (text 353)
```

## The buildings' day (`F_c1c756`, after all colonies; reference `tools/reference/buildingsDay.mjs`)

For each colony, each record: under construction -> the building step; else by type (table `$C1C7EE`):

- **MINE** (`F_c1cc56`): every 4th day (every even day with 2ND GENERATION MINES); not if shortfall >= 9; work bit
  1 (else 4 in 10). Picks `random(4)` among SELENIUM, ASTEROS, BARIUM, CRYSTALITE and takes the first with a deposit
  left from there (wrapping): deposit -1, store +1 if the storage holds it (else the deposit is put back).
- **DEEP BORE MINE** (`F_c1cc0c`): every 16th day (8th with 2ND GEN DEEP BORE MINES); shortfall >= 8 stops it; bit
  2; the same over QUAZINC, BYTANIUM, KORELLIUM, DRAGONIUM.
- **SEISMIC PENETRATOR** (`F_c1cbac`): every 16th day; shortfall >= 6; bit 2; `random(2)`: TRAXIUM or NEXOS, no
  second try.
- So a mine yields about 24 units a year (49 with the blueprint), a deep bore mine 6 (12), a seismic penetrator 6.
- **Storage** (`F_c1ccf0`): room = (STORAGE FACILITYs + 2 x (STORAGE TOWERs + PROTECTED STORAGE TOWERs)) x 300
  units of ore in all; with no storage nothing can be mined.
- **C.P.U.**: its air, food and water rates fall by 1 (to 0).
- **GRAVITY NULLIFIER**: the field goes off when shortfall >= 3 (the gravity window turns it on and off, text 120).
- **ASTEROID ENGINES**: off (speed $FF) on any shortfall, else on.
- **REPAIR FACILITY** (`F_c1e786`): every 8th day, shortfall < 19: every building's armour +1 up to its table
  armour (+10 with BUILDING ARMOUR; the loop also touches empty records), every ship in the three hangars +1 up to
  its type's armour.
- **Turrets** (LASER 2, PLASMA 5, PHOTON 8 damage, doubled with TURRET OPTIMISER; the protected buildings 2):
  each keeps a countdown (byte 12 of its record) of 5 days while shortfall < 13; at 0 it shoots at an enemy in
  range (`F_c197e4`, damage passed in) and starts again (the firing picture only on the asteroid in view).
  **ANTI-MISSILE POD** (`F_c1dcda`): shortfall < 5; each day, while `$58` (incoming missiles, it seems) is above 0,
  it takes one off and fires two tracers (text 388).
- **CONSTRUCTION YARD** (`F_c1cd2e`): needs a WEAPONS FACTORY on the asteroid (text 155), shortfall < 11, work bit
  3 (else 4 in 10). Its slot (`$C36B3E` + slot x 10: count, ship, 6 weapons, days left): cost per day = (ship cost
  + weapons' costs) / build days from the VEHICLES fund (nothing happens unless the fund is above it). Ore: on the
  days when days left <= ore B's amount, one of ore B and one of ore A are taken (A checked from days left <= A's
  amount); so a yard ship uses ore B's amount of each ore, not the amounts shown, and the space dock (B 20 > A 10)
  takes A only on its last 10 days (on the earlier ones the original decrements a word at asteroid + $11A: a stale
  index). At days 0 the ship is done (fighters, eagles and scouts go to the hangar, 20 of each; the space dock
  appears in orbit unless the asteroid has one, "ONLY 1 SPACE DOCK PER ASTEROID!"); the count falls and the days
  start again.
- **LANDING PAD** (`F_c1d0ba`): shuttles landing (traffic, not read).
- The missiles (`F_c1c93a`, at the half day, every 8th day): on each colony with a WEAPONS FACTORY (work bit 4, else
  4 in 10): for each of the 11 types ordered and under the limit (10, 20 with MISSILE BAY EXTENSION): if the
  MISSILES fund >= the cost and the ore is in store: one is built (ore, fund, order -1, held +1).
- The satellites (`F_c1ca0e`, at the half day, every 16th day): on each colony with a WEAPONS FACTORY and an order:
  10000 from the INTELLIGENCE fund and 2 BARIUM make one (text 477 when the barium is short).

## The deep-space ships (`F_c1cea4`, last in the colony's day)

The asteroid's ship order (`$2DE`: how many, `$2DF` the ship, `$2E0` 6 weapons, `$2E6` days left, `$2E7`/`$2E8`
ore left): needs a WEAPONS FACTORY; cost per day = (cost, the space dock's $FFFF read as 200000, + weapons) / build
days from the VEHICLES fund (stalls unless the fund is above it); ore A is checked while some is left, and one of
each is taken on the days ore B still has some left (so ore A is taken at most B's amount of times); then days - 1.
The ship's picture grows by a script (`$2B0`, the ship table's pointer) every `travelClass` days; at 0 the ship is
complete and the next of the order starts.

## Ships, weapons, missiles, satellites (exported)

- **Ships** (`$C26EFC`, 24 bytes each; 0-8 the player's, 11-18 filled from the scenario file for the aliens):
  armour, speed - 1 (shown + 1 as "FN."), hardpoints, build days, ore A, A's amount, ore B, B's amount, the ship code
  (1-4 small ships, $35-$39 deep space), 0, name text (word at 10), cost (word at 12; $FFFF = 200000), length in
  metres (14), travel class (16: 8 destructor/terminator, 3 transporter/battleship, 1 dock), picture size (18,
  19), build-script pointer (20). `rules.json` `ships` by name. The ship window (`F_c12b22`) shows exactly these.
- **Weapons** (hardpoint fittings, texts 135-150): cost words at `$C261CA`, armour added by the shields at
  `$C2715C` (X10-X50: 10-50). The availability flags (`$C26196`) follow Sci-Tek.
- **Missiles** (`$C26016`, 8 bytes: name, description, cost (unsigned word: MEGA is 65500), ore, amount).
- **Satellites**: 10000 CD + 2 BARIUM, the intelligence fund; the spy reports (`$C23BFC`, 8 prices in the window's
  row order: 8000, 15000, 30000, 40000, 8000, 25000, 25000, 25000; handlers at `$C0B086`; each bought report also
  adds one to the spied asteroid's `$61`).

## Money and the funds

- `$C3681C` MONEY (the "CD" shown), `$C36820` CONSTRUCTION, `$C36824` VEHICLES, `$C36828` INTELLIGENCE,
  `$C3682C` MISSILES (text 161's order). Buildings take from CONSTRUCTION, ships from VEHICLES, satellites and
  spy reports from INTELLIGENCE, missiles from MISSILES; Sci-Tek, colonies (30000) and Sci-Tek refunds use MONEY.
- The funds window (`F_c13454`, text 325): each fund is set with three sliders, 5K steps (0-19), 100K steps (0-9),
  1M steps (0-10); the change is moved from MONEY (if MONEY runs out, the fund gets only what there was).
- Income: every colony gives 2 per colonist + 100 a day; message boxes with an amount add it to MONEY (bonuses,
  the transporter's payment, 10000 for the freak sensor scan, the bribe 10000-100000). `F_c11978` returns at once,
  amount and all, if `$C36E0C` is set; since the day's work only runs with no window open this does not arise in
  normal play (each box clears the flag when closed, so several messages in one day all show).
- A new colony (a TRANSPORTER's START NEW COLONY over an asteroid with no building, `F_c1624e`, `c16272`; no ship
  else has the order, and no orbital shuttle is ever made): 30000 from MONEY (text 285; text 286 when short), a
  C.P.U. placed under construction (40 days), the founding mark 500. Over buildings nothing happens.

## Ores and the market

- The ten ores (texts 107-116): SELENIUM, ASTEROS, BARIUM, CRYSTALITE (the mine's), QUAZINC, BYTANIUM, KORELLIUM,
  DRAGONIUM (the deep bore's), TRAXIUM, NEXOS (the seismic penetrator's).
- The market (`$C29490`, 16 bytes each: price, base, step (longs), range, years held (words)). Starting prices
  50, 80, 150, 400, 1200, 1300, 2300, 3500, 50000, 150000. On day 1 of each year (`F_c1e4c4`): for each ore, years
  held - 1; when that goes below 0 it is 0 and price = base + random(range) * step (range and step as in
  `rules.json`). The fixed-prices event (text 335, `F_c1e4f6`) holds random(4)+2+1 draws of an ore for random(4)+2
  years each.
- **The Imperial Transporter** (`F_c1e53c`, once a day): a countdown from 150 at the start; at 5 it picks the
  colony with the most ore in store (text 338; with no colony it waits at 5); at 0 it arrives above that asteroid,
  its cargo empty, 50 days of loading, and brings the ordered blueprints (`F_c0c7e0`: ordered -> owned, text 416);
  then the countdown is random(20) * 10 + 150 days from the next day. During loading: at 7 days left text 339, at 2
  it leaves (warp effect), at 0 it pays sum(cargo x price) (text 341) to MONEY.
- Loading (ORE TRANSPORTATION, `F_c1160e`/`F_c115f2`): ore moves between the asteroid's store and the transporter
  (the Imperial one or a TRANSPORTER ship) in containers of 50 (ores 1-4), 5 (5-8) or 1 (9-10) units (`$C260E4`),
  the transporter holding 2000 units at most (text 282), the asteroid its storage room (text 283).
- **ORE TELEPORTER** (`c11400`): the same window between two asteroids with teleporters, at once, both ends'
  storage permitting (texts 421-424).

## Sci-Tek (`$C23C32`, 34 records of 10 bytes, number 1-34)

`name text, description text, page (1-6), place on the page (1-6), price (long)`; alphabetical. Ordering
(`F_c0c3da`): the price leaves MONEY at once (refunded if cancelled before delivery), the order flag at `$C36DBE` +
n; the next Imperial Transporter delivers (owned flag `$C36DE1` + n; flag 0 is set at the start). `rules.json`
`blueprints` gives each one's effect; the ones read in the code: 1 mines every 2nd day, 2 deep bore every 8th, 7
+10 armour, 12 power stores x2, 15 missile limit 20, 21 solar power x2, 32 turret damage x2; the others unlock a
building, missile, ship or weapon (the build menu, the missile and ship windows test them). Not read in detail: 6
ASTEROID TRACKER, 8 CONSTRUCTION DROIDS (`c125ac`, `c1305a`: the yard window), 13 IMPROVED SENSORS, 16 MISSILE
GUIDANCE SYSTEM (`c19c54`).

Each scenario starts with some blueprints (`$C23E54`, 4 bytes per scenario): 1 and 2 GRAVITY NULLIFIER; 3 GRAVITY
NULLIFIER, SHIELD X40, SOLAR MATRIX; 4 ASTEROID TRACKER, MISSILE GUIDANCE SYSTEM, POWERPLANT; 5 BUILDING ARMOUR,
CONSTRUCTION DROIDS; 6 CONSTRUCTION DROIDS, PLASMA TURRET, SCREEN GENERATOR. They are listed under text 223 "YOU ARE
GIVEN THE FOLLOWING EQUIPMENT:" (`F_c0cb72`).

## The start of a new game

- `F_c0cda2`: MONEY 250000 (`c0ce00`), the date E2.380.01, the transporter in 150 days, the market as in the image,
  the start nullifier 254 days, the function keys, the first event countdown 1 (`belt.json` start).
- `F_c0aa26`: the first asteroid is region random(17) + 22; it becomes the player's colony with the deposits
  250, 300, 300, 100, 50, 50, 25, 28, 0, 0 (`$C27CF6`), a C.P.U. placed with one day left (founded on the first
  day: population 50), the founding mark 500, and a TRANSPORTER ship in orbit.
- Then the scenario's start (`F_c200c6`, by scenario): the alien home and colonies, and for scenario 1 MONEY
  400000 (`c2016e`) and scenario 2 MONEY 300000 (`c201fe`); the others keep 250000. **These are the player's
  money** (`$C3681C`, the CD shown: 405748 on day 29 of scenario 1 = 400000 + 25 days of the colony's income);
  `scenarios.json` files them under `alienStart.money`, which reads as the alien's.
- The copy protection asks for a word from the manual on day 60 of the first year (the PDX crack accepts anything:
  type a word and Return, keys held a few frames each in the emulator).

## The random generator (`F_c095b4`; `tools/reference/random.mjs`)

Three bytes `$C09605`-`$C09607` (the long `$C09604`, start value `$0013A51D`); a feedback shift through the X flag;
the answer is the word `$C09606` divided (signed) by n, the remainder: `random(n)` = 0..n-1. Seeded at the start by
stepping (beam position mod 100) + 1 times (`F_c09590` with 0), then at the language choice mixed with the frame
counter. The starfield drawing (`F_c0f1e8`) saves the state, draws with a per-view seed and puts it back, so views do
not disturb the sequence. Every random thing in the game draws from this one sequence (colonies, aliens, events,
the comet...), so the remake can only match the original's draws while it makes the same calls in the same order;
the colony's own calls per day are: population 2 (random(10) twice), radiation death 1 (random(100)), plus the
incident timer and incidents, plus the understaffed buildings' rolls and the mines' choices.

## Unknown or not read

- `F_c1b340` every 21 days; `F_c17e2a` every 6 days; `$C36E24`-`$C36E27` countdowns. (Read since: `$AC` counts
  the surface hits, and at 20 the colony's day blasts the first building found row by row, `F_c16214`, with 120;
  `F_c1bb4e`, a colony emptied: checks.md items 22-23.)
- The exact windows' rules for ordering (counts per order, the space dock's). (No yard builds the ORBITAL SHUTTLE:
  nothing makes one; checks.md item 24.)
- The landing pad, missile silos (launching), turrets' targeting and the anti-missile pods' hit chances (combat).
- The colony founding's 40 days: the C.P.U.'s build days; `$2B4` = 500 is only a mark cleared at completion.
- The texts' `$`/`&` codes in 493.
