# Creatures

The things that move in the world besides the hero, and how they fight. Addresses are in the play program (disk 1
at $73B80, run at $256) unless a file is named. `tools/creatures.ts` reads them from the game's memory in each place
(the emulator's save states) and writes `data/creatures/<place>.png` and `data/creatures.json`.

Two kinds move about: the creatures (twelve slots, drawn into playfield 2) and the sprite object (one, drawn as
sprites 6 and 7: the things lying about, and some creatures; not yet described here).

## The slots

Twelve slots of $7A bytes from $466. A slot is free when its x is 0.

| Offset | What |
|---|---|
| +$00, +$02 | x, y: the original's camera values. On the screen at x - camera x - $100, y - camera y |
| +$04, +$06 | the frame's width (bytes: 8 pixels each) and height (lines) |
| +$08 | damage: what touching it takes from the hero's energy (0: none) |
| +$09 | mode: 0 hittable, 1 not hittable, -1 frames without a header (raw) |
| +$0A | energy: hits it takes |
| +$0B | flash: frames left of its hit flash (4 on a hit; drawn solid at 3 and above) |
| +$0C | the script's place (where it goes on next frame) |
| +$10 | the frame's address |
| +$14 | its death script |
| +$18 | a drawing flag (set: drawn with its mask over what is there; the commands flag0, flag1) |
| +$1E | a message, shown when the hero comes near ($2ACA) |
| +$22, +$72 | further scripts set by the commands talk and special |
| +$54, +$58 | the return addresses of gosubB and gosubA |
| +$5C, +$5E | the counters B and A (count, wait, loop) |
| +$60 | its kill flag's number: the flag at $B5C + n is set when it is killed, and a creature whose flag is set is not spawned again |
| +$62, +$6A | a camera x and y range ($6A lo, $6C hi) where it is removed; +$64, +$6E a second |
| +$66 | removed when its x is this |
| +$68 | set: it follows the ground (as the hero does, from its frame's foot) |
| +$76 | its touch script: switched to when it touches the hero (0 none, -1 none but still harmful once) |

## Groups: spawning by the camera ($5B04, at the end of each frame)

Each place's set-up patches the spawner with its table's address (the `lea` at $5B04: $AC00 Karamoon, $AA00 the
crags, $A300 Barloom's, $A800 the goblins' caves, $AC00 the plains, $D0D2 the lake, $E036 the keep) and its count
less one (the `moveq` at $5B0A). The table is a chain of groups:

| Offset | What |
|---|---|
| +$00, +$02, +$04 | first trigger: camera x equal to this, camera y from +$02 up to (not including) +$04 |
| +$06, +$08, +$0A | second trigger, the same |
| +$0C | n, the group's creatures |
| +$0E | the first slot they go into (each next one $7A on) |
| +$12 | playfield 2's colours 10 to 15, copied into the copper when the group spawns ($5BE8; with $2C8 negative one more word first, for colour 9) |
| +$1E | n creatures of $3C bytes |

The next group follows at +$1E + n x $3C. A creature goes into its slot only when the slot is free and its kill
flag is clear. A creature's 60 bytes:

| Offset | Goes to the slot's | What |
|---|---|---|
| 0 | +$60 | kill flag number |
| 2, 4 | +$00, +$02 | x, y |
| 6, 8 | +$04, +$06 | width (bytes), height |
| 10, 11 | +$08, +$09 | damage, mode |
| 12, 13 | +$0A, +$18 | energy, drawing flag |
| 14, 18, 22, 26 | +$0C, +$10, +$14, +$76 | script, frame, death script, touch script |
| 30, 34, 38, 42 | +$1A, +$1E, +$22, +$72 | ?, message, talk, special |
| 46, 48 | +$62, +$6A | removal: camera x, y range |
| 52, 54 | +$64, +$6E | removal: a second |
| 58 | +$66 | removed at this x |

The command spawn ($60D6) copies the same 60 bytes into a slot, x and y relative to the spawner.

## The scripts ($5E66)

Each frame, for each slot in use, the interpreter runs its script from where it stopped until a yield ($622A) or a
command that ends it. A command is a word: the distance from $5E82 to its handler. "r" is a word giving an address
relative to the command's own.

| Code | Name | Args | What |
|---|---|---|---|
| $000 | call | r | runs the 68000 routine there, then goes on |
| $00C, $012 | flag0, flag1 | | clears or sets the drawing flag (+$18) |
| $01A | move | w w | x += first, y += second; then, with ground following, onto the ground |
| $02C | frame+ | w | frame address += w (and the size from its header, mode 0 or 1) |
| $044 | frame | l | frame address = l (and the size from its header) |
| $058 | size | l | width and height = l (for raw frames) |
| $05E | goto | r | |
| $066, $068 | countA, countB | w | counter A (+$5E) or B (+$5C) = w |
| $10C, $10E | waitA, waitB | w | yields w frames on counter A or B, then goes on |
| $132, $134 | loopA, loopB | r | counter - 1; while not 0, goes to r |
| $14E, $158 | ground1, ground0 | | ground following on, off (+$68) |
| $160, $16A | damage, damage0 | w | the damage it does (+$08) |
| $172, $17C, $1A6 | mode1, mode0, mode-1 | | the mode (+$09) |
| $184, $194, $19C | touch, touch0, touchOnce | r | the touch script (+$76): r, none, or -1 |
| $1B0 | energy | w | its energy (+$0A) |
| $1BA, $1CA | talk, special | r | sets +$22, +$72 |
| $1DA | score | w | adds to the score ($2A0C on $2B4) |
| $1EA | chase | | moves 1 pixel in x and in y towards the hero's place (camera + $192, + $60) |
| $232, $234 | gosubA, gosubB | r | saves the next command's place in +$58 / +$54, goes to r |
| $246, $248 | returnA, returnB | | goes back there |
| $254 | spawn | w r | puts the creature defined at r into the slot at $466 + w (when its kill flag is clear) |
| $2D2 | object | r | starts the sprite object from the definition at r |
| $332 | messageNear | r | shows the message at r when the hero is near ($2ACA) |
| $336 | message | r | shows the message at r |
| $36E | sound | b b | asks for a sound: the request byte of channel b (from $BC6) = b (an effect: $80 + its number) |
| $396 | kill | | sets its kill flag and frees the slot |
| $3A2 | killed | | sets its kill flag and goes on |
| $3A8 | yield | | stops for this frame (below) |

At a yield the slot keeps its place; with a message (+$1E) and the hero near, the message is shown once; the slot is
freed when its x is +$66, or when the camera is at +$62 (with its y in +$6A to +$6C) or +$64 (y in +$6E to +$70); and
it is drawn when on the screen (x - camera x under $220, its right edge over $FF; y - camera y under $C0, its bottom
over 0).

## Frames

A frame (mode 0 or 1) is a header of three words (width in bytes, height, foot) and four planes of width x height
bytes each: three of colour, then the mask. Where the mask is set the creature shows colour 8 + the three planes'
bits, in playfield 2 (colours 8 to 15: 8 shows black, 9 the sky's colour of the row, 10 to 15 the group's).
Mode -1 frames have no header (the size from the command size); a creature drawn with no energy left in mode -1 has
its frame's lines interleaved (two planes then the mask a line).

## The hero and the creatures

- **Touch** ($667A, after all are drawn). The hero's box against the creature's: the creature's x - camera x from
  $18A less its width in pixels up to $196, and its y - camera y from $52 (ducking $5F) less its height up to $7F
  ($79 in the air or on a ladder). On a touch, with a touch script (not -1) and damage, its script becomes the touch
  script. With damage and the hurt timer ($418) clear, the hero loses that much energy ($6E56, which sets the timer
  to 4 and asks for the hurt effect); a creature with a touch script then does no more damage.
- **The mace** ($43EAC). A creature in mode 0 with energy left and not flashing is hit when the ball's place ($390,
  two pixels a step, + camera x) is within $7C left of its x and its right edge within $74, and its y - camera y -
  $39C (the swing's drop) is at most $65 with its bottom at least $5A. A hit ($43DE0) takes 1 energy (3 more with the
  item of type $10 in hand): with energy left, it flashes 4 frames and the hit effect (11) is asked for; with none,
  its damage and ground following stop and its script becomes its death script.
- Thrown weapons hit by the same rule from the weapon's place ($43D84).

## Data

`tools/creatures.ts` reads each place's memory from its state (`build/states/`: go600 for Karamoon,
place-caves, place-pm, place-p4, place-p2, place-p6, place-p6e, place-pq, place-p7, place-p10), follows the place's
table, decodes every command reachable from its creatures' scripts (each command once; the frames carried along,
at most 32 at any command) and packs every frame they show. The routines the scripts call (`call`) are each place's
own 68000 code; they are listed in `data/creatures.json` by their addresses and are not yet described.

## Open

- What each place's routines do (Karamoon 29, the crags 34, Barloom's 49, the goblins' caves 26, the plains 13, the
  lake 2).
- The keep's one creature decodes to nothing (its scripts are not commands of this interpreter).
- The sprite object ($B1A, its interpreter at $6B42, its spawner $6A70 from $E68C and $44680).
- +$1A, +$22, +$72.
