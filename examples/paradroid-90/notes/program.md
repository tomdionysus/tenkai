# The program

Read 2026-10-15 from the listing (`listings/game/`, from `tools/image.mjs` and the kit's `rd.py`) and confirmed in
the A500 where marked.

## Loading (confirmed)

- The disk is the Angels crack: AmigaDOS, `S/startup-sequence` runs `intro` (the crackers') then `Paradroid90`.
- `Paradroid90` is one code hunk with no relocation table. Where AmigaDOS loads it, it relocates itself: it adds
  $1000 to every longword a byte-delta table lists (it was assembled at 0), copies a stub to $FF4 that copies the
  program to $1000-$4D2F8, and jumps to $257C. The image for the listing is memory at that moment
  (`tools/image.mjs` runs the emulator to the stub's last instruction, $FFA).
- The game never touches the disk afterwards (a watch on DSKLEN sees only Kickstart's write at frame 104).
- $257C sets the stack to $1000, probes memory (chip, slow at $C00000, the "GARY" test word), makes a heap over what
  it finds, installs its interrupt and trap handlers (vectors $64-$7C: $510A $509E $5054 $4FFC $4FBC $4F50 $4F4E;
  traps 0-15 from a table at $2464), and jumps to $9824.

## Shape

- a5 is $1000 throughout: variables are `$xxx(a5)`, so `$26a(a5)` is $126A. Interrupt handlers load a5 with 0 and
  read the same variables at $1xxx.
- An object system: `movea.l obj,a6; movea.l (a6),a4; move.w method(a4),d7; jsr (a4,d7.w)`: a6 the object, a4 its
  class's method table, d7 the method's offset. Most calls into the "kernel" (screens, sound, input, tasks) go so.
- Traps 5 and 6 are interrupts off and on (around list changes); traps 3 and 4 the same around blitter use.
- Interrupt levels dispatch through tables of handlers at $12E2 on (`jsr (a0)`), one per source.

## The frame and the logic pass (confirmed by counts)

- `tools/hotspots.mjs` counts instructions in play: the logic runs once every three frames (167 passes in 500
  frames, 16.7 a second). Routines entered once a pass: $2F46A (the objects' update, the heaviest), $2F68A, $A81E,
  $A91A, $B3D0 (the background copy), $B8EA, $3005C, $3008C, $308F8, $30960.
- The play loop is at $9B64: `F_b852`, then `F_a0ca`, `F_a0b0`, `F_a6fa` (wait for the scroll, `F_b8ea`, the
  objects' updates $2F46A and $2F68A, `F_a91a`), then the kernel object at $119E (methods $90 and $84) for the frame
  swap.
