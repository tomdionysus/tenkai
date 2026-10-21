# Lifts, decks, bay doors and conditional doors

Topic notes for the remake. Addresses are in the main program (build/game.bin at $7DC). Ticks are logic ticks
(one call of F_1D72, about 14 a second); the routines named here all run once per tick from the main loop at
$08D2-$08FC (F_77C0 lifts and characters, F_1D72 movement, F_60EE bay doors), unless noted.

## 0. Correction to the starting assumptions

The brief (and the TODO) took the table at $6262 for "the lift table". It is not: it is the table of twelve
**sliding doors** in front of the four **Battlepod bays** (stops 0-3) and the eight **airlocks** to the outside
(stops 4-11). Rectangle type 19 is an airlock hatch, not a lift, and type 2 is a Battlepod bay door.

The **lifts** are rectangle types 1 and 3-11 (the "airlocks and exits" of the TODO): ten lift stops served by
five lift cars, which are the five objects at $1C400 (the "objects" drawn in the depth sort). One car (lift 0)
is a vertical elevator between the decks; the other four are horizontal shuttles along each deck.

Zone names come from the phrase table at $26C48 (phrase n = name of zone n, used by messages and the automap):

| Zone | Name | | Zone | Name |
|---|---|---|---|---|
| 0 | BULB ROOM 0 (upper) | | 17 | BULB ROOM 2 (lower) |
| 2 | BATTLEPOD 0 (upper) | | 19 | STORES ROOM (lower) |
| 4 | ATMO. CONTROL (upper) | | 21 | DROID FACTORY (lower) |
| 6 | CRYOGENICS (upper) | | 23 | BATTLEPOD 2 (lower) |
| 9 | GRAV. CONTROL (upper) | | 26 | GENERATOR (lower) |
| 11 | BATTLEPOD 1 (upper) | | 28 | STORES ROOM (lower) |
| 13 | BULB ROOM 1 (upper) | | 30 | BULB ROOM 3 (lower) |
| 15 | RECHARGE UNIT (upper) | | 32 | BATTLEPOD 3 (lower) |

Odd zones up to 33 and zones 8, 10, 12, 14, 16, 25, 27, 29, 31, 33 are corridors (CORRIDOR 0-17). Zones 0-16
are the upper deck (list $2D60), 17-33 the lower deck (list $2E0A). Zone 34 ($22) is "ELEVATOR"; zones 34-38
($22-$26) are the zones a rider is put in while a lift car carries him (one per car); zones 39 and 40 ($27,
$28) are the outside (spacesuit) view, upper and lower half.

Collision rectangles (10 bytes, lists per zone through $44EA, first word = count - 1): +0 X1, +2 X2, +4 Y1,
+6 Y2, +8 type. A point is inside when X1 < X <= X2 and Y1 < Y <= Y2 (F_24F4).

## 1. The lifts (rectangle types 1, 3-11; cars at $1C400)

### Data

**Lift stops**: ten, numbered 0-9 ("stop" below; the rectangle handler F_2918..F_294E loads it into d5 and
L_297C stores it in the character's byte +4). Type 1 is stop 0, types 3-11 are stops 1-9 (type 2 is not a lift).

| Stop | Type | Zone | Rectangle X / Y | Boarding point ($791E) | Lift | Car must be at end |
|---|---|---|---|---|---|---|
| 0 | 1 | 8 corridor 4 (upper) | 788..804 / 772..780 | 803, 771 | 0 elevator | B (Z 896) |
| 1 | 3 | 25 corridor 13 (lower) | 788..804 / 772..780 | 803, 771 | 0 elevator | A (Z 0) |
| 2 | 4 | 4 ATMO. CONTROL (upper) | 1000..1016 / 780..788 | 1012, 800 | 1 upper shuttle | B |
| 3 | 5 | 11 BATTLEPOD 1 (upper) | 564..576 / 1220..1228 | 584, 1228 | 1 upper shuttle | A |
| 4 | 6 | 6 CRYOGENICS (upper) | 1000..1008 / 356..364 | 992, 336 | 2 upper shuttle | B |
| 5 | 7 | 9 GRAV. CONTROL (upper) | 572..580 / 752..760 | 580, 744 | 2 upper shuttle | A |
| 6 | 8 | 21 DROID FACTORY (lower) | 988..1000 / 792..804 | 980, 816 | 3 lower shuttle | B |
| 7 | 9 | 28 STORES ROOM (lower) | 580..592 / 1204..1212 | 600, 1196 | 3 lower shuttle | A |
| 8 | 10 | 23 BATTLEPOD 2 (lower) | 1000..1008 / 372..380 | 992, 348 | 4 lower shuttle | B |
| 9 | 11 | 26 GENERATOR (lower) | 588..600 / 752..760 | 596, 744 | 4 lower shuttle | A |

So the connections are: lift 0 joins corridor 4 (upper) and corridor 13 (lower) at the same X/Y, the only way
between the decks inside the station; lift 1 joins Atmo. Control and Battlepod 1 (upper deck); lift 2
Cryogenics and Grav. Control (upper); lift 3 Droid Factory and Stores (lower); lift 4 Battlepod 2 and the
Generator (lower).

**Stop table** $7946, 10 records of 4 bytes, indexed by stop: +0 offset of the car in $1C400 (car * 16), +1
offset of the rider record in $1C388 (stop * 12), +2 the end the car must be at for this stop ($20 = end B, 0 =
end A; compared with car flags bit 5), +3 lift (car) number.

**Boarding points** $791E: 10 (X, Y) words, indexed by stop: where a character walks to before the car takes him
(within 4 units on each axis).

**Cars** $1C400, 5 records of 16 bytes (also drawn as objects by the depth sort F_A6D6):
- +0 byte: bit 6 = shuttle (0 for the elevator, $40 for cars 1-4); chooses the axis used to call it (below).
- +1 byte: flags (the lift code masks with $3F; bits 6-7 are set at run time by other code, e.g. $BF/$FF seen
  for an idle car). Bit 4 = at rest at an end; bit 5 = which end / direction: at rest, set = at end B, clear = at
  end A; moving, set = travelling to B, clear = travelling to A. Low nibble = passenger: a character number
  (0 = the player's officer), $F = empty, $E = empty and sent for a droid. Initial value $3F (at rest at B,
  empty).
- +2 word: $22-$26, the car's own zone number (34 + car).
- +4, +6, +8 words: X, Y, Z. +$A, +$C: map pixel position (F_8468, the usual projection).

Initial positions: car 0 (803, 771, 896), car 1 (1010, 806, 896), car 2 (992, 332, 896), car 3 (982, 818, 0),
car 4 (992, 344, 0): every car starts at its end B.

**Car paths** $1C32E, 5 records of 18 bytes (9 words): step dX, dY, dZ added each tick when going to end A
(subtracted going to B), then end A (X, Y, Z), then end B (X, Y, Z):

| Car | Step per tick | End A | End B | Travel |
|---|---|---|---|---|
| 0 | 0, 0, -8 | 803, 771, 0 | 803, 771, 896 | 112 ticks (8 s) |
| 1 | -4, +4, 0 | 594, 1222, 896 | 1010, 806, 896 | 104 ticks |
| 2 | -4, +4, 0 | 588, 736, 896 | 992, 332, 896 | 101 ticks |
| 3 | -4, +4, 0 | 610, 1190, 0 | 978, 822, 0 | 92 ticks |
| 4 | -4, +4, 0 | 600, 736, 0 | 992, 344, 0 | 98 ticks |

Arrival test (after the step): going to A, arrived when X <= A.X and Y >= A.Y and Z <= A.Z; going to B, arrived
when X >= B.X and Y <= B.Y and Z >= B.Z. On arrival the car is snapped to the end exactly.

**Rider records** $1C388, 10 records of 12 bytes, one per (car, direction): record car * 2 + (1 if going to B /
at B). +0, +2, +4 words: the rider's offset from the car (dX, dY, dZ); +6 word: the rider's zone while riding;
+8, +9: animation and command while riding; +$A, +$B: animation and command given on arrival. Car 0 both ways:
(0, 0, +3), zone $22, ride animation 2 command $80 (stand), arrival animation 2 command $83 (walk -X). Shuttles:
(-2, +2, 0), zone $23-$26, ride animation 8 with command $84 (to A) or $85 (to B); arrival: cars 1 and 3 to A
animation 2 command $83, to B animation 3 command $84; cars 2 and 4 to A animation 2 command $82, to B animation
3 command $81. (Note the rider record index equals the stop number of the stop where the ride starts.)

### Calling a lift and boarding it (the player)

Handler L_297C (types 1, 3-11; F_2918..F_294E only set d5 = stop). It never blocks the move (returns zero).
For the player's officer only (character byte +0 = 0; anyone else just passes through):

1. Sets $5CA02 for this tick (a character is in a doorway: F_1F7A does not repaint the door tiles this tick,
   and character-to-character blocking is relaxed). For stops 0 and 1 (the elevator) also sets $5CA00.
2. If the officer's state (byte +1 & $1F) is $D or more (already boarding, or other special states), nothing.
3. Byte +4 = stop. The door tile: table $2954, 10 records of 4 bytes per stop (map offset word into the map at
   $4808A, tile when closed, tile when open). The closed tile is written; if the officer is standing still
   (command & $7F = 0) the open tile is written instead (the door opens while he waits; F_1F7A puts the
   normal tiles back on the next tick he is not in the doorway).
4. A shared wait counter ($2A76, a byte) counts the ticks he stands still in the doorway (sound $D on the first
   tick); it is reset to 0 by any tick in the doorway when he is moving. Below 24 nothing else happens.
5. At 24 ticks: for the elevator only, if car 0's passenger nibble is below $E (car busy with a passenger),
   $5CA00 and $5CA01 are cleared and the counter is held at 24 (try again next tick). Otherwise $5CA01 is set
   ("the player has called the elevator", which overrides the droid queue, below) and the nibble is set to $F.
6. Then (all lifts), with the stop table: if the car is at rest at this stop's end (flags bit 4 set and bit 5 =
   the stop's end), the officer's state becomes $D0 (bit 7 + bit 6 "no collisions" + state 16, F_796E), the
   closed door tile is written back, and byte +5 = 0. If the car is not there, nothing: the call is implicit,
   the idle car comes to the player by itself (next section) and boarding happens on the first tick it is there.

**State 16, boarding** (F_796E, from the character state table $78D6, indexed by byte +1 & $1F): if the car is
no longer at this stop at rest, command 0 (stand). Otherwise the character walks to the boarding point $791E
(F_7F56 with tolerance 4: one axis at a time, X first unless byte +6 bit 5 says Y; command 1-4 toward it). When
there (within 4 on both axes): command $80; and if the car is (still) at rest at this end and, for a droid,
this droid is first in the elevator queue: the car's flags are flipped (eor $30: bit 4 cleared = moving, bit 5
toggled = heading for the other end), its passenger nibble = the character's number, the character's byte +3 =
lift number, state = $85 (riding, state 5, F_7E4A, with bit 7), animation and command from the rider record
(+8, +9), zone = rider record +6 (34 + car), byte +5 = 0. The joystick ($169A) is cleared and $16AF = 4. For the
player $5CA01 is cleared. F_7E4A then runs at once.

### Riding (state 5, F_7E4A, every tick)

Each tick the rider is placed relative to his car: X = car X + record dX, Y = car Y + dY, Z = car Z + dZ, zone =
record zone, with record = $1C388 + 12 * (car * 2 + car flags bit 5). If the rider's frame (+$20) is below 12, his
animation and command are set from the record (+8, +9) each tick. For the player there is a sound: the
elevator hum (sound 9, $4C1F6 = 8) on car 0, sound $2C on the shuttles, each started if not already playing.

Movement of the rider is otherwise frozen: he is not stepped through collisions (state bit 6), and characters
in state 5 are skipped by character blocking (F_2B2A tests state $85).

### The cars (F_1BFB4 from F_77C0, every tick before F_1D72; loop L_1C092 over the 5 cars)

For each car (a0 = car, a1 = path record, a4 = rider record pair):

1. **Idle car follows the player.** If the car is at rest and empty (bit 4 set, nibble $F): for car 0 only, it
   is skipped unless $5CA01 is set or the droid elevator queue is empty ($A4A4 and $A4A5 both negative). Then
   it compares the player's officer's map position with a threshold: car 0 (byte +0 bit 6 clear) uses map y
   ($25F42) > 1144 (the lower deck's half of the map); shuttles use map x ($25F40) > 1960. If greater, the car
   should be at end A, else at end B; if it is at the other end, flags ^= $30 (starts moving toward the
   player's side, empty). So an empty car always drifts to the end nearer the player, and the player normally
   finds it waiting or arriving.
2. **The player steers his own car.** If the game mode $B5E8 is negative (normal play) and the passenger nibble
   is 0 (the player is aboard) and the joystick byte $169A is non-zero: car 0: joystick up (value 1) sets bit 5
   (go to B, the upper deck), down (2) clears it (go to A, the lower deck); shuttles: left (4) sets bit 5 (to B),
   right (8) clears it (to A). Exact values only; diagonals do nothing. Since bit 5 is the direction while
   moving, he can reverse the car in mid-journey.
3. **Move.** If not at rest: going to A, add the step to X, Y, Z; going to B, subtract it; then the arrival test
   (above). On arrival F_1C1C8 (below).
4. F_8468: map position of the car.

**Arrival** F_1C1C8: the car is snapped to the end. Passenger nibble $F: just set bit 4 (and nibble $F). Nibble
$E: set bit 4, keep $E. Otherwise the passenger n is put off, with a3 = the rider record for the direction just
travelled:
- If n is a character not on screen (its pool record $8E16 + 16 * n has +1 bit 7 clear): the pool record gets
  state 0, zone 0, +$F = $FF, position = car X/Y rounded down to 4, moved 16 X / 28 Y / -16 X / -8 Y for the
  arrival command's direction 1 / 2 / 3 / 4 (+$B & 3), Z and screen position copied from the car; F_87BE.
  If that pool record's +0 is non-zero (a droid) the elevator queue head $A4A4 is set to $FF.
- If n is a live character (one of the first 8 records at $25F30 with +0 = n): state $40 (state 0 with bit 6,
  collisions off until his next step clears it), +3 = $FF, animation and command = rider record +$A, +$B,
  zone 0 (recomputed by F_2490 after his next step), byte +5 = 5, X = (car X + dX) & ~3, Y = (car Y + dY) & ~3,
  **Z = (car Z + dZ) & ~$F**. For the player sound $16; for a droid $A4A4 = $FF.
- Then the nibble is set to $F and bit 4 set: the car is at rest and empty.

**How the officer changes deck**: only through car 0. Riding down, Z = car Z + 3 goes 899, 891, ..., the car stops
at Z 0, and he is put off at (803 & ~3, 771 & ~3, (0 + 3) & ~$F) = (800, 768, 0); riding up, the car stops at
896 and he is put off at Z (896 + 3) & ~$F = 896. The arrival command $83 (walk -X) walks him out of the car
through the stop rectangle (X 788..804) into the corridor. The zone is recomputed from the deck lists by
F_2490 once he moves (Z >= 792 counts as upper).

### Droids and the elevator (outline)

Droids use the same cars. A droid that wants the elevator is in state 6 (F_7D70) and waits in a queue of
character numbers at $A4A4 (11 bytes, $FF = empty; maintained by F_1BFB4's first half). The queue head sends
car 0 for itself (nibble $E) when the car is empty and $5CA00/$5CA01 are clear (the player is not using it);
rectangle types 30 and 31 (F_2A78 upper, F_2A92 lower, the floor of the elevator shaft at 796..806 /
768..774 in zones 8 and 25) let a droid in state $86 that is the queue head board when the car is at its end
(upper: bit 5 set; lower: clear) in the same way as F_796E, and hold back everyone else (command $80, blocked).
For the player, types 30/31 go to F_25E2: he can be in the shaft only in states 5 (riding) or 16 (boarding);
otherwise it is a wall. Off-screen droids ride through the pool records ($8E16) via F_8884 (zone list $887A).

## 2. Bay doors and airlock hatches: the table at $6262

### Data

**Door stops** (12): the zone list $2760 (12 bytes) gives each stop's zone: 02 0B 17 20 04 0D 0F 11 13 15 1C 1E.
Stops 0-3 are the four Battlepod bays (zones 2, 11, 23, 32), entered through rectangle type 2 (a Battlepod
door, conditional, section 4); stops 4-11 are the eight airlocks to the outside, in zones 4 (Atmo. Control),
13 (Bulb Room 1), 15 (Recharge Unit), 17 (Bulb Room 2), 19 (Stores), 21 (Droid Factory), 28 (Stores) and 30
(Bulb Room 3), entered through rectangle type 19:

| Stop | Zone | Rectangle (type) X / Y |
|---|---|---|
| 0 | 2 BATTLEPOD 0 (upper) | 1326..1338 / 720..740 (2) |
| 1 | 11 BATTLEPOD 1 (upper) | 558..570 / 1232..1264 (2) |
| 2 | 23 BATTLEPOD 2 (lower) | 1038..1050 / 400..448 (2) |
| 3 | 32 BATTLEPOD 3 (lower) | 286..298 / 912..944 (2) |
| 4 | 4 ATMO. CONTROL (upper) | 1022..1034 / 800..820 (19) |
| 5 | 13 BULB ROOM 1 (upper) | 270..282 / 1200..1232 (19) |
| 6 | 15 RECHARGE UNIT (upper) | 254..266 / 896..912 (19) |
| 7 | 17 BULB ROOM 2 (lower) | 1292..1304 / 432..464 (19) |
| 8 | 19 STORES ROOM (lower) | 1326..1338 / 720..736 (19) |
| 9 | 21 DROID FACTORY (lower) | 1022..1034 / 816..848 (19) |
| 10 | 28 STORES ROOM (lower) | 588..604 / 1232..1264 (19) |
| 11 | 30 BULB ROOM 3 (lower) | 270..282 / 1200..1232 (19) |

The stop number of the last door used is kept in $1B27D (set by F_283C).

**Door records** $6262, 12 records of 8 bytes, one per stop:
- +0 byte: state. 0 = closed, 1 = open, $80 (bit 7) = animating.
- +1 byte: animation step (index into the sequence).
- +2 word: sequence, a byte offset into the pointer table $62C2: 0 = bay door opening, 4 = bay door closing,
  8 = hatch opening, 12 = hatch closing. (F_6204 closes a door by setting bit 2 of the low byte.)
- +4 word: the door's offset in the map at $4808A (top-left tile).
- +6 word: the door's current picture, 0-7 (index into $62FA).

Initial: all closed with picture 0 (bays) or 4 (hatches), except stop 1, which starts with state $80, sequence
4 (closing) and step 0, so it plays the closing sequence on the first ticks. Map offsets: $029A, $0AEA, $3198,
$3967 (bays), $09B2, $14FA, $1EE8, $288A, $1E9A, $2533, $25E8, $30FA (hatches).

**Sequences** ($62D2, $62DC, $62E6, $62F0): first byte = length (8), second = the state when finished, then 8
pictures, one per tick: bay opening 0 0 1 1 2 2 3 3 -> state 1; bay closing 3 3 2 2 1 1 0 0 -> state 0;
hatch opening 4 4 5 5 6 6 7 7 -> 1; hatch closing 7 7 6 6 5 5 4 4 -> 0.

**Pictures** $62FA: 8 pointers to tile patches: byte width - 1, byte height - 1, then the tiles row by row (rows
128 bytes apart in the map). All are 1 by 3 tiles: picture 0 = 8C 8D 93, 1 = E3 E5 E8, 2 = 8C E7 E9, 3 = F8 F9
E9, 4 = 8C 97 93, 5 = E4 E6 E8, 6 = 8C E7 E9, 7 = F8 F9 E9. So a door is a column of three map tiles, picture 0/4
closed and 3/7 fully open.

### Rules (all per tick)

- **F_60B0(d0 = stop, d1 = sequence)**: start a door animation, unless one is running (state bit 7): state =
  $80, sequence = d1 (step is left as it is; it is reset at the end of each sequence); sounds 2 (channel 1) and
  2 (channel 0). Called with sequence 0 for bays and 8 for hatches to open them (F_283C, F_1AAFE), with 4 or
  12 to close (F_31D8), and with 8 by F_3134.
- **F_60EE** (main loop, after F_1D72): first F_6204: every door with state exactly 1 (open) counts down a
  private counter ($61F8 + stop, starts at 32 when first seen open); at 0 the door starts closing (state $80,
  sequence |= 4, the same two sounds). A door not open has its counter cleared. So a door stays open 32 ticks
  and closes by itself. Then F_6188 (an unrelated palette effect at $3EEBA). Then for each animating door:
  if step = length: state = the sequence's final state, step = 0; else picture = sequence[step], patch the map
  (F_614A, only if $25454 is set, i.e. the map is in memory), step + 1. An 8-step sequence therefore takes 9
  ticks (8 pictures and one tick to finish).
- **F_6090** (at start-up, from $25070): patches every door's current picture into the map.

### Using a door (F_283C, rectangle types 19 and, with power, 2)

F_274E (type 19) sends any character other than the player to the wall handler F_28BE; for the player it calls
F_283C and returns "blocked" (moveq #1), so the hatch is always in the way until something else moves him.
F_2818 (type 2) does the same after its power check.

F_283C: centres the player on the rectangle in X (X = (X1 + X2) / 2, also into the candidate position $5C9EE);
finds his zone in the list $2760 (not found: return) -> stop; $1B27D = stop. If the door is open (state 1):
$1D6A is set (the player is in a door sequence: no input, F_0DBE), animation 8, command $81 (a new command:
script for animation 8 direction 1), byte +1 bit 6 (no collisions), and the move is allowed. Otherwise the door
is told to open (F_60B0 with sequence 0 for stops 0-3, 8 for stops 4-11) and the move is blocked. So walking
into the hatch opens it (9 ticks), and the next push once it is open takes him in.

Animation 8 is the "through a door" set of scripts; their ends fire movement events (table $2EB4, event =
script header byte 3 high nibble): event 2 F_31D8, 3 F_3134, 4 F_318E, 5 F_32F2.

- **F_31D8** (event 2, inside the door): command $80. If the door is not closed, close it (F_60B0 sequence 4
  for bays, 12 and $5C9FA = 16 for hatches) and return. When it is closed:
  - **Bay (stops 0-3)**: $1B27E set (the Battlepod is running: the main view calls F_1A9C4 instead of the
    station view, F_A4B0), sound 9 on channel 2, $1D6A cleared, F_7730 (the characters are put away in their
    pool records), the scroll position $4ED8 is saved in $1B298 and set to $70007000, and $8E18 (the player's
    pool record zone) = $29. The Battlepod is another topic; it ends in F_1AAFE (fly to the top of its
    screen, y <= $15, and hold up for more than 56 ticks with the pod facing 0): the station view comes back
    ($4ED8 restored), F_7750 puts the player back, animation 8 command $82 (walk out) with bit 6, and the bay
    door opens again (F_60B0 sequence 0 on $1B27D): he comes back out of the same bay.
  - **Airlock (stops 4-11)**: sound $2F; $5C9FA counts down (set to 16 when the hatch was told to close); at 0:
    $1D6A cleared, command $80, state = flags & $80 (state 0), zone = $27 if Z > 512 else $28 (the outside
    zones), $4EDC = $4ED8, frame $93, $1D68 set (drifting out, F_0CD8), $1D69 cleared, $5C9F6 set (outside
    mode: F_1D72 calls F_1FA8 for the officer, the jetpack controls), thrust cleared, and $10190-$10192 =
    $D2 (oxygen and suit power full).
- **F_3134** (event 3, coming back in, used by the re-entry scripts): bit 6; while $5C9FA > 0: zone 0, count
  down, and at 0 open the hatch (F_60B0 sequence 8). When the hatch is open: command $83, animation 8 (walk in).
- **F_318E** (event 4, back inside): clears $1D6A, $1D68, $5C9FA, bit 6; command $80, animation 3; clears the
  outside thrust ($F494); sound $16 on channel 2; then closes the door (as F_31D8's first branch).

**Re-entry from outside**: rectangle types 20-27 (F_26B6..F_26EE) exist only in the outside zones 39 and 40
(list $4E0A: types 20-22; $4E2A: types 23-27), one per airlock at the hatch's X/Y (type 20 + n is airlock
stop 4 + n). Each accepts the player only if $1D68 is clear (he has finished drifting out) and **$1B27D is that
airlock**: he can only come back in through the airlock he left by (the complaint in Amiga Power). Then: sound
$D, $1D69 set (F_0CD8 lowers him: Z - 4 and Y - 1 per tick until Z is a multiple of 128, then animation 8
command $82 with $5C9FA = 16 and $1D6A, which runs the F_3134 sequence), command 0, thrust cleared, bit 6,
X = middle of the rectangle & ~3, Y = Y2 + 8.

## 3. Rectangle types 13-16: the bulb consoles and game mode 5

### Where

F_27AE (types 13-16): player only (others: wall), and only if his animation & 3 = 0 (facing the console the
right way; animation 0, 4, 8...), else a wall. Then F_1D8C0 with d1 = type - 13 = bulb number, then F_27D0
(clears the key/joystick/button bytes $1698, $169A, $1696, $1697) and returns "blocked".

| Type | Bulb | Zone | Rectangle X / Y |
|---|---|---|---|
| 13 | 0 | 0 BULB ROOM 0 (upper) | 1348..1372 / 388..415 |
| 14 | 1 | 13 BULB ROOM 1 (upper) | 292..324 / 1124..1151 |
| 15 | 2 | 17 BULB ROOM 2 (lower) | 1348..1384 / 388..415 |
| 16 | 3 | 30 BULB ROOM 3 (lower) | 308..344 / 1140..1167 |

F_1D8C0: game mode $B5E8 = 5, $1D862 = bulb number, $BD2C (the click region list's count) = $12, $1A48 = $211,
click mask $B5EA = 8 (only regions with bit 3 respond), sound $1E on channel 2.

### Mode 5 (routine table $63E0 entry 5 = F_1D940; drawing via $AE8E entry 5 = F_1D96C)

The bulb's stabiliser screen: two Lissajous figures, the bulb's (target) and the player's, and two sliders.

**Data.** $1D868: 4 pairs of bytes per bulb: +0 unstable flag (0 = stable, $FF = unstable), +1 heat level
(starts 8). $1D8B0: 4 pointers to the bulb records at $1D870 + 16 * n: +0 phase X, +2 frequency X, +4 phase Y,
+6 frequency Y of the player's figure; +8, +$A, +$C, +$E the same for the bulb's figure. All frequencies start
at 1 (stable).

**Drawing** (F_1DA52 / F_1DA68): each figure is 360 dots: dot i at x = cx + 32 sin(phaseX + i fX), y = 60 + 32
sin(phaseY + i fY) (sine table $1DF04, 360 words of amplitude $4000, angles in degrees mod 360; the scale
is the 16-bit product of the table value and $80); cx = $60 for the player's figure, $E0 for the bulb's. Each
frame both X phases advance by 2 fX (the figures turn). F_1DB12 draws the two slider knobs at y = $6E - 16 f
(columns at byte $48 and $50 of the line); F_1D9A0 draws the heat bar from the level (up to $30 one bar, above
it a second part that blinks with sound $2D every 8 frames); F_12C8C writes the bulb digit into the title and
picks the title text by the unstable flag.

**Input.** Two click regions (mask 8): x 144..160, y 12..108 -> F_1D8FA (sets fX); x 160..176, y 12..108 ->
F_1D902 (sets fY). The value is f = ((max(0, $62 - pointer y) + 8) >> 4) + 1 (pointer y at $169E), so 1 at the
bottom to 7 at the top, and the player's phases are reset to the bulb's phases (+0 = +8, +4 = +$C), so equal
frequencies give identical figures. Leaving the screen is through the common panel buttons (not traced here).

### The bulbs' rule (F_FAF2, called each tick from F_EF48)

- Every tick, for each bulb: unstable = (player fX != bulb fX) or (player fY != bulb fY). When this changes:
  message 4 "BULB n UNSTABLE" (became unstable) or 59 "BULB n HAS STABILIZED" (n spelt ZERO-THREE).
- Every 64 ticks ($3807C & $3F = 0), per bulb: if stable, level - 1, not below 8. If unstable, level + 1 (up to
  72): at 36 message 57 "BEACON n IS OVER HEATING"; at 56 and above message 5 "BULB n APPROACHING MELTDOWN" (each
  time) and $92E set (alarm); at 72 the game ends: "BULB n HAS EXPLODED.", "NEOPLASMIC CHAIN REACTION
  PROCEEDING", ... "BEACON 04532N DESTRUCT ENABLED" (texts at $2386E, sequence at L_1765E).
- Also every 64 ticks, per bulb: a timer ($FC1E, words, starting $100, $230, $240, $176) counts down by 1, or
  by 2 if the bulb room ($FC26: zones 0, 13, 17, 30) has a value of 8 or more in the per-zone table $5D05A
  (presumably the alien infestation of the room); below 0 it restarts at $100 and the bulb gets a new random
  target: (fX, fY) = one of 16 pairs at $FC2E: (6,2) (3,4) (5,1) (2,1) (3,2) (1,3) (4,2) (3,6) (4,4) (6,3)
  (4,1) (4,2) (4,3) (4,6) (2,4) (2,6). (A pair equal to the current setting leaves it stable.)

In plain words: each of the four bulbs drifts out of tune about every 256 x 64 ticks (about 20 minutes; twice as
fast in an infested room); the player must go to its bulb room, push the console, and set the two sliders so
his figure matches the bulb's. Out of tune, a bulb heats one step per 64 ticks; from level 8 it explodes after
64 steps (about 4.9 minutes) and the game is lost.

## 4. Conditional doors: types 2 and 12

Both test $1018C, the first of four system levels at $1018C-$1018F (0 to $D0 = 208; raised and lowered every
8 ticks by F_F258 according to the state of the zones given at $101B6; generator messages 8-10). From the
messages, $1018C is the station's **power level**. The condition is power > $80 (strictly more than 128).

- **Type 2, F_2818** (the four Battlepod bay doors, section 2): player only (others: wall). Clears $5C9FA.
  Power > 128: F_283C (open the bay door, and walk in when open; leads to the Battlepod). Otherwise message 6
  "POWER LEVELS ARE TOO LOW TO DRIVE BATTLEPOD" and a wall (F_28BE).
- **Type 12, F_27EC** (one rectangle, zone 21 DROID FACTORY, X 1028..1032, Y 760..776): player only. Power
  > 128: F_1C9FA: game mode $B5E8 = 4 (the droid construction screen, $63E0 entry 4 = F_1CAAC), click mask
  $B5EA = 1, $BD2C = $10, $B5EB = 1 (first droid slot), sound $A on channel 2; then F_27D0 (clear input) and
  "blocked". Otherwise message 7 "CONSTRUCTION MODULE SHUT DOWN UNTIL POWER LEVELS INCREASE" and a wall.

Messages go through F_1E2F6 (d7 low word = message number, high word = a number for the "," in the text): it
does nothing if d7 equals the last message queued ($1E718), so standing against the door repeats nothing;
otherwise the message joins a queue of up to 16 ($1E6CA) that F_1E204 shows on the status line.

## 5. Types 28-31

- **Type 30 / 31** (F_2A78, F_2A92): the elevator shaft floor, upper (zone 8) and lower (zone 25); section 1.
- **Type 28** (F_25FE): the **cryogenic pods**. There is no type 28 in the static data: the three pods are
  rectangles in zone 6 CRYOGENICS at X 1012..1020, Y 340..348, 356..364, 372..380 ($4EBA, $4EC4, $4ECE), and
  F_1F06A (at start-up, after the door init F_6090, and when officers change) sets each one's type to 28 and
  draws the open pod tiles (table $1F746) if the pod is empty ($1F730 + pod = $FF) or holds the current
  officer ($1F738), otherwise type 0 (a wall) with the closed pod tiles. $1F730-$1F732: which officer sleeps
  in each pod. The handler is for the player: it sets $26B3 (no character blocking, and F_0DBE ignores
  input that tick); unless he is in state 7 or $D, and if he stands still (a latch $26B4 is cleared while he
  moves), it counts 16 ticks ($26B2; sound $D at the start), then: pod = 0, 1 or 2 from the rectangle's Y2
  (348, 364, other), $1F730 + pod = current officer, his state $8D and +3 = 24 (state $D, F_7CFE: stand for
  24 ticks, then F_1F2F2, which switches to another officer), sound 1. So an officer is put to sleep by
  standing still in an open pod for 16 ticks. Waking one (F_1EEBC area) puts him at X 1020, Y 348 + 16 pod,
  Z 896 with message 46 "ACTIVATING CRYO CHAMBER n".
- **Type 29** (F_25E2, also used by 30/31 for the player): passable only in states 5 and 16. No rectangle uses
  it directly.

## 6. Confirmed in the emulator

Scripts build/lifts/test.py (teleport the officer by writing X, Y, Z and zone into $25F3A/$25F54 in
build/states/control.state, hold a joystick direction, log every logic tick, trap at F_1D72) and
build/lifts/peek.py; logs in build/lifts/*.log, pictures build/shots/lifts-*.png.

- **Elevator** (start 798, 776, 896, zone 8, standing still): the wait counter $2A76 counts 1..23, at tick 25
  state $50 ($D0 without bit 7) and the officer walks +X then -Y to the boarding point; tick 29 state 5, X/Y
  803/771, Z 899 (car 896 + 3), zone 34, car flags $C0 (moving, to A, passenger 0). Z then falls 8 per tick
  (891, 883, ...); at tick 141 the car is at Z 0 and he is put off at Z 0, zone 25, command $83 (walks -X out to
  X 768 by tick 150); car flags $DF (at rest at A, empty). 112 ticks of travel as computed.
- **Shuttle** (car 2, start 1004, 360, 896 in the stop 4 rectangle of Cryogenics): same 24-tick wait, walk to
  (992, 336) within 4 (stopped at 996, 344), board at tick 34: rider at car + (-2, +2), zone 36, animation 8
  command $84; the car moves -4 X, +4 Y per tick from (992, 332) and arrives at (588, 736) at about tick 135
  (101 ticks); he is put off in zone 9 (Grav. Control) and walks out (+Y).
- **Battlepod bay** (start 1332, 744 in zone 2, pushing left, power $D0): pushing into the type 2 rectangle
  starts the bay door at tick 4 (state $80, sequence 0); pictures 0 0 1 1 2 2 3 3 on ticks 4-11 (the record's
  picture word shows the value one tick late), state 1 at tick 12; at tick 13 the officer gets state $40,
  animation 8 command $81 and walks +Y 4 per tick to Y 756; at tick 17 the door closes (sequence 4, 9 ticks);
  at tick 26 the door is closed and the officer's record becomes $FF (put away): the Battlepod starts.
- **Bulb console** (start 1340, 400 in zone 0, pushing up): enters the type 13 rectangle at X 1348 facing +X
  (animation 0) and the game mode $B5E8 becomes 5 on that tick.
- Not confirmed: an airlock hatch (the test start at 1028, 824 in zone 4 was blocked before reaching the
  rectangle); its door sequence is the same code as the bay's with sequence 8.
- At run time the idle cars' flags read $FF/$BF (not $3F as in the file) and after an arrival $DF: bits 6 and 7
  belong to other code; the lift logic only uses bits 0-5.
- The rectangle type list at run time includes one type 28 (zone 6, X 1012..1020, Y 340..348): the open cryo
  pod set by F_1F06A.
