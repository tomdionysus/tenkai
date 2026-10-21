# Running AmigaOS games: the a500 emulator

Games that load through AmigaOS (dos.library files, intuition screens, the console: Dune II, most later titles)
cannot be served by trapping a trackloader, as Wreckers' was. For those the kit has `native/a500`: an Amiga 500
in C, running the real Kickstart ROM, fast enough to script (about 20 times real time with drawing off).

## What it is

- **The machine**: a stock A500 with the standard 512 KB trapdoor expansion. 512 KB chip memory at `$000000`,
  512 KB slow memory at `$C00000`, the Kickstart ROM at `$F80000` (a 256 KB ROM shown twice), the ROM shown at
  `$000000` after reset until CIA-A's OVL is cleared, the CIAs at `$BFxxxx`, the custom chips at `$DFF000`,
  nothing in the autoconfig space. PAL, OCS, 68000 (Musashi, `vendor/Musashi`) at 454 cycles a line, 313 lines.
- **The chipset** (`custom.c`, `blitter.c`, `cia.c`), modelled on the hardware's behaviour (the Hardware Reference
  Manual, and UAE's documented model of it) at the level the OS and games see. Per-line timing; blits
  done at once with their interrupt; the copper run by line (a wait inside a line is released at its end);
  bitplanes, sprites and the display window drawn a line at a time when drawing is on.
- **The drives** (`trackdisk.c`): the lines are emulated as UAE's disk.cpp does them (the motor latched as a
  drive is selected, the head stepped on STEP's rising edge, track 0, write protection, the drive ID with the motor
  off, the change latch set when a disk comes out and cleared by a step with one in), so Kickstart's own trackdisk
  task notices swaps and raises its change interrupts itself. Only the drives on the command line are fitted (DF0
  plus one per extra argument; `-` fits an empty drive): each fitted drive costs the OS chip memory for its track
  buffer, and Dune II runs out of chip memory with four ("Memory Allocation Error").
- **The data** is not MFM: trackdisk's Open runs for real (its return is watched to learn each unit pointer), and
  BeginIO is trapped only for reads, writes and formats, answered from ADF images in memory (replied through
  exec's ReplyMsg when not quick). Everything else (change count and state, motor, interrupts) is the real device.
- **The disk changer**: `volume <name> <adf>` registers a disk by its volume name. dos.library's Open (-30) and Lock
  (-84) vectors are trapped; when either names a registered volume that is in no drive, its disk goes into DF1 (DF0
  with one drive) as a person would put it in: the old disk out at once, the drive empty for 100 frames (UAE's
  `DISK_reinsert` wait, so trackdisk's poll sees it go), then the new one in.
- **Input**: the keyboard as raw codes through CIA-A's serial register; the mouse counters (JOY0DAT) and buttons;
  a joystick in port 1 (JOY1DAT and CIA-A's fire bit).

Audio is timed but not heard: each channel's interrupt comes as its DMA starts and each time it has played its
buffer (LEN words, two samples each, PER colour clocks a sample), so audio.device and games that wait on a sample's
end run on (K240 hung without it); `audio <path>` logs the writes for the kit's Paula mixer. Not done (add when a
game needs it, from the reference): the copper's horizontal
timing within a line, dual playfield, HAM, interlace. CLI and Workbench text shows garbled (a blitter case not yet
right); games' own screens are correct.

## Building and running

```
native/build.sh                 # Musashi's generated sources (once)
native/a500/build.sh            # builds native/a500/a500
native/a500/a500 "Kickstart 1.3.rom" game1.adf game2.adf ...
```

It reads commands on stdin and answers each with a line starting `ok` (see `main.c`): `run <frames>`,
`type <text>` (`\n` Return, `\e` Escape), `key <hex code>` (pressed and let go), `keydown` / `keyup <hex code>` (a
key held across frames), `mouse <dx> <dy>`, `button left|right 0|1`, `joy <direction>` and `fire 0|1` (a joystick in
port 1: up, down, left, right, the diagonals such as `upleft`, or `still`), `click [frames]`, `shot <png>` (draws the next frame: 320 x 256, or 640 wide when hires was shown; each sprite's DMA list walked block by block),
`drawing 0|1` (draw every frame from now on, so the frame on screen can be read at any moment), `frame <png>` (the
frame on screen now, the last whole one drawn, written without running the machine: a check can look at a game
stopped at a breakpoint without moving it on; needs `drawing 1` since before that frame),
`palettes <json>` (the colours on each line of that frame), `peek <addr> <len>`, `dump <addr> <len> <file>`,
`insert <unit> <adf|->`, `volume <name> <adf>` (the changer), `format <unit> <name>` (an empty OFS disk),
`addfile <unit> <name> <text>` (a small file in its root), `saveadf <unit> <adf>`, `regs`, `custom <reg> [n]` (custom chip registers' words, as last written), `trace <n>` and
`history <n>` (the last instructions), `runto <addr> <frames>`, `cover on|off|clear` and `coverage <file>` (every
instruction address run, added to a file for `rd.py --code`), `count on|off|clear` and `counts <file>` (executions
per address in chip memory), `watch <lo> <hi> [r|w|rw]` and `accesses` (the instructions that read or wrote a
range; the blitter's writes too, as `b` against the instruction that started the blit), `quit`. Drive it from a script (a Node child
process, or a shell pipe):

```
printf 'run 600\nclick\nrun 100\ntype 2\\n\nrun 300\nshot out.png\nquit\n' | native/a500/a500 ks13.rom d1.adf d2.adf
```

The mouse counters are bytes: move in steps the game reads frame by frame (`mouse 8 8` then `run 1`, repeated),
never a large jump. Dune II moves its pointer a pixel per 4 counts.

Speed: about 2,000 frames a second (40 times real time) on Dune II's intro and play screen.

## For a new game

1. Use the configuration the game ran on (an A500 with the trapdoor suits most). The Kickstart ROMs are the
   user's (`~/Amiga/Kickstart 1.3.rom`, `3.1`).
2. Fit the drives the machine had (DF0 and DF1 for an A500 with an external drive) with the first two disks, and
   register every disk with `volume` (its name is in the root block: byte 432 the length, 433 on the name). A save
   disk can be made with `format`, `addfile` and `saveadf`. The changer then answers every "insert disk" itself.
3. Script the way in (cracker intros want a click; language prompts want keys) and keep the script with the
   game's tools, so captures and traces are repeatable. Dune II's is `local/duneii/tools/checks/original-play.sh`
   (boot to the play screen of Atreides mission 1, then `shot` and `palettes`).
4. Compare the remake against `shot` and `palettes` at the original's resolution (`tools/gfx/compare.py`), and
   take traces with `peek`/`dump` of the game's records (find them first: see the game's notes).

## Pitfalls met

- A "create save disk" choice formats DF0: a500 keeps disk writes in memory only, so the ADF on disk stays as it
  was.
- Kickstart 1.3 puts ExecBase in slow memory when there is some: anything that looks for it must accept
  `$C00000-$C7FFFF`.
- Hires fetches `(DDFSTOP - DDFSTRT) / 4 + 2` words a line, lores `/ 8 + 1` (HRM); hires data reaches the screen
  at `DDFSTRT * 2 + 9`, lores at `+ 17`.
- Blits must leave the pointers and the held A/B words where the hardware leaves them: the OS chains blits on them.
- More drives than the machine had cost chip memory: Dune II fails its 9.7 KB MEMF_CHIP allocation after the
  intro with four drives fitted (a black screen; the message is drawn in a colour the palette shows black).
- Disk swaps must leave the drive empty for a while: an instant swap is never seen by trackdisk's poll, and the
  game keeps asking for the disk.
- Injecting interrupts or calls into the OS from the emulator (a trampoline to `Cause`) crashes it; emulate the
  hardware line instead and let the OS react.
- Kickstart 1.3's dos.library slots are not all `jmp abs.l`; trap the vector address (base - offset), which every
  `jsr -n(a6)` passes through.
