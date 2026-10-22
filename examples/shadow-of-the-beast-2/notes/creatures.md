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
| +$60 | its kill flag's number: the place's flag n is set when it is killed, and a creature whose flag is set is not spawned again |
| +$62, +$6A | a camera x and y range ($6A lo, $6C hi) where it is removed; +$64, +$6E a second |
| +$66 | removed when its x is this |
| +$68 | set: it follows the ground (as the hero does, from its frame's foot) |
| +$76 | its touch script: switched to when it touches the hero (0 none, -1 none but still harmful once) |

## Groups: spawning by the camera ($5B04, at the end of each frame)

Each place's set-up ($251A, from the table at $4626) patches the spawner with its table's address (the `lea` at $5B04),
its count less one (the `moveq` at $5B0A), the length of a group's header it steps by (the `moveq` at $5B0E) and
its kill flags' address (the `lea`s at $5B78, $60E6 and $620C: the spawner, the command spawn, the commands kill
and killed); `data/creatures.json` has them as `table`, `count`, `header` and `killed`:

| Place | Table | Groups | Header | Kill flags |
|---|---|---|---|---|
| Karamoon | $AC00 | 8 | $1E | $B5C |
| the goblins' caves | $A800 | 7 | $1E | $B6A |
| the crags, the hall | $AA00 | 11 | $1E | $B74 |
| Barloom's | $A300 | 13 | $1E | $B7C |
| the plains, their east, the pit | $AC00 | 7 | $1E | $B86 |
| the lake | $D0D2 | 2 | $1E | $B8B |
| the keep | $E036 | 1 | $20 | $B8C |

The table is a chain of groups:

| Offset | What |
|---|---|
| +$00, +$02, +$04 | first trigger: camera x equal to this, camera y from +$02 up to (not including) +$04 |
| +$06, +$08, +$0A | second trigger, the same |
| +$0C | n, the group's creatures |
| +$0E | the first slot they go into (each next one $7A on) |
| +$12 | playfield 2's colours 10 to 15, copied into the copper when the group spawns ($5BE8; with $2C8 negative one more word first, for colour 9) |
| +$1E | n creatures of $3C bytes |

The next group follows at the header's length + n x $3C. The search ends at the first group with a trigger at the camera's x: with
the camera's y in that trigger's range the group spawns, otherwise none does ($5B18 to $5B42). With $2C8 negative (the
pit, the keep) each group has a seventh colour (colour 9 first) and its creatures' definitions start at +$20 ($5B6C);
the pit's beast (group 6 of the plains' table) is only read right this way. A creature goes into its slot only when
the slot is free and its kill flag is clear. When any went in, the group's colours go into both copper lists (colours
10 to 15 at $C78 and $1030, a word every 4 bytes; colour 9 at $D14 and $10CC). A creature's 60 bytes:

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
own 68000 code; they are listed in `data/creatures.json` by their addresses (described below).

## The routines

Each place's routines are 68000 code in its creatures' file, called by the command call with A6 the slot and A2 the
script's next place: a routine sends the script on by setting A2 (in the remake, the creature's pc). A place whose
creatures are written again as classes (`src/creatures/<place>/`: Karamoon; the lake; the plains, their east and the pit;
the crags and the hall) has its scripts and routines in those classes, one a kind, over `src/creatures/Kind.ts`; the
others' routines are written again in `src/<Place>Routines.ts` (the goblins' caves, Barloom), keyed by address in
`src/Routines.ts`; the sprite object's are in `src/ObjectRoutines.ts`. Many reach outside their slot:
other slots by address, the next slot (A6 + $7A on), the hero's state, the camera's walls ($3B8 to $3C2), kill
flags, the sprite object at $B1A, the tune ($BC0), the map at $4D800 and the ground's heights at $5125C.

Checking: `build/helpers/ctrace.py` traces the original from a place's state, `build/helpers/rtrace.ts` makes the
same walk's input and a frames-tool script putting the remake there with the state's slots, walls, kill flags and
random numbers, `build/helpers/rrun.sh` runs it and compares (`compare.ts`), and `build/helpers/replay.ts` runs the
remake's creatures and sprite object alone in Node on the camera the original's trace recorded (the object first, as
the original's frame runs $6A70 before $5B04; the hero's frames in the air or on a ladder given; KILL=<frame> strikes
slot SLOT, 1 by default, with item 16 from that frame on), putting back what differs with "sync" to look further. A dead hero stops the original's creatures ($26FA runs $4D4A instead of the frame), so
a trace ends there.

### Karamoon (54 routines; `src/creatures/karamoon/`)

The tree pygmies of the wood (groups 0 to 2; `Pygmy` the guards standing and throwing their spears `PygmySpear`: $D8A4,
$D8CC, $D84A, $D966; `TreePygmy` the eight up in the trees, told apart by their kill flags, dropping when the camera is
at their x, $D9C4 to $DA58, and walking between the bounds at $D7B0, $DB5E, $DCD8; their death by the way they face,
$DDFA), the warrior at the wood's end (group 2; `Warrior`: $E2FC, $E338, $E188; its darts `Dart`, its halves
`WarriorHalf`, $E36E), the behemoth (group 3; `Behemoth`: $D498, $D4A6, $D618; its spit `Spit`; its puffs
`BehemothPuff` and the bonus `Bonus`), the lurkers below the ground west of the wood (group 4; `Lurker`: $CCA8, $CF88,
$CDCE, $CDDC, $D0AE, $D0BC; their spores `Spore`; the spores falling from above `FallingSpore`: $D1D0, $D312), the
mount and its rider (groups 5 and 6; `Mount`: $BFD2, $C064, $C016, $C0AE, $C238, $C254, and its death $C9F6, $CA1E;
`Rider`, its spears `RiderSpear`: $C300, $C326; the eggs `Egg` landing on the ledges at $C3DE: $C70C, $C4A8, $C6C4,
$C7BA, $C7C8, their landings given by $C040, $C058; the hatchlings of the mount's death `Hatchling` along the paths at
$CB5C: $CC0C, $CC40; the link `Link` sharing their flashes, $BE1C; the trapdoor `Trapdoor`, $BDD2 and $441; the tree
`Tree` holding the right wall, $BD88, $BD9A, $BDB0, and its puffs `TreeSmoke`), the bats at the east (group 7; `Bat`:
$BC2A, $BAA6, $BBB2), and the points a creature leaves (`Points`). Checked from go600 walking right 850 frames and
left 1379 (the lurkers and the spores, to the sitting man by the crags' way): the creatures alone match every frame,
and the remake in the browser matches all 708 frames it ran walking right; the other groups have no trace.

### The lake (3 routines; `src/creatures/lake/`)

The flyers (group 1, eleven at the camera's $40E2; `Flyer`): $D656 brings one in off the screen's left or right ($D8
or $226 on from the camera, $50 nearer with the hero on a ladder, $3C4) at a height from $D6BC, $D596 and $D5DE turn
it about as it passes the hero and send it off after $12C frames (+$5A counts) or with the camera at $43F2. The
boatman (group 0; `Boatman`) stands and talks. Checked walking right 500 frames from place-p7: the creatures alone
match all 500 with the hero in the air at frames 115-150 and on a ladder from 270, and the remake in the browser
matches every frame it ran (422).

### The plains, their east and the pit (18 + 5 routines; `src/creatures/plains/`)

The thrower and its watcher (group 2; `Thrower`, `Watcher`: $C16A throws or walks by chance and by distance, $C11E
undoes any hit not made with the fist, $356 = 1, and heals the thrower with anything else; its puffs of smoke
`Puff`), the old man of group 1 (`OldMan`; felled, $455), the jumpers (group 3; `Jumper`: $C062, $C0B6, $BEAA), the
swarm along four paths (`Swarmer`, `SwarmLeader`: $B862, $B906, $B94A, $B996; $45A to $462; the paths as data in
`Swarmer`), the scenery by it (group 4; `Scenery`), the ogre of the east (`Ogre`: $C500, $C5A0; its blow `Blow`) and
its flying pieces (`Piece`: $C734, $C83A, $C8B0, $C8C8). The wall routine at $BDAA is called by no script of the
place. In the pit the beast (Zelek, group 6 read with $2C8 negative; `Zelek`, its keeper `Keeper`, its puffs
`ZelekPuff`): $B36E bobs it and walks it (hit only with item $10 in hand), $B478 and $B4B4 breathe fire with no sprite
object out, $B5C8 sets playfield 2's colours in the copper at its death, $B5F8 sets $458 (beaten). The smoke a
creature goes up in ($461D4, raw frames 384 bytes apart), the jumpers' frames jumping right ($35ECA on, set by
$C0B6), the thrower's frame thrown back ($3955A, the script at $C302) and the pieces' 23 frames ($3FAA4 on, stepped
by $C83A) are not in the place's picture (`tools/creatures.ts` packs only the frames the scripts name): the classes
show them by address until it does. Checked: walking right from place-p6 (the creatures, the thrown objects the command object
starts and the hero's energy match every frame until he dies at frame 313),
walking left through the plains' wrap to the creature of the east (13 of 900 frames differ, all the hero's
touch or the water), walking right in the pit 1000 frames (every slot and the energy, the beast's fire hurting him too, match
every frame until he dies at 862; struck to death in the replay, the beast reaches $B5C8 and $B5F8), and walking right 1300 frames from place-p6e through the jumpers and the swarm: the creatures alone match
every frame, energy too, and the remake in the browser matches every frame it ran (1088).

### The crags and the hall (47 routines, and the object's $D34E; `src/creatures/crags/`)

The climbers either side of the hall's door (group 8; `Climber`: $B300, $B32A, $B45A, $B484, the right wall $38BE;
their shots `Shot`), the hall's post, chain and dragon's head and Barloom himself (groups 9 and 10; `HallPost` the
wall at $39F4, `HallChain` holding the question's time while the hero types, $B282, $3C7, $3CC; `HallDragon`,
`Dragon`), the giants of the bridges and their keepers (groups 6 and 7; `Keeper`: $B594, $B5A8 restoring its energy
unless struck at the punch's full reach, $38F; `Giant`: $B5F6 its walk and swings, $B694 and $B6F0 setting its
blow's heights in the spawn definitions, $B82A and $B8B4 its stagger and fall; its `Ball` and the `Wave` along the
ground), the bridge's pair of pillars with their planks and walls (group 5; `Pillar`: $BAF4 its drop, $BB98 its
rise, $BBF0 its home; `Plank`: $BC02, $BC78; `BridgeWalls`: $BA3C keeping the camera between them; `PillarSmoke`),
the gate and its guards (group 2; `Gate`: $BE14, $BE5A, $BEBA, $BEF4, its death the bonus; `Guard` the guard and the
bar, told apart by their slots: $BFF2, $C072, $C096; its `Flame`s and `GateSmoke`; the flag $440 and the bridge's
pair's kill flag), the flappers rising from the ground (group 3; `Flapper`: $C4CC, $C5BE, $C62E, $C66C, $C688; their
`Points`), the priest at the ladder (group 4; `Priest`: $C81A, $C828 the ladder's fall: the map's $4E2D0 cleared, the
sprite object sent falling, a hero on it falling; $C88A, $C94A; his `Missile`), the lift with the warder and the
prisoner (group 1; `Lift`: $C99A, $C9BE, $C9DE; `Warder`: $CA88, $CA92, $CCBC; `Prisoner`: $CD98, $CE0A; the warder's
`Pod` bursting into `Flyer`s along the paths at $CBF6: $CB02, $CC54, $CC6E), and the swoopers at the hall's door
(group 0; `Swooper`: $CFA6, $CFEA, $D188). The frames the spawned scripts step to (the wave's, the flames', the
missile's) and the big smoke ($3E0DA, raw frames 846 bytes apart) are named in `tools/creature-names.ts` so the
picture holds them. Checked walking left 1400 frames from place-caves: the remake in the browser matches the original
in every frame until the hero dies (the climbers and the hall's people), and the creatures alone replayed in Node
match until his energy differs at frame 630. The hall's state has no creatures near it.

### The goblins' caves (55 routines, and 9 of the object's)

The bats (group 0: $BB22 one of eight places and scripts from $BA7E), the chief and his guards ($BC2E woken by a hit,
the camera at $4518 or the hero asking, $BB7 $BF or $CF; $BE08), the bridge laid or opened ($BF50, $C010, $C01E: the
ground's heights at $5130C), the levers ($C278, $C342 with the panel's slide, $3A2 to $3AB), the goblins walking and
jumping ($C6EE, $C886, ...), the throwers ($D4BC, $D556, $D6A6, $D716), the falling stone ($D900, and the object's
$E1E2), the door ($C3AE, $CE12: the map's $4EA52). Checked walking left 900 frames from place-p2: the slots matched
in every frame (the bats); the hero dies in them, so the other groups were not reached.

### Barloom's (85 routines less one, and 6 of the object's)

Barloom and his choices ($B332), the switches that cannot be killed (their energy $78 again: $C07E, $C134, $C492,
$C56C, $C680, $C74E, $C806 and their rests), the cage and what hangs from it ($434, $438, $C89C, $CA72, $CDCC, the
object's $DFC8), the lift ($CFCE raising the camera through $BF2, $CFEA, $CFFE, $D022; $3B0 to $3B6), the gate's lift
($D34A, $D3F0, $D448), the guards, the flying pieces ($C2C8, $C3A6, $CB7E, $CC66, $D946, $DB0A) and the beams
($C44A laying map bytes). $D378 in the list is a definition, not code. Not checked against the original: its state
(place-p4) crashes a few frames on and walking from the crags is stopped at the camera's $3880.

## Open

- Barloom's routines against a trace of the original; the goblins' groups after the bats; the plains' creature of
  the east moving.
- The keep's one creature: its group's triggers are at x 0, so it never spawns by the camera.
- +$1A, +$22, +$72.
