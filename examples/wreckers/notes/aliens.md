# Aliens (plasmodians, "Wreckers"): life cycle, AI, damage, self-destruct

Work in progress; sections are filled in as they are confirmed. Addresses are in the main program
(build/game.bin, listings/game/*.asm). "Tick" = one pass of the main loop at $0896 (one call of F_1D72,
about 14 a second); the tick counter is the word $3807C.

## 1. Who is who: the entity table and the character records

There are two lists:

- **Entity table** `$8E16`: 256 records of 16 bytes, one per thing in the station, on screen or not. This is
  the master list; the 19 character records at `$25F30` are only the ones near the camera.

  | Offset | Size | Meaning |
  |---|---|---|
  | +0 | b | entity id (= its index) |
  | +1 | b | state; `$FF` = unused/dead; bit 7 set = currently has a character record (on screen) |
  | +2 | w | zone |
  | +4/+6/+8 | w | X, Y, Z |
  | +A/+C | w | map position (recomputed from X/Y/Z by `F_8468`) |
  | +E | b | aliens: a target height/4 (falling) or a countdown or a target zone |
  | +F | b | aliens: a direction 0-3 (or other per-state value) |

  Entity ids: 0 = the officer being played (player record), 1-3 officers' other records, 4-10 droids,
  **11-13 the plasmozombs** (dead officers 0-2 become entity 11 + officer number), **14-255 aliens**
  (spawning uses 15-255; id 14 is never spawned by the wave code). Character record +0 is this entity id
  (the brief's "type"): a record's script/frame tables are picked from `$101A4[id]` (class) through the
  table `$8D9A` (8 bytes per class: script table, frame table); ids above 14 always use class 9.

  | Class | Script table | Frame table | Who |
  |---|---|---|---|
  | 0 | `$3476` | `$34770` | officer |
  | 1-6 | `$33CE` | droid sets | droids |
  | 7 | `$3422` | `$2FD2C` | (cleaner droid, see 2.6) |
  | 8 | `$33CE` | `$30968` | |
  | 9 | `$355A` | `$317B0` | alien (spore / blob) |
  | 10 | `$34DE` | `$3187C` (= frame 34 of `$317B0`) | plasmozomb (jelly monster) |

- **Character records** `$25F30`, 19 x 40 bytes. Record 0 is the player. Records 1-10 are officers/droids
  brought on screen, **records 11-18 (`$260E8`) are the 8 slots for aliens and plasmozombs on screen**.
  For an alien record: +0 entity id, +1 state (same codes as the entity's), +2 a counter (see states),
  +3 direction 0-3 (+3 = the target entity for a plasmozomb), +5 AI delay in ticks, +7 command, +8 animation.

Streaming between the two (every tick, main loop):
- `F_74EE`/`L_7516`: every entity whose map position is inside the view +-$40 (X -$40..+$140, Y -$40..+$D0)
  and not already on screen is given a free character record by `F_75D8` (aliens/plasmozombs into 11-18).
  It copies X/Y/Z, id, zone, and entity +E/+F into record +2/+3; ids above 14 get class 9 tables.
- `F_7582`: a character whose screen position leaves view +-$60 is written back to its entity (`F_7768`) and
  its record freed.
- `F_7FF4` (called at the end of `F_77C0`): for each alien record, copies zone and state back into the
  entity (with bit 7 set), then runs the on-screen alien AI (section 3).
- `F_83DE` -> `F_8722` x6: the off-screen alien simulation, 6 entities of 11..255 per tick in rotation
  (`$74EC` is the cursor; a full pass over 245 entities takes 41 ticks).

## 2. Arrival: waves of spores from space

### 2.1 The wave clock (`F_D3B0`, every tick)

Variables (`$D71A`-`$D725`): `$D71A` random seed (generator `F_D704`: x = rol7((x xor $29C7) + 7)),
`$D71C` word: >= 0 during a wave (its low byte `$D71D` is the side spores come from, 0-3), -1 between waves;
`$D71E` ticks left of the lull; `$D720` spores left in this wave; `$D722` arrival counter; `$D724` index into
the wave table.

- **Between waves** (`$D71C` < 0): `$D71E` counts down 1 a tick. At 128 left: message $1F "LONG RANGE
  SCANNERS DETECTING ORGANIC SIGNALS". At 0 (`L_D482`): a new wave: side = random 0-3 (`$D71C`), the next
  (lull, count) pair is loaded from the wave table into `$D71E`/`$D720`, message $20 "WARNING PLASMODIAN WAVE
  ENCROACHING ON SECTOR <side>", and the plasmozombs become invulnerable again (`$18F92` = 0, see 4).
  Also during a lull: if no spore is in flight and no alien entity (15-255) is alive, the lull is cut to at
  most $600 ticks, and if in addition the three plasmozomb entities are dead, the self-destruct is aborted
  (section 6); if plasmozombs remain, message $38 "PLASMOZOMBS ARE VULNERABLE" and `$18F92` = $20.
- **During a wave** (`$D71C` >= 0, `F_D4CC`): each tick with probability 1/16 (random & 15 == 0):
  `$D720` -= 1; at 0 the wave ends (`$D71C` = -1, message $21 "PLASMODIAN WAVE HAS ENDED"). Whenever the
  count's low byte is 0, bit 0 or 1 (random) of the side is flipped. Otherwise a spore is launched into a free
  slot of the 64-entry in-flight table `$D786` (4 bytes: side (bit 7 = free), direction 0-7, x, y = 0).
- Wave table `$D726` (pairs of words: lull after the wave in ticks, spores in the wave); the index steps by
  4 per wave and stops at $3C (the last entry repeats; at $3C it reads `$D724+$3C`, i.e. `$D760`):

  | Wave | Spores launched | Lull after |
  |---|---|---|
  | 1 | 192 | 4096 |
  | 2 | 208 | 3840 |
  | 3 | 224 | 3584 |
  | 4 | 240 | 3328 |
  | 5 | 255 | 3072 |
  | 6 | 512 | 3072 |
  | 7 | 512 | 2048 |
  | 8 | 768 | 2048 |
  | 9 | 768 | 1792 |
  | 10 | 1024 | 1792 |
  | 11, 12 | 1024 | 1536 |
  | 13 on | 1024 | 1280 |

  At game start (`$D71C` = -1, `$D71E` = $200) the first wave starts after 512 ticks.

### 2.2 Spores in flight (`F_D54E`, every tick)

Each in-flight spore moves by the (dx, dy) of its direction (table `$D776`, 8 pairs:
(0,2) (-1,1) (1,1) (-1,2) (1,2) (0,1) (-1,3) (1,3)); it reaches the station when y passes 127 (43 to 128
ticks). Then (`F_D594`): `$D722` -= 1; only when it reaches 0 (then reset to 3) does the spore land: **one
spore in three becomes an alien**, the others are lost. Landing takes the first free entity of 15-255 and sets
state 0, zone 0, and X, Y, Z, +E, +F from one of 32 landing points (random & 31) of the side's table
(pointers `$D886`: `$D896` side 0, `$D996` side 1, `$DA96` side 2, `$DB96` side 3; 8 bytes each: X, Y, Z,
E, F). Sides 0 and 1 are the upper deck (start Z 1020, E = $EC: hangs at 944), sides 2 and 3 the lower deck
(start Z 784, E = $0C: hangs at 48). Side 0 covers X 964-1352, Y 348-772; side 1 X 218-594, Y 770-1222 (same
for 2 and 3 on the lower deck): the outer hull points of each half of the station.

**Shooting spores in flight.** `F_1ADF6`/`L_1AE72` (part of `F_1A9C4`, the space view drawn in a game mode
with `$B5E8` negative, apparently the Battlepod): the in-flight spores of the side being viewed (`$1B27D`)
with x in 57..191 are drawn; while fire is held (`$1B284` = button `$1697`) a spore inside the sight box is
caught (side bit 3 set, which stops `F_D54E` moving it), pulled 4 a step towards the sight centre
(`$1B294`, `$1B296`), and on reaching it destroyed: 15 points, sound $13. `$DD2A` also reads the table
(not followed: probably a scanner display).

Note: the launch also requires the long at `$DC96` (set to `$34818` by `F_5FC0`) to point at the bytes
`5A 00 07 A3` (they are there at run time; game.bin has zeros there, so it is patched at load). It looks like a
tamper check; `$17E0E` checks the same word for projectiles. The remake can ignore it.

## 3. States and growth

The state is entity +1 / character +1, low 4 bits (bit 7 on the entity = on screen). Off screen it is run by
the table `$8C58` (`F_8722`, one update per entity per 41 ticks), on screen by the table `$804A` (`F_78A0`,
every tick, after a +5 delay: while record +5 & $1F is nonzero it is decremented and the AI skipped).

| State | Off screen (`$8C58`) | On screen (`$804A`) |
|---|---|---|
| 0 falling | `F_8D20`: Z -= 32 per update down to E*4, then state 1, E = 15 | `F_8272`: animation 8; Z -= 4 per tick down to (+2)*4; command 0 (script $10: spinning spore, frames 0,0,1,1). Arrived: Z = (+2)*4, state 1, command (+3)+1, +2 = 255, sound $13 |
| 1 eating the hull | `F_8D52`: E -= 1 per update; at 0: Z = 896 if zone < 17 else 0 (the floor), state 2, E = 255, F = random 0-3 | `F_8234`: animation 8; while +2 > 0: command (+3)+1 (a wobble script, see below), +2 -= 1 every other tick (tick counter bit 0); at 0: command 4 -> script $14 |
| 2 wandering | `F_8D8E`: E = 255, `F_A0F2` (wander between zones) | `F_82D8` (below) |
| 3 migrating | `F_8D0A`: walk towards zone E (`F_9FA2`); arrived: state 2 | `F_82D8` |
| 4 hunting | `F_8C7E` (below) | `F_8066`: walk at the officer (below) |
| 5 dying | nothing | `F_8226`: animation 8, command $0E -> script $1E (splat), then removed |
| 6 drawn to a cleaner | -> state 2 | `F_80F2` (below) |

So the time a spore spends on the hull (state 1): on screen 255 x 2 = 510 ticks; off screen 15 updates x 41 =
about 615 ticks. While falling (state 0, on screen) it comes down 4 units a tick from 1020 to 944 (19 ticks).

**Scripts** (alien script table `$355A`; animation x command -> script through `$333E`, as for the officer;
frame numbers index `$317B0`, +128 = mirrored):

| Script | Animation, command | Steps (dx, dy, dz, frame) | Event at end |
|---|---|---|---|
| $10 | 8, 0 | spinning spore: frames 0,0,1,1 | |
| $11 / $12 / $13 | 8, 1 / 2 / 3 | wobbling on the hull: frames 6-9 / 2-5 / 10-13 | |
| $14 | 8, 4 | sprouting through: frames 14,14,15,15,16,16, then 12 steps of dz -4 with frames 17,18 (drops 48) | 5: `F_32F2` |
| $15 / $16 / $17 | 8, 5 / 6 / 7 | as $11, $12 mirrored, $13 mirrored (for F = 4-6 from the landing table) | |
| $00-$03 | 0-3, 0 | small crawler standing (frames 23, 26, mirrored) | |
| $04-$07 | 0-3, 1-4 | small crawler moving 1 unit a step x4 (frames 23-26) | |
| $0C-$0F | 4-7, 1-4 | big blob moving 2 units a step x8 (frames 19-22) | |
| $08-$0B | 4-7, 5-8 | big blob spitting (frames 19,20,21,27,27) | 1 every step: `F_17B78` fires a projectile |
| $1E | 8, $0E | death splat: frames 29,28,29,28,29,30,30,31 | 6: `F_30F8` removes it, 25 points |
| $1F | 8, $11 | sucked up: frames 32,33 (blue) | 6: `F_30F8` |

`F_32F2` (event 5, the spore has eaten through and dropped): Z = 896 if zone <= 16, else 0; animation 0;
command random 1-4 (+$80); state 2; sound $15. From here the alien is a small crawler on the floor.

**Big and small form.** There is no growth by time: in `F_82D8` an alien takes the big form (animation | 4,
frames 19-22, 2 units a step, can spit) whenever the officer it watches (entity 0, or in the droid-view mode
`$B5E8` = 1 the droid `$B5EB`) is within 56 units in both X and Y, and falls back to the small crawler
(animation & 3) when he is farther. Changing form restarts the script (command bit 7).

**Falling spores are not drawn inside.** `F_A658`/`F_A6BA` (around the sprite drawing) move every alien
record in state 0 to X = Y = 4 for the duration of the draw, unless it is within 40 units in X and Y of
(0, 0) inside, or of the officer when outside (`$5C9F6`). So a falling spore is only seen outside, near the
officer; inside, the first thing seen is the spore wobbling on the wall (state 1).

**Off-screen movement.** Wandering (`F_A0F2`): each zone has 4 patrol points (table `$A284`, 16 bytes per
zone: 4 x (X, Y)); the alien walks to point F at 16 units an update (`F_8BB8`, the larger axis first), then
F = (F + 1) & 3: it circles the room. Migrating/hunting (`F_9FA2`): the zone graph is a list of zone
sequences per deck (`$A16A`); the next zone towards E is found (`L_9EEE`) and the alien walks to that zone's
door point (`$A1D0` + zone*4); on arrival in zone E: state 1 returned to the caller (which sets 2 or 4).

### 3.1 Wandering (`F_82D8`, states 2 and 3 on screen)

1. Plasmozombs (id <= 13) skip to step 4.
2. If an officer has just died (`$302C` nonzero), the player record is dead (state $0F) and this alien is in
   his zone: it shrinks to the small form, Z &= $380, the ambient-noise level `$4D41A` += 2, and it walks
   (`F_7F56`, threshold 1) to a point near the corpse: X + random 0-7, Y + random 0-15. Aliens swarm the body.
3. Otherwise big/small form by distance, as above.
4. If the command is 5 or more (it was spitting), or with probability 1/16: command = random 1-4 (+$80), a new
   direction. Otherwise it keeps going. A wall (rectangle type 0, `F_28BE`, for ids above 11) blocks the step and turns it:
   command c -> the previous direction ((c - 1) & 3, 0 meaning 4), and +5 = 8: the AI is paused 8 ticks while
   it walks the new way.

Aliens (id > 14) are not blocked by characters (`F_2B2A` returns at once for them) and do not block others.

### 3.2 Spitting (`F_18A1C`, before the AI, states 2 and 3, big form only)

If its cooldown (`$18F4A` + (id & 15) + 11) is zero, the alien looks along its facing axis and both sides
(line tests from table `$18DF2`) over records 0-7 for the nearest character within 2 units (4 for officers and
droids) of the line: not one in state 7 or $0D; the officer only when he is inside and not busy (`$5C9F6`,
`$26B3`, `$5CA02` clear). If one is found it turns to face it, or if already facing gives command 5 (script
$08-$0B, firing at every step through event 1). A fired spit sets the cooldown to 5 ticks (+8 in state $11); it is projectile kind
$18 (`F_17B78`: sound $18, offset table `$18E5A` + $60), and it only tests records 0-10 for hits (`$19C1A` =
10 for kind $18): it hurts the officer and droids, never other aliens. The spit starts at the alien +
(4,0,6), (0,8,5), (-8,0,7), (0,-5,6) by facing, moves 5 units a tick (`$18E46`) and lives 24 ticks
(range 120); a hit needs X and Y within 4 and Z within the target's sprite height. Other projectiles move 8 a
tick (`$18E32`).

### 3.3 Hunting (state 4)

- On screen (`F_8066`): if the officer (record 0, entity 0) is alive and usable (not state $0F, 7 or $0D, not
  outside, `$302C` = 0, zone <= 33, ...), the alien steps towards him (`F_7F56`, threshold 4: it closes the
  larger axis first, alternating); otherwise it targets the first active droid of records 1-10; if none, it
  wanders (`F_82D8`).
- Off screen (`F_8C7E`): if it is in the officer's zone, or the officer is on the other deck (zones <= 16 are
  upper, 17-33 lower), it wanders. Otherwise it sets E = the officer's zone and walks there through the zone
  graph (`F_9FA2`, 16 units an update); having arrived it steps towards the officer's X/Y (`F_8BB8`).
  Plasmozombs use this state.

### 3.4 Swarming to the systems (`F_876A`, off screen)

An alien wandering (state 2) in a zone holding more than 4 aliens (zone count > 8) goes to state 3 with
E = the system zone of its part of the station: zone < 8 -> zone 4 (air), < 17 -> 9 (gravity), < 25 -> 21
($15, droid factory), else 26 ($1A, generator), unless it is already there. These are exactly the four zones
whose alien count wears down the station's systems (section 6).

### 3.5 Cleaner droids (state 6, `F_782C` / `F_80F2`)

When a droid of class 7 (cleaner) is working (`F_18A96` sets `$19C1E`), every alien in states 2, 3, 6 in its
zone goes to state 6 (and the droid gets command + 5). In state 6 an alien moves straight at the first class-7
droid in its zone, 4 units a tick in X and Y (no script, no collision). On reaching it (both within 4): it
plays script $1F (blue, sucked in; sound $18) and is removed; the droid's stats lose 6, 4, 6 (each clamped at
0 except the first); if the first underflows the droid is destroyed (state 4, message $1C). If no cleaner is in
the zone, the alien returns to state 2.

## 4. Death, hit points, score

- **Shot** (`F_1809C`, any projectile except the aliens' own spit kind, which never tests records 11-18): an
  alien (id > 13) dies at the first hit: entity and record freed at once (no animation), sound 5, **25 points**
  (BCD, `F_D6D0` adds to the score at `$10281`-`$10283`; points are only given while an officer is alive).
  Aliens have no hit points.
- **Outside, on the hull** (`F_1846E` -> `F_18868`, spacesuit mode `$5C9F6`): the suit gun's spray rectangle
  turns every alien record in state 1 (still eating through the hull) inside it to state 5: splat script $1E,
  sound 6, then removed with 25 points (`F_30F8`, event 6). Spores still falling (state 0) and those already
  inside (state >= 2) are not affected.
- **Off screen**: a droid or officer in a zone with aliens (see 5.2) kills one with probability 1/2 per update
  if its class allows (first byte of its `$8DF2` entry nonzero): that alien entity is freed and 15 points
  are scored (`L_85D8`).
- **Cleaner**: sucked up (3.5), 25 points through `F_30F8`.
- `F_30F8` (event 6) frees the entity and record; for ids <= 10 it marks the class table entry dead instead
  of scoring.

## 5. Damage the aliens do

### 5.1 Stats and the damage rule (`F_1826A`)

Every entity 0-13 has 8 bytes at `$1011C` + id*8: three stats (0 = stamina/energy, 1, 2 = morale-like; 255
max), +3 a "hurt" marker. A hit takes the target's class (`$101A4`[id]) and subtracts the 3 bytes at
`$18F6A` + class*4, in order, stopping at the first that underflows:

| Underflow | Officer (id 0) | Droid (1-10) | Plasmozomb (11-13) |
|---|---|---|---|
| stat 0 | dies: animation 8, command $8F, state $4E, alive flag `$1F726`[officer] cleared, message $2B "<name> IS DEAD" | destroyed: state 4, command $80, message $1C | bursts (`L_183B2`, section 7) |
| stat 1 | state 3 ("shut down", message $1D with the id) | same | same |
| stat 2 | state 2, retreat to the deck's zone 8 or 25 (message $1E) | same | same |

Damage per class (`$18F6A`): 0 (officer) 16, 4, 4; 1: 12, 4, 0; 2: 9, 12, 8; 3: 12, 2, 16; 4: 8, 16, 0;
5: 4, 8, 12; 6: 3, 3, 2; 7: 12, 4, 16; 8: 12, 4, 4; 10 (plasmozomb): 0, 0, 0 until made vulnerable, then
the first byte (`$18F92`) is 32.

### 5.2 Off-screen attrition (`F_851A`, from `F_840E`, one officer/droid entity per tick in rotation)

For an officer/droid not on screen, in a zone z <= 33 with an alien count `$5D05A`[z] = c (2 per alien,
capped at 8 here): the first alien entity in that zone in state 2/3 gives (flag, m0, m1, m2) from `$8DF2` +
class*4; stat0 -= m0 * c, stat1 -= m1, stat2 -= m2 * c; if the first is in state 4 (hunting) stat0 -= 8 * c
instead. Underflows as in 5.1 (destroyed, shut down, retreat to the deck's safe zone 8 or $19).

### 5.3 Plasmozomb contact

Plasmozombs (ids 11-13) do collide (`F_2B2A`): bumping an officer in the same zone (who is not dead, in a
lift etc.) gives sound $80, +5 = 7, command $85 (script $08: grab, frames 5/133), whose end event 10
(`F_302E`) holds the officer (state | $40, turned, command $80), puts the plasmozomb on him (X - 2), and applies
officer damage (16, 4, 4) once per grab cycle. Bumping a droid damages the droid by its class and holds it the
same way.

## 6. Station systems and the self-destruct

### 6.1 Alien counts per zone (`F_FE84`, every tick from `F_EF48`)

`$5D05A` (34 bytes, one per zone) is cleared and refilled: +2 for every alien entity (11-255, so plasmozombs
count too) in state 2 or more (inside the station; spores still falling or on the hull are not counted). The
first tick any count is nonzero, the **self-destruct starts** (`$10194` = $FF): the clock `$1019A`-`$1019D`
is set to 49 frames, 0 seconds, 60 minutes, `$10198` = 79, `$10195` = 0, message $1A "WARNING. STERILIZATION
SEQUENCE INITIATED". (The manual's 60 minutes.)
In the same routine, the officer's own zone count c sets the ambient alien noise `$4D41A` = min(4c, 48) and
sound $23; no aliens -> sound $16. `F_D5FE` draws the counts on the automap (colour by count: <= 16, <= 32,
more).

### 6.2 The four systems (`F_F258`, every 8 ticks: `$3807C` & 7 = 0)

Levels `$1018C`-`$1018F` (1 to 208, 208 = full). Each is tied to a zone and a message base (table `$101B6`):

| Level | Zone | System | Messages (base, base+1, base+2 falling; +3, +4, +5 recovering) |
|---|---|---|---|
| `$1018C` | 26 ($1A) | generator / power | $08 OUTPUT IS FALLING, $09 UNDER STRESS, $0A FAILING; $0B-$0D |
| `$1018D` | 4 | air recycling | $0E-$10; $11-$13 |
| `$1018E` | 9 | gravity | $14-$16 (CLOSED DOWN. MOST DROIDS INOPERATIVE); $17-$19 |
| `$1018F` | 21 ($15) | droid factory | $30-$32; $33-$35 |

Rule, with c = the zone's count (2 per alien): c > 12 (7 or more aliens): level - 1 (not below 1);
c <= 8 (4 or fewer): level + 1 (not above 208); c = 9-12 (5 or 6): unchanged. So at worst a system goes from
full to failed in 207 x 8 = 1656 ticks. `F_F46C` gives the messages when the level is exactly 160 ($A0, not
when outside), 96 ($60) or 24 ($18), going down (base, +1, +2) or up (+3, +4, +5). The effects of low levels
(power for battlepods and the factory, droids failing without gravity, oxygen) are read elsewhere: e.g. air
`$1018D` = 1 (failed) starts a 2-minute suffocation clock for the officer inside (`F_F4DC`: message $2C, then
the officer dies, state $0E, message $2B), gravity `$1018E` <= 32 stops droids in some states (`F_8938`,
`$7CA0`), the generator < $80 shuts some doors (`$27F4`, `$2826`).

### 6.3 The self-destruct clock

`F_EF9E` (called from `$1B7A` once a frame, 50 Hz; not in game mode 6 or while `$1D70` is set): `$1019A` counts
frames 49..0 (so one step per 50 frames = 1 second); each second `$1019B` (seconds) -= 1, wrapping from -1 to
59 with `$1019C` (minutes) -= 1, and `$10198` -= 1, wrapping at -1 to 79 with `$10195` += 1 (a gauge drawn
by `F_F2B2`: one more of 44 bars every 80 seconds, `$775F4` -> `$71834`). `F_F3F2` shows message $3A
"<nn> MINUTES TO SELF DESTRUCT" whenever the minutes are a multiple of 10 at 0 seconds, and every minute below
10 (with an alarm `$92F` from 4 minutes). When the minutes go negative (60 minutes after detection),
`F_F2B2` sets the ending text list (`$2386A` = `$2387A`: "AUTO STERILISATION PROCEEDING", "BEACON 04532N
DESTRUCT ENABLED", "STERILIZATION COMPLETE") and jumps to the end sequence `$1765E`: game lost.

The clock is real time (frames), not logic ticks.

**Abort** (`F_D3B0` during a lull): when no spore is in flight, no alien entity 15-255 is alive and the three
plasmozomb entities are dead: `F_1F62C` promotes the current officer (rank `$1F72C`[officer] + 1, max 7,
message 0 "MESSAGE FROM SYSTEM COMMAND RECEIVED"), and if the self-destruct was running it is stopped and reset
to 60:00, message $1B "SELF DESTRUCT SEQUENCE ABORTED". It restarts at the next alien inside.

## 7. Dead officers: plasmozombs (jelly monsters)

- The officer dies (stat 0 underflow, or suffocation): script $18 (collapse, frames 8, 14-16) whose end event 8
  (`F_2FF6`) sets state $4F, command $90 (script $19: lying, frame 17, 8 steps, looping) and `$302C` = 16.
  Each loop's end event 9 (`F_2F22`) decrements `$302C`; meanwhile aliens in the room converge on the corpse
  (3.1). When it reaches 0 (about 16 x 8 = 128 ticks; it is set to 20 instead on the off-screen paths
  `L_86EE`/`F_89DA`), `F_2F36` makes the plasmozomb, unless one is already pending (`$5C9F8`) or entity
  11 + officer is in use: it takes a free alien record of 11-18 (or one holding a plain alien, id > 14, whose
  entity is freed), copies the dead officer's record into it, script table `$34DE`, frame table `$3187C`
  (frames 34-40 of the alien set), command $80, animation 8, +5 = 7, id = 11 + officer number (`$1F738`),
  state 4 (hunting); entity state $84. Its first script ($10 of `$34DE`: frames 34,34,34,35,35,35) is the corpse
  rising.
- Switching away from a dead officer (`F_1F3C8`) makes the plasmozomb at once (on screen through `F_2F36`,
  otherwise by copying entity 0 into entity 11 + officer with state 4). Off screen, `F_89F0` does the same.
- Plasmozombs hunt the officer (state 4, 3.3), walk with scripts $04-$07 (2 units a step, frames 36-38;
  event 12 each cycle: sound $2B and a screen shake `$4EDE` = 3), collide with characters and grab them (5.3).
  They count as aliens for the systems.
- They take no damage (class 10 damage 0) until there are no aliens and no spores in flight: then message $38
  "PLASMOZOMBS ARE VULNERABLE" and 32 per hit on stat 0 (from 255: 8 hits). A new wave makes them
  invulnerable again. A hit plays sound $15, sets +5 = 10 (stunned 10 ticks) and command $80.
- When stat 0 underflows (`L_183B2`): the plasmozomb's entity is freed and it **bursts into 8 aliens**: records
  11-18 are all overwritten with entities 16-23 (`$8F16`..., state $82), at its X/Y/Z and zone, script table
  `$355A`, frames `$317B0`, state 2, animation 4-7 (big form, k & 3 | 4), command $81 + (k & 3) (four
  directions, two each), frame field 19. 950 points. Sound 7.

## 8. Confirmed in the emulator, and what is still open

The emulator runs at roughly 0.1-0.2 s per PAL frame here, and the main loop does about 2.2 ticks per 10 frames
(about 11 ticks a second, a little under the brief's 14). Scripts: build/aliens-spawn.py,
build/aliens-wave.py, build/aliens-death.py, build/aliens-watch.py (a general logger), build/aliens-sheet.py
(frame sheet build/shots/aliens-frames.png with each index in binary above its cell).

- **Spore life cycle (build/aliens-spawn.py, from control.state).** Entity 15 was put in state 0 at landing
  point 24 of side 0 (1036, 352, 1020, E = $EC). It entered record 11; it fell 4 units a tick to Z 944 with
  script $10 (frames 0/1), while being drawn at X = Y = 4 (hidden); then state 1 and command 1 (frames 6-9). I cut
  +2 from 255 to 12, and it went down 1 every 2 ticks. At 0: command 4, frames 14-18, Z 944 -> 896 in steps of
  4, then state 2, animation 0, command $81. Next tick it was animation 4 (big form, frames 19-22, 2 units a
  step), because the officer was within 56. A wall turned it with +5 = 7-8. Screenshot
  build/shots/aliens-spawn-25.png: the green alien just landed beside the officer.
- **Spit damage (build/aliens-death.py).** An alien in state 2 put next to the officer turned to face him
  (animation 5) and gave command 5. One projectile hit, and `F_1826A` was called with d1 = 0: the officer's stats
  went from 14 C0 FF to 04 BC FB, -16, -4, -4 as the class-0 damage table says. The injected alien also started
  the self-destruct (the "60 MINUTES" message $3A fired at once). The run was stopped before the second hit, so
  the officer's death, the corpse timer and the rising plasmozomb are **not yet confirmed** in the emulator.
- **Wave start (build/aliens-wave.py).** With `$D71E` set to 2, the next tick gave message $20 (wave, side 0)
  and loaded lull 4096 and count 192. The first launch came about 30 ticks later: count 191, an in-flight entry
  `00 05 d7 05` (side 0, direction 5 = (0, +1), x $D7), with y going up 1 a tick. The run was stopped before any
  arrival: the 1-in-3 landing rule (`$D722` started at 4, so the 4th arrival lands first) is from the code only.
- **From the code only, not run:** the self-destruct expiring at 60 minutes and its abort, the system levels
  wearing down, the plasmozomb's vulnerability and its burst into 8 aliens, cleaner droids, off-screen
  attrition, and the outside hull spray.
