# Weapons, projectiles and officer health (Wreckers, Amiga 1991)

Work in progress; written as found. Addresses are in the running program (build/game.bin at $7DC).
One logic tick = one pass of the main loop at $896 (F_1D72 movement, then F_17D3E projectiles), about 14 a second.

## Identities: who is who

A character record (40 bytes from $25F30) has at +0 an identity number, not a sprite type. The identity indexes
several per-identity tables:

- id 0: the officer under control (the player record, always first).
- ids 1-10: droids (up to ten). Their droid class is `$101A4[id]` ($FF = no droid in that slot).
- ids 11-13: the jelly monsters ("plasmozombs") of commanders 0-2: id = 11 + commander (F_2F22). Class $0A.
- ids 14 and up: plasmodians. Population list `$8E16` (16 bytes per id: +0 id, +1 status, $FF = gone, +2 zone,
  +4 X, +6 Y, +8 Z) keeps every id while it is off screen; ids 15-255 are the aliens counted by the wave
  logic (F_D3B0 scans `$8F07` step 16, 241 entries).

Droid classes (`$101A4`), in the order of the droid descriptions in the program: 1 security droid with
grippers, 2 caustic-environment maintenance droid, 3 light combat (converted supervisor), 4 basic combat ("iron
foot soldier"), 5 class 5 heavy, 6 the "most efficient killing machine", 7 domestic cleaner (vacuum), 8 medic.
Class 0 is the officer. Classes 7 and 8 never fire (F_17B78 returns for class >= 7). At the start ids 1-3
hold droids of classes 1, 2, 3 (the manual: "three of which are initially occupied by a Fighter Class 1, 2
and 3 droid"); `$101A4` = 00 01 02 03 FF.. FF 0A 0A 0A for ids 0-13.

The commanders (index `$1F738`, order of the names at `$2B0AF` and of the biographies): 0 Tweddell, 1
Hambleton, 2 Knight. `$1F726`: one word per commander, nonzero while alive (all three zero = game over,
`L_23A34`). `$1F730`: the commanders' order (00 01 02).

## The officer's numbers

Per identity, 8 bytes at `$1011C + id * 8`:

| Offset | Meaning |
|---|---|
| +0 | health (0-255). Exhausted = death. |
| +1 | stamina ("motive power" for droids). Exhausted = shut down: stands still, no control. |
| +2 | morale. Exhausted = retreating: no control (droids run to a zone). |
| +3 | last cause / status: 2 = was shot by the officer (droid turns to face him), set to 1 or 5 by the info panel, 4 when a droid is commissioned, 6 after healing. |
| +4..+7 | unused here. |

The officer under control is always identity 0, so his numbers are `$1011C-$1011E`. On selecting a commander
(F_1EE46) his saved 4 bytes are copied in from `$1F73A + 4 * commander`, and saved back on leaving
(`$1F33C`). Starting values (a pristine copy at `$1F758`):

| Commander | Health | Stamina | Morale | Damage taken per hit (H, S, M) | Fire cooldown (ticks) |
|---|---|---|---|---|---|
| 0 Tweddell | 255 | 192 | 255 | 16, 4, 4 | 4 |
| 1 Hambleton | 192 | 255 | 192 | 10, 2, 3 | 3 |
| 2 Knight | 255 | 224 | 192 | 12, 2, 4 | 5 |

The last two columns are the 4 bytes at `$1F764 + 4 * commander`, copied on selection into damage row 0
(`$18F6A`, the officer's) and the fire cooldown (`$19C16`). (control.state has commander 0, and the status line in
build/shots/weapons-shot-10-200-200-40.png reads "OFFICER TWEDDELL", so index 0 is Tweddell.)

### Damage rule (F_1826A)

`F_1826A(a1 = victim record, d1 = victim id, d5 = cause)`: the victim's class `c = $101A4[id]` picks a 4-byte
damage row at `$18F6A + 4c`: (dH, dS, dM, 0). If d5 != 0 it is stored at +3. Then, in order, stopping at the
first that goes below zero:

1. health -= dH; if it would go below 0: health = 0, **death** (below);
2. else stamina -= dS; if below 0: stamina = 0, **shut down**: state ($+1) = 3, command +7 = $80 (stop),
   message $1D "DROID , HAS SHUT DOWN ALL SYSTEMS" (only if not already state 3);
3. else morale -= dM; if below 0: morale = 0, **retreat**: state 2, +3 = $FF, +2 = 8 (or $19 if the victim's
   zone >= $11; the zone to run to), +8 &= 3 (+9 cleared), message $1E "DROID , IS RETREATING" (unless state
   is already 2 or 8).

So every hit costs health AND stamina AND morale (unsigned bytes, borrow = exhausted), and once one is
exhausted the later ones are not reduced by that hit.

Damage rows (`$18F6A`, by class; H, S, M):

| Class | Who | H | S | M |
|---|---|---|---|---|
| 0 | officer (replaced by the commander's row) | 16 | 4 | 4 |
| 1 | droid class 1 | 12 | 4 | 0 |
| 2 | droid class 2 | 9 | 12 | 8 |
| 3 | droid class 3 | 12 | 2 | 16 |
| 4 | droid class 4 | 8 | 16 | 0 |
| 5 | droid class 5 | 4 | 8 | 12 |
| 6 | droid class 6 | 3 | 3 | 2 |
| 7 | cleaner | 12 | 4 | 16 |
| 8 | medic | 12 | 4 | 4 |
| 9 | - | 0 | 0 | 0 |
| 10 | jelly monster | 0 normally; H = 32 while "vulnerable" | 0 | 0 |

Jelly monsters are invulnerable (row 10 is zero) until every plasmodian is gone while a jelly remains: then
F_D3B0 sets `$18F92` (row 10's health damage) to 32 and says message $38 "PLASMOZOMBS ARE VULNERABLE"; a new
wave (L_D482) clears it again. Their health starts at 255, so 8 hits kill one.

### Death

- Officer (id 0, `L_18308`), unless his state is already 5: +8 animation = 8, command +7 = $8F, state +1 =
  $4E, +5 = 0, commander alive flag `$1F726[commander]` = 0, message $2B "<name> IS DEAD. REPEAT. <name> IS
  DEAD". Animation 8, command 15 runs script $18 (frames 8, 14, 14, 15, 15, 16, 16; 7 ticks), whose end event 8
  (F_2FF6) plays sound $80, sets state $4F, command $90, `$302C` = 16. State $0F's handler (F_7AA6) starts
  the death music (tune 2 through `$4C12A`). Command 16 in animation 8 is script $19 (frame 17 held 8 ticks),
  end event 9 (F_2F22): counts `$302C` down once per script end, i.e. about 16 x 8 = 128 ticks lying dead, then
  turns the body into the jelly monster: a free record among 11-18 (or one holding an alien, which is put back
  in the population list) gets a copy of the officer record with id 11 + commander, state 4, script table
  `$34DE`, frame table `$3187C`, animation 8, command $80, +5 = 7; `$8EC6 + 16 * commander` status = $84;
  `$5C9F8` set. The game then needs another commander (cryo chamber, F_1F3C8/F_1EE46; not followed here).
  While he collapses (state $4E) shots still hit him (F_1809C skips only $4F): his health is 0, so F_1826A's
  first subtraction underflows again and L_18308 runs again, restarting the collapse (command $8F; message
  $2B is not repeated, F_1E2F6 drops a message equal to the last). Confirmed (build/mc/station-s32.json, game
  ticks 1411 and 1416): two spits burst on him 2 short of his middle, and his command goes back to $8F.
- The fallen officer also closes a full screen (F_B5EE, the end of each tick): in modes 0-5 and 7 (not 6), an
  officer record state, or entity 0's, & $1F of $0E or $0F calls F_backToPlay ($B9AC, mode $FF), so the next
  tick's F_74EE brings characters on screen again (station-s32: killed at a data terminal at game tick 1408,
  three aliens taken into records at 1409).
- Droid (ids 1-10), unless state 4: animation 8, command $80, state 4 (destroyed), sound $83 (ch 3), message
  $1C "DROID , HAS BEEN DESTROYED".
- Jelly (ids 11-13, `L_183B2`): sound 7, its population entry gone, 8 plasmodians are released at its
  position into records 11-18 (ids from the list at `$8F16`, state 2, frame table `$317B0`, script table
  `$355A`, animation 4 + (n & 3), command $81 + (n & 3), frame 19), and 950 points (BCD, F_D6D0).
- Plasmodians (ids >= 14) have no numbers: one shot kills (below).

### Recovery

Nothing found restores the officer. Droids are refilled by the recharge unit (state $0C, F_7B1C: +2 to all
three per tick until all are 255, then state 1) and by the medic droid (class 8, F_8490 finds a droid in its
zone with a value below 128; F_89A0 adds 8 to each value <= 192 per call until all are above 192). In the
emulator an officer in state 2 or 3 stayed frozen, ignoring the joystick, for 30+ ticks.
Input reaches the officer only in states 0 and 1 (F_0C94: `cmpi.b #2, $25F31; bge`), and his AI handlers
run only from state 3 (F_77C0), where state 3's handler (F_7F26) just keeps commanding "stop".

### The HUD

- **Lifeforce indicator** (manual: "clicking on the lifeforce indicator brings up the Game Control Menu"): a
  heartbeat trace in the small screen at the right of the panel (about x 269, y 158). F_F8CC (each tick, from
  F_EF48): level = 0 if health is 0, else health / 32 + 1 (1-8). When the level changes, F_F930 rebuilds the
  trace point list at `$FA2E` (count `$FA2C`): a flat run, a rise of `level` pixels, a fall of 2 x level, a
  rise of `level`, a flat run, so the spike height is the health level and a dead officer shows a flat line;
  it also redraws the 32 x 19 block at (0, 150) from `$11C34` on the next 3 ticks. F_F80C (from $1B60) draws
  16 points of the trace each time, scrolling through the list (start `$FA2A`), so it animates like an ECG.
- **Bars**: the information panel (F_FF8A, for the identity `$B5EB`; F_FFCC on the commander screen) draws
  three bars, HEALTH, STAMINA, MORALE (labels at `$27E33`), at screen offsets $4138, $4778, $4DB8 (lines 104,
  114, 124 at x 176): length = value / 2 pixels, approached from the drawn length in steps of 4 (difference
  > 8), 2, or 1 per update (F_FFF8 / F_10000).
- Score: BCD at `$10281-$10283`, added by F_D6D0 (d7 = BCD word) only while a commander lives: 25 per
  plasmodian shot, 950 per jelly monster.

## Firing (F_17B78)

The fire button is not a movement command: the joystick alone picks the command (F_0C94/F_0CC8, values 0-4),
and the gun is fired from movement-script events whenever the button is down. There is no firing pose, no
ammunition and no energy cost: the officer walks or stands with his normal frames while shots come out.

- Input: `F_12A0` (F_readInput) puts the joystick fire button in `$1697` (nonzero = held).
- Where it is called: F_17B78 is event 1 of the script-end table `$2EB4`, so it runs at the end of every
  script whose header byte 3 has high nibble 1. For the officer (id 0) a script with event nibble 7 also calls
  it after every successful step (`$1E6E`: `cmp #$70; tst.b 0(a0); jsr $17B78`), and event 7 at the end
  (F_30E4) calls it again. The officer's scripts (table `$3476`): the four standing scripts (0-3, 8-B: one
  step, frames 9, 137, 8, 136 by facing) have event $10, so standing he tries to fire every tick; the four
  walking scripts (4-7: 8 steps of 4 units, frames 4-7 / 132-135 / 0-3 / 128-131) have events $71-$74, so
  walking he tries after every step taken (a blocked step does not try). In effect the officer tries to fire
  once per tick whatever he does.
- Conditions for the officer: identity 0; state (+1 & $7F) <= 1; game mode `$B5E8` negative (the play view);
  `$1697` nonzero. For droids and aliens (identity != 0) there is no button test: their own scripts decide (event
  1 at the end of the "shoot" scripts, see below).
- Rate: a cooldown byte per shooter in `$18F4A` (27 bytes): index = identity for ids 0-10, (id & 15) + 11 for
  ids above 10. A shot needs the byte to be 0. Every tick F_17D3E decrements all 27 bytes that are not 0 (after
  F_1D72 has run). On firing the byte is set to: officer `$19C16` (the commander's cooldown, 4/3/5); droid
  classes 1-3: 5; droid classes 4-6: 3; aliens and jellies: 5; plus 8 if the shooter's state & $1F is $11. With
  the decrement in the same tick, the officer fires every `$19C16` ticks while the button is held: Tweddell
  every 4 ticks (confirmed: shots at ticks 1, 5, 9, 13 ... with the button held from tick 0), Hambleton 3,
  Knight 5. Releasing the button does not reset the cooldown.
- A shot also needs a free entry in the projectile list (first with byte 0 bit 7 set); if all 32 are in use
  nothing happens and the cooldown is not set.
- Shot class (selects speed, lifetime, sprite and what it can hit): class 0 for the officer, 1 for droid
  classes 1-3, 2 for droid classes 4-6, 3 for aliens and jellies (any identity above 10).
- Sound on firing (F_1C68, d0 = sound, d1 = channel): officer $11, class 1 $12, class 2 $14, class 3 $18. For
  the officer the channel is 1 when facing 0 or 3, else 0 (left or right speaker by facing).
- Placing the shot: entry `$18E5A + 32 * class + 8 * facing` (facing = +8 & 3) gives dX, dY, dZ (words added to
  the shooter's X, Y, Z) and the initial bytes 0 and 1. Zone = shooter's zone. Then F_17F3C tests the start
  position against walls (a shot born inside a wall bursts at once), and its screen position is projected.

| Class | Facing 0 (+X) | Facing 1 (+Y) | Facing 2 (-X) | Facing 3 (-Y) | Byte 0 | Byte 1 (life) |
|---|---|---|---|---|---|---|
| 0 officer | (5, 0, 6) | (0, 13, -2) | (-14, 0, 9) | (0, -6, 0) | facing | 16 |
| 1 droid 1-3 | (6, 0, 8) | (0, 14, 1) | (-12, 0, 8) | (0, -6, 0) | 8 + facing | 16 |
| 2 droid 4-6 | (6, 0, 8) | (0, 14, 3) | (-13, 0, 6) | (0, -5, -2) | 16 + facing | 16 |
| 3 alien | (4, 0, 6) | (0, 8, 5) | (-8, 0, 7) | (0, -5, 6) | 24 + facing | 24 |

(The offsets put the muzzle where the gun is drawn in each facing; they are not symmetric.)

Droids and aliens: in their script tables the "shoot" scripts are those reached by commands 5-8 in
animations 0-3 (table `$333E`: commands 5, 6, 7, 8 in animation 0 pick scripts 8, 0C, 1, 1 ...); e.g. the
alien's scripts 8-B (table `$355A`) are 5 steps ending in event 1 (fire) and go on to animation 4-7; the droid
scripts C-F (table `$33CE`) are one step with event 1. For the officer, command 5 in animations 0-3 picks
scripts 8-B, the same standing scripts as command 0.

## Projectiles: the list at $19C20

32 entries of 14 bytes; byte 0 = $FF when free (initially every entry; any negative byte 0 counts as free).

| Offset | Size | Meaning |
|---|---|---|
| +0 | byte | flags: bits 0-1 direction (0 +X, 1 +Y, 2 -X, 3 -Y); bit 2 bursting (impact animation); bits 3-4 class (0-3); bit 6 set = do not draw this tick (set by the draw pass once drawn, and while the shot is in a zone above $26; cleared by the update); bit 7 free. |
| +1 | byte | life: ticks left. While bursting: the burst frame counter. |
| +2, +4, +6 | word | X, Y, Z (world units). |
| +8, +A | word | screen x = 2(Y - X + $400), screen y = $C00 - X - Y - Z (as F_2440). |
| +C | word | zone (as character +$24); -1 = none. |

### Update (F_17D3E, once per tick, after the characters move)

For each entry with byte 0 >= 0:

1. If zone > $26: clear bit 6 and skip (it neither ages nor moves).
2. life -= 1; if it reaches 0 the entry is freed ($FF). (A shot that flies its full life simply vanishes.)
3. If bursting (bit 2): clear bit 6, nothing else.
4. Velocity from direction: classes 0-2 use `$18E32`: (+8, 0), (0, +8), (-8, 0), (0, -8) per tick; class 3 uses
   `$18E46`: 5 units per tick, and does not move on its first update (life 24 -> 23 matches the "hold" value
   23 and picks the zero entry 4). The "hold" value for classes 0-2 is 18, which their life of 16 never
   reaches, so they move on their first update, in the tick they are fired.
5. Candidate position = position + velocity (Z unchanged), into `$17B72/$17B74/$17B76`. F_17E5A finds its zone
   (deck list `$2D60` if Z >= $360, else `$2E0A`; 17 rectangles each; strictly inside: x0 < X <= x1, y0 < Y <= y1)
   and updates +C.
6. Characters (F_1809C), then walls (F_17F3C); if neither is hit, the move is committed. (The commit also
   requires the word at `($DC96)+2` to be $07A3, which F_2554A writes at start-up: a copy-protection check.
   If it failed, shots would never move. A remake ignores it.)
7. Screen position re-projected; bit 6 cleared.

Range: classes 0-2 move on 15 ticks x 8 = 120 units beyond the muzzle; class 3 moves on 22 ticks x 5 = 110
units. Confirmed: an officer shot facing +X started at X+5, was at X+13 at the end of the tick it was fired,
X+21 the next, and burst on a wall at X 1048.

### Hitting characters (F_1809C)

Tests character records 0 to `$19C1A` (18, i.e. all 19 records, for classes 0-2; 10, i.e. the officer and
records 1-10, for class 3, so alien shots never hit aliens). A record is skipped if its byte +1 has bit 7 set
(free or being moved), or its state byte is $4F (dead officer) or 5. Hit when |X - cx| <= 4, |Y - cy| <= 4
and |Z - cz| < the record's sprite height (+$23, 34 for the officer). Only the first hit record counts. Shots
can hit their own side: the officer's shots hit droids.

On a hit (d5 = 1 returned):

- Victim identity > 13 (a plasmodian): killed outright. Population entry `$8E16 + 16 id` status = $FF, record
  +1 = $FF (removed), sound 5, 25 points (F_D6D0, d7 = $25).
- Victim identity <= 13: F_181FA:
  - ids 11-13 (jelly): sprite frame (+$20) = 6, +5 = 10 (a 10-tick pause of its AI), command $80 (stop),
    sound $15; then damage (F_1826A, d5 = 0).
  - ids 0-10 hit by a class 1-3 shot (droid or alien fire): damage (F_1826A, d5 = 0).
  - ids 0-10 hit by the officer's shot (class 0): if the victim's animation < 4, it is turned to face the
    shooter (command = ((dir ^ 2) + 1) | $80 unless it already faces that way), +5 = 15; then damage with d5 =
    2 (recorded as "shot by the officer": "WHY ARE YOU SHOOTING ME CAPTAIN?").
  Then a sound: $19 (channel 1) if the victim is the officer, else $13 for an alien's shot, else $2E.
- The shot then bursts at the victim: X, Y = victim's X, Y moved 2 units back toward where the shot came from
  (direction 0: X - 2; 1: Y - 2; 2: X + 2; 3: Y + 2), Z unchanged; byte 0 = (byte 0 & $F8) | 4 (bursting,
  class kept, direction cleared), life = 4.

Confirmed: an alien (class 3) shot written into entry 0 at X - 12 of the officer (Tweddell, 200/200/200)
held still a tick, moved 5, and hit on the next tick: numbers 184/196/196 (16, 4, 4 off), sound $19, the shot
bursting at X - 2.

### Hitting walls (F_17F3C)

The shot is a short segment across its line of travel: moving along X (direction 0 or 2): X from X - 6 to
X + 4 at Y; moving along Y: X at Y from Y - 6 to Y + 6. It is tested against the collision rectangles of its
zone (`$44EA` list, as for characters: x0, x1, y0, y1, type) with overlap when hi > x0 and lo <= x1 (same for
Y). Only rectangle types that stop shots count (`$17FBA`, one byte per type): 0 (walls, railings), 2, 12
(conditional doors), 13-16 (lifts), 17-18 (consoles), 19. Passages (1, 3-11) and types 20-31 let shots through.
No zone (-1) = no wall test.

On a wall: byte 0 = (byte 0 & $F8) | 4, life = 4, and the shot is put on the wall face, raised to the impact:

| Direction | X | Y | Z |
|---|---|---|---|
| 0 (+X) | rect x0 | - | + 8 |
| 1 (+Y) | X - 1 | rect y0 + 1 | + 12 |
| 2 (-X) | rect x1 - 3 | Y + 3 | + 4 |
| 3 (-Y) | - | rect y1 | + 12 |

Sound $2E (channel 0 for directions 1 and 2, 1 for 0 and 3) unless class 3; zone re-found. Confirmed in the
emulator: facing +X, the shot burst at X 1048, Z 896 + 6 + 8 = 910; facing +Y against the wall at Y 356, it was
born in the wall and burst at once at (X - 1, 357, 906).

### Drawing

Shots join the depth sort (F_A6D6) by X + Y with the characters, except entries with bit 6 or 7 set. F_17EB4
draws one through a scratch character record at `$26228` with frame table `$19DE0` (not `$B498`, which is
the shadow drawn under state-8 characters):

- flying: frame = 4 * class + direction: 0-3 the officer's shot, 4-7 and 8-11 the droids', 12-15 the green
  alien spit (all in `$19DE0`, see build/data/sprites/t19de0.png);
- bursting: frame = life + 15 (+ 4 for class 3): orange bursts 16-19, green splats 20-23. A burst made during
  the update (life 4, drawn the same tick) shows frames 19, 18, 17, 16, one per tick, then the entry is freed;
  a shot that bursts on being fired (life 4 then decremented in the same tick) shows 18, 17, 16.

## Aliens hurting the officer and droids

Plasmodians (identities 15 and up) hurt only by spit (class 3 shots, above, fired by their scripts 8-B of
table `$355A`, 5 steps ending in event 1). The jelly monsters (11-13, and identity 14, not identified) hurt by
touch: F_2B2A, the character-blocking test, skips movers with identity > 14 entirely, so ordinary plasmodians
pass through characters; for movers 11-14 it tests records 0-10:

- A moving jelly (identity 11-14) that runs into a droid (identity 1-10) whose animation is not 8:
  the droid gets +5 = 7, command $80 and damage (F_1826A, d5 = 0); the attacker moves onto the droid's
  position (X - 2), +5 = 7, command $85 (unless already 5), and the move is blocked (d5 = -1). The attacker's
  +3 = the victim's identity.
- One that runs into the officer (identity 0) in the same zone, when he is not in state $F, 7 or $D and flags
  `$26B3`, `$5CA02`, `$1D6A` are clear: sound $80 (channel 3), +5 = 7, command $85. The damage then comes from
  its script's end event 10 (F_302E, table `$2EB4`; the jelly's scripts 8-B, table `$34DE`, two steps
ending in event 10, are its attack, reached by command 5): if the attacker's target (+3) is the officer, he is alive and
  in control, `$302C` is 0, his zone <= $21 and his state is not $F/7/$D: his record +1 bit 6 is set, if his
  state <= $4D he is spun a quarter turn (+8 = (+8 + 1) & 3, command $80), the attacker moves onto him (X - 2),
  and he takes one hit (F_1826A, d5 = 0: the commander's row, e.g. Tweddell 16/4/4).

## Outside (spacesuit), for whoever takes that topic

With `$5C9F6` set (outside), F_17D3E also runs F_1846E: projectile entry 0 is re-placed every tick at the
officer as the spray nozzle (8 directions, `$5CA04`, offsets `$18EDA`), and the plasmicide spray is a separate
particle system: 64 particles of 20 bytes at `$18F96` (F_186E0), spawned while the button is held
(`$19C1C`, set at $2110 from `$1697`) as long as the tank `$10192` lasts (decremented every 4th frame while
firing; message $28 "NOTE SURFACTANT SUPPLIES ARE LIMITED"); F_18868 catches aliens in state 1 inside the
spray's rectangle (`$186D8`) and sets them to state 5 (sound 6). 16 more particles of 20 bytes at `$19996`
(F_18562). Not followed further here.

## How this was confirmed

Scripts in build/weapons/ (local): fire1.py and fire2.py resume build/states/control.state with the button
held and log, per logic tick (trap on F_1D72), the officer record, cooldown `$18F4A[0]` and the projectile
list; hit.py writes an alien (class 3) shot into entry 0 next to the officer, with chosen health, stamina and
morale, and traps F_1826A, the three exhaustion branches, messages (F_1E2F6) and sounds (F_1C68).

- Fire held, standing: shots at ticks 1, 5, 9, ... (Tweddell, cooldown 4).
- Facing +Y at the wall: shot born in the wall, bursting at once (life 3, 2, 1 shown).
- Facing +X: shot at X+13 after its first tick, +8 a tick, burst on the railing at X 1048, Z 910.
- Alien shot: held a tick, 5 a tick, hit the officer: 200/200/200 -> 184/196/196, sound $19.
- Stamina 2: -> 0, state 3, message $1D, officer frozen (joystick up ignored for 30+ ticks).
- Morale 2: -> 0, state 2, +2 = 8, +3 = $FF, message $1E, frozen likewise.
- Health 10: -> 0, state $4E, frames 14, 15, 16 then 17 (state $4F, command $10), message $2B, music change;
  screenshots build/shots/weapons-shot-10-200-200-*.png show the body and "OFFICER TWEDDELL ..." scrolling.
- Sprite sheet build/data/sprites/t19de0.png: 16 shot frames (4 classes x 4 directions), 4 orange bursts,
  4 green splats.
