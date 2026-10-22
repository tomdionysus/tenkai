# The places

Every place the hero can be in, what makes it, and how the game moves between them. Addresses are in the play
program (disk 1 at $73B80, run at $256) unless a file is named; file numbers are the file table's
(`notes/disk.md`). `tools/places.py` replays each place's loads and writes its data (`data/places/<place>/`,
`data/places.json`); the game's flow around the places (title, death, the ending, the disks) is in
`notes/flow.md`.

## One world frame

Every place lives in the same memory:

| What | Where | |
|---|---|---|
| the map | $4D800 | one byte a tile, 32 rows a column, columns one after another; 320 columns from file 19 |
| the ground heights | $5125C | 16 bytes for each of tiles $90 to $C7 (`notes/program.md`) |
| the tiles | $515DC | 200 tiles of $180 bytes (3 planes, line-interleaved) |
| playfield 2's picture | $6DE1C | 336 x 192, one plane; copied into the display buffers by $5418, then overwritten |
| the place's people and creatures | $A300 to $AC00 on | a file run or loaded there, its tables patched into the program (below) |
| creature graphics | $2AFBE, $2D2E0, $2E248, $2E6EC, $32A4C ... to $42000 | |

A place's set-up loads files over what the place before it left, often only part of it: the crags load their
tiles over Karamoon's and keep Karamoon's map, whose west they own; the plains load their own map over columns
0 to 249 and keep Karamoon's columns 250 to 319; the lake, the goblins' caves and the keep load a short map over
some columns of whatever is there. So a place's tiles and map are a mix of files, and `tools/places.py` replays
the loads in the game's order to get them. Its replay matches the memory of the game in every place reached in the
emulator (map, tiles and heights byte for byte), and the screen's foreground matches a render of the exported map
and tiles pixel for pixel (`build/pf1check.py`).

### The camera and the map

The camera ($2BE x, $2C0 y) moves with the map pointer ($2C2, the map byte at the screen's top left): 32 pixels of
camera are a column (32 bytes) or a row (1 byte). The set-ups write both. All but one put them in the relation of
the first place: the screen's left edge, in pixels from the map's column 0, is camera x - $2CF0, its top camera
y - $3F00 (with camera x a multiple of 32, the pointer's column is (x - $4000) / 32 + 152 and its row
(y - $4000) / 32 + 8). The keep's set-up ($87E2) puts the pointer 54 columns left and 18 rows down of that: its
left edge is camera x - $33B0, its top camera y - $3CC0. The pointer is linear: a row above 0 or below 31 is the
neighbouring column's (the tower's way back, $8380, puts it at row -4). Every trigger compares the camera, so the
exits below are in camera values.

## The places

| Place | $2C9 | Entered by | Tiles (files: tiles) | Map (file: columns) | Landscape | $2C8 | Colours ($402) | Sky | Ground |
|---|---|---|---|---|---|---|---|---|---|
| karamoon | 1 | $246E new game | 18: 0-199 | 19: 0-319 | 22 | 0 | $4422E | $44E90 | $5458, $549E |
| crags | 3 | $707E walking west | 24: 0-95, 25: 96-199 | 19 (cols 0-115) | 22 (kept) | 0 (kept) | kept | kept | $5458, $54FE |
| hall | 3 | $7FFC from the crags | 24, 33: 96-127, 25: 128-135, 34: 136-139, 25, 35: 176-196, 25 | 19 (cols 118-138, its limits) | 32 | 1 | $44408 | $44ECC | $5458 |
| barloom | 4 | $78F4 from the crags | as the crags | as the crags | kept | kept | kept | kept | kept |
| tower | 4 | $822C from Barloom's | 24, 31: 96-198 | 19 (the east of the crags' columns) | 32 | 1 | $4445E | $44ECC | kept (the crags') |
| goblins | 2 | $714A going down from Karamoon | 2: 0-199 | 3: 120-239 (over 19) | 4 | 1 | $442E6 | $122 flat | $5458, $54D8 |
| plains | 6 | $6F5E walking east | 18: 0-47, 47: 48-150, 18 | 46: 0-249, 19: 250-319 | 22 (kept) | 0 (kept) | kept | kept | $5458, $7052 |
| plains-east | 6 | $77A0 within the plains | as the plains, 52: 80-198 | as the plains | kept | kept | kept | kept | kept (the plains') |
| pit | 6 | $86F8 from the east of the plains | as the east of the plains | as the plains | none (cleared) | -1 | $445B4 | none | $5458, $5640 |
| lake | 7 | $73B6 through the water | the plains' 0-84, 41: 85-199 | 42: 130-229 (over the plains') | 43 | kept | $445CE | $44EAE | $5458 |
| keep | 10 | $87E2 a door in the crags | 37: 0-78, 25 / 24 between, 38: 152-199 | 39: 70-119 (over 19) | none (cleared) | -1 | $443AC | none | $5458, $55E4 |

"Kept" is what the place it is entered from left. Names are this tool's; the game's texts name Karamoon, Barloom,
Ishran, the goblins, the tree pygmies and the old man (files 21, 27, 30, 45, 0).

What the set-ups set, besides their files:

| Place | Camera | Hero's feet (world px) | Facing | $2D6 (frame) | Limits ($3B8-$3C2) | Picture | Exits ($6F36) | Triggers ($7E82) | Music |
|---|---|---|---|---|---|---|---|---|---|
| karamoon | $40E0, $3FC0 (file 53) | 5248, 320 | right | $84D4 | none | | $6F38 | $7E84 | 4 |
| crags | kept | | | | none | | $7810 | $7F5E | |
| hall | $3B60, $4240 | 3840, 960 | | $84D4 | left $3BC0 (y $4080-$41E6), right $3D2A (y $40E0-$4180) | | (crags') | (crags') | |
| barloom | kept | | | | (the gate at $30DC, below) | | $782C | $81E8 | |
| tower | $3F80, $4220 (then 8 steps right) | 4896, 928 | | | none | | (Barloom's) | (Barloom's) | |
| goblins | $4840, $4160 | 7136, 736 | | $A554 | none | 1 | $7B22 | $7EC4 | 1 (the caves' player, file 6) |
| plains | kept | | | | (set by triggers, below) | | $76CC | $8560 | |
| pit | $4220, $40C0 | 5568, 576 | | | left $41DC (any y) | | (plains') | (plains') | |
| lake | $40E0, $3FC0 | 5248, 320 | | $84D4 | none | 40 | $780E (none) | $87BE (none) | 2 |
| keep | $4000, $4000 | 3296, 960 (its own frame) | | $A554 | none | 36 | $7848 (none) | $87C0 | 2 |

Every set-up that moves the camera clears $2DA to $343 and $344 to $353 ($7E58: the scroll's phases, the hero's
actions) and the limits; sets $2CA (playfield 2's buffer, $74300), $2CE (2), $2D0 ($6492E, playfield 1's
buffer); redraws the whole foreground from the map pointer ($51F2); rebuilds the copper's colours ($8FE8 for the
list at $C22, $8FB8 for $FD6, from the table at $402) and the sky ($76AC, 25 colours from the table given, into
both lists at the words tabled at $7ABE and $7AF0); sets the sprite tables ($56E6, or $5734 where there is no
landscape) and patches ($45F2).

### The foreground's colours ($402)

The table: a long to the top set (colours 1 to 7), then twice: a world line (camera y; $7FFF for none), a word
(0: the set is colours 1 to 7; else colours 10 to 15, which no place uses) and a long to the set that starts at that
line ($8FE8, $9016, $9032; the lines go to $2E8 and $2EA, turned into screen lines by $4337E). The sets are in file
62.

| Table | Top | From line | Set | From line | Set |
|---|---|---|---|---|---|
| $4422E (Karamoon) | 344 233 122 011 221 432 544 | $4040 | 452 343 222 332 543 654 765 | | |
| $7D44 (Karamoon from the caves) | 452 343 222 332 543 654 765 | | | | |
| $443C6 (the crags from the hall), $4444A (Barloom's from the tower) | 452 343 222 332 543 654 765 | | | | |
| $44408 (hall) | 334 223 222 333 544 754 766 | | | | |
| $4445E (tower) | 443 332 222 323 433 544 666 | | | | |
| $442E6 (goblins' caves) | 452 343 222 332 543 754 766 | $41EF | 126 013 222 332 543 754 766 | | |
| $44478 (the plains by the ferry) | as $4422E | $4160 | as $4422E | | |
| $445B4 (pit) | 342 232 222 333 544 754 766 | | | | |
| $445CE (lake) | 865 753 642 532 422 312 202 | $4040 | 342 232 222 333 544 654 766 | | |
| $443AC (keep) | 434 535 222 333 443 654 765 | $4023 | 536 637 222 333 443 654 765 | $4028 | 656 321 222 333 443 654 765 |
| $443DA (the crags from the keep) | 543 432 322 655 333 555 222 | $4200 | 452 343 222 332 543 654 765 | | |

### The sky (COLOR09 by row)

| Table | Colours (rows as in `notes/background.md`) |
|---|---|
| $44E90 (Karamoon, crags, plains) | 013 113 213 313 413 513 613 713 813 923 A33 B43 C53 D63 E73 134 235 336 437 538 639 73A 83B 93C A4D |
| $44EAE (lake) | 134 235 336 437 538 639 73A 83B 93C A4D B5E C6F D7F E9F FCF 336 436 535 636 736 836 936 A36 B36 C36 |
| $44ECC (hall, tower) | 336 436 535 636 736 836 936 A36 B36 C36 D36 E36 F46 F56 F66 A44 830 720 620 520 420 320 220 120 020 |
| flat (goblins' caves) | $122 written to all 50 slots ($72E6) |

The pit and the keep clear playfield 2 ($74300 to $80000) and set $2C8 to -1 (it stands still): their background
is colour 0.

### The ground's changes

After $5458 works the heights out from the tiles, a place's routine changes some (addresses of the heights table,
16 bytes a tile from $5125C):

| Routine | Place | Changes |
|---|---|---|
| $549E | Karamoon | tiles $90 and $9D columns 6-8: 6; $9E columns 6-8: 3; $91, $92: all 0 |
| $54D8 | goblins' caves | $99, $9A take $AD's and $AE's heights; $9B, $9C, $9D: all 0 |
| $54FE | crags | from the table at $5544 (160 bytes): $9D-$9F (48), $A5, $B7, $90, $A6-$A7 (32), $AE-$AF (32); $A3 all 0 |
| $55E4 | keep | from the table at $5600: $9E 0 to 15 (a slope down to the right), $A6 16 to 31 |
| $5640 | pit | from the table at $5600: $9C 31 to 16, $9E 0 to 15, $A3 15 to 0, $A6 16 to 31 |
| $7052 | plains (entered from Karamoon) | $92 all 0, while $B99 is clear |

The tower ($822C), Barloom's way back ($8380) and the east of the plains ($77A0) load tiles without working the
heights out again, so the heights there are those of the tiles before.

### The place's people and creatures ($45F2)

Each set-up patches the program with $45F2: a list of (address, long or word) pairs and a list of values. The lists
at $460C, $4688, $4708, $48A2, $46E0 give, per place, the address of its creatures' table ($5B06: $AC00
Karamoon, $A800 the goblins' caves, $AA00 the crags, $A300 Barloom's, $AC00 the plains, $D0D2 the lake, $E036 the
keep: inside the file run or loaded there) and their count (`moveq` at $5B0A), the people's table ($6A7A) and
count ($6A80), the things lying about ($91C8, count $91CC) and two more tables ($8F6E, $6AC0). The lake and the
keep load no people of their own: theirs are in the files of the place they are entered from (45 and 27).

## How the places connect

Exits are checked each frame by the place's exit routine ($6F2C through $6F36) and its triggers ($7E80 through
$7E82), against the camera. "Continuous" keeps the camera, the screen and the hero where they are and only loads
files: the two places look the same at the join.

| From | When (camera) | To | Arrives | Code |
|---|---|---|---|---|
| karamoon | x = $3B50 (walking west) | crags | continuous | $6F38, $707E |
| karamoon | x = $5020 (walking east) | plains | continuous | $6F42, $6F5E |
| karamoon | x = $4884, y >= $40B0 (down the hole) | goblins | $4840, $4160, picture 1, disk 1 | $6F4A, $714A |
| karamoon, plains | x = $51AA, y >= $41C0, in the water ($408) | lake | $40E0, $3FC0, picture 40 | $9050, $73B6 |
| crags | x = $3B90 | karamoon | continuous (tiles 18, files 20, 21, 23 again; $549E) | $7810, $784A |
| crags | x = $348E, y < $40D0 | barloom | continuous | $7818, $78F4 |
| crags | x = $3A10, y > $41E0 | hall | $3B60, $4240 | $7FAE, $7FFC |
| hall | x = $3B30, y > $41E0 | crags | $39C0, $4240 (tiles 25 and landscape 22 again, colours $443C6) | $7FBA, $8114 |
| crags | x $2FE0-$2FF8, y = $4180, up held | keep | $4000, $4000, picture 36 | $7F78, $87E2 |
| keep | x $3FF4-$400E, y = $4000, up held | crags | $2FE0, $4180, facing right, picture 36 (files 24, 25, 19, 26, 22; colours $443DA) | $87C0, $8954 |
| barloom | x = $367E, y $3680-$40CF | crags | continuous | $782C, $79B4 |
| barloom | x $34B0-$34C0, y <= $3E60 | tower | $3F80, $4220, then the hero walks 8 steps | $81E8, $822C |
| tower | x $3F8C-$3F96, y = $4222 | barloom | $34A0, $3E80, then 12 steps (tiles 25, landscape 22, colours $4444A) | $8380 |
| goblins | x = $489E | karamoon | $48A0, $4120, picture 1, disk 2 (colours $7D44, $2C8 0) | $7B22 |
| plains | x = $4FE0 | karamoon | continuous (tiles 18, map 19, files 20, 21; $549E) | $76CC, $76EA |
| plains | x = $3E60 | plains-east | camera x and the pointer + $1A0 (13 columns east), tiles 80 on from file 52 | $76D4, $77A0 |
| plains-east | x = $3FD0 | plains | camera x and the pointer - $1A0, tiles 48 on from file 47 | $76DE, $77D4 |
| plains | x = $5360 | plains | x $2D20, y - $120, the pointer - $2649 (the plains wrap round: Karamoon's columns to the plains' west end) | $856C, $85E2 |
| plains | x = $2D00 | plains | x $5340, y + $120, the pointer + $2649 | $8572, $85FC |
| plains | x = $409A | pit | $4220, $40C0 | $85D2, $86F8 |
| plains | a conversation (file 45, $D880, through the vector $C02) | plains | $2DC0, $3FC0, picture 40: the ferry ($7510: files 18, 19, 47, 22, 46, 44; colours $44478) | $7510 |
| plains | $458 set (Zelek beaten, file 45 $B5FA) | the ending | | $8560, $84A4 |

The lake, the pit and the keep have no other way out in the program; the lake's people are file 45's (place 6's).

### Other triggers

| Place | When (camera) | What | Code |
|---|---|---|---|
| karamoon | x $4824 or $42BE | clears $B5E-$B65 | $7E84 |
| karamoon | x $4B6A or $4D52 | music 3 to 4 | $7EAE |
| karamoon, plains | x $4AC0-$4D90, y >= $40FC, in the water | energy down 1 every 12 frames ($6E56), the hero's colours $23 | $9050 |
| goblins | x $454A (y <= $4150), $422C (y <= $4142), $3E32, $3DF8 | music 1, 4, 4, 2 | $7EC4 |
| crags | y >= $4120, x $3072 / $2F40 | the hero's sprite colours ($DB8, $1170, $E6C, $1224) by facing | $7F5E |
| crags | x $3670 | music 4 | $7F92 |
| barloom | x $30DC, y $3FE0-$4060 | a gate: the left limit at $3200 (y up to $4000) facing right, $2F6A (y up to $4060) facing left | $81E8 |
| barloom | x $34E2 (y <= $40E0), $32BA (y $3FA0-$4050) | music 4, 2 | $8336 |
| plains | x $30EA | left limit $309C, y $4000-$4080 | $85A0 |
| plains | x $3990 | right limit $3994, any y | $85BA |
| plains | x $2DC4 / $2F04 | the hero's sprite colours by facing | $8648 |
| plains | x $5080-$513F, y $4110-$4120 | 18 tiles from $40500 (file 44) copied over tiles 48 on, and 19 rows of 3 map bytes at $4FBB9 (column 285) rewritten from $86BE | $8674 |
| plains | x $393A | facing right: $3B0 set, a jump turned into a fall | $8616 |

### The limits

$3B8 to $3C2 are two invisible walls ($316A going left, $337E going right): going left the hero stops when the
camera x equals $3B8 and its y is within $3BA-$3BC; going right when x equals $3BE and y is within $3C0-$3C2.
$7E58 clears them (to x 0 / 2 and y 0 / 1: never met).

## The data written

`data/places.json` (shape in `tools/places.py`'s docstring) lists, for each place: its folder, set-up, the camera
frame, the columns it owns, its start camera and facing, its landscape, mode, colour table and sky, the ground
routines, the picture shown, the limits and the exits (with the camera values above). Each folder has `tiles.png`,
`map.json`, `ground.json`, `landscape.png` (not for the pit and the keep) and `screen.json` (as
`tools/export.py` writes it, plus `foreground.bands` and `landscape.vertical`). Places that differ only in their
people (Barloom's and the crags) share a folder.

`data/places/karamoon/` is written by `tools/export.py`; `tools/places.py` writes the other folders and lists
Karamoon in `places.json`.

The screens come from states of the game in each place, saved as `build/states/place-<name>.state` by
`build/enter.py` (from a play state it jumps to a place's set-up at the top of the play loop, presses fire through
the disk prompts, and can jump over a wait: `jump=6ffe:7052` skips $6F5E's wait on CIA-B's counter, which the
emulator does not run):

| State | Place | How |
|---|---|---|
| go600 | karamoon | (play from the start) |
| place-caves | crags | go600, $707E, $8114 |
| place-pm | hall | place-caves, $7FFC |
| place-p4 | barloom | place-caves, $78F4 (the camera is left west of Barloom's ground; the game crashes a few frames on, and $822C or $8380 from here crash too) |
| place-p2 | goblins | go600, $714A on disk 1, fire |
| place-p6 | plains | go600, $6F5E, $7510 (the ferry: tile $92's heights differ from the walk-in's, $7052 not run) |
| place-p6e | plains-east | place-p6, $77A0 |
| place-pq | pit | place-p6e, $86F8 |
| place-p7 | lake | place-p6, $73B6 |
| place-p10 | keep | place-caves, $87E2 |

Every place but Barloom's and the tower was checked: the replayed map, tiles and heights equal the state's memory,
and the displayed foreground equals a render of the exported map and tiles over the whole 288 x 192 window
(`build/pf1check.py`). The tower has no state: its `screen.json` is the hall's (same landscape, sky and mode) with
the tower's foreground colours.

## Open

- Barloom's and the tower in the emulator (reaching them by play, or with Barloom's people set up consistently).
- What the lake leads to: no exit in the program; file 45's code (the lake's people) may hold it.
- $8F6E and $6AC0's tables per place, file 61.
- Landscape mode 1's vertical offset against the camera (`notes/background.md`: $2E0).
