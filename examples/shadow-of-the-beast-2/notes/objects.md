# The sprite object and the hero's arms

The one thing drawn as sprites 6 and 7 (the things lying about, and some creatures), and what the hero does with
the item in hand. Addresses are in the play program unless a file is named; file 62's code and tables are at
$4324C. `tools/objects.ts` writes `data/objects/`, `data/objects.json`, `data/missiles.*` and `data/start.bin`.

## The sprite object ($B1A)

| Offset | What |
|---|---|
| +$00, +$02 | x, y (the original's camera values) |
| +$04 | height (lines) |
| +$06 | damage (an item: nonzero while it can be picked up) |
| +$07 | the weapon that cannot hit it (-1: none can) |
| +$08 | the script's place |
| +$0C | the frame (sprite data) |
| +$12, +$14 | its counters (count, wait, loop; count2, wait2, loop2) |
| +$18 | gosub's return |
| +$1C | its death script |
| +$20, +$21 | an item: its number, and set when it is picked up rather than harmful; anything else: +$20 its energy |
| +$22, +$30 to +$32 | removed when the camera is at this x with its y in the range |
| +$24, +$34 to +$36 | a second such place |
| +$26 | removed when its x is this |
| +$28 | frames left of its hit flash (7 on a hit) |

**Spawning** ($6A70, each frame while it is free): the place's table (its address patched into the `lea` at $6A78,
its count less one into the `moveq` at $6A80, its kill flags' address into the `lea`s at $6AD6 and $6C9C, by the
set-up from the table at $469A) and then the place's part of the game's table (entry n at $44680 + (n - 1) x $40: its
first entry patched into the `lea` at $6ABE, its count less one into the `moveq` at $6AC6, from the table at $46EA;
kill flags from $B9C):

| Place | Table | Entries | Kill flags | The game's part |
|---|---|---|---|---|
| Karamoon | $E68C | 2 | $B8D | $44680, 9 |
| the goblins' caves | $DD34 | 10 | $B8F | $448C0, 4 |
| the crags, the hall | $D248 | 3 | $B94 | $44680, 9 |
| Barloom's | $DC40 | 8 | $B96 | $44680, 9 |
| the plains, their east, the pit | $C8E0 | 1 | $B98 | $44A40, 3 |
| the lake | $D6D2 | 1 | $B9A | $44B00, 2 |
| the keep | $E098 | 1 | $B9B | $449C0, 2 |
 Entries of $40 bytes: +0 the kill flag's number; +2, +4, +6 and +8, +$A, +$C two triggers (the camera's x,
and its y from the first up to the second, both included); +$E the definition, copied as $6AE2 does (the first 16
bytes to +0, then +$1C, +$20, +$28, +$22, +$30, +$24, +$34, +$26, +$2A, +$2E), its last 12 bytes also the colours
29, 30, 31, 20, 24, 28 (into the copper lists at $CC4 and $107C, a word every 4 bytes). The search ends at the first
entry with a trigger at the camera's x (the first trigger looked at first): with the camera's y outside that
trigger's range, or the entry's kill flag set, nothing is spawned. $416 keeps the entry's number.

A creature's command object ($6154) starts it too, from a definition: the entry's number (to $416), x and y added to
the creature's, then the rest as a table entry's definition from its +4, the colours into the copper the same.

**Its scripts** ($6B42; a command's word is the distance from $6B42 to its handler):

| Code | Name | Args | What |
|---|---|---|---|
| $000 | call | r | a 68000 routine (`src/ObjectRoutines.ts`) |
| $00C | move | w w | |
| $018, $02A | frame+, frame | w, l | the frame, and its height from the frame's first word |
| $038 | height | w | |
| $03E | goto | r | |
| $046, $052, $078 | count, wait, loop | w, w, r | on its counter +$12, as the creatures' |
| $048, $054, $07A | count2, wait2, loop2 | w, w, r | the same on +$14 (the handlers take the counter from the code) |
| $094, $09E | harmless, harmful | | +$07 = -1 or 0 |
| $0A6, $0B0 | damage, damage0 | w | |
| $0B8 | chase | | a pixel towards the camera + $110, + $62 from its middle |
| $0F8, $10C | gosub, return | r | |
| $11A | message | r | |
| $144 | sound | b b | |
| $15A | kill | | its kill flag (the place's flags + $416) set; gone |
| $16A | vanish | | gone ($6CAC: x 0, frame $515DC, height 0) |
| $17A | yield | | |

At a yield ($6CBC): gone at its places (as vanish, its kill flag left clear); else the hero's box against it: its x less the camera's from $FA
(an item $10A) to $127, its y less the camera's at most $7F ($79 in the air or on a ladder), its bottom at least $52
($5F ducking), and its damage nonzero. Harmful: the hero is hurt by its damage. An item: picked up once a touch ($345).

**Picking up** ($6D74): into the first empty slot ($2AA to $2AD), or the chosen one ($2A9) when all are full; the
chosen slot's item into the hand ($356); effect 3. With the slot empty before: the object is gone, $2B8 counts one
more, the game's kill flag ($B9C + $416) is set. Else what was in the slot is put down there instead: the item's
definition ($44B80, $12 bytes an item: frame, item word, colours) into the object and into the game's entry
($44680 + ($416 - 1) x $40: +$1A, +$22, +$34) for when it comes again.

**Drawing** ($4324C): an item is two attached sprites at the same place (16 colours from 16); anything else two
sprites side by side 16 pixels apart after a word (3 colours each, 29 to 31). On the screen at x - camera x - $91,
y - camera y. Behind the foreground and the hero's sprites, in front of playfield 2.

## The hero's arms ($433DC)

Fire, pressed again for each use ($BB5), uses the item in hand ($356):

| Item | What | Code |
|---|---|---|
| 1 | the mace (`notes/program.md`) | $434AA |
| 2 | blades thrown, up to four, bursting on a hit | $436E2, flying $43C24 |
| 14 | arrows, up to four, vanishing on a hit | $4396A, flying $43F7E |
| 16 | a ring, one at a time, growing as it flies; its hits take 3 energy | $43842, flying $43FF6 |
| 4, 8, 13 / 6, 9, 17, 20 | potions: 35, 40, 40 / 46 energy back, effect 4, the flask flashing | $43BEE, $43BFE, $43BD0, $43BF6 |
| 3, 5, 10, 11, 19 | used at one place, camera and facing: they send a creature's or the object's script on (a door, a gate) | $43B2E, $43B62, $43A9E, $43AE0, $43BA2 |
| 15 | nothing | |

A thrown weapon sets the colours of sprites 2 to 5 (21 to 23, 25 to 27: blades $421 $533 $655, the ring $BCD $47A
$239, arrows $432 $544 $777; the mace $221 $333 $555) and the weapon in use ($357), and holds the hero in his
throwing frame while fire is held ($35C; the frames of the mace's swing). A missile ($35E: four of $C bytes: x, y,
frame, burst count, way) starts at the camera + $128 facing right or + $10A left, at a height for standing,
ducking, in the air and on a ladder; it flies 4 pixels a frame (arrows 5), its picture stepping every third frame
($35A); it is gone beyond $1B2 right or $76 left of the camera or above its line + $41. It hits, in turn, the foe at
$AF6 (not yet described), a creature ($43D84: in mode 0, with energy, not flashing; by the weapon's box) and the
object ($43E1A). Only the weapon in use ($357) flies: swinging the mace stops the others where they are.

Using an item up ($59DC): one fewer ($2B8), its slot emptied, the hand too when it held it. Energy given back
($6EE0): none above 80, at most to 80; the hurt timer starts, without the white.

The mace also hits the object ($43F12): the ball's place against its box, the same as a creature's; a hit takes 1
from +$20 and flashes it 7 frames (effect 11); with none left it is harmless and runs its death script (+$1C).

## The start of play

A new game loads file 53 at $2A8 (`data/start.bin`): the energy (80), the chosen slot (0), the slots (the mace in
the first), the camera, the place.
