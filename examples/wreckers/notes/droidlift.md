# Droids and the elevator (car 0): the queue, boarding, riding, arrival

Topic notes for the remake. Addresses are in the main program (build/game.bin at $7DC, listings/game/*.asm).
"Tick" = one logic tick (one pass of the main loop at $0896, one call of F_1D72). Builds on notes/lifts.md
section 1 (the cars, F_1BFB4, F_796E, F_7E4A, F_1C1C8), notes/droids.md (states, F_9E16, F_9FA2, the off-screen
rotation) and notes/aliens.md (entities $8E16, records $25F30, streaming). "From the code" = read in the
disassembly only; "confirmed" = seen in the emulator (section 9).

Entity = the 16-byte record at $8E16 + 16 id (+1 state, bit 7 = has a character record; +2 zone word, +3 its
low byte; +4/+6/+8 X Y Z; +A/+C map position; +E destination E; +F waypoint F). Record = the 40-byte character
record at $25F30 + 40 r while on screen (+1 state, +2 destination = E, +3 waypoint = F, +5 AI delay, +6 bit 5
axis toggle, +7 command, +8 animation, +$A/$C/$E X Y Z, +$24 zone word).

## 0. Summary in one paragraph

A droid whose next zone towards its destination is 34 ($22, "ELEVATOR") appends its id to the queue at $A4A5
(the tail) and sets its waypoint to $22 + its slot, which is a queue point 16 units apart along -X from
(784, 784) in corridor 4 / 13. There it becomes state 6. Only the queue's **head** ($A4A4) can board, and only
the head or the **second** (when the head byte is empty) acts: if car 0 is at rest at the other deck's end, it
sends the car (flags ^= $30, passenger nibble $E); if the car is at rest at its own end, the second moves the
whole queue up one byte (it becomes the head) and the head walks into the shaft floor rectangle (type 30 upper,
31 lower), whose handler boards it (state 5). The car carries it 112 ticks; on arrival F_1C1C8 puts it off at
the car's X/Y rounded to 4 (on screen: walking -X with collisions off; off screen: 16 units -X of the shaft),
in state 0 with F = $FF, and clears the head byte. Off screen the same happens every 11 ticks (the droid's
rotation slot), except that the head boards directly from wherever it is (no walk into the shaft), the queue
is moved up at boarding, and the rider's position is copied from the car only on its updates. No random number
is drawn anywhere in this machinery.

## 1. The queue $A4A4

### 1.1 Layout

$A4A4-$A4AF, 12 bytes, all $FF at start (game.bin and control.state). $A4B0 onwards is other data.

| Byte | Name | Meaning |
|---|---|---|
| $A4A4 | head (slot 0) | the droid that may board / is riding / $FF |
| $A4A5-$A4AF | tail, slots 1-11 | droids waiting or walking to their queue point, in order, compacted every tick; $FF = free |

The "11 bytes" of lifts.md are the tail (F_1BFB4 compacts $A4A5-$A4AF, 11 bytes). Different routines scan
different lengths (an inconsistency that only matters with 10 or more entries, i.e. never with 10 droids
unless an id is in the queue twice):

| Routine | Scans | For |
|---|---|---|
| F_9E16 / F_9FA2 join (L_9E3C, L_9FC8) | from $A4A5 to the first negative byte, **no limit** | appending |
| F_9E16 / F_9FA2 re-index (L_9EAE, L_A020) | $A4A4-$A4AE (11 bytes) | own slot on arrival at a point |
| F_7D70 / F_8A5E membership (L_7D7E, L_8A6C) | $A4A4-$A4AD (10 bytes) | "am I still queued" |
| F_7D70 / F_8A5E move-up (L_7E24, L_8B12) | copies $A4A5-$A4AE to $A4A4-$A4AD (10 bytes) | $A4AE keeps its value (duplicated) |
| F_1BFB4 tail compaction | $A4A5-$A4AF (11 bytes) | removal and shifting |

### 1.2 Slot -> queue point

The waypoint (+3 on screen / +F off screen) of a queued droid is $22 + slot, an index into the door point
table $A1D0 (4 bytes per entry, X and Y words):

| Waypoint | Slot | Point (X, Y) |
|---|---|---|
| $22 | 0, the head | (804, 770): inside the shaft floor rectangle 796..806 / 768..774 |
| $23 | 1 | (784, 784) |
| $24 | 2 | (768, 784) |
| ... | k | (800 - 16 k, 784) |
| $2C | 10 | (640, 784) |
| $2D | 11 | (1292, 344): this is zone 0's first patrol point ($A284), past the end of the table (never reached with 10 droids) |

The points are the same X/Y on both decks (corridor 4, zone 8, X 600..956 Y 752..788 upper; corridor 13, zone
25, X 616..956 lower); the droid keeps its own Z. Zone 8's and 25's door point is (816, 776).

### 1.3 Adding (joining)

Only in the walk routines, when the waypoint is negative ("compute the next zone") and the zone graph
(F_9EE6 on screen with record +$24 / +2, F_A04E off screen with entity +2 / +E; lists $A16B upper, $A19D lower)
returns $22, which happens when the destination is on the other deck (droids.md 3.2):

    slot = 1 + (number of bytes from $A4A5 up to the first negative one)
    queue[$A4A4 + slot] = id          ; appended to the tail, never to the head
    waypoint = $22 + slot             ; F_9E16: record +3; F_9FA2: entity +F

There is no check for a full queue or for the id being in the queue already. The next zone is $22 straight
away from the zones adjacent to it in the graph: upper 4, 8, 9; lower 21, 25, 26 (the lists hold "08 22 09",
"22 04", "19 22 1A", "15 19 22"; from 4 and 9 (21 and 26) the droid goes to its queue point directly, not
through corridor 4's door point). From any other zone of the deck the route first leads to one of those.

The droid then walks to its point: on screen F_7F56 with tolerance **1** (waypoint >= $22; 4 otherwise), one
axis at a time, 1 unit a tick; off screen F_8BB8, 16 units an update (X first when the target X is larger
than the droid's X, else Y first; an axis within 16 snaps).

### 1.4 Arriving at a point (both walk routines)

When the point is reached (on screen within 1 on both axes; off screen both axes snapped) and the waypoint is
not the destination zone:

    if waypoint >= $22:
        search $A4A4..$A4AE for the id
        found at slot s:  state = 6, waypoint = $22 + s     (on screen also command stop)
        not found:        state = 0 (off screen only for ids <= 10), waypoint = $FF   (re-plan; on screen
                          F_9E16 recurses at once and so joins the tail again in the same tick)
    else waypoint = $FF (next zone next time)

So a droid always ends up standing at the point of its current slot: when the queue is compacted its stale
waypoint takes it to the old point, the re-index there gives the new slot, and it walks on to the new point.
(Confirmed in on2: this two-step walk is how droids "move up" the line.)

### 1.5 Removal, compaction (F_1BFB4, first half, every tick, before any AI)

At the start of F_77C0, before the cars move:

1. **Head.** d1 = $A4A4. If negative: $A4A4 = $FF. Otherwise the droid's state is read: from its entity
   (+1) if off screen; if the entity is on screen, from its record found by F_7FD0 (records 0-10 whose +1 is
   below $20 and whose +0 = id; not found -> clear). The head is **kept only if state & $1F is 5 (riding) or 6
   (queued)**; otherwise $A4A4 = $FF.
2. **Tail.** For each byte of $A4A5-$A4AF in order (d0 = 10 .. 0), with a write pointer starting at $A4A5:
   - $FF: skipped.
   - on screen: the record is looked up (F_7FD0); not found -> **dropped**; found: entity +F = record +3
     (the waypoint is copied to the entity) and the record's state is used.
   - state & $1F = 6: kept. State 0 with entity +F > $21 (walking to a queue point): kept. Anything else
     (another state, or state 0 walking somewhere else, e.g. after a new order, which sets F = its own zone):
     **dropped**.
   - kept bytes are written at the write pointer, which advances.
   Then the rest of $A4A5-$A4AF is filled with $FF. If all 11 were kept (the counter goes negative), the code
   flashes COLOR00 ($DFF180 = $FF0 / $0F0) 65536 times and then, because the fill counter is -1, writes 65535
   $FF bytes from $A4B0 on: a debug trap that wrecks memory. Unreachable with 10 droids unless an id is queued
   twice.

So: a droid leaves the queue as soon as it is no longer in state 6 (or 0 on its way to a point): given a new
order, shot dead, shut down, floating (gravity), out of control, taken by the medic, etc. The head byte is
also cleared by F_1C1C8 when a droid is put off (section 5) and by nothing else.

### 1.6 "First or second", and moving up

F_7D70 (on screen) and F_8A5E (off screen) act only for the head or for the second ($A4A5) when the head byte
is negative. The second, when the car is at rest at its own deck's end, copies $A4A5-$A4AE onto $A4A4-$A4AD:
it becomes the head and everyone moves up one byte. The head byte is otherwise never filled.

## 2. F_1BFB4, second half: car 0 and the player

(The general car loop is in lifts.md; here what matters for the droids.)

- Car 0 at rest and empty (flags bit 4 set, nibble $F) **follows the player** (end A if the officer's map y
  $25F42 > 1144 (lower deck), else end B; flags ^= $30) **only if** $5CA01 is set **or** both $A4A4 and $A4A5
  are negative (`move.b $A4A4,d3; and.b $A4A5,d3; bpl skip`). So while a droid is head or second, the empty car
  stays where it is.
- A car at rest with nibble $E (sent for a droid) is neither followed nor steered: it waits (for ever if no
  droid comes; the player can claim it, below).
- Moving with nibble $E: moves as usual; on arrival F_1C1C8 sets bit 4 and keeps $E (no passenger).
- The player steers only with nibble 0 (himself aboard).

The player's flags:

| Flag | Set | Cleared | Effect on droids |
|---|---|---|---|
| $5CA00 | L_297C: the officer in stop 0/1's rectangle (the elevator doorway, X 788..804 Y 772..780), each tick | at the start of F_1D72 every tick; at 24 ticks if the car has a passenger | F_7D70/F_8A5E do nothing (walk on). Because it is cleared at the start of F_1D72 and set during it, the AI of the next tick sees the previous tick's value |
| $5CA01 | L_297C after 24 ticks standing still in the doorway, if car 0's nibble is $E or $F (also sets the nibble to $F: **a car sent for a droid is claimed by the player**) | F_796E when the officer boards; F_8884 for entity 0; L_297C when the car has a passenger (nibble < $E) | F_7D70/F_8A5E do nothing; the car follows the player whatever the queue |
| player state & $1F = $10 (boarding any lift) | | | F_7D70: nothing. F_8A5E: jumps to **F_9E16 with the entity** (bug, 6.3) |

$5CA01 stays set if the officer calls the elevator and then walks away before boarding: until he next boards
car 0, no droid can use it and the car keeps following him (from the code).

Boarding through the shaft rectangle (F_2A78/F_2A92) checks neither flag: once the head has been told to go
(+3 = $22), it boards the moment it steps into the rectangle with the car at rest at its end.

## 3. State 6 on screen: F_7D70 (every tick, from F_78AA, unless +5 delay or combat)

    id = record +0
    if id not in $A4A4..$A4AD:  state = 0, +3 = $FF, F_9E16 (re-plan: joins the tail again)   ; return
    if id != head and id != $A4A5: F_9E16 ; return                 ; walk to / stand at its point
    deck = $10 if Z (+$E) < $180 else $30                          ; lower needs end A, upper end B
    car = car 0 flags ($1C401)
    if car bit 4 clear (moving): F_9E16 ; return
    if id != head and head >= 0: F_9E16 ; return                   ; second waits behind a real head
    if $5CA00 or $5CA01 or (player state & $1F) = $10: F_9E16 ; return
    if car & $30 == deck:                                          ; at rest at this deck
        +3 = $22                                                   ; go for the shaft point (804, 770)
        if id != head: $A4A4..$A4AD = $A4A5..$A4AE                 ; move up (it is now the head)
        F_9E16 ; return
    else:                                                          ; at rest at the other deck
        car flags = (flags ^ $30) & $F0 | $E                       ; sent for a droid (moves from next tick)
        command = $80 (stop) ; return                              ; no F_9E16 this tick

Notes:
- The passenger nibble is not tested before sending: a car at rest is always empty ($F) or $E (F_1C1C8).
- F_9E16 is what keeps a queued droid in place: with +3 >= $22 it walks to the point within 1 and there sets
  state 6 and +3 = $22 + slot again (command stop when there).
- With +3 = $22 the head walks to (804, 770) within 1; the shaft floor rectangle is 796 < X <= 806,
  768 < Y <= 774, so it is entered before or at the point.
- Combat (F_18A96) runs first in states 0, 1, 6: a queued droid with an alien in line shoots and skips F_7D70
  that tick.

## 4. Boarding

### 4.1 On screen: the shaft floor (rectangle types 30/31, F_2A78 upper zone 8, F_2A92 lower zone 25)

Rectangles 796..806 / 768..774 (lifts.md). They are tested during movement (F_1D72 -> F_23FE -> F_24F4),
while F_1D72 has set bit 7 of the record's state for the duration of the move (so state 6 reads $86, state 5
reads $85). Player (id 0): F_25E2 (passable only in states 5 and 16). Anyone else:

    a4 = rider record $1C388 (upper, car 0 going to A) / $1C394 (lower, going to B); d1 = $20 / 0 (end B / A)
    state $85 (riding): allowed
    state $86 (queued):
        id != head: F_28BE (a wall for a droid: toggles +6 bit 5, blocks)
        car at rest and (flags & $20) == d1:
            car flags = (flags ^ $30) & $F0 | (id & $F)    ; moving to the other deck, passenger = id
            +3 = 0 (car number), state = $85, animation = a4+8 (2), command = a4+9 ($80),
            zone = a4+6 ($22), +5 = 0 ; allowed (the step is taken)
        else: +5 = 0, command $80, blocked
    any other state: L_2D04 (the generic "wall" handler: turns the character back, +5 = 10)

F_1D72 then clears bit 7: the record's state is 5. The head byte stays = the rider (state 5 is kept by
F_1BFB4). F_796E (state 16) is **never** used by droids: it would board only a character whose state reads
$86 while F_77C0 runs it, which a state-16 character never does; no code gives a droid state 16.

### 4.2 Off screen: F_8A5E (state 6, the droid's update, once every 11 ticks)

Same tests as F_7D70, with the entity (Z = +8, 10-byte membership search), and F_9FA2 instead of F_9E16 in
every "walk on" branch, except the player-boarding branch (6.3). At its own deck's end:

    F = 0 (car number), state = 5, zone = $22
    $A4A4..$A4AD = $A4A5..$A4AE                                    ; always: removes a head, or makes the second head
    car flags = (flags ^ $30) & $F0 | id                           ; leaves at once (F_1BFB4 runs later this tick)

No walk into the shaft: it boards from wherever it stands (normally its queue point; the head will have walked
to (804, 770) on its earlier updates). Its position does not change until its next update (F_8B44).

Consequence: when the head boards off screen, the old second is now the head **while the car is busy**; F_1C1C8
then clears $A4A4 when the rider is put off, which throws that droid out of the queue; on its next update it is
not found (state 0, F = $FF), re-plans and joins the tail again (slot 1 if the tail is empty), walks to (784,
784), and from there sends the car back. When the head boards on screen the head byte is not moved up, so the
second simply waits until the arrival clears it.

### 4.3 State $10 off screen: F_8884 (the player only)

The zone list $887A (10 bytes: 08 19 04 0B 06 09 15 1C 17 1A, the zone of each stop 0-9) gives the stop for
the entity's zone; then, with the stop table $7946, **if the head $A4A4 is negative** and the car is at rest at
the stop's end: (entity 0: $5CA01 cleared) car flags ^= $30 with nibble = id, F = lift number, zone $22, state 5.
Droids never have state $10 (no code sets it for them), so this is the officer boarding while his record is put
away (map/info screens). The test on $A4A4 means a queued droid's head has priority even over him.

## 5. Riding and arrival

### 5.1 Riding

- On screen, state 5, F_7E4A every tick: X, Y, Z = car + rider record offset (car 0: 0, 0, +3), zone = $22,
  animation 2 command $80 while frame < 12. No sound for droids (the hum is for id 0). Character blocking skips
  state $85 riders; F_1D72 still runs its script (stand).
- Off screen, state 5, F_8B44 on its update (every 11 ticks): entity X, Y, Z and map position = the car's
  (no rider offset: Z = car Z, not +3).
- F_851A (off-screen attrition, alien kills) skips states 4-7: a queued or riding droid off screen neither
  fights nor is hurt by aliens.
- Streaming mid-ride: the record is released (F_7582) when the car takes it out of view: F_7768 writes state 5,
  zone $22, E, F = +3 = 0, X/Y/Z (car + 3 in Z). It is taken back (F_74EE/F_75D8) when its entity's map
  position comes into view; the record gets state 5, +3 = F = 0, animation & 3, command $80, and F_7E4A places
  it on the car again from the next AI pass.

### 5.2 Arrival, F_1C1C8 (car 0 reaches its end; called inside F_1BFB4)

The car is snapped to the end (Z 0 or 896). Nibble n = the rider:

- **Entity not on screen** (entity +1 bit 7 clear): entity state 0, zone 0, F = $FF; X = car X & ~3 = 800,
  Y = car Y & ~3 = 768, then moved by the arrival command's direction (rider record +$B = $83, & 3 = 3: **X - 16**,
  so X = 784); Z = car Z (0 or 896); map position = the car's (+A/+C, as computed last tick: stale by one step
  of 8 in Z; it is recomputed on the droid's next update); F_87BE sets the zone from X/Y/Z: (784, 768) is in
  zone 8 (upper) or 25 (lower). Because +0 is non-zero, $A4A4 = $FF.
- **Entity on screen**: the record is searched **among records 0-7 only**. Found: state $40 (state 0 + bit 6 =
  no collisions), +3 = $FF, animation = rider +$A (2, facing -X), command = rider +$B ($83, walk -X), zone
  word +$24 = 0 (recomputed after the next step), +5 = 5 (no AI for 5 ticks), X = (car X + 0) & ~3 = 800,
  Y = 768, Z = (car Z + 3) & ~$F = 0 or 896; $A4A4 = $FF.
  Not found (the droid is in record 8, 9 or 10): nothing is done to it and $A4A4 is not cleared (bug, 6.2).
- Then the car: nibble $F, bit 4 set: at rest and empty.

What happens next:
- On screen (confirmed): the first -X step is taken in the arrival tick itself (F_1D72 runs after F_77C0), so
  X goes 800, 799, ... 795; the AI is skipped on the arrival tick and the 4 after (+5 = 5 is decremented by
  F_78AA in the same tick), then F_9E16 with +3 = $FF re-plans from zone 8/25 (to the corridor's door point
  (816, 776), or straight to the next zone's door point when that zone is adjacent to $22, e.g. 21 from 25).
  Bit 6 (collisions off) is cleared by event 7 (F_30E4) at the end of the first script cycle after that (in the
  run: the 2-tick turn script, 7 ticks after the arrival).
- Off screen: on its next update (rotation slot), F_9FA2 with F = $FF re-plans from zone 8/25.
- The order E is unchanged throughout (a new order during the ride only changes E).

## 6. Bugs and oddities to reproduce (or not) on purpose

1. **Sent car claimed by the player**: L_297C turns nibble $E into $F at 24 ticks and sets $5CA01.
2. **Arrival on screen for records 8-10**: F_1C1C8 searches records 0-7. A droid riding in record 8-10 is not
   put off: the car becomes empty but the droid stays in state 5 on car 0 (F_7E4A keeps placing it on the car
   wherever the car goes), and the head byte stays = this droid in state 5, so F_1BFB4 keeps it: **the queue is
   blocked for good** and the idle car no longer follows the player (only $5CA01 moves it). Needs 8 or more
   characters on screen at once (records are given lowest first). From the code.
3. **F_8A5E with the player boarding** (player state & $1F = $10, $5CA00/$5CA01 clear, car 0 at rest, the
   droid head or second): it jumps to F_9E16, the on-screen walker, with a0 = the entity. Reading the code: +2
   (zone high byte, 0) is compared with +$25 (a byte of entity id+2); normally different; +3 (zone low byte,
   8 or 25) is positive, so it "walks" to door point [zone] = (816, 776) comparing against +$A (map x, about
   2000): the X axis is never within 4, so F_7F8E returns command 3 and F_9E16 writes 3 | $80 into +7, **the low
   byte of the entity's Y**: Y becomes (Y & $FF00) | $83 = 899 on these decks. The droid jumps to Y 899 (outside
   the corridor; F_87BE finds no zone and keeps 8/25), and F_9FA2 walks it back on later updates. Happens when
   the player is in state $10, i.e. walking to a **shuttle's** boarding point (the elevator's boarding is
   covered by $5CA01), on the droid's update tick. From the code.
4. **$5CA01 left set** when the officer calls car 0 and walks away (2): droids are locked out until he rides.
5. **Off-screen boarding moves the queue up while the car is busy**, and the arrival then clears the new head
   (4.2): the second droid re-joins the tail and needs a full round trip of the car.
6. Unbounded join scan, and 10 / 11-byte search mismatches (1.1); the overflow debug trap (1.5). Unreachable
   with 10 droids unless an id gets into the queue twice.
7. droids.md 3.2's "approached 24 units short in X" (F_8BB8: target X - 24 when +3 = $22) tests the
   **entity's** +3, which is the zone's low byte, not the waypoint: only a droid in zone 34 (riding) qualifies,
   and riders are not walked. Dead in practice.

## 7. Timings

- Car 0: 8 units a tick, 112 ticks between the decks (lifts.md). A car sent or boarded by a droid starts moving
  on the next tick when it happens on screen (F_7D70 and F_2A78 run after F_1BFB4), on the same tick when off
  screen (F_8A5E runs in F_83DE, before F_77C0). Confirmed both ways.
- On screen the arrival (F_1C1C8, inside F_1BFB4) and the second droid's F_7D70 run in the same tick, so a
  waiting second sends the car back in the very tick the first is put off (confirmed, on2). Off screen the
  second reacts on its next update (0-10 ticks later).
- Round trip for a second droid on the same deck: 112 (first ride) + up to 11 (its update) + 112 (car back) +
  boarding; 243 ticks between boardings off screen in off2; on screen in on2, 251 (134 -> 385), including its
  walk from (784, 784) into the shaft (about 27 ticks: Y 783 -> 771, then X 783 -> 797).
- On screen from the queue point (785, 783) to boarding: 25 ticks (12 Y steps, then X to 797, the first X
  inside the shaft rectangle).
- Off-screen droid updates: entity id = $74EA, which counts 1 a tick, 0-10: droid i is updated on ticks with
  $74EA = i, once every 11 ticks (aliens.md / droids.md). An extra update (F_840E) happens when streaming on is
  refused because the record would overlap another character (F_75D8, up to 1 retry per tick: $7718).
- On screen: every tick; walking 1 unit a tick.

## 8. Random numbers and order within a tick

No routine of the elevator machinery calls the generator F_D704 ($D71A): F_1BFB4, F_1C1C8, F_7D70, F_8A5E,
F_9E16, F_9FA2, F_9EE6/F_9F3A, F_8BB8, F_7F56, F_2A78/F_2A92, F_7E4A, F_8B44, F_8884 draw nothing. What changes
the sequence of draws is only indirect: a droid in state 5 or 6 off screen skips F_851A's fight (which draws
one number per update when its zone has an alien in state 2/3 and its model fights), so queueing/riding removes
those draws.

Order of a tick (main loop $0896): $3807C += 1; F_0ADA (input); F_D3B0 (waves, draws); F_7582 (release
records out of view); F_74EE (take entities into view; may run F_840E as an extra update); F_83DE: six aliens
(F_8722, draws), then $74EA += 1 and F_840E for entity $74EA (F_8A5E / F_9FA2 / F_8B44, then F_851A, F_87BE,
F_8468); F_77C0: **F_1BFB4** (queue maintenance, then the five cars: follow, steer, move, arrival F_1C1C8),
then records 0-10 (F_18A96 combat, F_78AA state routine: F_7D70, F_9E16, F_7E4A ...), then the aliens
(F_7FF4); F_1D72 movement (rectangles: F_2A78/F_2A92 boarding); F_17D3E projectiles; F_60EE doors; ...

## 9. Confirmed in the emulator

Script tools/droidlift.py (scenarios set up from build/states/control.state by writing the droids' entities as
an order does: state 0, F = own zone, E = destination; the officer teleported by writing record 0), traps at
the main loop top ($0896) to log every tick, plus traps on F_7D70, F_8A5E, F_2A78/F_2A92, F_8B44, F_8884,
F_796E, F_7E4A, F_9FA2, F_1C1C8 and F_D704 (random, with the caller). Logs build/droidlift/<scenario>.log
(tools/droidlift_digest.py prints only the changes), screenshots build/droidlift/<scenario>-<tick>.png every
8 ticks for the on-screen cases. "t" below = ticks from the start of the run.

- **off1** (officer far away in zone 6; droid 1 in zone 4 at (1000, 760, 896) ordered to zone 21): updates
  every 11 ticks (t7, 18, 29, ...). It walked to zone 4's door point (1008, 712) (F = 4), F = $FF (t29), then on
  t40 the next zone was $22: appended at $A4A5 (queue ff 01), F = $23. Off-screen walk to (784, 784): target X
  smaller, so Y first, 16 a step, the snapping axis and the other in one update ((1008, 776) -> (992, 784));
  arrival at t227: state 6, F = $23. Next update t238, F_8A5E: second with an empty head, car 0 at rest at B
  ($3F): queue moved up (01 ff ...), state 5, zone 34, F = 0, car flags $01 and the car **moved in the same
  tick** (Z 888). The entity stayed at (784, 784) until its next update, then took the car's position (803, 771,
  car Z) each update. Arrival t349 (112 ticks): entity state 0, zone 25, F = $FF, **(784, 768, 0)**, queue all
  $FF; the empty car then went back up to the officer's deck at once. Next update: F = $15 (zone 21 straight
  from 25), walked X first (800, 816, ...); zone 21 at t469, state 1 on the next update t480 (the zone is
  recomputed after the move; the "zone = E" test is at the start of the update).
- **on1** (officer at (760, 776, 896) in corridor 4; droid 1 from (900, 776) in zone 8): taken on screen at t31
  (X 852), walked -X 1 a tick to zone 8's door point (816, 776) within 4 (stopped at 820, t63); next tick
  appended (ff 01), +3 = $23, walked Y first to 783 then X to 785 (within 1 of (784, 784)); state 6 at t108;
  t109 F_7D70: second, empty head, car at B: queue moved up (01 ff), +3 = $22; walked Y to 771 then +X; at X
  797 (t134) it stepped into the shaft rectangle: F_2A78 with the record state reading $86 boarded it: car $81
  (bit 7 = the view bit), record state 5, +3 = 0, zone 34, command $80; F_7E4A then held it at car + (0, 0, 3)
  each tick (891, 883, ...). The head byte stayed 01 during the ride. The record was released at t159 (Z 707,
  out of view): entity state 5, zone 34, F = 0, Z 707; F_8B44 then copied the car (Z 688 at t161, no +3).
  Arrival t246 off screen as off1. Screenshots: on1-0112.png (droid on its way to the shaft beside the officer),
  on1-0144.png (the droid going down the shaft below the floor).
- **onlow** (officer in corridor 13 on the lower deck; droid 1 upper, off screen): the empty car left B for A at
  once (follows the officer; queue empty). The droid queued off screen (state 6 at t84, slot 1); t95 and t106:
  car moving, F_9FA2 only; car at rest at A at t114; t117 F_8A5E: car at the other end -> flags $AE (nibble
  $E, to B), moving in the same tick (Z 8); car at B at t228 with flags $BE (at rest, $E kept); t238 boarded
  directly from (784, 784), queue 01 ff. Streamed on screen during the descent at t338 (record state 5, +3 =
  0, Z = car + 3). **Arrival on screen** t349: record state $40, +3 = $FF, command $83 animation 2, +5 = 5, X/Y
  (800, 768) and the first -X step in the same tick (799), zone 25 after that step; queue ff. The AI was
  skipped on the arrival tick and 4 more (+5 4..0), then F_9E16 gave +3 = $15 (zone 21's door point), the
  droid turned (command 1, 2 ticks without moving) and walked +X from 795; state bit 6 (no collisions) was
  cleared at t356, at the end of the turning script (event 7).
- **off2** (two droids off screen, both in zone 8, to zones 21 and 26): droid 1 queued and boarded at t95
  (queue 01 ff); droid 2 reached the door point then joined at t96 behind a riding head: **slot 1** (01 02),
  F = $23; state 6 at t107; it waited (head non-negative). Car arrival t206: head cleared (ff 02); droid 2's
  next update t217: car at the other end -> sent ($2E, moving the same tick); car back at B t328 ($3E);
  t338 droid 2 boarded (02 ff); arrival t449 at (784, 768, 0). The second droid needed the full round trip:
  243 ticks between the two boardings.
- **on2** (the same two droids, the officer watching corridor 4): droid 1 slot 1 (+3 $23), droid 2 slot 2
  (+3 $24, point (768, 784)). At t109 droid 1 moved up (01 02); droid 2, still walking to its old point
  (768, 784), reached it at t145, was re-indexed to slot 1 (+3 $23) and walked back to (784, 784) (the two-step
  move-up of 1.4). Droid 1 boarded at t134 (F_2A78); droid 2 waited behind the riding head. At the arrival
  (t246) F_1C1C8 cleared the head and **in the same tick** droid 2's F_7D70 sent the car ($AE); the car began to
  move on the next tick. Car back at B t358 ($BE); the same tick droid 2 (now second with an empty head)
  moved up (02 ff) with +3 = $22, walked Y then X and boarded at X 797 at t385; arrival t497 off screen.
  Screenshot on2-0120.png: droid 1 at the shaft, droid 2 behind it in the corridor.
- **Random numbers**: over all five runs every F_D704 call came from the wave code ($D488, $D4D8, $D53C,
  $D548, $D5E2, i.e. F_D3B0/F_D4CC); none from any elevator, queue or droid routine.

Not exercised in the emulator (from the code only): the player-flag lockouts ($5CA00/$5CA01, the claim of an
$E car), the off-screen boarding of the head while a second waits (head moved up while the car is busy, 4.2),
F_8884, the record 8-10 arrival bug, the F_8A5E/F_9E16 entity bug, the overflow trap, and droids dropped from
the queue by new orders or state changes.

## 10. Mapping onto the remake

remake/src/droids.js `walk()` hands over to `elevator()` when the waypoint is 34, and `offScreen()` teleports to
the other lobby. To be faithful:
- keep a 12-byte queue array (head + 11) shared by droids.js and lifts.js;
- `walk()`/`aliens.travel()` on getting next zone 34: append to the tail, waypoint = 34 + slot; tolerance 1 for
  waypoints >= 34; on reaching the point re-index (state 6) as 1.4;
- a QUEUE state handler (on screen F_7D70, off screen F_8A5E) as 3 and 4.2;
- Lifts.tick(): run the queue maintenance (1.5) first; the idle-follow condition for car 0 (2); a passenger
  nibble that can be a droid id or "sent" ($E); arrival as 5.2 for a droid record or entity;
- the shaft rectangles (types 30/31) as 4.1 in the droids' movement (currently the remake has no droid-side
  handler for them).
