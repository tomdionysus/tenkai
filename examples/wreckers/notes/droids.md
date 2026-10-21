# Droids: identities, records, the factory, orders, AI, speech, info screen

Work in progress; written as found. Addresses are in the main program (build/game.bin, listings/game/*.asm).
"Tick" = one logic tick (one call of F_1D72, one pass of the main loop). Builds on notes/aliens.md (entity
table, character records, streaming, class tables), notes/weapons.md (damage, firing), notes/lifts.md (the
elevator queue) and notes/ui.md (modes, hotspots, speech text groups). "From the code" means read in the
disassembly only; "confirmed" means seen in the emulator (section 9).

## 1. Identities, slots and records

### 1.1 Ids and slots

- A droid is entity id 1-10. **The HUD slot n (1-10) is entity n**: there is no separate slot table. Slot 0
  (`$B5EB` = 0) is the officer (entity 0). (aliens.md's "1-3 officers' other records, 4-10 droids" is wrong:
  entities 1-10 are all droids; the other officers are not entities at all while asleep, see officers.md.)
- The selected slot is `$B5EB` (0-10): set by the slot hotspots / F1-F10 (F_BA28), by the map markers (2.4), and
  by F_1C9FA (the factory starts at port 1).
- Per droid id n, four places hold its data:

| Where | Size | What |
|---|---|---|
| `$101A4 + n` (D_entityClass) | byte | model (class) 1-8; `$FF` = no droid (slot vacant); bit 7 set = under construction in the factory. |
| `$1011C + 8n` (D_entityStats) | 8 bytes | +0 health, +1 power ("motive power", the stamina byte), +2 morale (0-255 each), +3 "cause": the last event, read (and cleared) by the speech builder (section 7): 1 order received, 2 shot by the officer, 3 fought aliens off screen, 4 just commissioned, 5 ordered to the room it is in, 6 repaired. +4..+7 unused. |
| `$8E16 + 16n` (entity) | 16 bytes | +0 id, +1 state (bit 7 = on screen; `$FF` = none), +2 zone (word; +3 its low byte), +4/+6/+8 X, Y, Z, +A/+C map position, **+E destination zone (the order)**, **+F next zone on the way (waypoint) or patrol point index or a partner id**. |
| `$25F30 + 40r` (character record, r = 1-10, only while on screen) | 40 bytes | as for every character; for a droid: **+2 destination zone, +3 waypoint / patrol index / partner id** (copied from and back to entity +E/+F), +5 AI delay, +6 bit 5 walk-axis toggle, +7 command, +8 animation (8 = destroyed / special), +$24 zone. |

  Streaming (aliens.md 1): F_75D8 copies entity +E/+F into record +2/+3 (as one word) and F_7768 writes record
  +2/+3 back into entity +E/+F, state & $1F into entity +1, X/Y/Z and map position. Droids take records 1-10
  (aliens 11-18). F_7730 writes every record back (used whenever a full-screen mode is entered).

- Model names (text `$26368` index model - 1): 1-6 "FIGHTER 1".."FIGHTER 6", 7 "CLEANER", 8 "DR DROID". The
  descriptions (texts 33-40) give the classes' roles: 1 security droid with grippers, 2 caustic-environment
  maintenance droid with two lasers, 3 converted supervisor (light combat, scout), 4 basic combat ("iron foot
  soldier"), 5 heavy with the "battle sense module", 6 "the most efficient killing machine", 7 floating domestic
  cleaner, 8 droid medic.
- Per-class tables (index = model):

| Model | Name | Scripts / frames (`$8D9A`) | Shot class, cooldown (weapons.md) | Damage per hit H/P/M (`$18F6A`) | Off screen vs aliens (`$8DF2`: kills?, m0, m1, m2) | Build time (`$1CE5C`) |
|---|---|---|---|---|---|---|
| 1 | FIGHTER 1 | `$33CE` / `$2B9F4` | 1, 5 ticks | 12, 4, 0 | yes, 2, 4, 2 | $A0 |
| 2 | FIGHTER 2 | `$33CE` / `$2BA30` | 1, 5 | 9, 12, 8 | yes, 2, 8, 2 | $C4 |
| 3 | FIGHTER 3 | `$33CE` / `$2BA6C` | 1, 5 | 12, 2, 16 | yes, 1, 8, 6 | $CC |
| 4 | FIGHTER 4 | `$33CE` / `$2DE78` | 2, 3 | 8, 16, 0 | yes, 2, 2, 1 | $D6 |
| 5 | FIGHTER 5 | `$33CE` / `$2DEB4` | 2, 3 | 4, 8, 12 | yes, 1, 4, 1 | $E5 |
| 6 | FIGHTER 6 | `$33CE` / `$2DEF0` | 2, 3 | 3, 3, 2 | yes, 1, 8, 2 | $FD |
| 7 | CLEANER | `$3422` / `$2FD2C` | never fires | 12, 4, 16 | yes, 3, 6, 5 | $B7 |
| 8 | DR DROID | `$33CE` / `$30968` | never fires | 12, 4, 4 | no, 5, 2, 5 | $EB |

  (Class 0, the officer, has `$8DF2` = yes, 1, 0, 0.) All models walk 1 unit a step with the same scripts
  (`$33CE`; the cleaner's `$3422` differs only in its commands 5-8 scripts, a spinning "vacuum" animation with no
  firing). See 4.5 for the scripts.

### 1.2 At the start of a game

`$101A4` = 00 01 02 03 FF FF FF FF FF FF FF 0A 0A 0A ...: droids 1, 2, 3 of models 1, 2, 3 (the manual: "three of
which are initially occupied by a Fighter Class 1, 2 and 3 droid"); slots 4-10 vacant. All stats 255/255/255,
cause 0. The three are already under orders (state 0) in game.bin and in build/states/ingame.state:

| Droid | Start zone | Position | Order (+E) |
|---|---|---|---|
| 1 FIGHTER 1 | 3 CORRIDOR 1 | (1136, 712, 896) | 2 BATTLEPOD 0 |
| 2 FIGHTER 2 | 10 CORRIDOR 5 | (576, 908, 896) | 11 BATTLEPOD 1 |
| 3 FIGHTER 3 | 20 CORRIDOR 10 | (1136, 708, 0) | 19 STORES ROOM |

(ingame.state values; game.bin has the same orders with slightly different start points.) The empty entities
4-10 hold leftover positions; they are overwritten when a droid is built.

## 2. The droid factory

### 2.1 Getting in

Rectangle type 12 (F_27EC, the factory desk in zone 21 DROID FACTORY): with the generator `$1018C` > $80 it
calls F_1C9FA: mode 4, hotspot group 1, hotspot count $10, port `$B5EB` = 1, sound $A. Otherwise message 7
"CONSTRUCTION MODULE SHUT DOWN UNTIL POWER LEVELS INCREASE" and the desk is a wall.

### 2.2 The desk screen (mode 4, F_1CAAC each frame -> F_6528 clear, F_1CAE8, F_BCB6, F_1CC28; F_1CACE ->
F_1CB42, F_1CD9A, F_12814, F_1CD12)

- The ten droid slots are the **command ports** 1-10: clicking a slot (or F1-F10) in mode 4 only sets `$B5EB`
  (F_BA28).
- F_1CAE8: if the port's `$101A4` is $FF (vacant): `$1CE9C` = $FF (vacant), `$1CE9E` = (`$1CEA0` != 0)
  ("view mode": browsing types), hotspot group 4 (the arrows and OK work); otherwise group 1 (they do not).
- Arrows (F_B914 next, F_B93A previous): `$1CE9F` = type 1-8, cycling; set `$1CE9E` and `$1CEA0`.
- Texts (F_12814, table at `$26DEC`): "COMMAND PORT n", "DROID TYPE" + the model name, "SPECIFICATIONS" + the
  description (texts 33-40, or 32, the instructions, for a vacant port not being browsed), "STATUS" + one of
  41 "COMPLETED", 42 " " (under construction: a progress bar instead), 43 "VIEW MODE" (browsing), 44 "VACANT".
  Pictures (F_1CC28): the model's 32 x 32 face (`$10834` + $200 (model - 1)) and frame 1 of its sprite set.
- **Rank**: browsing type 4, 5 or 6 when the current officer's rank (`$1F72C + $1F738`) is below type - 2
  replaces the specification with text 105 "ACCESS DENIED" blinking with text 42 every 4 frames (bit 2 of
  `$3807D`) and text 106 "CURRENT RANK TOO LOW TO GIVE CLEARANCE...", and F_1CA2E refuses the commission. So
  FIGHTER 4 needs FLIGHT L'TENANT (2), FIGHTER 5 SQUADRON LEADER (3), FIGHTER 6 WING COMMANDER (4); 1-3, the
  cleaner and the doctor need nothing (officers.md 4 agrees).
- **OK** (F_1CA2E, hotspot 16, only in group 4, i.e. on a vacant port): `$101A4[port]` = type | $80 (under
  construction), stats = FF FF FF 04 (cause 4: "reporting for duty"), build counter `$1CE66 + 2 port` = 7, build
  target `$1CE67 + 2 port` = `$1CE5C[type]`; `$1CEA0` set. No power or materials cost; the only power test is the
  generator > $80 at the door.
- Progress bar (F_1CB42): length = counter / 2 pixels, drawn at buffer offset $3E1C (lines from y 99), 9 lines,
  through the smoothing of F_FFF8. Since the target differs per type, a finished FIGHTER 1 shows 80 pixels and a
  finished FIGHTER 6 126.

### 2.3 Building (F_1C940, from F_EF48 every tick)

Runs only while the droid factory level `$1018F` > $60 (96) and on ticks with `$3807C` & 7 = 0 (every 8 ticks).
For each port with `$101A4` bit 7 set: counter += 1; then

- counter = target - 16: the droid appears: entity state 7 ("being built"), zone 21, E = F = 21, X 1002
  (`$3EA`), Z 0, Y = 794 - 16 k with k = (10 - port) mod 5 (ports 5 and 10 at Y 794, 4 and 9 at 778, ... 1 and 6
  at 730): five bays in a line along Y at X 1002, each shared by two ports.
- counter = target: `$101A4` bit 7 cleared (the model is live), entity state & $80 (state 0: go to E = 21, the
  factory itself, so it arrives at once and stands by), message 3 "DROID n COMPLETED" (n = port).

So a build takes (target - 7) x 8 ticks of a working factory: FIGHTER 1 1224, 2 1512, 3 1576, 4 1656, 5 1776,
6 1968, CLEANER 1408, DR DROID 1824 ticks (about 1.5 to 2.5 minutes at 14 ticks a second); the droid stands in
its bay for the last 128 ticks. A factory level at or below 96 pauses every build (no message).

State 7 (F_7D20 on screen, F_8A5C = nothing off screen): animation 2 (facing -X), command stop; when its entity
state becomes $80 (completed while on screen) it gets state 0 and command $83 (walks -X out of the bay).

### 2.4 Destroyed droids free their slot

A destroyed droid (state 4) plays the anim 8 / command 0 script $10 (36 ticks spinning through frames 128,
130, 2, 0) whose end event 6 (F_30F8) sets `$101A4[id]` = $FF and frees the entity and record. Off screen
F_8B76 does it at once (entity $FF, class $FF, sound $83, AUD3VOL = 24). The port is then VACANT and can build
again.

## 3. Orders

### 3.1 The only order: go to a room

The manual and the code agree: a droid is given a destination room; on arrival it patrols that room ("ON
STAND BY", "ON GUARD IN *"). There is no follow, guard-a-point or route order.

- Map screen (mode 1, F_649C): entered from a slot (F_BA28 -> F_BA70: F_7730 puts every character record back
  into the entity table, so **all droids are simulated off screen while the map or info screen shows**, unless
  View Droid is on).
- '>' icon (F_BBBE, hotspot 31): mode 1, hotspot count $4E, group 2 (room picking); for slot 0 (the officer)
  the icon is the 'M' map instead.
- Room click (F_BC3E, hotspots 45-78, parameter = zone 0-33) for slot n >= 1:
  - stats +3 (cause) = 1 ("OK CAPTAIN. MOVING TO +");
  - if the zone is the droid's current zone (entity +3): cause = 5 ("ALREADY IN *"), and if its state is 0 it
    becomes 1 (stand by);
  - else: unless the droid is riding (state 5), its state becomes 0 (moving) and F = its current zone (so it
    first walks to its own zone's door point, then on); if it was recharging (state $C) the pad is released
    (`$7BC8` = 0); then E = the zone. A riding droid only gets the new E.
  - Then the speech list is rebuilt (F_1246C, d0 = 0) and the group goes back to 1.
  - **Any state** is overwritten by 0 this way, including shut down (3), retreating (2), floating (8), healing
    (9/$A) and out of control ($11)... except riding: so an order revives a shut-down droid (it has power 0
    and will stop again only if hit; see 4.3). (From the code.)
- Map markers (F_AEC4, mode 1 each frame when not viewing a droid): every entity 0-10 that is not state 7 or $FF
  gets a hotspot (records 33-43 of the list at `$BD2E`, parameter = id, group $FD, an 8 x 8 box at the marker,
  action F_BA28), so **clicking a droid's marker on the map selects it** (and clicking the officer's selects
  slot 0). Markers are at map (x / 16 - 4, y / 16 - 8) clamped to 248 x 120. (ui.md lists these hotspots as
  unreachable duplicates; they are moved onto the map at run time.) Aliens on the hull (entities 15+ in state
  1) are 2-pixel dots (F_B0B0).
- View Droid ('V', F_BB12, `$B5ED`): the normal view follows the selected droid (L_642E); while it is on
  (mode 1), characters are streamed in around the camera as in play (F_74EE), so the droid runs its on-screen
  AI.

### 3.2 How the order is carried out: zone graph and waypoints

The same routines walk aliens (F_9FA2 off screen) and droids (F_9E16 on screen, F_9FA2 off screen):

- Zone door points `$A1D0` + 4 z (X, Y words) for zones 0-33; entry 34 ($22, the elevator) is the shaft
  boarding point (804, 770); entries 35-44 are the **elevator queue positions** (784, 784), (768, 784), ...
  (640, 784): 16 units apart along -X in corridor 4 / 13.
- Zone sequences per deck `$A16A` (upper from `$A16B`, lower from `$A19D`, each ending $FF), circular lists in
  which F_9EE6 / F_9F3A find, from every occurrence of the current zone, the neighbour (before or after) with the
  shortest count to the target; zone $22 between the decks is skipped on the same deck and is the target when
  the destination is on the other deck. (The lower list contains a byte $2F between zones 21 and 25, apparently
  a typo for 24; zone 47 matches nothing, so that link is lost. From the code.)
- On screen (F_9E16, states 0 and 2): if zone = +2: arrived. Else if +3 < 0: find the next zone into +3; if it is
  $22, the droid joins the elevator queue `$A4A4` (first free byte from `$A4A5`) and +3 = $23 + its place.
  Walk (F_7F56: one axis at a time, the larger first, toggling +6 bit 5; command 1-4) to the point of +3 within
  4 units (1 for queue points). There: if +3 = +2 (the destination's door point) or the zone = +2: **state 1,
  +3 = 0**. Else if +3 >= $22: state 6 (waiting for the elevator), +3 = $22 + its queue index. Else +3 = $FF (next
  zone next tick).
- Walls on screen: F_28BE for ids <= 11 toggles +6 bit 5 (try the other axis first) and blocks the step (or,
  while +5 > 6, reverses the command). There is no path finding beyond the door points: if the other axis is
  already within tolerance, the droid pushes against the wall for ever. Confirmed: a droid walking from zone 5
  through Cryogenics (zone 6) to corridor 3 reaches the door point (1008, 372) at Y 376, turns +X and sticks at
  X 1012 against the cryo pod rectangle (1012-1020, 372-380, type 0) for the 210 ticks logged
  (build/droids/onscreen.log, build/shots/droids-onscreen.png). Off screen there are no collisions, so the same
  order completes when the droid is away from the camera.
- Off screen (F_9FA2, one update per 11 ticks, see 3.3): the same with E/F, moving 16 units an update (F_8BB8:
  the axis whose target is beyond first, snapping when within 16; the queue/boarding point is approached 24 units
  short in X).
- Elevator: state 6 on screen F_7D70, off screen F_8A5E; boarding through rectangle types 30/31, riding state 5,
  arrival through F_1C1C8; details in lifts.md. Off screen in state $10 F_8884 boards a car directly when the
  queue is empty.

### 3.3 Off-screen updates (F_840E, table `$882A`)

One entity of 0-10 per tick in rotation (`$74EA`, wrapping at 11), so **each droid is updated once every 11
ticks** (the officer, entity 0, only in states 3 and up). Skipped while on screen (entity +1 bit 7). Then
F_851A (alien attrition and the medic's search, 5.2) and F_87BE (zone from position; a droid outside every zone
keeps its zone).

| State | Off screen (`$882A`) | On screen (`$78D6`) | Info text (mode 2) |
|---|---|---|---|
| 0 moving | F_9FA2 walk to E | F_9E16 | 18 "MOVE TO +" |
| 1 standing by | F_A0F2 patrol | F_A086 patrol | 19 "ON STAND BY" (25 "ENGAGING ENEMY" if its zone has aliens) |
| 2 retreating | F_9FA2 to E (8 or 25) | F_9E16 to +2 | 20 "RETREATING" |
| 3 shut down | nothing (F_7F54) | F_7F26: command stop, +5 = 1 | 21 "ALL SYSTEMS SHUT DOWN" |
| 4 destroyed | F_8B76 removed at once | F_7EF8: animation 8, stop (spin script, removed after 36 ticks) | 22 "OUT OF COMMISSION" |
| 5 riding a car | F_8B44 copy the car's position | F_7E4A | 23 "BETWEEN LEVELS" |
| 6 elevator queue | F_8A5E | F_7D70 | 24 "WAITING FOR ELEVATOR" |
| 7 being built | nothing (F_8A5C) | F_7D20 (officer: a countdown, then state 0) | 25 "ENGAGING ENEMY" (sic) |
| 8 floating (no gravity) | F_8938 | F_7C9A | 88 "JUST DRIFTING" |
| 9 waiting for the medic | F_8A2E | F_7C7E | 89 "AWAITING MEDIC" |
| $A medic repairing | F_895E | F_7BCA | 90 "REPAIRING DROID" |
| $B going to the recharge pad | F_890E | F_7B8E | 91 "RECHARGING" |
| $C recharging | F_892C | F_7B1C | 92 "RECHARGING" |
| $D (officer: into a cryo pod) | nothing | F_7CFE | |
| $E (officer dying) | F_89DA | F_7A8C | |
| $F (officer dead) | F_89F0 | F_7AA6 | |
| $10 boarding a car | F_8884 | F_796E | |
| $11 out of control | F_8872 -> F_8C7E (hunt the officer) | F_7B6A (random walk) | 115 "UNREGULATED" |

## 4. On-screen AI (F_77C0, every tick, records 0-10)

### 4.1 Order of work in a tick

F_77C0 runs F_1BFB4 (lifts), then for each record 0-10 that is in use and (id != 0 or state >= 3): sets bit 7
of +1 for the duration, calls **F_18A96 (combat)**; if that returned "busy" the state routine is skipped this
tick; otherwise **F_78AA** (the state routine from `$78D6` by state & $1F, unless the delay +5 & $1F is non-zero:
then +5 -= 1 and nothing else) and, if F_18A96 flagged a working cleaner (`$19C1E`), **F_782C** (5.3). Then
F_7FF4 runs the alien records.

### 4.2 Combat (F_18A96): when a droid fires

Not for the officer (id 0), not with animation 8. By state & $1F:

- $11 (out of control): if its fire cooldown (`$18F4A + id`) is 0, look at records 0-7 (`$19C1A` = 7) in
  hostile mode (`$19C18` set): see below.
- 2, 3, 4, 5, 7 and 8 and up (except $11): no combat. So **only states 0 (moving), 1 (standing by) and 6
  (elevator queue) fight**; a retreating, shut-down, floating, healing or recharging droid does not.
- Model 8 (doctor): the medic's patient search instead (5.1).
- Model 7 (cleaner): sets `$19C1E` (working) and returns "not busy": the cleaner never targets anything; aliens
  come to it (5.3).
- Models 1-6: only if the delay +5 is 0. Line tests over records 0-15 (`$19C1A` = 15; **records 16-18, the last
  three alien slots, are never seen**), in the order of the table `$18DF2` by facing (+8 & 3):

| Facing | 1st (ahead) | 2nd | 3rd | 4th (behind, models 4-6 only, `$18DF0`) |
|---|---|---|---|---|
| 0 (+X) | +X | +Y | -Y | -X |
| 1 (+Y) | +Y | -X | +X | -Y |
| 2 (-X) | -X | -Y | +Y | +X |
| 3 (-Y) | -Y | +X | -X | +Y |

  Each test (F_18BD4 +X, F_18CB0 +Y, F_18C44 -X, F_18D20 -Y) finds the **nearest** character beyond the droid
  along that axis whose other coordinate is within 2 units of the droid's (4 if that character is an officer or
  droid, id <= 10), skipping free records and animation 8; **no range limit** (anything on screen). If the
  nearest one in a line is an alien (id > 10) it is the target; if it is a friend, that line is blocked (no
  friendly fire through friends) and the next line is tried.
- Target found: if the droid already faces that way, command 5 (the "shoot" scripts: 2 standing steps whose end
  event 1 fires through F_17B78, cooldown 5 ticks for models 1-3, 3 for 4-6, weapons.md); else command
  direction + 1 (turn and step that way). The tick's state routine is skipped: **a droid with an alien in line
  stops carrying out its order** until the line is clear.
- Hostile mode (state $11): the same line tests (3, or 4 when the models-4-6 flag `$18DF0` left by the last
  droid processed is set) over records 0-7 only, so the targets are the officer and the droids in records 1-7
  (aliens live in records 11-18 and are never seen): anything not in state 7 or $D, the officer only when he
  is inside and not busy (`$5C9F6`, `$26B3`, `$5CA02` clear). It only looks when its cooldown is 0.

### 4.3 The state routines (`$78D6`)

- **0 moving / 2 retreating: F_9E16** (3.2). Retreat is entered from damage (F_1826A, morale exhausted: state 2,
  +2 = 8 or $19 by deck, +3 = $FF) or attrition (F_851A); on arrival it is state 1 in corridor 4 / 13 (zones 8,
  25, the elevator lobbies).
- **1 standing by: F_A086** (patrol): in zone 15 (RECHARGE UNIT) with the pad free (`$7BC8` = 0) and any of
  health, power, morale below 128: state $B, command stop. Otherwise walk (F_7F56, within 4) to patrol point
  (+3 & 3) of its zone (`$A284` + 16 zone, 4 x (X, Y), the same points aliens circle), then +3 = (+3 + 1) & 3: it
  circles the room's four points.
- **3 shut down: F_7F26**: command stop, +5 = 1 (it re-runs every other tick; nothing else). Power 0 = shut
  down for good unless recharged (it cannot walk to the pad by itself; an order sets state 0 and it walks
  again, with power still 0; from the code).
- **4 destroyed: F_7EF8**: animation 8, command stop once; sound $E (channel 1) when the step counter +9 is $16.
- **5 riding: F_7E4A** (lifts.md).
- **6 elevator queue: F_7D70**: if no longer in `$A4A4`: state 0, +3 = $FF. If first or second in the queue
  and car 0 is at rest: if the car is at this deck's end (flags & $30 = $10 when Z < $180, $30 above) and the
  player is not using it (`$5CA00`, `$5CA01` clear, player not in state $10): +3 = $22 (walk to the shaft's
  boarding point) and, if it was second behind an empty head, the queue moves up; if the car is at the other
  end: the car is sent (flags ^= $30, passenger nibble $E) and the droid stops. Otherwise it walks to its
  queue point (F_9E16).
- **7 being built: F_7D20** (2.3).
- **8 floating: F_7C9A**: Z &= $380 (the deck's floor), then if gravity `$1018E` > 32: state 1. Else Z = floor + 6
  + `$7CDE`[tick & 15] (a bob of 0, -1, -2, -3, -4, -3, -2, -1, 0, 1, 2, 3, 4, 3, 2, 1), and if it has no command,
  command (id & 3) + 1: **it drifts in a fixed direction per droid, bobbing 2-10 units above the floor**, turned
  by walls. Entered from F_F748 (every tick): while gravity <= 24, every droid in records 0-7 and every off-screen
  droid entity whose state is not 4, 5, 7 (and $FF) and whose model is not 7 (the cleaner floats anyway) goes to
  state 8. Off screen F_8938: when gravity > 32, Z = 896 (zone < 17) or 0, state 1. So gravity <= 24 stops
  every droid except cleaners (records 8-10 on screen are missed by the loop); they resume at 33+ as "standing
  by" where they are, **their orders lost**.
- **9 waiting for the medic / $A medic repairing**: 5.1.
- **$B to the pad: F_7B8E**: if the pad is taken: state 1. Else walk to the pad (`$7BC4`: X 250, Y 858, within 2);
  there: stop, state $C, pad taken (`$7BC8` = $FF).
- **$C recharging: F_7B1C**: pad taken; the droid is put on the pad (X, Y = 250, 858), command stop; health,
  power and morale + 2 each per tick (to 255); when all three were at 254 or more: state 1, pad free. So a full
  recharge from 0 takes 128 ticks on screen; off screen (F_892C, the same rule) 128 updates = 1408 ticks.
- **$11 out of control: F_7B6A**: with probability 1/16 a tick, command = random direction 1-4 (+$80); walls turn
  it as for any character. Combat as 4.2 (hostile).

### 4.4 Out of control (F_F5A6, every 4 ticks)

- Droid factory level `$1018F` = 1 (failed): `$101A2` += 1 up to 360 ($168); the first time (low byte 0) an
  alarm flag `$931` is set. F_F668 then makes droids 1 .. (`$101A2` >> 5) - 1 out of control (state $11; on
  screen record state $11 and entity $91), except those in states 4, 5, 7, 8; every 32 steps message 54 "WARNING.
  DROID n IS OUT OF CONTROL" for the newest (n = (`$101A2` >> 5) - 1, if it exists). So droid 1 goes after 64
  steps (256 ticks of a failed factory), then one more every 32 steps (128 ticks); all ten after 352 steps (1408
  ticks). The HUD shows the first `$101A2` / 32 slots in colour 4 (ui.md).
- Level above 16: the alarm is cleared and `$101A2` -= 1 per 4 ticks; droids beyond the count go back to state 1
  (standing by), and each time the low 5 bits reach 31 message 55 "REGAINED CONTROL OF DROID n" (n = `$101A2` >>
  5). Levels 2-16: nothing changes.
- Off screen an out-of-control droid hunts the officer (F_8C7E as for a hunting alien: E = the officer's zone,
  graph walk, then at him; it stays $11). In F_851A, an out-of-control droid in the officer's zone takes 2 health
  from the officer per update while his health is above 8 (`$84FA`; only reachable while the officer is not on
  screen, i.e. effectively never).
- Its speech switches to the out-of-control lines (536-567).

### 4.5 Scripts and speed

Droid script table `$33CE` (animation x command through `$333E`): standing scripts 0-3 (1 step, frames 130, 2,
0, 128 by facing: +X, +Y, -X, -Y); walking 4-7: **1 unit a step, one step a tick** (event $7x after each step);
shoot 8-B (2 steps standing, end event 1 = fire), C-F (1 step forward, end event 1 = fire); $10 (animation 8,
command 0): 36 steps spinning through frames 128, 130, 2, 0, end event 6 = removed (the destroyed droid);
$11-$14 (animation 8, commands 1-4): 4 steps with damaged frames (139, 11, 10, 138), events $B0-$B4. The
cleaner's `$3422` has spinning 8-step scripts for commands 5-8 (sucking), C-F moving 1 unit a step while
spinning. On screen a droid walks 1 unit a tick; off screen 16 units every 11 ticks (about 1.45 a tick).

## 5. The doctor and the cleaner

### 5.1 DR DROID (model 8): repairs droids, not officers

- On screen (F_18A96 -> L_18D8C, every tick in states 0, 1, 6): scans records 1-7 for a droid other than itself
  with health, power or morale below 128: patient +3 = doctor id, doctor +3 = patient id, patient state 9,
  doctor state $A. (Only records 1-7; record 0, the officer, is never a patient, and ids are droids only.)
- Doctor, state $A (F_7BCA): if the patient (found by id among records 0-10) is gone or not in state 9: doctor
  state 1, animation & 3, stop. Else walk to the patient within 2 (within 6 when the doctor has animation 8);
  there (F_7C22): animation 8 (its "operating" look), and each tick +1 to each of the patient's three values that
  is <= 192; when none was raised (all above 192): patient cause = 6 ("FIT AND WELL AGAIN"), patient state 1,
  doctor state 1, animation 0. So it repairs to 193 at 1 a tick (from 0: 193 ticks).
- Patient, state 9 (F_7C7E): stands (command 0) while the doctor is in state $A; if the doctor is not found:
  state 1, animation 0; if the doctor is found but not in state $A: both go to state 1.
- Off screen (F_851A -> F_8490 for a model 8 in a state below 9): scans entities 1-10 in its zone, not on
  screen and not itself, for any value below 128; links them (doctor F = patient, patient F = doctor), patient
  state 9, doctor state $A. F_895E (doctor): if the patient left its zone or came on screen: doctor state 1,
  F = $FF. Else move to the patient 16 units an update; there: +8 to each value <= 192 per update; when all are
  above 192: cause 6, patient state 1 (F = $FF), doctor state 1. F_8A2E (patient): if the doctor is no longer
  in state $A in its zone: state 1.
- The doctor never fights (F_17B78 returns for classes >= 7) and takes 12/4/4 per hit.

### 5.2 Off screen with aliens (F_851A), for every droid (and the officer) not on screen

As aliens.md 5.2, with these droid details: only in states 0, 1, 2, 3, 8-$D; state $11 handled separately
(4.4). The model's `$8DF2` row: a fighting model (flag set) kills the first alien entity in state 2/3 of its zone
with probability 1/2 per update (15 points); cause = 3 ("I'VE SHOT SOME"); the stats drop by m0 x c, m1, m2 x c
(c = zone alien count, 2 per alien, at most 8), 8 x c on health if that alien hunts. Exhaustion: health ->
state 4 (destroyed, E = 6), all three values zeroed, message 28; power -> state 3, message 29; morale -> state
2 retreating to zone 8 or 25 (F = +3), message 30 for the upper deck only (the lower-deck branch posts nothing).
If that droid is selected in modes 1-2, F_1246C (d0 = 2) is called instead of the message: its speech becomes
line 27 "POWER FAILURE..." when shut down, else silence.

### 5.3 CLEANER (model 7): its work and how aliens reach it

- `$19C1E` (cleaner working) is set by F_18A96 each tick a model-7 droid is in state 0, 1 or 6 with animation
  != 8 (the cleaner does not seek aliens: it follows its orders and patrols like any droid).
- F_782C (same tick, if not animation 8): every alien record 11-18 in its zone in state 2, 3 or 6 goes to state 6
  (its +5 delay cleared unless animation 8); if any did and the cleaner's command & $7F < 5 and animation <= 7,
  command += 5 (the spinning "vacuum" scripts; it stops walking while sucking).
- The aliens then fly at it (F_80F2, aliens.md 3.5): 4 units a tick in X and Y; on contact the alien is removed
  (25 points) and the cleaner loses 6 health, 4 power, 6 morale (destroyed if health underflows, message 28).
  So a full cleaner swallows up to 42 aliens (255 / 6) before it breaks, fewer if power or morale run out first.
- Floating: cleaners are exempt from the gravity rule (F_F748).
- Off screen a cleaner is an ordinary fighting model in F_851A (flag 1, m0 3, m1 6, m2 5).

## 6. Droid speech (F_1246C builds, F_12608 plays)

Only the selected droid talks, and only on the map (mode 1) and info (mode 2) screens: F_12608 is called from
their per-frame routines (`$B088`, `$B1C4`). Lines come from the model's group of 50 (`$26250`: texts 136 + 50
(model - 1) ...), or the 32 out-of-control lines (536-567) when the droid's state is $11.

### 6.1 Building the list (F_1246C, d0 = 0)

Silence if the droid's power is 0 or it has no entity. Otherwise six candidates (priority, line), at
`$1243A`:

| Candidate | Line (within the 50) | Priority |
|---|---|---|
| state s | 30 + s | `$12455`[s]: 0: 3, 1: 0, 2: 6, 3: 8, 4-5: none, 6: 0, 7: none, 8: 8, 9: 5, $A: 6, $B: 7, $C: 8, $D-$10: none, $11: random chatter (below) |
| health level h = health >> 6 | 4 + h | `$12467`[h]: 5, 3, 2, none |
| power level | 8 + level | same |
| morale level | 12 + level | same |
| cause c (stats +3, then cleared) | 43 + c | `$1244A`[c]: 0 none, 1: 7, 2: 4, 3: 4, 4: 4, 5: 7, 6: 5 |
| aliens in its zone: k = 0, or min(3, (count + 8) >> 3) (count = 2 per alien) | 16 + k | `$12451`[k]: none, 1, 2, 3 |

The list is every candidate with a priority (0-127), highest first (ties: the later candidate first), ending
-1. State $11 instead gives four random lines 0-15 (models 7, 8: 0-12, larger values & 7).
Line meanings (model 1's texts as the example): 4-7 health ("HELP I NEED A MEDIC IMMEDIATELY" .. level 2), 8-11
power, 12-15 morale, 17-19 aliens few / many / overwhelming (16 "* CLEAR OF ALL INFECTION" is never chosen), 27
"POWER FAILURE NO FURTHER COMMUNICATION POSSIBLE" (only via F_851A, d0 = 2), 30 "IN * MOVING TO +", 31 "ON GUARD
IN *", 32 retreat, 36 "STILL WAITING FOR THE ELEVATOR", 38 "CAN'T HELP YOU SIR. I'M JUST FLOATING ABOUT", 39
waiting for the doc, 40 (doctor) "JUST PATCHING UP...", 42 "ON THE RECHARGE PAD", 44 "OK CAPTAIN. MOVING TO +", 45
"WHY ARE YOU SHOOTING AT ME?", 46 "I'VE SHOT SOME", 47 "NEW ... REPORTING FOR DUTY", 48 "ALREADY IN *", 49 "FIT AND
WELL AGAIN". Lines 0-3, 20-26, 28-29 are not chosen by any rule found (some are empty for some models). The
'*' and '+' placeholders are the droid's zone and destination (ui.md).

### 6.2 Playing it (F_12608, each frame in modes 1-2)

The current line is typed out one character a frame (a counter +2 a frame, characters = counter / 2) for 64
frames, then taken back two characters a frame for 32 frames, then the next line; at the end of the list
F_1246C runs again, so the report repeats with fresh values. At each space a "voice" sound $84-$87 (random) plays
on channel 3 at a random period (`$4C242` = `$4C240` - 16 + 0/16/32/48) unless View Droid is on. In mode 1 the
text is under the map (offset $4B19, 33 characters a line); in mode 2 at $16A1 (24 a line). New lists are built
on selection (F_BA70), on an order (F_BC3E), and for d0 = 2 by F_851A.

## 7. The droid info screen (mode 2, F_B148 each frame)

- If the slot's entity is $FF (no droid): the view is filled with random noise and sound $21 (no signal).
- Otherwise: the speech (6), the model's 32 x 32 face at $1410 (F_B1F6, `$10834` + $200 (model - 1)), the texts
  (F_12CC4, list `$26D70` / `$26D8A`): NUMBER: the slot's number word; TYPE: the model name; LOCATION: '*' the
  current zone's name; ORDERS: the state's text (table in 3.3: 18 + state for 0-7, 25 "ENGAGING ENEMY" for
  stand-by with aliens in the zone, 80 + state for 8-$C, 115 "UNREGULATED" for $11) with '+' the destination;
  and three bars HEALTH, POWER, MORALE (F_FF8A: value / 2 pixels, weapons.md HUD).
- For slot 0 the same screen shows the officer: NAME, RANK, IN COMMAND, the name and rank words.

## 8. Confirmed in the emulator, and what is from the code only

Scripts in build/droids/ (logs beside them), all from build/states/control.state; ticks counted by trapping
F_1D72. The emulator runs about one logic tick a second here.

- **Off-screen walking** (offscreen.py): droids 1-3 (state 0 at the start, orders 2, 11, 19) move 16 units every
  11 ticks, one at a time in rotation (droid 1 at ticks 6, 17, 28, ..., droid 2 one tick later, droid 3 two). Each
  becomes state 1 on the update it enters its destination zone (not at the door point) and then circles the
  zone's patrol points, F counting 0-3.
- **On-screen walking** (onscreen.py, onscreen2.py): 1 unit a tick, Y first then X towards the door point within
  4; arrival in zone 5 at the tick its zone changed: state 1, +3 = 0, command stop, then patrol. Stuck on the cryo
  pod (3.2).
- **Firing** (onscreen3.py): a droid of model 1 standing by in corridor 2 facing +Y with an alien (state 2) put 25
  units ahead in its line: the next tick command $85 (shoot), F_17B78 fired at once and again 5 ticks later
  (cooldown 5), the alien died on the second shot, and the droid went back to its patrol (command $82) the tick
  after.
- **Orders through the map** (uiorder2.py): F2, the '>' icon, then room 15's hotspot (x 227-244, y 49-72): droid 2
  got E = 15, state 0, stats +3 = 1; the speech list became [44, 30] ("OK CAPTAIN. MOVING TO +", "IN * MOVING TO
  +"). Before the order it was [30]. F5 on a vacant slot selected slot 0 (the officer) instead, so a vacant slot
  cannot be given orders from the keys. The map markers' hotspots 33-36 were at the droids' map positions with
  group $FD.
- **Factory** (systems.py): F_1CA2E called for port 4 with type 7 (cleaner): `$101A4[4]` = $87, stats FF FF FF 04,
  counter 07, target $B7. With the counter moved to target - 18, the droid appeared 2 steps later (tick 12) in
  state 7 at (1002, 778, 0), zone 21, E = F = 21; the counter then rose 1 every 8 ticks; at the target (tick 140,
  16 steps = 128 ticks later) message 3 with parameter 4 ("DROID FOUR COMPLETED"), class $07, state 0, and state 1
  the next tick.
- **Gravity** (systems.py): gravity set to 20: the next tick droids 1-3 were in state 8, the new cleaner (droid 4)
  was not. Gravity recovered by 1 per 8 ticks; at 33 each droid returned to state 1 on its next update (ticks
  270-272), keeping E.
- **Out of control** (systems.py): factory level held at 1 with `$101A2` = 60: at 64 (16 ticks) message 54 with
  parameter 1 and droid 1 in state $11; off screen it set E = 6 (the officer's zone, Cryogenics) and headed there
  (between updates it flickers to state 0 when F_9FA2 cannot resolve a waypoint, and F_F668 sets $11 again 4 ticks
  later).
- **Doctor** (medic.py): a model 8 in droid slot 4, ordered to zone 2 where droid 1 (health 100) stood by: on the
  doctor's first update in zone 2 both were linked (patient state 9, F = 4; doctor state $A, F = 1), the doctor
  walked 16 units an update to the patient, then the patient's health rose 8 per update (100, 108, 116, ...).
  Droid 2 put in the recharge room with 240/240/240 did not go to the pad (needs a value below 128).

From the code only: the recharge pad (states $B/$C), the on-screen doctor, the cleaner pulling aliens, the
elevator queue for droids (lifts.md), out-of-control droids firing at the officer and droids, retreat and
shut-down behaviour, speech playback timing, the info screen texts, the rank check (officers.md tested it), and
the zone-graph typo.
