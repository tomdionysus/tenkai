# The game's flow

From power-on to the end: what runs, what is loaded from which disk, and what the game asks for. Addresses are in
the play program (disk 1 at $73B80, $9A64 bytes, copied to $256; `build/engine.bin` is that block) unless a file is
named. File numbers are the file table's (`notes/disk.md`). The places and how they connect are in
`notes/places.md`.

## Boot and intro (disk 1)

| Frame | What | Loads |
|---|---|---|
| 0 | The bootblock reads the first stage and jumps to it ($2B0); interrupt handlers installed, the intro runs from $598 | disk 1 $2C00, $28200 bytes to $2B0 |
| 885 | The intro's second part | disk 1 $2ADA4, $48DDC bytes to $16C04 |
| 2518 | The play program and the file table (copied to $256 on; the table to $161E) | disk 1 $73B80, $9A64 bytes to $40000 |
| about 4000 | "PLEASE INSERT BEAST DISK 2. PRESS FIRE WHEN READY." Fire reads 4 bytes at $10 of disk 2's track 0 (its identity) to $B0 | |

## Loading the play's common files (disk 2)

The routine at $1C5C loads, in order: 55 (the hero and the panel's sprites, $46FB4), 56 (the flask, $70000), 57
($45F34), 58 (the font, $50000), 59 (the mace, read to $515DC and unpacked to $42000), 60 (the item icons,
$50398), 61 ($457A4), then 62 is read to $4324C and unpacks itself (the play's tables and the code of the objects
drawn as sprites, `tools/runonce.py`). These stay for the whole game.

## The title ($1E86)

1. $1D48: clears $43C to $BB1 and loads file 53 to $2A8: the play's starting variables (the camera $40E0, $3FC0,
   the map pointer $4EBE6, place 1, facing right, energy 80). The hero's colours, the copper's sky ($44E90) and the
   creatures' table ($44B80 to $44680) are set.
2. File 11 (the title picture, 320 x 200 x 5) to $641DC, file 12 (the title's moving pieces) to $70400.
3. $1CE0: when music is on ($BE0), the music player (13, $EB7E), the music (14, $F920) and the sounds (15, 16, 17)
   are loaded (once: $BE1).
4. The title fades in with the palette at $44FD2 ($4504E) and runs its sequence ($1F76 to $2230): pieces of file 12
   blitted in, a colour fade ($2366), and a menu of three lines with a cursor ($BDE: $4A, $62, $87), moved with
   up and down. Fire on the third line starts the game ($246E); on the second, music on or off ($BE0); on the first,
   the game-over sequence on or off ($BDF, used at death). Fire during the sequence starts the game too.

## A new game ($246E)

Loads the first place's files from disk 2: 18 (tiles), 19 (map), 20 (creature graphics), 21 (its people, run once
at $AC00), 23, 22 (the landscape); waits for the music to settle, starts music 4, sets the place's patches ($45F2
lists), the ground ($5458, $549E), copies the item icons, sets the display, shows "THE LAND OF KARAMOON ...." (the
message pointer $3E6 = $26D8) and enters the play loop ($26FA).

## Play

The play loop ($26FA) runs once a frame. Among its calls, two are per place and switched by the set-up routines
writing into the program:

- $6F2C: the place's exits, through the jump at $6F34 (its target word $6F36: $6F38 Karamoon, $7810 the crags,
  $782C Barloom's, $76CC the plains, $7B22 the goblins' caves, $780E the lake and $7848 the keep, which have none).
- $7E80: the place's triggers, a branch whose displacement is the word at $7E82 ($7E84 Karamoon, $7EC4 the goblins'
  caves, $7F5E the crags, $81E8 Barloom's, $8560 the plains, $87BE the lake, $87C0 the keep): music changes,
  doors, invisible walls, the interiors.

Moving to a place stops the play loop, loads files (from the disk in the drive), sets up the screen and the camera,
and jumps back into the loop with the stack reset (`lea $256, a7; bra $26FA`).

## Disks during play

Disk 2 holds every place but the goblins' caves, whose files (0 to 10) are on disk 1. Going down into them
($714A) shows the prompt screen $8B2C (a one-plane screen at $30000, the text at $8CEA for disk 1) and waits for
fire, then reads the disk's identity (the descriptor at $8C12, to $B0) and checks it ($9A10, here `moveq #0, d0`:
the check always passes). Coming back up ($7B22) asks for disk 2 the same way ($8B30, the text at $8C26), as does
dying in the caves ($4E72).

## Pictures between places

$7D58 (or $7D6C when the file is already read): reads a picture to $30000, unpacks it to $641DC and shows it
(256 x 160, 5 planes, copper $4418C, colours 1 to 31 from the given table) while the place loads:

| Picture | Palette | Shown |
|---|---|---|
| 1 (a cave mouth) | $44EFE | going down into the goblins' caves, and coming back up |
| 36 (a doorkeeper behind a door) | $44F18 | going into the keep, and coming out |
| 40 (a boat on a lake) | $44F56 | crossing to the lake ($73B6), and the ferry back to the plains ($7510) |

## Death and game over

- Energy ($2A8) reaching 0 sets $419 ($6E56). With the hero on the ground, the play loop then runs $4D4A instead:
  the dying frames (from the table at $4E00: 10 steps of 5 frames, the frames' sprite words patched into the
  hero's sprites), then $4E64.
- $4E64: in the goblins' caves, disk 2 is asked for ($8B30). If the game-over sequence is on ($BDF) and music is on,
  file 48 (its player) is read to $F0C6 and file 49 (its music, run once: it unpacks to $F57C on, over the
  places' data) to $F57C; file 50 (more of it) to $70400. File 51 (the game-over picture, 320 x 200 x 5) is read to
  $641DC and shown with the palette $44F94 faded in; with music, its tune plays until it ends ($F57A), without, the
  game waits for fire. With the sequence off, it goes straight on.
- Then back to the title ($1E86), which reloads file 53 and the title's files.

## The ending

Place 6's people (file 45, $B5FA) set $458 when Zelek is beaten. The plains' triggers ($8560) then run $84A4:
music 1, file 54 (the ending picture, 320 x 200 x 5) read to $515DC and unpacked there, shown with the copper at
$441E8 and the palette $45010 faded in ("Congratulations! Your sister is safe and with Zelek slain life in
Karamoon can return to normal. But where is Maletoth?"), then the program stops in a loop ($855E).

## What loads when

| When | Disk | Files |
|---|---|---|
| boot, intro | 1 | first stage, intro part 2, play program and file table |
| after the disk 2 prompt | 2 | 55, 56, 57, 58, 59, 60, 61, 62 |
| title | 2 | 53, 11, 12, (13 to 17 with music) |
| new game, Karamoon | 2 | 18, 19, 20, 21, 23, 22 |
| the crags | 2 | 24, 25, 26, 27 (the hall: 33, 34, 35, 32; back: 25, 22) |
| Barloom's | 2 | 28, 29, 30, 23 (the tower: 31, 32; back: 25, 22) |
| the keep | 2 | 36 (picture), 37, 38, 39 (back: 36, 24, 25, 19, 26, 22) |
| the plains | 2 | 47, 46, 44, 45 (the east of the plains: 52; back: 47) |
| the lake | 2 | 40 (picture), 41, 42, 43 |
| the ferry ($7510) | 2 | 40 (picture), 18, 19, 47, 22, 46, 44 |
| the goblins' caves | 1 | 1 (picture), 2, 3, 4, 5, 0, (6 to 10 with music) |
| back to Karamoon from the caves | 2 | 1 (picture), 18, 19, 20, 22, 21, 23, (13 to 17) |
| game over | 2 | (48, 49, 50 with the sequence and music), 51 |
| the ending | 2 | 54 |
