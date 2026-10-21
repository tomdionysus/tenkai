# The outside (spacesuit EVA)

Topic notes for the remake. Addresses are in the main program (build/game.bin at $7DC). Ticks are logic ticks:
one pass of the main loop ($0896), which increments the word `$3807C` once and calls F_1D72 once. So every
"every N frames" in other notes that tests `$3807C` (breathing, the suit drains) is really every N ticks.

Builds on lifts.md section 2 (the hatch, F_283C, F_31D8, F_3134, F_318E), aliens.md (hull aliens, falling
spores), weapons.md (the spray particles), sound.md, officers.md, ui.md (status LEDs).

Original symbols that apply (assembler's table at $37EEC, in tools/names.txt): `spacein` $1D68 (drifting out),
`spaceout` $1D69 (lowering back in), `lock_fla` $1D6A (door sequence: no input), `pobstat` $10190 (the suit
values), `shstflag` $F494 (LED cache), `sppix` $18F96 (spray pixels), `thrpix` $19996 (thrust pixels),
`spbulfla` $19C1C (spray firing), `thrflag` $19C1D (thrusting), `draw_thr` F_188C6, `draw_spb` F_18906,
`star_ini` F_5FC0, `arrdat` $AE6E (the return arrow positions), `ascreen`/`bscreen` $4ED8/$4EDA (scroll x/y),
`atarg` $4EDC (scroll x target), `shakeit` $4EDE. (`suit_mod` $24B08 and `spacewai` $24B0C are stale: those
addresses are now disk loader code.)

## 1. Drawing

**Same map, same renderer.** There is no separate exterior picture. Outside, F_4EE0 calls F_4F2A (camera) and
then the ordinary tile renderer F_506E over the interior map `$4808A` with the interior tiles `$3808A`. The map
is only ever unpacked from `$5E81C` (F_2503C) or replaced by the automap plan (F_25094); nothing loads on going
out. The station is drawn as it is inside (the cut-away rooms and corridors); the map's tile 0 (black, 12,076 of
the 16,384 cells) is space. Characters inside the rooms are still streamed and drawn by view position, so what
is in the rooms near the camera is visible from outside.

**Starfield** (F_5FFA, called at the end of every F_506E, inside and outside): 128 stars at `$5CA08` (x, y
words) made once at start-up by F_5FC0: x = random & $3FF + 64 (64-1087), y = random & $1FF + 32 (32-543),
random = F_D704. Parallax 1/4: a star is at view (x - scroll_x / 4, y - scroll_y / 4), shown when 0 <= vx <
256 and 0 <= vy < 127, at back-buffer pixel (vx + 32, vy + 7), drawn only where the pixel is colour 0 (behind
everything). Colour: odd star index 14 (planes 1-3), even 2 (plane 1). Since the scroll covers 0-3840 by
0-1920, the star layer moves 0-960 by 0-480.

**Camera outside** (F_4F2A; inside it is F_4FF8, locked to the officer):
- y: scroll y = officer screen y - 96 (+ the shake `$4EDE`), clamped 0..1920 ($780); not updated while the
  officer is dead (state $F).
- x: target = (screen x - 120) & ~7 (>= 0). Only when |scroll x - target| >= 88 does `$4EDC` (atarg) take the
  new target. Then scroll x moves towards `$4EDC` by 8 a tick, 16 when the gap is more than 16 forward or more
  than 8 back (and `$B5ED` clear). Clamped 0..3840. So horizontally the camera has an 88 pixel dead zone and
  then slides; vertically it follows exactly. F_31D8 sets `$4EDC` = `$4ED8` on the way out, so the view does
  not jump. Measured: target 1408 against scroll 1496, then 1480, 1464, ... 16 a tick.

**The officer's suit frames**: the officer's own frame table `$34770` (record +$1C, 6-byte entries; sheet
build/data/sprites/officer.png). Outside F_1FA8 sets record +$20 directly every tick (no movement script runs
for record 0): frame = `$23F6`[facing], facing 0-7 = `$5CA04`:

| Facing | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|---|
| Screen direction | up | up-right | right | down-right | down | down-left | left | up-left |
| Frame (+$80 = mirrored) | $12 | $93 | $94 | $16 | $15 | $96 | $14 | $13 |

Frames $12-$16 are the suit, 32 wide. Bobbing (F_22E6, every tick unless thrusting or drifting out): a 16-step
counter `$231E` (& 15) picks a height from `$2320` (34 34 34 33 33 32 31 31 30 30 30 31 31 32 33 33) and writes
it into the height byte of frame entries $12-$16 (`$347DD` + 6n). A sprite is drawn from (screen y - height),
so the figure moves down and up by up to 4 pixels over 16 ticks, a float. Dying frames: $13, $18/$19
(struggling), $1A, $1B (see 3).

**Occluders outside**: zones 39 and 40 have their own lists (pointers `$13B3A` + 4z): $157EC (3) and $1581E
(5), one per airlock: a 64 by 64 map rectangle on the hatch, thresholds = the hatch's X and Y, shape 44-46. So
the hatch rim hides the officer when he is beyond it (as when he is lowered into it). Records (x0, x1, y0, y1,
tx, ty, 255, shape):

    zone 39: (1600,1664,288,352, 1026,800, 45) (3904,3968,640,704, 274,1200, 44) (3328,3392,960,1024, 258,896, 46)
    zone 40: (320,384,1280,1344, 1296,432, 44) (832,896,960,1024, 1330,720, 44) (1632,1696,1168,1232, 1026,816, 44)
             (3328,3392,1184,1248, 592,1232, 44) (3904,3968,1536,1600, 274,1144, 44)

**The return arrow** (F_AE0A, from F_A4E2 before the depth-sorted sprites, every frame while outside and not
drifting out): a 16 by 12 sprite from the frame table `$B3CC` (2 frames, `$B3D8`, `$B438`), frame = bit 3 of
the tick counter (blinks, 8 ticks each), at the map position `$AE6E` (arrdat) [stop - 4] for the airlock left by
(`$1B27D`), drawn through the scratch record `$26228` (no occluders; sprites are drawn over it). Positions
(x, y): stop 4 (1632, 288), 5 (3928, 636), 6 (3352, 956), 7 (344, 1272), 8 (864, 956), 9 (1664, 1164), 10
(3360, 1180), 11 (3936, 1532). It is the blue blinking diamond in build/shots/outside-spray-14.png.

**Depth**: the officer is in the usual depth sort (F_A6D6, by X + Y). The spray and the jet are pixels, not
sprites (section 4). Screenshots: build/shots/outside-exit-45.png (just out, above the Atmo. Control roof),
outside-exit-end.png and outside-fly-*.png (space, stars, the arrow), outside-spray-14.png (spraying down onto
the roof), outside-air-110.png (dead).

## 2. Movement

### Going out (lifts.md section 2, measured)

Pushing into the hatch (type 19) opens it (9 ticks), the next push takes him in (command $81: walks +Y 4 a tick
for 4 steps), the hatch closes (9 ticks), then `$5C9FA` counts 16 down (one per script end, sound $2F each) and
at 0 F_31D8 puts him outside: state 0, command $80, zone $27 (39) if Z > 512 else $28 (40), frame $93, `$1D68`
set, `$5C9F6` set, velocity cleared, suit values $D2 (210). Measured from Atmo. Control (stop 4): push at tick 1,
in at 12, outside at 40, at (1028, 814, 896).

**Drifting out** (F_0CD8 with `$1D68`, in the input pass before movement): each tick Z + 2, Y + 1, facing 1
(frame $93), record +1 bit 6 (no collisions), command 0 (no control), until Z & 127 = 56. From either deck
that is 28 ticks, ending at Z 952 (upper) or 56 (lower), Y + 28. Measured: (1028, 814, 896) to (1028, 842,
952) in 28 ticks, screen y - 3 a tick. Then `$1D68` clears and the joystick works.

### Height

Z stays at deck + 56 all the time outside (952 in zone 39, 56 in zone 40): there is no up and down. The hull
aliens sit at 944 / 48 (aliens.md: E*4), so the officer floats 8 units above them, and the spray lands at Z - 8,
on them.

### The jetpack (F_1FA8, `seqproc` for the officer while `$5C9F6` is set; F_1D72 then runs records 1-18 as usual)

Input: F_0CD8 copies the raw joystick `$169A` into record +7 (bit 0 up, 1 down, 2 left, 3 right). Outside the
controls are **screen-relative**, unlike inside. F_2234: index = `$2224`[+7 & 15] (0 none, 1 up, 2 down, 3
left, 4 up-left, 5 down-left, 6 right, 7 up-right, 8 down-right), stored back in +7; `$19C1D` (thrflag) = index
nonzero, and then sound $20 on channel 1 every tick.

Velocity `$5C9FC` (vx), `$5C9FE` (vy), world units a tick. On even ticks only (bit 0 of `$3807D` clear) each
component moves 1 towards the target `$23D2`[index]:

| Index | Joystick | Target (vx, vy) | Screen pixels a tick at full speed |
|---|---|---|---|
| 0 | none | (0, 0) | stop |
| 1 | up | (8, 8) | 16 up |
| 2 | down | (-8, -8) | 16 down |
| 3 | left | (4, -4) | 16 left |
| 4 | up-left | (8, 0) | 16 left, 8 up |
| 5 | down-left | (0, -8) | 16 left, 8 down |
| 6 | right | (-4, 4) | 16 right |
| 7 | up-right | (0, 8) | 16 right, 8 up |
| 8 | down-right | (-8, 0) | 16 right, 8 down |

So the acceleration is 1 unit a tick per 2 ticks per axis, top speed 8 (16 ticks from rest; 8 ticks to 4 on the
left/right axis), and letting go brakes the same way (target 0): no free coasting, no separate friction; from
full speed he stops in 16 ticks. Measured exactly so (up: v 1,1,2,2,...,8 from tick 3 to 17; released: 8 to 0
in 16 ticks; left: (4,-4) in 8 ticks; up-right from (4,-4): each axis steps on its own, (3,-3) ... (0,0),
(0,1), (0,2)).

Facing (F_22BA): when the index is nonzero, the target facing is `$22B0`[index] (up 0, up-right 1, right 2,
down-right 3, down 4, down-left 5, left 6, up-left 7) and `$5CA04` = `$2330`[facing * 8 + target]: one step
of 45 degrees a tick the short way round (from 0 to 4, via 1). Measured: up then left turned 0, 7, 6 on
consecutive ticks. Without input, facing stays.

Then each tick (L_2138): X += vx, Y += vy (the previous X/Y also into `$5C9EE`), project (F_2440), and clamp
the screen position to x 0..4064 ($FE0), y 24..2044 ($7FC); if clamped, X and Y are recomputed from the
clamped screen point at the same Z (F_2468). The velocity is not cleared by the edge (he sits pressed against
it). Measured: at the top edge screen y stayed 24 with v (8, 8).

**Collisions**: F_24F4 is run on the new position for the zone's rectangles, but its result is ignored. Zones
39 and 40 contain only the re-entry rectangles (below), no walls: nothing outside blocks him, he passes over the
station anywhere, and characters do not block him (F_2B2A is not called). The only bounds are the map edges.

**Zones 39 / 40**: not in the zone lists `$2D60`/`$2E0A` (zones 0-33); set directly. After the move (not while
drifting out): threshold = 912 ($390) if screen x <= 2048 else 1168 ($490); screen y < threshold means zone 39
(upper): when switching to 39, Z += 896, X -= 448, Y -= 448; to 40 the reverse. The screen position does not
change (896 - 448 - 448 = 0), so the picture is continuous and only the deck-relative coordinates change.
Measured: (718, 494, 952) zone 39 at screen y 908 became (1164, 940, 56) zone 40 at screen y 912.
Zones 34-38 are the lift car zones (lifts.md), each with a single dummy rectangle (0..1, 0..1, type 0).

The rectangle lists (10 bytes: X1, X2, Y1, Y2, type; inside when X1 < X <= X2 and Y1 < Y <= Y2):

| Type | Zone | X | Y | Airlock stop | Hatch room |
|---|---|---|---|---|---|
| 20 | 39 ($4E0A) | 1020..1036 | 808..820 | 4 | ATMO. CONTROL (upper) |
| 21 | 39 | 268..284 | 1208..1220 | 5 | BULB ROOM 1 (upper) |
| 22 | 39 | 252..268 | 904..916 | 6 | RECHARGE UNIT (upper) |
| 23 | 40 ($4E2A) | 1292..1308 | 447..452 | 7 | BULB ROOM 2 (lower) |
| 24 | 40 | 1324..1340 | 735..744 | 8 | STORES ROOM 19 (lower) |
| 25 | 40 | 1020..1036 | 831..840 | 9 | DROID FACTORY (lower) |
| 26 | 40 | 588..604 | 1247..1256 | 10 | STORES ROOM 28 (lower) |
| 27 | 40 | 268..284 | 1215..1224 | 11 | BULB ROOM 3 (lower) |

### Coming back in (F_26B6..F_26EE, F_0CD8 with `$1D69`, F_3134, F_318E; measured at stop 4)

A move into rectangle 20 + n is accepted only if `$1D68` is clear and `$1B27D` = stop 4 + n (the airlock he
left by; the others do nothing, and since the result is ignored they never block). Then: sound $0D (channel 1),
`$1D69` set, command 0, velocity cleared, bit 6, X = ((X1 + X2) / 2) & ~3, Y = Y2 + 8. Lowering (F_0CD8): each
tick Z - 4, Y - 1, facing 5 (frame $96), no control, until Z & 127 = 0: 14 ticks, ending at deck height, Y =
Y2 - 6. Then `$5C9FA` = 16, `$5C9F6` cleared (inside again: F_1D72 runs his scripts, the hum returns),
`$1D6A` set, animation 8, command $82; F_3134 (at each script end) counts `$5C9FA` down to 0 (16 ticks, zone 0
meanwhile), opens the hatch (9 ticks), then command $83 (walk in, -Y 4 a tick); F_318E clears the flags,
command $80, animation 3, sound $16 (the hum) on channel 2, and closes the hatch. Measured: (1028, 822) moving
-4 a tick entered the rectangle; set to (1028, 828, 952); lowered to (1028, 814, 896) in 14 ticks; hatch opened
at 41-50; walking at 50; inside (1028, 790, 896) zone 4 at tick 56: 46 ticks from the rectangle to control.

The suit values are not refilled on coming in; they are set to 210 at every exit (that is the refill).

## 3. The suit values `$10190`-`$10192` (pobstat)

All three are set to 210 ($D2) when he goes out. Outside, the status LED columns show them instead of the
station's generator, air and gravity (F_F2B2: `$10190` + column; lit LEDs = value >> 4, at most 12, so 210
shows 12).

| Byte | What | Drain | Messages (only these, at exactly these values) | At 0 |
|---|---|---|---|---|
| `$10190` | jetpack power | -3 every 16 ticks (`$3807C` & 15 = 0) if record +7 (the joystick index) is nonzero at that tick | 35 "PROPULSION UNIT IS RUNNING LOW" at 96; 36 "WARNING. SUIT ON EMERGENCY POWER ONLY" at 24 | +7 cleared each tick before F_2234: no thrust, no turning; he brakes to a stop |
| `$10191` | oxygen | -2 every 16 ticks, always | 38 "SUIT OXYGEN LEVEL IS DECREASING RAPIDLY" at 120 (value - 24 = 96); 39 "WARNING ASPHYXIATION IMMINENT. RETURN TO SHIP IMMEDIATELY" at 48 | death (below) |
| `$10192` | surfactant (spray fluid) | -1 every 4 ticks (`$3807C` & 3 = 0) while the button is held | 41 "DEMOGEONISER FLUID IS RUNNING LOW" at 96; 42 "YOU NEED TO RETURN TO THE SHIP TO RECHARGE TANK" at 24 | no new spray particles |

F_F1C8 (every 16 ticks while outside, from F_F22A) does the first two; F_186E0 the third. All floor at 0. The
messages go through F_F46C (any_news), which inside also reports the station systems at 160 with the base
message; outside it skips that one, so messages 34 "SUIT POWER IS LIMITED", 37 "OXYGEN TANK IS BEING DEPLETED"
and 40 "NOTE SURFACTANT SUPPLIES ARE LIMITED" are never shown. While a value sits on a message value the call
repeats (power and oxygen every 16 ticks, surfactant every tick); the ticker drops a repeat of the last message.

Budgets: oxygen 105 drains = 1,680 ticks (two minutes at 14 a second): message 38 after 720, 39 after 1,296.
Power 70 drains = 1,120 ticks of holding the stick (96 after 608, 24 after 992). Surfactant 210 x 4 = 840
ticks of spraying (96 after 456, 24 after 744). Measured: oxygen 210, 208, 206 ... at 16-tick steps from the
start; power -3 only at steps where a direction was held; surfactant 209 at the 4th tick of spraying, then -1
every 4.

Station air failure (F_F4DC, the two-minute suffocation inside) is suspended while outside.

**Death outside** (F_1FA8 when `$10191` = 0; measured with oxygen poked to 2): fire and thrust flags, command
and velocity cleared; the first time: the officer's alive word (`$1F726` + 2 x `$1F738`) cleared, record +1 =
$0F, `$1011C` (health, stamina, morale, cause) = 0, message 43 "<name> IS DEAD. REPEAT. <name> IS DEAD", and
the countdown `$2370` = 96. Each tick after: frame $1B by default; while the countdown runs, d = count - 1 and
frame = `$2372`[d] (d 95, 94: $13; then $18/$19 alternating in runs of 3-7; d 3-0: $1A), sample $81 (choking) on
channel 3 when d & 31 = 0 (d 64, 32), sample $82 when d & 31 = 16 (80, 48, 16), Z + 3 at d = 3, and at d = 0
the death tune (2) and Z + 2. Then frame $1B, floating where he died (velocity 0). Measured: state $0F the tick
after oxygen hit 0, frames 13, 13, 18, 18, 19, 19, 19, 18, ..., then $1B with Z 952 -> 957 after 96 ticks. No
plasmozomb comes of a death outside: F_1F3C8 (and F_7AA6, F_89F0) skip it while `$5C9F6` is set.

Sounds while alive (F_1FA8): breathing in, effect 3 on channel 2, when `$3807C` & 63 = 0; breathing out, effect
4, when it is 32: every 64 ticks. The station hum (effect $16 on channel 2, F_0932) is not restarted while
outside. Jetpack: effect $20 on channel 1 every tick of thrust. Spray: effect $10 on channel 1 for every
particle spawned (up to 7 calls a tick).

## 4. The spray (plasmicide / surfactant) and the jet

**Button**: `$19C1C` (spbulfla) = fire button (`$1697`) each tick (F_1FA8 at $2110). No ordinary shots are fired
outside (the officer runs no script, so no fire events).

**The nozzle** (F_1846E, every tick outside from F_17D3E): projectile entry 0 (`$19C20`) is overwritten with the
officer's X, Y, Z + `$18EDA`[facing] (dx, dy, dz, flags word) and his zone. Its zone (39/40, above $26) means
the projectile update neither ages nor moves it and F_17EB4 does not draw it: it is only the spray's anchor in
the depth sort (the spray dots are drawn by F_18906 when the sort reaches it) and its spawn point.

    $18EDA nozzle (dx, dy, dz) by facing: (-4,4,27) (0,14,12) (-6,6,18) (-14,0,26) (-4,5,12) (0,1,11) (-2,2,20) (-1,0,27)

**Particles** (F_186E0): 64 of 20 bytes at `$18F96` (sppix): +0 X, +2 Y, +4 Z (X = 0: free), +6 screen x =
2(Y - X + $400), +8 screen y = $C00 - X - Y - Z, +$A vx, +$C vy, +$E vz, +$10 colour 0-3 (and lingering time),
+$12 wobble mask, +$13 wobble offset (bit 7 = minus).
- Each tick the tank drains as above; if the tank is not empty the spawn budget `$186D6` = 7.
- A free slot spawns (L_185CA) if he is not dead, the button is held, not drifting out, and the budget lasts
  (budget - 1): at the nozzle; vz = (slot & 7) + 2 + random 0-3 (2-12); (vx, vy) = `$186B4`[facing] + the
  suit's velocity, where `$186B4` = (2,2) (0,2) (-2,2) (-2,0) (-2,-2) (0,-2) (2,-2) (2,0), i.e. 2 a tick
  straight ahead on screen; with random & 3 = 2 the X wobbles (mask 3: every 4 ticks X +1, or -1 if random
  bit 3), with 3 the Y; colour = random 0-3; sound $10. So 7 particles a tick while held.
- A live particle each tick: X += vx, Y += vy; Z += vz only while vz < 0; vz -= 3. So it hangs for 0-4 ticks
  then falls faster and faster. When Z <= officer Z - 8 it is put at officer Z - 8 (the hull), stopped
  (F_1880C), and lingers `+$10` more ticks (0-3) before it is freed.
- The catch rectangle `$186D8` (X1, X2, Y1, Y2) is reset to empty every tick and set by the first particle that
  is on the hull that tick, to the officer's current X/Y + `$187CC`[facing] (it does not depend on where the
  particles are):

| Facing | 0 up | 1 | 2 right | 3 | 4 down | 5 | 6 left | 7 |
|---|---|---|---|---|---|---|---|---|
| X1..X2 | +4..+24 | -8..+8 | -3..-8 (empty) | -36..-8 | -36..-8 | -8..+8 | +8..+24 | +8..+36 |
| Y1..Y2 | +4..+24 | +16..+32 | +8..+36 | -8..+8 | -36..-8 | -36..-8 | -24..-12 | -8..+8 |

  Facing 2 (screen right) has X1 > X2, so spraying to the right catches nothing: a bug in the original (a
  remake could use -24..-8, mirroring facing 6; a guess).
- F_18868: each on-screen alien record (11-18) in state 1 (on the hull) with X1 <= X <= X2 and Y1 <= Y <= Y2
  goes to state 5 (dying: the splat script $1E, 25 points at its end, aliens.md), sound 6 on channel 0. Only
  state 1: falling spores (state 0), wanderers inside, plasmozombs are not affected.
- Measured: facing down from (1040, 796, 952), a hull alien at (1016, 772, 944): firing from tick 2, 7
  particles a tick, first landing at tick 9-10, the rectangle 1004..1032 / 760..788, the alien to state 5 at
  tick 10 with sound 6, removed by tick 21; tank 210 -> 205 over 20 ticks of firing.

**Drawing the dots** (F_18906 for the spray, F_188C6 for the jet; F_18918): one pixel per particle at (screen
x - scroll x, screen y - scroll y) in the 256 by 126 view, with the pixel below cleared to colour 0 (a black
shadow). Spray colour by +$10: 0 -> colour 12, 1 -> 13, 2 -> 14, 3 -> 15. The jet's particles (type 4) are a
2-pixel dash, colour 2 or 6 by slot parity.

**The jet** (F_18562 / F_184D4, `$19996` thrpix, 16 of 20 bytes, same layout): while thrusting, each free slot
spawns with chance 1/8 a tick at the officer + `$18F1A`[facing] ((-4,4,22) (0,6,12) (-2,2,18) (-6,0,26)
(-4,4,13) (0,9,11) (-6,6,20) (-8,1,27)), Z jittered by -1/0/+1, moving `$186B4`[(facing + 4) & 7] (2 a tick
backwards), for 9 ticks. Drawn just before the officer when he faces right/down (facings 2-5) and just after
him when he faces up/left (6, 7, 0, 1), so the jet is behind his back.

## 5. What is out there

- The station map and the starfield (section 1); no debris, no Battlepod, no other objects.
- Characters are streamed by map position as inside (F_74EE: any entity whose map position is within the view
  +-64), so droids and aliens in the rooms under the camera are drawn too, and keep running as usual (F_1D72
  runs records 1-18).
- Hull aliens: state 1 aliens (eating the hull, 510 ticks on screen, aliens.md) at Z 944 / 48 on the hull
  landing points (`$D896`.. tables: side 0 X 964-1352, Y 348-772 upper; side 1 X 218-594, Y 770-1222), the
  spray's targets. They are the same records whether seen from inside (on the wall) or outside.
- Falling spores (state 0) are drawn outside only within 40 units in X and Y of the officer (F_A658 moves the
  others to X = Y = 4 for the draw); not checked in the emulator here.
- Sounds: breathing every 64 ticks, the jetpack, the spray, the choking and the death tune (section 3); no
  station hum.

## 6. Remake checklist

1. On exit: suit values 210, zone 39/40 by Z, drift 28 ticks (Z + 2, Y + 1), facing 1, camera target kept.
2. Each tick outside: joystick (screen-relative) -> index -> target velocity; on even ticks step each axis 1
   towards it; turn 1 step towards the stick; move; clamp to the map; zone 39/40 swap at the threshold with
   (+-448, +-448, +-896); re-entry rectangle of the airlock left by starts the lowering.
3. Every 16 ticks: power -3 if a direction is held, oxygen -2; messages at the exact values; oxygen 0 = death
   with the 96-tick struggle.
4. Spray: 7 particles a tick while held and the tank lasts, -1 every 4 ticks; catch rectangle by facing;
   state 1 aliens -> splat, 25 points.
5. Draw: the same map with the starfield behind; suit frames by facing with the bob; jet and spray dots; the
   blinking arrow over the right hatch; hatch occluders.

## How this was confirmed

Scripts in build/outside/ (local): tables.py dumps the tables from game.bin; zrects.py the rectangles of any
zone; go.py resumes a state, optionally teleports record 0, plays a joystick script (one direction per tick,
diagonals included) and logs the officer, flags, velocity, facing, suit values and camera per tick (trap on
F_1D72); poke.py patches a state; spray.py plants a hull alien (entity 15, state 1, with its map position) and
holds fire, logging particles, the catch rectangle, alien records and sound calls (trap on F_1C68).

- exit: from control.state at (1026, 794, 896) zone 4 pushing right into the Atmo. Control hatch (stop 4):
  outside at tick 40, drift to (1028, 842, 952) by tick 67 (build/outside/exit.log, shots outside-exit-*.png).
- fly: up 24, still 30, left 20, up-right 12, down 10 (fly.log): velocities, facing, top-edge clamp, camera
  dead zone and 16-a-tick slide, power drain only while held.
- zone: crossing screen y 912 going down: zone 39 -> 40 with the coordinate swap (zone.log).
- nopow: power 0: no thrust, no turning (nopow.log).
- air: oxygen 2 -> 0: death sequence and frames (air.log, outside-air-110.png).
- spray: hull alien caught at the first landing tick, state 5, sound 6 (spray.log, outside-spray-*.png).
- reenter: from exit.state down-left 8 ticks into rectangle 20: lowering, hatch, walk in (reenter.log).

From the code only: the starfield, the arrow, the occluders outside, the jet particles and their draw order,
the facing-2 empty catch rectangle, the never-shown messages 34/37/40, the falling-spore visibility, the
surfactant message thresholds, the camera's 88-pixel rule (consistent with fly.log).
