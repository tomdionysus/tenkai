# The program

What is known of the game's code in play. The listing (`listings/play.s`, git-ignored) is the chip memory of the
`go600` state disassembled by the kit's `rd.py` from the interrupt vectors, with the coverage of 1,500 frames of
play (`build/coverage.txt`).

## Where the code is

- **The first stage** ($2B0 on, from disk 1 at boot) holds the engine of play: the play loop ($3F04 on), the
  hero's control ($30AE on), the scrolling and the drawing of the foreground (the column and row blitters at
  $5248 and $531C), the loaders ($2E4, $19C8), the unpackers ($1826, $1958) and the interrupt handlers.
- **Files that are code**, run once loaded (the table's top byte $FF): 21 (to $AC00 in the first place), 45, 49
  (181 KB), 50 and 62 (to $4324C: the objects drawn as sprites, called every frame from the play loop at $4324C,
  $4331E and $4337E).
- **File 13** (to $EB7E) is the music player (four channels at $F2D2, $F2F8, $F31E, $F344, writing the audio
  registers); **file 14** (to $F920) is music.

## The play loop

Each frame: wait for the vertical blank ($9C2A: the interrupt sets $BB6), then place the objects as sprites, set
the copper lists' scroll pointers and colours, move the hero and the creatures, and draw the new edges of the
foreground. The two copper lists are swapped each frame (COP1LC $FDE and $C22).

## Input

The vertical blank interrupt ($9894) reads the joystick and fire into three bytes each frame:

| Byte | Meaning |
|---|---|
| $BB2 | horizontal: 1 left, -1 right, 0 neither |
| $BB3 | vertical: 1 up, -1 down, 0 neither |
| $BB4 | fire: 1 pressed |

Keys set the same bytes ($BB9 to $BBD).

## The world's coordinates

- World positions are in pixels with $4000 added. The camera is at $2BE (x) and $2C0 (y); its place in the map
  is $2C2 (the map column at the screen's edge), with the fine scroll in $2E2 and the vertical scroll pointer in
  $2D2.
- The hero stays in the middle of the screen; walking scrolls the world. His state is a set of bytes from $344 to
  $3CA (direction, actions, flags) read by the control code.
- Objects drawn as sprites are records (at $B1A and on): x (0), y (2), height (4), sprite data (12), attached
  (33). Their screen position is the world position less the camera's, written into the sprite's control words.

## The hero's picture

Aarbron is hardware sprites 0 and 1 side by side: 32 pixels wide, 51 lines, three colours (colours 17 to 19, which
the copper sets for his band of the screen). His frames are in file 55 (loaded to $46FB4 in the first place), each
a pair of sprites ($D0 bytes each: the two control words and 51 lines of two data words), $1A0 bytes a frame. The
game keeps the frame's address (its low word) in $2D6 and the play loop puts it, and it plus $D0, into the copper's
sprite pointers.

The control code sets $2D6 by action, and $2D9 holds the facing (set: right). Frame n is at $6FB4 + $1A0 n. Each
frame shown, from a trace of the game (`build/frames.py`):

- Running right ($33F2, the camera's x up by 2 a frame) cycles frames 14 to 25 ($8674 to $99F4), running left
  ($31E0) 34 to 45 ($A6F4 to $BA74), each shown 3 frames (the counter $2D8).
- Standing: 13 facing right, 33 facing left, shown as soon as nothing is held.
- Held the other way, he turns on the spot ($3148, $335C, then $4BE0 on the counter): to the left 29, 29, 30, 30,
  then 33 for a frame; to the right 30, 30, 29, 29, then 13. He moves from the next frame, which is the run's first.
- Jumping ($35F6, on up while $354 is clear: up must be let go between jumps): 52 facing right or 53 facing left,
  then 26 or 46 from the 5th step ($34E reaching 9). He rises 4 lines a step for 14 steps ($34E, $3630), then by the
  table at $371C (3 3 2 2 1 1 0 1 0, $3642, its index $34A), and on its last entry falls ($34F set, the fall's first
  step taken in the same frame). $34C keeps the direction held at the start, and the camera goes on that way. The
  fall shows the frame he was in; landing shows the standing frame.
- Ducking ($397C, on down, $355 set): 27 or 47 for 3 steps ($2D8), then 28 or 48 while down is held; let go
  ($39C6), 27 or 47 for 3 steps, then standing. No running meanwhile.
- Ladders and ropes (tiles $88 to $8D, $88 to $8A their tops; $3C4 set while on one). Each frame ($3A22, unless
  on one already or $3C6, set by letting go and cleared on landing) the tile just above the feet's, in the hero's
  column ($2C2 + $A3 facing right, + $83 left), is looked at: a ladder (a top only with $2C6 at 15 or more) takes
  him with the camera's x & 31 at 8 facing right or 24 left (frame 1 or 50); 2 to 7 or 9 to 16 short ($3C5) he
  walks there by himself (not while $34C carries him). Up ($34D6) climbs 2 lines a step, not past a top with $2C6
  under $1C; down ($3880) 2 a step while that tile is a ladder, else he lets go and falls. The frames step every 7
  ($2D8) through $3726 (2 1 0 1) or $372E (51 50 49 50). Left or right with up jumps off that way ($3114), with
  down lets go ($312C).
- Dying ($26FA: energy gone, $419 set, and neither $349 nor $34F): $4D4A runs instead of the rest of the frame. It
  mirrors frames 54 to 57 in place when he faces left ($4DE0), writes the ten entries of $4E00 (each an address
  less $40000 and the two sprites' control words: heights 48 42 34 26 20 16 8 3 2 1, all ending on line $AD) into
  those frames, turns his colours to $666 $444 $222 ($4DFA into the copper at $DAC and $1164), and shows the ten
  for 5 frames each ($41C up by 10, $2D8). At $41C = 100, $4E64 goes on to what follows a death.
- Fire ($433DC) uses the chosen item, by its type in $356 (1 the fist, about twenty others, each its own routine).
  The fist: frames 4 (right) and 7 (left) standing, 5 / 8 ducking, 6 / 9 jumping or falling, 10 / 11 on $3C4; four
  sprite pieces of the arm ($390 to $396, starting $95 $8D $8E $8F facing right, $83 $8B $8A $89 left) reach out 3
  pixels a frame while fire is held, to $B0, then draw back ($38F set) to below $92, and the punch ends ($435D8).

## The ground, falling and walls

The hero's place for the ground is a point fixed on the screen: the map pointer $2C2 (the map byte of the screen's
top left tile) plus 4 rows and 4 or 5 columns, and within that tile the column (camera x $2BE & 31) and the line
$2C6 (camera y & 31). The pointer moves on a column when the camera's low bits pass from 16 to 18, so the point
is the camera's x plus a constant: on the screen it is x 144 (the hero's sprites start at 127, so 17 pixels into
his picture) and line 128 (his picture's last line). The screen's left edge in the world follows from the
foreground's fetch ($38), its fine delay (BPLCON1) and BPL1PT, which is $2D0 plus $2E2; at the start of play it is
x 5354, the point at map column 171, 26 pixels in, row 12, line 30. The screen's top is the map pointer's row plus
the camera's y & 31. Both are checked against the emulator's display, whose foreground matches the map pixel for
pixel (`build/pf1line.py`).

- **Heights** ($5458, when the place is set up): for each of tiles $90 to $C7 a row of 16 bytes at $5125C, one for
  each two-pixel column: the first line from the tile's top with a pixel in any plane in the column's right-hand
  pixel, 32 when none. Then the place's own changes ($549E for the first place: tile $90 columns 6-8 and tile
  $9D columns 6-8 set to 6, tile $9E columns 6-8 to 3, tiles $91 and $92 all 0). `tools/export.py` works them
  out the same way into `ground.json`; they match the table in memory.
- **Walking** ($5036, each frame unless falling): in a ground tile the feet go straight to the column's height
  (the camera scrolled up or down by the difference, $3736 / $3B40); a height of 32 starts a fall. In another tile:
  at its top line, the feet go up onto the tile above (32 less its height); at its last line, down one; elsewhere
  a fall starts ($34F set, its steps $350 cleared, the direction held $BB2 kept in $34C).
- **Falling** ($50F8): each frame drops by the table at $51DC (1 0 1 1 2 2 3 3 4 4 5 5 5 6 6 6 6 7 7 7 7 8, the last
  held). In a ground tile with ground in the column: up to 3 lines below it the feet go back up onto it and the
  fall ends; above it, the fall ends when the drop reaches it. In a tile without, the same against the height in
  the tile below. The camera's moves in $34C's direction go on while falling, without the running frames.
- **Walls** ($33A6 right, $318E left): going right with the camera's low bits at 30, the tile one column on, on
  the row above the feet (on the feet's row when they are inside a tile), stops him if it is $BF or more; going
  left at 0, the tile one column back, if it is $B8 to $C0.

## Texts

The places' names and the conversations are in memory as text ("THE SEWER." at $30A0, "THERE'S ..." at $2D28,
more at $22D2A).
