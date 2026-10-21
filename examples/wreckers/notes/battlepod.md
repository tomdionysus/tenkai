# The Battlepod

Topic notes for the remake. Addresses are in the main program (build/game.bin at $7DC). A tick is one pass of
the main loop $0896 (one call of F_1D72); in the emulator 100 PAL frames gave exactly 30 ticks and 30 pod
updates (about 15 a second). Spore coordinates ("spore units") are the bytes of the in-flight table $D786.
Screen coordinates are pixels of the 320-wide play screen (rows of $A0 bytes, see "Screen format").

Scripts: tools/battlepod.py (enter, fly, catch spores, dock, walk out), tools/battlepod_probe.py (hold up from
the start; bounce off the bottom; stand still after leaving), tools/battlepod_bays.py (enter bays 1-3),
tools/battlepod_menu.py (open a screen while flying), tools/battlepod_cover.py (which routines run),
tools/battlepod_export.py (graphics and tables). Outputs in build/battlepod/ (logs, states, PNGs, tables.txt,
palette.json) and build/shots/battlepod-*.png.

## 1. What it is

The Battlepod is a small craft on a tether hanging from the station's hull, seen from outside: a side view of
one sector of space with the hull along the top, a starfield streaming outward, and the incoming spores of the
current wave falling towards the hull. The pod cannot shoot to kill: holding fire projects a cone of
contracting rings (a tractor beam) in the pod's facing direction; a spore inside the beam's box is held still and
pulled into the nozzle, and when it arrives it is destroyed (15 points, sound $13). Nothing out there can hurt
the pod; there is no damage, no death and no fuel. It is a way to thin out a wave before it lands.

Each bay looks at its own sector: bay stop n (0-3, `$1B27D`) shows and catches only the spores whose side byte
is n, the same side numbers as the wave clock and the landing tables (aliens.md 2.1-2.2: side 0 and 1 land on
the upper deck, 2 and 3 on the lower; side 0/2 the X 964-1352, Y 348-772 half, side 1/3 the X 218-594, Y
770-1222 half), which matches the bays' places on the hull.

## 2. Entering and leaving

### The bays

| Stop | Zone | Deck | Door rectangle (type 2) X / Y | Officer walks in to | Officer comes back out at |
|---|---|---|---|---|---|
| 0 | 2 BATTLEPOD 0 | upper | 1326..1338 / 720..740 | X 1332, Y 756 | X 1332, Y 732 |
| 1 | 11 BATTLEPOD 1 | upper | 558..570 / 1232..1264 | X 564, Y 1280 | Y 1256 (computed) |
| 2 | 23 BATTLEPOD 2 | lower | 1038..1050 / 400..448 | X 1044, Y 464 | Y 440 (computed) |
| 3 | 32 BATTLEPOD 3 | lower | 286..298 / 912..944 | X 292, Y 960 | Y 936 (computed) |

Door records and pictures: lifts.md section 2 (stops 0-3 of $6262, map offsets $029A, $0AEA, $3198, $3967).
Entry needs power `$1018C` > $80 (F_2818, else message 6 and a wall). Only the player's officer can enter.

### Going in (measured, bay 0; bays 1-3 the same to within the logging)

Officer at (1332, 744) pushing -Y, power $D0 (build/battlepod/run1.log; bays 1-3: bay-bay1..3.log):

1. Tick 3: he steps into the rectangle; F_283C centres him on X = (X1 + X2) / 2, $1B27D = stop, the door is
   told to open (F_60B0 sequence 0: sound 2 on channels 1 and 0). He is blocked while it opens.
2. Ticks 3-11: door pictures 0 0 1 1 2 2 3 3; state 1 (open) from tick 12.
3. Tick 13: the next push: `$1D6A` set (no input), state bit 6 (no collisions), animation 8 command $81. He
   walks +Y 4 units a tick for 4 ticks to Y = Y2 + 16 (bay 0: 740 -> 756). The same in all four bays.
4. Tick 17: the script ends with event 2 (F_31D8): command $80; the door is not closed, so it closes (F_60B0
   sequence 4, 9 ticks, sound 2 on channels 1 and 0). F_31D8 runs every tick while he stands there.
5. Tick 25 (the first tick that finds the door closed): F_31D8 bay branch ($3220-$3272):
   - `$1B27E` = $FF (the Battlepod is running);
   - sound 9 on channel 2 (the hum effect, retuned every tick by the pod, see 7);
   - `$1D6A` cleared;
   - F_7730: every character record ($25F30, 19 x 40 bytes) with +1 != $FF is put away into its pool record
     (F_7768; the officer into pool record 0 at $8E16; his record +1 becomes $FF); measured pool record 0 =
     `00 00 00 29`;
   - the scroll `$4ED8`/`$4EDA` is saved in `$1B298` and set to $7000, $7000 (so nothing is near the view and
     F_74EE streams nothing in);
   - `$8E18` (pool record 0's zone) = $29 (41, a zone that exists nowhere).
   The first pod update runs in the same tick (F_A4B0 comes after F_1D72 in the loop).

So from the first push to the pod: 22 ticks (9 door opening, 4 walking, 9 door closing). The officer's X, Y, Z
are left where the walk ended (in his pool record) and he comes back from there.

The pod's own state is **not reset** on entry: no code other than the pod routines writes `$1B1E0`-`$1B297`.
The first flight of a game starts from the data values (pod at 152, 24, facing 0, the trail all at 152, 24);
later flights start where the last one docked (x near 152, y 22 or 24, facing 0; the counters `$1B286` lock and
the beam phase `$1B283` carry over too; `$1B287` is cleared by the dock).

### Docking and coming out (measured)

Docking: in the pod update (F_1A9E4) when the up-hold counter `$1B287` exceeds 56 and the pod's facing is 0
(section 4). F_1AAFE ($1AAFE):

- `$1B287` = 0; F_2503C (makes sure the station map is the one unpacked at $4808A); `$1B27E` = 0;
  `$1D6A` = $FF; `$4ED8` = `$1B298` (the scroll comes back);
- pool record 0 +1 bit 6, F_7750: the officer is rebuilt from pool record 0 (L_7612: same X, Y, Z, zone
  recomputed by F_2490), state $40 (bit 6), animation 8, command $82;
- F_60B0 (stop `$1B27D`, sequence 0): the bay door opens (sound 2 on channels 1 and 0).

Note that F_1AB58 still runs in the same pod update after F_1AAFE (it is called from inside F_1A9E4), so the
tether wobble is added once more: measured the pod parked at (145, 22) after docking at (152, 22).

Measured (run1.log, bay 0): dock in tick 321; door pictures 0 0 1 1 2 2 3 3 in ticks 322-330, open at 331;
the command $82 script waits for the open door (event 3, F_3134) and gives command $83 at tick 332; he walks -Y
4 a tick for 6 ticks (756 -> 732, i.e. to Y2 - 8, inside the door rectangle); at tick 338 event 4 (F_318E):
`$1D6A` cleared, state 0, command $80, animation 3, sound $16 on channel 2, the door closes (9 ticks). The
player has control 17 ticks after the dock.

**Quirk (confirmed, probe-stayout.log)**: he is left standing inside the type 2 rectangle. The rectangle handler
runs for him every tick even when he stands still, so as soon as the door has finished closing (tick 346) it
opens again (tick 347), and when it is open (355) he walks back in and the pod starts again (about 18 ticks
after he regained control).

Walking away does not help (measured, tools/battlepod_probe.py escape-DIR, all eight joystick directions held
from the tick he has control): every step from Y 732 lands inside the rectangle again, F_2818 blocks it and
tells the door to open, and 18 ticks later (the door open) the push takes him back in (from Y 732 to 744 or 748, by the direction held) and the pod starts again.
So once docked he cannot leave the Battlepod in the original: it always goes round again.

### What else ends or interrupts it

- Opening any screen (mode 1-7, 12; keys or HUD icons) freezes the pod (F_4EE0 and F_A4B0 run the mode instead),
  silences all four channels (`$1C64` = $2F2F2F2F, L_0B9A), and the station goes on. Coming back (L_0B68):
  F_0C46 sets the scroll from the officer, but his record is put away (+1 = $FF), so it uses pool record 0's map
  position: the scroll becomes the bay's surroundings (measured $0308, $0000 instead of $7000, $7000) for the
  rest of the flight (F_74EE may then stream nearby entities into character records; none were near in the
  test), and sound $16 starts on channel 2. The pod resumes where it was (confirmed, probe-menu.log).
- The pointer (mode 0, Space or the left button): the pod keeps updating but with no input: F_1A9E4 uses
  joystick record 0 (drift up) and clears the fire flag; the up-hold test reads `$169A` directly, so holding up
  in pointer mode at the top can still dock (code only).
- The officer set-up code at $1EEB0-$1EEC8 (taking over an officer) clears `$1B27E` without docking (code
  only; the officer is placed normally, the bay door is left as it is).
- No other exit: there is no pod damage, no time limit, no power check while flying.

## 3. What keeps running in the station

The main loop is unchanged (coverage over 30 pod ticks, build/battlepod/cover.txt). Per tick, in order:

1. F_0ADA (keys, pointer). F_0C0C: with `$1B27E` set the joystick is not turned into officer commands (L_0C16).
2. F_D3B0: the wave clock and F_D54E (spores in flight move, land; RNG). **Waves keep coming.**
3. F_7582, F_74EE (streaming: with `$1B27E` pool record 0 is skipped; the window is around $7000 so nothing
   streams), F_83DE (off-screen entities through F_8722: aliens, droids, plasmozombs go on; record 0 is not in
   that loop), F_77C0 (lift cars), F_1D72 (movement of on-screen characters: none), F_17D3E (projectiles),
   F_60EE (doors, including the pod bay door's state).
4. F_4EE0: the pod's background (F_1A856 + the starfield F_1A8DA, section 5; RNG).
5. F_A4B0 -> F_1A9C4: the pod (section 4-6).
6. F_EF48 (systems, power, bulbs, the self-destruct clock), F_1E204 (messages), F_B5EE (pointer), F_0932
   (alarm siren on channel 3 if `$92E`), F_0FF8, F_16B0 (screen swap).

Differences while `$1B27E` is set: F_F4DC (suffocation when atmosphere `$1018D` = 1) clears `$1019E` and `$930`
every tick, so the 2-minute suffocation countdown is cancelled while flying and starts again from the beginning
(message $2C) when he is back (code only). F_FE84 does not play the alien noise (the player's record +1 is $FF).
The officer cannot be hurt: he is not in any zone and record 0 is not updated off screen.

## 4. Controls and physics (F_1A9E4, every tick)

State: `$1B1E0` x, `$1B1E2` y (word, screen pixels of the pod body's 16x16 top-left), `$1B1E4` new facing,
`$1B1EA` facing (0-7), `$1B284` fire, `$1B286` lockout ticks, `$1B287` up-hold counter.

1. If the mode `$B5E8` is not negative (pointer, mode 0): fire = 0, j = 0. Otherwise fire `$1B284` = `$1697`
   (button), and if `$1B286` > 0 it is decremented and j = 0, else j = `$169A` (joystick bits: 1 up, 2 down,
   4 left, 8 right).
2. Table `$1B342`, 3 signed bytes per j (dx, dy, target facing):

   | j | dx | dy | facing | | j | dx | dy | facing |
   |---|---|---|---|---|---|---|---|---|
   | 0 none | 0 | -2 | 0 | | 6 down-left | -4 | +4 | 1 |
   | 1 up | 0 | -4 | 4 | | 8 right | +4 | -2 | 6 |
   | 2 down | 0 | +4 | 0 | | 9 up-right | +4 | -4 | 5 |
   | 4 left | -4 | -2 | 2 | | 10 down-right | +4 | +4 | 7 |
   | 5 up-left | -4 | -4 | 3 | | 3, 7, 11 | 0 | 0 | 0 |
   | | | | | | 12-15 | 0 | -2 | 0 |

   Facing 0 points down (+y, away from the hull), 2 left, 4 up, 6 right. Note the -2 drift: left and right
   also rise, and with no input the pod is reeled up 2 a tick.
3. x = clamp(x + dx, 96, 208) ($60-$D0), stored.
4. ny = y + dy. If ny <= 21 ($15): y is **not** changed (so the pod stops at 22 or 24 depending on how it
   arrived, measured both); `$1B287` + 1 if j is exactly 1 (up) else 0; and x moves 1 toward 152 ($98) (+1 or
   -1, nothing at 152). Otherwise y = ny, and if ny > 96 ($60) the lockout `$1B286` = 15 (re-armed every tick
   while y stays above 96; measured: y 100, then 15 ticks of drift -2). `$1B287` is not touched when below the
   top (it keeps its count).
5. Target facing = the table's, or 0 if `$1B287` > 24 ($18). Turning: diff = facing - target (as bytes); if 0
   nothing; s = +1, or if diff < 0, diff = -diff and s = -1; if diff < 4 facing -= s, else facing += s; & 7.
   One step a tick along the shorter way (at 4 apart: from f to f+4 it goes f-1, ...). The result goes to
   `$1B1E4` (copied to `$1B1EA` by F_1B08C later in the tick).
6. If `$1B287` > 56 ($38) and the new facing is 0: dock (F_1AAFE).

So to dock: be at the top and hold up (exactly up) for 57 consecutive pod ticks; the pod turns to face up (4)
first and back down (0) after the 25th tick; measured: dock on the 57th tick of holding up from the start.

### The tether (F_1AB58, every tick after F_1A9E4)

- Trail `$1B1EC`: 11 (x, y) word pairs; each tick the first 10 are shifted down (oldest dropped) and the pod's
  (x, y) is appended at `$1B214`. Trail[k] (k = 1..9) is the position 10 - k ticks ago.
- Nine links, i = 1..9, from trail[i]: link x = 152 + ((tx - 152 + 5) div 10) * i if tx >= 152, else
  152 - ((152 - tx + 5) div 10) * i; link y = 20 + ((ty - 20 + 5) div 10) * i (unsigned div, truncating).
  Stored as draw entries 1-9 at `$1B1AA` (6 bytes each: x, y, frame; frame stays 8).
- Wobble while `$1B287` <= 24: link i's x gets + W[(t & 31) + i - 1], and the pod's own x gets + W[(t & 31) +
  9] **added to its state** (so it swings; F_1A9E4 clamps it the next tick). t = the loop counter `$3807C`
  (word, +1 per main loop); W = `$1B2E2`, a triangle 0 1 2 .. 8 7 .. 0 -1 .. -8 -7 .. -1 repeated (42 bytes,
  build/battlepod/tables.txt). Measured idle swing at the top: x between about 102 and 200.

## 5. The screen

Screen format (all pod drawing): 320 x 256, 4 bitplanes, word-interleaved: a row is $A0 bytes = 20 groups of
4 words (planes 0-3) for 16 pixels; the back buffer is at (`($1D5C)`). The palette is the station's play-area
palette, unchanged (rows 0-150: 000 000 ccc 600 00a aaa 888 666 00e 080 0a0 820 c42 c80 ee0 eee; the HUD below
keeps its own; build/battlepod/palette.json). The view window is x 32-287, y 7-134 (the station view's window);
the HUD around it (score box, panel) keeps running as in the station.

Drawing per tick, in order:

1. F_1A856 (from F_4EE0): the **hull strip**: 8 blocks of 32 x 16 (16 rows of 16 bytes, two 4-word groups)
   copied opaque to screen (32, 7), pointers `$1B718`: $1B418 x3, $1B518, $1B618, $1B418 x3 (a girder with the
   pod's docking clamp in the middle, under x 152). Then rows 23-134, x 32-287 cleared to colour 0.
2. F_1A8DA (falls through from F_1A856): the **starfield**, 45 stars at `$5D332` (3 words: angle in degrees,
   radius, speed). For each: x = 160 + hi16(S[a] * r), y = 71 + hi16(S[a - 90] * r) (S = sine table `$1DF04`,
   360 words of amplitude $4000, signed multiply, high word; so x = 160 + r sin(a) / 4, y = 71 - r cos(a) / 4).
   If x <= 32 or x >= 288 or y <= 32 or y >= 135: respawn: r = 7 + (rnd & 15), then speed = 7 + (rnd & 15) (two
   RNG calls, in that order), not plotted, not moved this tick. Else (only while `$1B27E`) plot one pixel of
   colour 8 at (x, y) and r += speed. At program start F_1A828 sets angle = 8 i, r = 4 i, speed 8 (i = 0..44)
   and runs 128 steps with no plotting (respawns use the RNG then too). The stars run only on ticks when the
   pod screen is shown (not while a screen is open).
3. F_1ADF6: spores (section 6), drawn over the stars.
4. F_1B08C: the pod. Nozzle position `$1B1E6`, `$1B1E8` = pod (x, y) + `$1B23C`[facing] with the new facing
   `$1B1E4`: (0, 12) (-8, 8) (-12, 0) (-8, -8) (0, -12) (8, -8) (12, 0) (8, 8). `$1B1EA` = `$1B1E4`. Then 12
   masked 16 x 16 sprites from the list `$1B1A4` (x, y, frame), at screen (x, y) top-left, no clipping:
   entry 0 the anchor ball at (152, 20); entries 1-9 the tether balls; entry 10 the pod body at the pod's
   (x, y) (frame 8, written temporarily into `$1B1E4`); entry 11 the nozzle at `$1B1E6`/`$1B1E8`, frame =
   facing. Frames at `$1B738` + 128 n: 0-7 the nozzle by facing, 8 the ball.
5. F_1AC2C: the beam (while firing) and the engine sound (section 7).

Sprite format (pod and spores): 16 rows of 4 words, one per plane (bit 15 leftmost); mask = OR of the four
planes (colour 0 transparent); drawn by F_1B12C, shifted by x & 15 across two 16-pixel groups.

Exported (tools/battlepod_export.py): build/battlepod/pod.png (frames 0-8), spore.png (5 frames),
hull.png (the 256 x 16 strip), palette.json, tables.txt (every table quoted here, dumped at run time).

## 6. Spores in the pod's view, the beam and catching (F_1ADF6)

Spores: `$D786`, 64 records of 4 bytes: +0 side (bit 7 = free), +1 direction 0-7 (bit 3 = held this tick),
+2 x, +3 y (aliens.md 2.2: they fall with (dx, dy) of `$D776`: (0,2) (-1,1) (1,1) (-1,2) (1,2) (0,1) (-1,3)
(1,3) a tick; y passing 127 lands).

1. If firing: the catch box. With f = `$1B1EA` (last tick's facing) and the nozzle from last tick:
   cx = `$1B294` = ((`$1B1E6` - 16) >> 1) + 56, cy = `$1B296` = ((256 - `$1B1E8`) >> 1) - 4 (spore units; this
   point draws exactly on the nozzle sprite). Box = cx + (x0..x1), cy + (y0..y1) from `$1B37C`[f], inclusive:

   | f | x0..x1 | y0..y1 | | f | x0..x1 | y0..y1 |
   |---|---|---|---|---|---|---|
   | 0 | -12..12 | -24..0 | | 4 | -12..12 | 0..24 |
   | 1 | -24..0 | -32..0 | | 5 | 0..24 | 0..24 |
   | 2 | -24..0 | -16..16 | | 6 | 0..24 | -16..16 |
   | 3 | -16..0 | 0..24 | | 7 | 0..24 | -32..0 |

   (Spore y grows downward in units but upward on screen, so y0..y1 negative = below the nozzle on screen.)
2. For each of the 64 records, in order: skip unless +0 = `$1B27D` (the bay's side; free records have bit 7
   and never match) and 57 <= x <= 191. If firing and inside the box: set +1 bit 3 (F_D54E will clear it and
   not move the spore on the next tick: a held spore stops falling), then pull: dy = cy - y: if dy >= 8, y += 4
   (k = 6); if dy <= -8, y -= 4 (k = 3); else y = cy (low byte of `$1B296`). dx = cx - x: if dx >= 8, x += 4,
   k += 1; if dx <= -8, x -= 4, k += 2; else x = cx and, if k = 0 (both axes snapped this tick), **caught**: x =
   0, F_D6D0 with d7 = $15 (adds BCD 15 to the score `$10281`-`$10283`, only if an officer is alive, `$1F726`),
   +0 = $FF (free), sound $13 on channel 0. The pulled spore is drawn with frame `$1B082`[k] (k 1, 2: 2
   horizontal; 3, 6: 0 vertical; 4, 7: 1; 5: 1; 8: 3), otherwise frame 4 (the round spore). Pull speed: 4 units
   (8 pixels) per axis per tick.
3. Draw: frames at `$1BC38` + 128 n (n = 4 is `$1BE38`) at top-left (2 x - 96, 247 - 2 y), clipped exactly to
   the view window x 32-287, y 7-134 at all four edges (the drawing starts at the buffer + $470 = (32, 7)):
   - x < 64 units (`$1B27F` set): only the sprite's right word is drawn, at the 16 pixels from x 32, with the
     shift 2 x & 15, so exactly the pixels from x 32 on;
   - 2 x > 368 (`$1B280` set): only the left word, which ends at x 287;
   - d = 256 - 2 y: d > 144 unsigned (y < 56, or y > 128) nothing; d <= 16: the first 16 - d rows skipped and d
     rows drawn from row 7; else min(144 - d, 16) rows from row 247 - 2 y (so nothing at y 56, the last two rows
     at y 57, and rows past 134 never drawn).

   A caught spore (x = 0) takes the x < 64 path with shift 0 and draws nothing. So a spore appears at y 57 and
   reaches the hull line at y 120-127. Confirmed in the emulator: tools/battlepod_clip.py puts 17 held spores
   across the four edges (and two outside 57-191) at the start of F_1ADF6 and compares the pixels it changes
   with this rule: all 534 expected pixels, none outside the window.

The beam (F_1AC2C, while firing): origin = pod (x, y) + `$1B25C`[facing] ((8, 20) (0, 16) (-4, 8) (0, 0) (8, -4)
(16, 0) (20, 8) (16, 16)) using this tick's facing; phase `$1B283` -= 1 then & 7 (it only moves while firing);
radius r = 8 + phase, then r + 8, ... while r < 52 (5 or 6 rings; they shrink by 1 a tick: the rings move in
toward the pod). Each ring is two arcs of 8 dots from `$1B218`[facing] (angle, step, y sign, x sign): dot at
angle a: x = origin x +- (Q[90 - a] * r >> 8), y = origin y +- (Q[a] * r >> 8), plotted (one pixel, all four
planes written) only if 32 < x < 288 and 8 <= y < 135. Q = `$1B3BC`, a 91-byte quarter sine (0-255) with typing errors the remake must keep as they are (build/battlepod/tables.txt): Q[8] = 5 (35 expected), Q[19] = 8, and from index 13 to about 65 the values run one degree ahead (Q[13] = 61 = sin 14). Arcs cover 90 degrees centred on the facing (facing 0: angles 45..87 and 90..48 with x
negated). Dot colours from `$1B29E` by (arc xor dot index): along the 16 dots 11 12 12 13 13 13 14 14 | 14 14
13 13 13 12 12 11 (the dots at the cone's edges orange-red, the middle yellow). `$1B285`/`$1B292` are
updated but never read.

## 7. Sounds

| When | Id | Channel | Where |
|---|---|---|---|
| bay door opens or closes (entry, dock, the re-entry quirk) | 2 | 1 and 0 | F_60B0 |
| the pod starts | 9 (hum) | 2 | F_31D8 |
| every pod tick: hum retune `$4C1F6` = $0D firing, $0E not (below) | (9 running) | 2 | F_1AC2C |
| a spore caught | $13 | 0 | F_1ADF6 |
| back in the station (event 4) | $16 | 2 | F_318E |
| a screen opened while flying / closed | $2F x4 / $16 | all / 2 | L_0B9A / L_0BB8 |

While not firing F_1AC2C also burns a 1001-iteration nop loop (frame pacing for the missing beam).

The retune: `$4C1F6` is channel 2's effect record +2 ($4C1A4 + 40 x 2), the high byte of the running effect's
reset period (notes/sound.md, "Retuning a running effect"). Effect 9 starts at period 1,800 and every 5 driver
ticks (50 Hz) is reset to $0708 = 1,800, sweeping +30 a tick (+-8 alternating) in between; with the write the
reset goes to $0D08 = 3,336 while firing and $0E08 = 3,592 not, so after the first reset (tick 4) the hum
sweeps 3,336-3,456 or 3,592-3,712: about an octave below the station hum (1,800 / 3,592 = 0.50, 1,800 / 3,336 =
0.54) and 1.3 semitones higher while firing. The sweep rhythm, envelope and 110-tick loop are those of effect 9
(only the period changes), so the remake does not slow the hum down (a playback rate would stretch them too) but
plays effect 9 rendered by the driver with each retune: tools/hum_retunes.py (ids '9/0d' and '9/0e' in
sounds.json; checked tick for tick against the model, 114 ticks each). A change of the fire button goes over to
the other render at the same point of the loop; the original goes over at the next reset, up to 4 driver ticks
later.

## 8. Random numbers

The pod itself uses the RNG (F_D704) only in the starfield: two calls per respawning star (radius, then
speed), in star order 0-44, in F_4EE0 after F_60EE and before F_A4B0. This shifts the shared RNG sequence for
everything else (waves, aliens) compared with not flying. Plus 128 warm-up steps at program start (F_1A828).
Catching and the tether use none.

## 9. Order within a pod tick (F_1A9C4)

F_1A9E4 (input, move, turn, dock) -> F_1AB58 (trail, tether, wobble) -> F_1ADF6 (catch box from last tick's
nozzle and facing, pull/catch, draw spores) -> F_1B08C (nozzle position, facing commit, draw 12 sprites) ->
F_1AC2C (beam, hum retune). The background and stars were drawn earlier in the tick by F_4EE0.

## 10. Measured numbers (emulator)

- 100 frames = 30 ticks = 30 pod updates.
- Entry: 22 ticks from the first push to the first pod tick; the officer is parked at Y2 + 16 (all four bays).
- Idle at the top: y 22 (from 24 by the first -2 drift; stays there since 20 <= 21); holding up from y 24 stays
  at 24. Swing amplitude at the top about x 102-200 (clamped 96-208).
- Bottom: y reached 100, lockout 15 re-armed at 98, then -2 a tick for 15 ticks.
- Facing with up held: 0 7 6 5 4, then from the 25th tick 5 6 7 0; dock on the 57th tick.
- Two spores caught at the top facing 6 (right), score 0 -> 15 -> 30 (BCD), sound $13 on channel 0.
- Exit: 17 ticks from dock to control at Y2 - 8; standing still there re-enters about 18 ticks later.

## 11. Summary

Confirmed in the emulator: the entry sequence and timings in all four bays; the pod's movement table, clamps,
top stop, bottom lockout, turning, tether trail and wobble, the docking rule (57 ticks of exactly up at the
top, facing 0) and the exit sequence; catching spores of the bay's side with 15 points and sound $13; the hum
retune (and its two renders through the driver); the spore clipping at the four edges of the view; that the station (waves, spores, systems) keeps running; that a screen freezes the pod and moves the
scroll to the bay on return; the re-entry quirk; the palette; the graphics (exported).

From the code only: the exact catch box and pull rules per facing (only facing 6 was exercised), the beam ring
geometry and colours (seen in screenshots, not measured dot by dot), the starfield formulas (stars seen on
screen), the suffocation reset, docking in pointer mode, the officer-change exit.

Unknown: what a saved game (disk save) keeps of the pod's state; whether F_74EE streaming entities in after a
screen was opened (scroll at the bay) causes visible effects; the exact walk direction scripts of animation 8
commands $81-$83 (measured only as +Y in / -Y out).
