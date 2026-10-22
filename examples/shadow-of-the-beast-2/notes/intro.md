# The intro

Disk 1's first stage (`data/intro/stage.bin`, loaded at $2B0) holds the intro's player and its first part; the
second part (`data/intro/part2.bin`) is read over the first at $16C04 at frame 885. `tools/intro.ts` cuts both from
the disk; `src/IntroMode.ts` is written from this. Addresses are in the first stage.

## The player ($7AE)

A part is a long (the offset of a table, unused here) and a script of words from $16C04 + 4: a command's number
times 4 (the table at $8A6), then its arguments; a negative word ends it. The script runs between frames ($7FA)
until something waits:

- while $BA6 counts down, nothing (the animation stops too);
- every $BB0 frames ($BB2 counting down), the animation player's turn ($8F6);
- a flash's time over ($BAA, $BAC): the level kept ($BA2) again;
- while $BA8 counts down, or with $BA8 negative until the animation has played out, the script waits;
- else the next command.

The frame's interrupt ($142A, then $14D8) counts $BAE up and $BA6, $BA8 (when positive), $BAA, $BB2 down, sets the
window ($E7C, $E7E, $E6E from $D6A), the colours ($1F04) and the planes ($E5A on), and takes the screen given to be
shown ($BBA).

| Command | Arguments | What |
|---|---|---|
| 0 ($A38) | l w w | play: the animation (the long, from $16C04, holds its offset); its picture decoded and shown at the level (-1: the level as it is), it plays again the first word's times |
| 1 ($A52) | | its frames start |
| 2 ($A5C) | w | the colours at a level |
| 3 ($A62), 4 ($A82) | | fade in, out: levels 1 to 16 (16 to 1), two frames each |
| 5 ($AA2) | w | wait ($BA6) |
| 6 ($AAA) | l w | a still: its picture (the long holds its offset) shown at a level |
| 7 ($AC4) | w | wait while the animation plays ($BA8), -1 until it has played out |
| 8 ($ACC) | w w | a flash: the level for some frames |
| 9 ($AF4) | l w w w | a sample (address, period, length; channel; repeats; volume x 4) |
| 10 ($B20) | w | wait until the part's frame |
| 11 ($B32) | l | music (a module) |
| 12 ($B46) | l | the colours a level changes, a bit a colour |
| 13 ($B4E) | w | frames between the animation's frames |
| 14 ($B56) | w | the window's first line (set with the next picture) |
| 15 ($B5E) | | the screen drawn on laid over the shown one where its first four planes have anything ($F90) |
| 16, 17 ($B6E) | w w | a channel's volume sliding |
| 18 ($B8A) | w w | a colour set |

An animation: a long (its picture's offset from it, negative for none), a word (its frames), then its frames'
changes one after another. Playing ($98A): the shown screen copied to the other, then each turn a frame's changes made
on the screen not shown, which is then shown ($A1A); at the end again ($9EA) or done.

## Pictures and frames

Two screens at $6C780 and $763C0, swapped by $DE0 ($1EC2). A picture ($E86): its lines and planes (words), its 32
colours, the runs' count less one, the longs at the end to clear less one, then runs: a byte n, n + 1 bytes when
positive, else the next byte (n & $7F) + 1 times, the planes one after another. A frame's changes ($BE8) go column of
bytes by column: a byte of ops less one ($FF the end, $FE an empty column, $FD and a byte: that many columns skipped),
each op 0 (a count and a byte: the byte count + 1 times down the column), positive (that many lines skipped) or
negative ((op & $7F) + 1 bytes down the column).

The colours at a level ($103E): each component times the level over 16, at most 15, for the colours in the mask
($BB4).

The window: 320 wide from $81, its lines from the line set ($E76, at first 70) for the picture's lines.
