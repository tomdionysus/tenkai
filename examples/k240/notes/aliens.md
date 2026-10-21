# The aliens

How the six races behave, read from the listing (the aliens' tick `F_c207f4` and what it calls) and their rules
files. The remake writes this behaviour by hand as classes (Decision 3 of the plan) and checks it statistically
against the original; this note is the specification. Addresses stay here and in
`notes/program-names-military.txt`. The data: `remake/data/aliens.json` (`tools/export/military.py`). Ships,
fleets, missiles and combat in general: `notes/military.md` (read it first: the clock, the records, the fleet
states).

Throughout: `rand(n)` is the game's generator, 0..n-1; "day" ticks are the strategic tick (once a day, at
mid-day) unless said; `day` is the day counter 1..99 (`$C36E0F`); "every n days" means `day & (n-1) == 0`.
Building counts are per asteroid (the 40-word block: type t at (t - 80) x 2 for the aliens' types 80-119).

## The races (race number = scenario; `$C368B6`)

| # | name (texts) | difficulty | hint at the start (text 540 + #) | special |
| --- | --- | --- | --- | --- |
| 1 | KLL-KP-QUA (438-441), insects | EASY | 541 look for the pattern, very predictable | the hive queen: no QUEEN'S CHAMBER (104) or no HIVE (80) and the colony dies; hibernation pool feeds colony ships |
| 2 | LAK'MAJ'TRAAL, the ore-eaters (431-433) | EASY | 542 careful taking over an enemy asteroid | strips ore deposits fast; their virus eats deposits; their colony ships go to the last free asteroid |
| 3 | AX-ZILANTH'S (427-430) | MEDIUM | 543 watch the positions of enemy asteroids | teleport their asteroids (MASS DISPLACEMENT PODULE 118) away from danger and from the edge; immune to virus after the first |
| 4 | TYLARAN EMPIRE (442-444) | MEDIUM | 544 they have asteroid engines | steer their asteroid at the player's (THRUSTERS 102); their fleets hop between targets; repel missiles (50% with building 118) |
| 5 | THE RIGELLIAN CONFEDERATION (434-437) | HARD | 545 very sensitive spy sensors | an alarm every 100 days marks every player asteroid known and fires a salvo; whole-asteroid screens |
| 6 | SWIXARANS (445-447) | HARD | 546 main asteroid cloaked until every cloak generator is destroyed | the cloak; the large ship that superheats (536-537); ghost fleets (538-539); win text 251 |

The brief named the Rigellians for the cloak; the program gives it to race 6, the Swixarans (`F_c20798`,
`F_c15dd0`, `$C36E41` bit 2 from the race file's start flags = 4).

## The race file (`aliens/a<n>data4.bin`, 1928 bytes, loaded whole at `$C28CB4`; `F_c0a954`, `F_c0ad4a`)

| offset | meaning |
| --- | --- |
| $000 | long: offset of the missile launch animation (made absolute at load) |
| $004 | race number |
| $006 | days between decisions (`$C28CBA`: 60, 60, 60, 70, 60, 50) |
| $008 | the decision counter (0) |
| $00A | the fleet timer's start ($2B8 per colony; races 1-6: 70, 30, 130, 40, 50, 40) |
| $00C | the colony-ship timer's start ($2BA: 200, 30, 35, 45, 35, 120) |
| $00E | the missile-building timer's start ($2BC: 25, 35, 30, 0, 30, 30) |
| $010 | the chance in % to build past a building's maximum (20, 10, 15, 15, 25, 25) |
| $012, $014 | timers A and B (race 2: A 200; race 5: A 100, B 100) |
| $016, $018, $01A | the race's laser, plasma and photon damage (ships' codes 5, 7, 6 and turrets 107, 97, 98) |
| $01C | missile alarm range (16, 16, 80, 0, 40, 30) |
| $01E | fleet alarm range (40, 40, 30, 0, 30, 20) |
| $020 | turret reload days (8, 6, 6, 6, 6, 5) |
| $021 | start flags (race 6: 4, the cloak) |
| $022 | 40 building types 80-119, 10 bytes each (copied over the building table's types 80-119): name text, 0, size (1 = 1x1, 4 = 2x2), max count (bit 7: a hard cap), health, build flags/time, a byte, intelligence class (0 general, 1 defence, 2 offence, 3 power) |
| $1B2 | 8 building plans of 4 types each |
| $1F2 | 11 words: missile weights in % (-1 never) for the missiles it builds |
| $208 | 11 bytes: each missile's yield class for the intelligence report (low, medium, high, other, -1 none) |
| $214 | 8 (weight %, build days) pairs for ship codes $3C-$43 |
| $234 | 8 ship types of 24 bytes (become ship types 11-18): armour, speed - 1, hardpoints, ..., code, weapons x 6 at $A |
| $2F4.. | graphics tables (sprites, made absolute at load) |

The other race files: `a<n>data1` (610 bytes) the buildings' picture table, `a<n>data2` the pictures (chip), `a<n>data3`
the ship pictures' table (`$C26A02`).

## The colony record fields the aliens use (asteroid, `$2EE`)

$59 bit 6 the aliens', bit 7 stasis, bit 3 "has thrusters armed" (race 4), bit 2; $5A bit 3 known to the aliens
(on a player asteroid), bit 4 has its special ship ($4B), bit 5 rebuild screens; $5B bit 1 (race 3/4: engines or
teleport ready), bit 3 (race 5 alarm), bit 4 (race 6: satellite spotted); $60 the player's spy satellites there;
$61 attention (+1 a satellite day, +1 a report, +1 an alert); $64.. missiles in store (11), $7A to launch, $A6
total to launch, $B2 the target; $2AC population; $2B4 sleep days; $2B6 (race 6: days to the next cloak
generator); $2B8 fleet timer; $2BA colony-ship timer; $2BC missile-building timer; $2BE 4 ship-building slots
(code - $3B, days left); $2C6 the hibernation pool (race 1) / engine timer (race 4); $2C8 (race 2: 2 extra slots);
$2D0 the next plan to build; $2D8 days the missile intelligence stays valid; $2DA the fleet launched.

## Lists rebuilt each time (`F_c1b1f0`)

- the targets: player asteroids known to the aliens ($5A bit 3), up to the end mark (`$C2820A`, count `$C36A06`);
- the aliens' asteroids (`$C2826E`, count `$C36A0A`);
- all player asteroids (`$C282D2`).

A player asteroid becomes known when (`F_c1e896`) it is within 40 (in x and in y) of an alien asteroid (checked
every 11th alien tick for each alien colony), within 32 of an alien scout exploring, or by race 5's alarm.
Whenever one is found the alarm (`$C36B3C` = -1) runs the race's alarm action on the next tick (`F_c20618`):
race 1 sets every alien colony's next plan to 1; race 2 sets plan 2 and launches, from every alien colony with a
battle fleet available, an attack on the first known target (fleet minimum 10 ships, 5..10 more); race 4 sets plan
5; races 3, 5, 6 nothing.

## The aliens' tick (`F_c207f4`, once a day, at the strategic tick)

    counter += 1; if counter == decisionEveryDays: counter = 0          (one counter for all colonies)
    if alarm: run the race's alarm action (above); counter = 0
    for each alien colony (exists, not in stasis, $59 bit 6):
        if hits[$AC] >= 15: hits = 0; a random building takes 120          (the player's ships' surface hits)
        rebuild the screen field if the buildings changed (F_c1dd96)
        if the asteroid is at the edge of space (x < 4 or x >= 316 or y < 4 or y >= 196)
           and not ($59 bit 2) and not ($5A bit 1):
            race 3 with a MASS DISPLACEMENT PODULE (118): teleport (below); next colony
            else: regroup (F_c1f69c, below); next colony
        every 11th call (one counter for all): mark player asteroids within 40 known
        each of its 100 buildings: under construction -> build step (F_c20a20);
            MISSILE BAY (94) -> launch (as the player's silo, military.md); turrets -> fire (below)
        if sleep > 0: sleep -= 1; next colony
        if counter == 0: build a plan: plan = $2D0 if set else rand(8)       (F_c204b0)
        grow (F_c20b36, per race)
        if still the aliens':
            choose an attack (F_c1e9ae, per race)
            the spy satellites' detection (F_c1e802)
            the fleet timer: launch the scout (F_c20f24)
            the colony ships (F_c20f82, per race)
            unless $5B bit 1: mine (F_c214b4, per race); build missiles (F_c21644); build ships (F_c216a2, per race)

### Building (`F_c204b0`)

A plan is 4 building types. For each: if the count of that type < its max, or (no hard cap and `rand(100) <
overBuildChance`): if the colony is not in stasis, a free place of the building's size is found (`F_c0f9b0`) and a
building slot (of 100) is free: the building appears under construction (its health from the type, flags | $80).
Each day under construction (`F_c20a20`) the flags count down, the picture shows the stage (thirds of byte 7 / 4);
when done the count + 1. Starting plans are run at the race's start (below).

### Turrets (`F_c20046`, each alien building each day)

TURRET 107 the race's laser damage, 97 plasma, 98 photon; only while the colony has power (a building of type
103 or 81, every race), the countdown from the race's reload days runs; at 0 a player ship on the asteroid (its +0
list) picked as the guns pick (`F_c19792`: the state's last byte read and moved on by 7, no draw, whether there is a
ship or not; none: the countdown restarts) takes the damage (as a ship's hit: deflector halves, warp shield makes it
1). DEFENCE BATTERY (83): the alien anti-missile pod (shows flashes; the chance is in military.md).

### Growth per race (`F_c20b36`, each day; population $2AC; "die" = `F_c1bb4e`, the colony lost, 100000 to the player)

- **1 KLL-KP-QUA**: no HIBERNATION HIVE (109): pool $2C6 = 0. No QUEEN'S CHAMBER (104) or no HIVE (80): die. No
  PROTEIN PLANT (117): population - 1 (die below 0) and every 16 days plan 6, nothing more that day. Else population
  + 5 up to 200 x hives; only when that is reached, pool + 2 up to 600 x hibernation hives. No POWER CONVERTERS (103) and no POWER COLLECTOR (84): every 16 days plan 5.
- **2 ore-eaters** (`F_c20ca8`): no CIVILIAN DOME (80): die. No ENVIRONMENT PROCESSOR (99): population - 1 (die below
  0), every 16 days plan 1. Else, with any of 88, 93, 82 (drills, depot): population + 2 up to 100 x domes. No
  power (103 + 81): every 16 days plan 1.
- **3 AX-ZILANTH'S** (`F_c20bfe`): clears $59 bits 3 and 2. No PERSONNEL PODULE (80): die, then $C36E41 bit 1 and
  regroup. No NUTRIENT PODULE (117): - 1 (die below 0), every 16 days plan 1. No ATMOSPHERIC REGULATOR (99): - 3
  (die below 0). Else if the colony's danger (`F_c20ef6`, below) < 5: + 1 up to 100 x podules. No power (103 + 81):
  every 16 days plan 1. With PROPULSION UNIT (102): $59 bit 3, sleep = -1 (ready to move); with REPULSE GENERATOR
  (92): $59 bit 2.
- **4 TYLARAN** (`F_c20d0a`): no HABITAT (80) and no CONTROL CENTRE (104): die. No HABITAT: - 1 (die below 0),
  every 32 days plan 1. Else + 2 up to 200 x habitats. No power (103 + 84): every 32 days plan 1; danger >= 5: - 1;
  every 32 days plan 7; with $5B bit 1 the plan becomes 4 (plan 7), else 3 without THRUSTERS (102), 4 without
  SCIENCE FACILITY... (`$14`: type 90 FORCE FIELD NODE), else 5.
- **5 RIGELLIAN** (`F_c20db8`): no COMMUNITY (80) and no COMMUNITY (109): die. No FARM (117): - 2 (die at 0),
  every 16 days plan 1. Else if danger < 5: + 2 up to 100 x (80 + 2 x 109). No power (103, 84, 81): every 16 days
  plan 1. With GRAVITIC CONVERTOR (92): $59 bit 2.
- **6 SWIXARANS** (`F_c20e44`): no TISSUE ORGAN (80): - 8 (die at 0), every 16 days plan 1. No BRAIN (104): die. No
  STOMACH (117): - 2. Else + 2 up to 100 x organs. No power (103, 81, 84): every 16 days plan 1. With T-SPACE
  GENERATOR (92): $59 bit 2; then, if not the main asteroid, no cloak generator yet ($5A bit 4), RECEPTOR
  CELLS... (`$2A`: type 101 TRACTOR GENERATOR) and at least 16 buildings: in 80 days ($2B6) a cloak generator.

The danger (`F_c20ef6`): `d = F_c1d1f4(colony) - 3 x (count of type 85)`, clamped 0..10, kept in $50. (F_c1d1f4
is the economy's; read as the radiation/hazard level: to confirm.)

### Mining (`F_c214b4`: the aliens' only economy is eating the asteroid's deposits $3C..$4E)

- race 1: every 2nd day, with MINE (88) and power (103 or 84): one random deposit (of 10) - 1.
- race 2: with power (103 or 81): (ROBOTIC MINING DRILL 88 count, halved without COMMAND BUNKER 104) + 1 times a
  random common deposit (0-4) - 2; (ADVANCED MINING DRILL 93 count, halved likewise) + 1 times a random rare
  deposit (5-9) - 1.
- race 3: each day with ORE EXTRACTOR (88) and power: one random deposit - 2.
- race 5: with power (103, 81 or 84): (88 count + 1) x a common deposit - 1; (93 count + 1) x a rare deposit - 2.
- races 4, 6: none.

(A deposit that would go negative is set to 0 and another is tried, up to 5 times.)

### Building missiles (`F_c21644`, all races but 4)

Every `missileTimerStart` days ($2BC): with power (103), a WEAPON PLANT (87) and a MISSILE BAY (94): one missile of
a type picked by the race's weights (`rand(100)`, subtracting the weights in order, -1 skipped) is added to the
store, unless it already holds 5 of that type.

### Building ships (`F_c216a2`, per race)

Ship-building slots ($2BE, 2 bytes each: code - $3B, days left); the number of slots is the count of SHIP
CONSTRUCTION FACTORY (105) up to 4 (race 2: up to 2 more for its $41 hive ships). Each day each slot: days - 1;
an empty slot (days < 0) picks a code by the race's ship weights (`rand(100)`) and its build days; at 0 the ship
appears (`F_c21a9c`) and the slot empties.

| race | needs | notes |
| --- | --- | --- |
| 1 | power 103, LANDING PAD 106, WEAPON PLANT 87, and 88 or 82 | a $41 built gets script `$C2737C` |
| 2 | 103, 87 and one of 88, 93, 82 | counts its $41 ships: with 2 or more the 2 extra slots ($2C8) clear; else up to 2 extra slots build $41 (60 days) with script `$C2738D` |
| 3 | as race 1 | the first code >= $41 it builds is instead its special ship $4B ($5A bit 4) |
| 4 | 103 or 84, and FLUXXER (119) | |
| 5 | 103, 84 or 81, WEAPONS FACILITY 87, and 88 or 93 | |
| 6 | 103, 84 or 81, 87 | first the cloak generator when its 80 days end ($4B, $5A bit 4) |

A new alien ship (`F_c21a9c`): armour, speed and weapons from its type; codes $3C-$3F: 1 in 5 parked on a random
LANDING PAD (106), else orbiting; $40, $41: orbiting; $42 and up: the big-ship orbit. $4B (race 3: armour 200,
photon, photon, plasma, deflector; others: 100, plasma x 4) sits at a fixed place.

### Colony ships (`F_c20f82`, per race; the timer $2BA from the race file)

When the timer runs out (it restarts at the race's value):

- race 1: target the nearest free asteroid not at the edge (`F_c1c2c6`); a ship $42 on the colony flies there with
  the colonise script (`$C2734F`: take off, leave, fly, found) carrying min(pool, 200) colonists (at least 50), taken
  from the pool. No $42 at home: timer 8, and slot 0 is set to build one (code 7 = $42, 95 days).
- race 2 (needs COMMAND BUNKER 104): the crowding test (below); target the last free asteroid (highest index) not
  at the edge; a $42 carries 100. None: slot 0 builds code 7 in 60 days.
- race 3 (needs STRATEGY CONTROL 104): 5% of the time, or when its deposits sum below 50: target the free asteroid
  with the most deposits; a $42 carries 50; none: slot 0 code 7 in 95 days.
- race 4: 5%: if any free asteroid exists, a $40 goes there with script `$C27356`; else the crowding test and the
  nearest free asteroid: a $42 carries 100; none: slot 0 code 7 in 60 days.
- race 5: the crowding test, the nearest free asteroid: $42 carries 100; none: code 7 in 70 days.
- race 6 (needs BRAIN 104): if any free asteroid: a $41 with `$C27356` carries 50; none: slot 0 code 6 in 20 days.

The crowding test (`F_c213b2`): of the 561 map cells, `occupied` = the non-empty ones, `built` = those with a
building: `p = 100 x built / occupied - 30`; passes when `p >= 0` and `rand(100) <= 2p`.

Founding (`F_c20372`, the colonise script's last verb on an alien ship): if the asteroid already has the player's
buildings it is attacked instead (alarm); else per race: the asteroid becomes the aliens' ($59 | $41), sleep 40
days, the three timers from the race file, population = the ship's colonists, and plan 1 is built. Race 4 with a
$40 ship: it becomes the race's moving base ($5B bit 1, script `$C2736A`, engine timer 60). Race 2 first clears any
virus.

### The scout (`F_c20f24`)

When the fleet timer $2B8 runs out (restarts at the race's value): the colony's $3F ship, if any, is sent exploring
a random sector (1-40) and back (`$C27346`), marking player asteroids it passes within 32 known.

### Spy satellites over an alien colony (`F_c1e802`, every 16 days)

If the player has satellites there ($60 > 0): attention $61 + 1; the colony rolls `sensors + 1` times `rand(100) <
attention`: on a success one satellite is destroyed ($60 - 1, attention = 5; race 6 also $5B bit 4: the next
attack choice fires its salvo `SWIXARAN SPOTTED` at the least populated target). Sensors: race 1 DATA HIVE (101) +
the colony's unassigned $41 ships... (as read: `count(101)` + the census's $41 count); races 2, 4, 5, 6
COMMUNICATIONS TOWER-type 96; race 3 96 + SUBSPACE DETECTORS (119).

Alerts to the player: when an alien colony with the player's satellites launches missiles or a fleet, 80% of the
time the player is told (MLAUNCH / FDEPLOY speech; missile intelligence valid 8 days, $2D8; the fleet in $2DA) and
attention + 1 (`F_c1ff28`, `F_c1ff60`).

## Attacks (`F_c1e9ae`, per race, each day after growth)

Common pieces:

- **the census** (`F_c1ffea`): the colony's ships not in a fleet, codes $3C-$43, counted per code (up to 40 listed).
- **a fleet** (`F_c1f5f0` and variants, with min, a, b set by the caller): needs `census - count($41) - count($42)
  >= min` and a free alien fleet record; retreat 70%; first one $43 if any; then `rand(min(a, b)) + 1` more ships
  (skipping $41 and $42; the variants skip $41/$4B or take a $42 too).
- **a salvo**: (`F_c1f996`) a quarter of the store, at most 10, random types; (`F_c1fa0a`, base, extra) base +
  rand(extra) random types, never MEGA; (`F_c1fa56`, table) for each missile type of the table: `count == 1`: 1, else
  `rand(count) + 1`, only if `rand(100) <= chance` (0 = always), at most the store. The target is a random known
  player asteroid; the alert to the player as above. Tables in `aliens.json` "salvos".
- **an attack fleet** goes to a random known player asteroid (state 2); **an intercept** goes for the player's fleet
  found in space (state 3).
- **missile alarm** (`F_c1e8e4`): a player missile (not a satellite) in flight within the race's missile alarm range
  (in x and y) of the colony; afterwards 12 days quiet (`$C36E33`, 8 for race 3).
- **fleet alarm** (`F_c1e94c`): a player fleet in space within the fleet alarm range; afterwards 16 days quiet.
- **the near check** (`F_c1b40a`, every 10th day per race counter): another asteroid within 16 (a collision coming):
  if it is not the aliens' and they have silos: fire one MEGA at it (store - 1, queue + 1, target); else regroup.

Per race:

- **1**: missile alarm: if targets are known, for each alien colony, 25%: a quarter-store salvo from it. Else fleet
  alarm: intercept (min 8, a 5, b 15). Else one day in five (`rand(5) == 0`, drawn first): if targets known and the
  attack cooldown (`$C36E27`) is 0: the cooldown set to 14, an attack fleet (min 15, a 10, b 20), its target drawn
  after the fleet is formed, and a quarter-store salvo at the same target (checks.md).
- **2**: if alien colonies: timer A - 1; at 0 (restarts at 100) the salvo `ORE-EATERS TIMER`. Else the near check.
  Missile alarm: 30%: salvo base 5 + rand(10). Fleet alarm: every alien colony 10% the salvo `ORE-EATERS NEAR`, then
  intercept (min 20, a 5, b 10) with retreat 50% (the `ORE-EATERS NEAR` salvo never fires: the draw is tested for a
  negative; each colony still draws `rand(10)`). Else one day in five: attack fleet (min 25, a 10, b 20; retreat 80)
  with cooldown 14; else with 40 or more in store, one day in five: salvo `ORE-EATERS STOCKED`.
- **3**: every 16 days, by the damage taken since ($52, then cleared): >= 220 salvo `AX-ZILANTH DAMAGE 220`, >= 150
  `... 150`, >= 50 `... 50`. Every 8 days with silos and an EXPLOSIVE in store: one at the first target. 1%: a random
  alien colony teleports (if it has building 118). The near check (teleport instead of regroup). Missile alarm
  (cooldown 8): with silos, 1-4 VIRUS?? (store index 9, VORTEX) at the first target. Fleet alarm: intercept (min 15,
  a 5, b 30; retreat 100). Else, once ($C36E41 bit 1, set when a colony dies): attack fleet (min 10, a 5, b 15;
  retreat 100).
- **4** (one day in five is `rand(5) == 0`, drawn only with a target known): with SEISMIC ATOMISER (91): its count x
  8 taken from the deposits. With THRUSTERS (102) and power: armed;
  if the base ($5B bit 1) and targets known: aim the asteroid at a player asteroid (`F_c1c31a`, `F_c1b178` the
  heading of 24, speed from `$C2807A`), engines on ($18 = 7). With ENERGISER (116): every 60 days each ENERGISER
  sends an object $32 (10 to every player ship on the asteroid at its $FD frame). Near check. 20%: attack fleet
  (min 8, a 5, b 15) with cooldown 14; its fleet in state 2 hops every 16 days to a random target.
- **5**: timer A: at 0 (restarts at 100), with DEEP SPACE PROBES (101): one player asteroid not yet known becomes
  known (alarm); then $5B bit 3, the salvo `RIGELLIAN TIMER` at a random target. Near check. If $5B bit 3 and timer A
  < 140 and every 4th day: if it has a target and 8+ ships in the census: rand(4)+1 of them (not $42) move instantly
  to the target asteroid's alien list (an invasion), speech; else bit 3 cleared. Timer B: at 0 (restarts at 80) 30%:
  salvo `RIGELLIAN RANDOM`. Missile alarm (cooldown 12): 30%: salvo `RIGELLIAN ALARM`.
- **6**: if spotted ($5B bit 4, from the satellites): salvo `SWIXARAN SPOTTED` at the least populated target.
  Missile alarm: 30%: salvo base 5 + rand(6). Fleet alarm: 10%: salvo 1 + rand(8); intercept (min 8, a 3, b 8;
  retreat 50). Else one day in five (`rand(5)`) with cooldown 14: attack fleet (min 15, a 8, b 14; it may take the
  large ship $42) at the least populated target, and with 2+ targets a **ghost fleet** ($16 = $5555, state 2) at the
  first other target: it shows
  as an enemy fleet; reaching its target: "THE ENEMY FLEET WE WERE TRACKING HAS VANISHED!" (538); intercepted:
  "INTERCEPTION FLEET REPORTS THAT THE ENEMY FLEET WAS JUST A GHOST IMAGE!" (539).

### Regroup (`F_c1f69c`, when a colony is threatened, lost or at the edge)

With 2 or more alien colonies: race 1, 3: all unassigned ships but $41/$4B form a fleet (retreat 70) to a random
other colony; race 2 the same and marks $5A bit 6; race 4 (not the moving base): all go to the most populated
colony; race 5 (unless $59 bit 2): all move at once to the most populated other colony; race 6: a fleet to a
random other colony.

### Teleport (race 3, `F_c21d8a`)

Pick one of 40 places (`$C27DFA`, 16 bytes each) at random, try the next ones until a 40 x 40 box there holds no
asteroid; the asteroid moves there; missiles aimed at it are returned to their silos' stores; fleets orbiting it
follow. Fails silently when all 40 are taken.

## The specials

- **The cloak (race 6)**: the main asteroid (`$C36814`) cannot be found by exploring while `$C36E41` bit 2 is set.
  Each day (`F_c20798`) if no alien colony keeps a cloak generator ($5A bit 4) the bit clears: "REPORTS ARRIVING
  SUGGEST THAT THE ALIEN CLOAKING DEVICE HAS POWERED DOWN!" (540). The start makes two colonies with cloak
  generators ($4B). A colony lost with a cloak generator loses it.
- **The large ship (race 6, code $42)**: when an attack fleet arrives at a player asteroid, each $42 gets $31 = 80
  (`F_c227a0`). Its weapon code 15 (each fire cycle, `F_c19296`): if over a player asteroid, $31 - 1; at 50 "WARNING!
  THE LARGE ALIEN SHIP IS SUPERHEATING ITS ENGINES!" (536); at 20 "DANGER!! DANGER!! THE ALIEN ENGINES ARE TURNING
  CRITICAL!!" (537); at 0 the asteroid is destroyed (text 272). Destroying it in time: 5000 to the player (code
  $42 removed: `F_c1708c`; $43 gives 10000).
- **Ghost fleets (race 6)**: above.
- **The hive queen (race 1)**: QUEEN'S CHAMBER (104), hard cap 1, health 100: its loss kills the colony.
- **The ore-eaters (race 2)**: the mining above; their VIRUS missile turns the target's virus into the ore-eating
  kind (moves deposits instead of destroying buildings).
- **Race 4's repulsion**: a player missile arriving at a race-4 colony with WARP MANIPULATOR (118): 50% it is
  redirected to a random asteroid (`F_c1756c`). Race 4's fleets move twice a day in attack; races 3 and 4 likewise.
- **Race 3's virus immunity**: only the player's first VIRUS missile works against them.

### The aliens' own warheads (their missiles with these warhead numbers do this instead)

| race | warhead | effect |
| --- | --- | --- |
| 1 | VORTEX | population - 20 (a flash) |
| 2 | VIRUS | the ore-eating virus |
| 2 | VORTEX | every building 14 |
| 2 | ANTI-VIRUS | about every third building 120, and a random common deposit + 100..299 (max 1000) |
| 5 | NUCLEAR | every building 10, fallout + 3 (not 7) |
| 5 | VORTEX | population - 20, $5A bit 2 |
| 5 | ANTI-VIRUS | the target's $2BA timer 0, its attention 20..39 |
| 6 | VORTEX | every SENSOR ARRAY (17) destroyed |
| 6 | ANTI-VIRUS | population - 50 |
| 6 | STASIS | 5..9 strikes, one every 5 days (`F_c1fcae` on the player's colony: $62/$63) |

## The start (`F_c0aa26`, `F_c200c6` per race)

The player's start asteroid: rand(17) + 22 (`F_c1b4f6`), command buildings, 500 days of sleep (protection), the
transporter. The aliens' main asteroid from the table `$C280EA` (16 bytes per player start, rand(8) choices). It
becomes theirs ($59 = $45), sleep 80 days, the three timers; then per race:

| race | start plans | start ships | other |
| --- | --- | --- | --- |
| 1 | 1, 3, 7 | $3F, $42 | events: next event 18 in 60 days; the player's money 400000 |
| 2 | 1, 0 | $42, $3F, 6 x $3D, 4 x $3E | event 18 in 60; money 300000 |
| 3 | 1, 4, 2 | $3F, $42, $42, $43, 5 x $3D | |
| 4 | 1, 2 | $3F, $42, $40, $41 | |
| 5 | 1, 2, 5 | $42 | |
| 6 | 0, 1, 2 | $41, 5 x $3C | two more colonies (from the table) each with plans 0, 1, 4 x $3C and a cloak generator ($4B) |

## End

The game ends when the aliens have no colony (won: 310, race 6: 251) or the player none (lost: 250); see
military.md.

## Unknown, to read or check

- `F_c1d1f4` (the danger level) and `F_c1c31a` / `F_c1b178` / `$C2807A` (race 4's aiming) not read in detail.
- `F_c20372`'s per-race founding table (`$C203DC`) partly read (races 2 and 4 special).
- The statistics to compare: the decision days, the plans chosen, the ships built per code, the fleets launched
  per race; the remake's checks should count these over many runs (monte-compare), seeded starts.
