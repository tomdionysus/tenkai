# Pitfalls

Things that went wrong, or nearly did, while reverse engineering Wreckers, and how to avoid them. Each cites where
it was found.

## Emulation

- **Unicorn's 68000 (2.1) is not usable**: reading SR after a compare can give wrong flags, so an interrupt
  between a compare and its branch breaks the branch, and RTE loses the stack pointer. Musashi is exact. (Kit
  README, "Lessons"; the venv still has unicorn installed, unused.)
- **Save states must not hold Musashi's context block**: it contains pointers valid only in the process that
  saved it. Save the registers instead (`amiga.save_state`). (Kit README.)
- **Traps set up by the profile are not in the state**: a state restores memory and registers, not Python traps
  (served sector loaders, replaced routines). Restore by building the machine with the profile, then loading the
  state (`game.Game.machine(state=...)`, `local/wreckers/tools/wreckers.py resume()`).
- **The emulator is slow**: the chips run in Python per scanline (roughly one Wreckers logic tick a second in
  play). Start from states, keep runs short, run long recordings two or three at a time
  (`local/wreckers/LOCAL-ONLY.md`, "Not in 1.0.0").
- **Not emulated**: sprites (the mouse pointer is invisible in screenshots), blitter line mode (logged when used),
  the disk hardware (a loader that is not trapped hangs or reads nothing), memory above 512 KB (a game that
  checks for more memory takes the 512 KB path; Wreckers then loads files 4 and 5 from disk when needed instead of
  preloading them).

## Disk and packers

- **A packer's checksum covers its input, not its output**: compare unpacked data with an independent result.
  (Kit README.)
- **A cracked disk is not the original**: Wreckers' copy had the cracker's intro loaded first by a changed
  bootblock. Note where the crack's code ends and the game's begins.
- **Blob lengths from loaders are in whole sectors**: the packed data ends somewhere in the last sector;
  `packers.find_end` finds where.

## Code

- **Recursive descent misses code**: interrupt handlers installed through the vector table and code behind
  computed jumps need entries from the running game (coverage). (Kit README.)
- **A first reading can be wrong in a way that looks right**: the table first taken for "the lift table" was the
  bay and airlock doors (`local/wreckers/notes/lifts.md`, section 0); "there is no occlusion" came from a trace
  where nothing covered the officer (`local/wreckers/TODO/COMPLETED/03d-wreckers.md`, "Characters and objects on screen"). Confirm each
  reading in the emulator and mark it confirmed or code-only.
- **A symbol table overwritten at run time**: Wreckers' copper list was built over the first records of the
  assembler's symbol table; read it from the file, not from memory.
- **Token-compressed strings break string scans**: bytes $80-$FE standing for words split each message into
  short runs.

## Graphics

- **Palette splits**: a screen can use different palettes above and below a line (Wreckers: lines 0-134 palette
  A, 135-199 palette B). Graphics extracted with one palette are wrong in the other part
  (`local/wreckers/tools/hud_palette.py`).
- **The visible frame lags the state**: with a back buffer, the screen shows what was drawn from the previous
  pass's state. Pair pictures with the right state (`local/wreckers/tools/dossiercheck.mjs`, `screens.py`).
- **Display coordinates are not screen coordinates**: the emulator's frame starts at a fixed beam line; Wreckers'
  play display is lines 25-224 of it (`local/wreckers/tools/bulbscreen.py`, FIRST = 25).
- **Mirrored frames are made at run time**: only one facing is stored; the remake must mirror.

## Checking

- **Inject input where the game reads it**: replacing the input routine, not writing the joystick register, keeps
  the timing of input within a tick the same as the player's; and check whether the game reads input before or
  inside its tick routine (`emu/tracer.py`, `TickTracer.drive`).
- **Box rules**: the original's `x0 < X <= x1` against a library's `x0 <= X < x1` shifts every box by one
  (`local/wreckers/tools/export.py`).
- **Report the first difference only**: everything after it follows from it.
