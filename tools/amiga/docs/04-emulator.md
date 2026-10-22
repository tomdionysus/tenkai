# Running the game's own code: the emulated Amiga

The kit's machine (`tools/amiga.py`, with `native/machine.c` and the vendored Musashi 68000) runs a game's own code
so it can be watched, stopped, changed and measured. It is not an emulator for playing: it is a laboratory. Sources:
the kit's README ("The machine", "Lessons"), `local/wreckers/notes/BRIEF.md` ("The emulator"),
`local/wreckers/tools/wreckers.py`, `play.py`, `finder.py`, `cover.py`, `profile.py`, `snapshot.py`.

## 1. What it is

A 68000 with 512 KB of chip memory, run a scanline at a time (454 CPU cycles, 313 lines a PAL frame), with the
custom chips as registers (interrupts with real levels, the beam position, joystick and buttons), the CIAs
decoded as the hardware does, a copper run in step with the CPU, a bitplane display (`m.screenshot(path)`, and
`m.line_palettes` for each line's palette) with dual playfield and DMA sprites, and a blitter (area mode). Not
emulated: sprites set by the CPU straight into their data registers, blitter line mode,
audio output (Paula's registers are kept; `paula.py` renders them), the disk hardware (the game's loader is
trapped instead) and memory beyond 512 KB.

## 2. Start the game: a game profile

The emulator tools take `--game=<profile.py>`: a Python file with `machine(log=None)` returning a running
`amiga.Amiga`, and optionally `resume(state, log=None)` (`tools/emu/game.py`). Write it from what the disk work
found (01-disk-and-loaders.md):

```python
from amiga import Amiga
from packers import decrunch_lz2

def machine(log=None):
    m = Amiga('original/game.adf', log)
    block = m.disk[0x3ec00:0x3ec00 + 0x8c00]           # what the bootblock loads
    m.load_image(0x440, block[0x40:0x40 + 0x8158])      # where that block copies itself
    m.start(0x440, d0=0x7c000)                          # the registers the bootblock leaves
    m.serve_sector_loader(0x7d16)                       # the title program's loader
    m.serve_sector_loader(0x24798)                      # the main program's own copy
    m.replace(0x4f480, fast_unpack)                     # optional: a slow routine in Python
    return m
```

That is the whole of `local/wreckers/tools/wreckers.py`; `examples/tiny_game.py` is a self-contained toy. Skip the
bootblock itself unless it matters: start at the code it would jump to, with the registers it would leave.

## 3. Traps, replacements, watchpoints

- `m.trap(addr, fn)`: `fn(m)` runs before the instruction at `addr`; return True to return from the routine
  (as `rts`). Use it to count calls (a logic tick), log arguments, change registers or memory at a precise
  point, or skip a routine.
- `m.replace(addr, fn)`: the routine at `addr` becomes `fn(m)`. Switch off moving parts for clean captures
  (`m.replace(0x1da52, lambda mm: None)` removed the bulb console's figures), feed scripted input, or substitute a
  slow routine.
- `m.watch(lo, hi)` then `m.accesses()`: every read and write to a range with the instruction's address (kept
  in C). `emu/watch.py` wraps it: `watch.py --game=... --from=state 25f3a 25f3c 30 --writes`.
- `m.read`, `m.write`, `m.word`, `m.long`, `m.reg(name[, value])`, `m.disassemble(pc)`.

## 4. Save states and scripted input

`m.save_state(path)` / `m.load_state(path)` save everything (CPU registers, chip memory, chips, copper). Get to an
interesting point once and keep the state; every later experiment starts there in a second. Wreckers' work ran
from a handful of states (in play with the officer controllable, just after the game starts, the commander
screen). States are pickles of the registers, not Musashi's context block (its pointers are only valid in the
process that saved it).

Input is scripted by frame (`emu/inputscript.py`): `"10:right,40:fire,42:nofire,60:shot,61:save=start"`.
`emu/play.py` runs a profile with a script, taking screenshots and states:

```
python -I tools/emu/play.py --game=tools/wreckers.py --script="0:fire,600:save=title" 700 --every=100
python -I tools/emu/play.py --game=tools/wreckers.py --from=build/states/title.state --script=0:right 50
```

For things a joystick cannot reach quickly, write memory directly (put a character at a position, set a timer
near zero, inject an enemy) or call the game's routine for the action from a trap (the keyboard handler's code,
a mode change). Wreckers' `build/ui/drive.py` wrote key codes into the game's own key variable and pointer
positions into its mouse variables.

## 5. Finding things

- **Variables**: `emu/finder.py --hold=right` records memory every frame while a direction is held and lists
  words and bytes that move steadily one way (positions, counters). It found the officer's X and Y in the
  character records ($25F3A, $25F40 in Wreckers).
- **Who owns a variable**: `emu/watch.py` lists the instructions that write it; the first one is usually the
  routine to read.
- **Where the time goes**: `emu/hotspots.py --listing=game.s` adds up instruction counts per routine (counts
  are kept per instruction in C, almost free). The logic tick shows as a routine run a steady number of times a
  second; the renderer and the display copy dominate.
- **Code not found by recursive descent**: `emu/cover.py` accumulates every executed address into a file for
  `rd.py --code`.
- **The whole machine at a moment**: `emu/snapshot.py` writes `mem.bin` (512 KB from 0), `state.json` (registers,
  custom registers, palette) and a screenshot; the static tools then read `mem.bin` as an image with base 0:
  `gfx/copper.py mem.bin <list address>`, `gfx/frametables.py scan mem.bin`, `gfx/planar.py`.

## 6. Speed

The CPU runs in C, but the chips, copper and display are Python, run per scanline: under 10 frames a second with
a bitplane display on (the example game runs at about 8), many times faster with no display (a sound driver run
alone renders 300 frames in under a second). Wreckers in play ran roughly one logic tick a second. Plan for it:
start from states, capture only what is needed, switch off the screen drawing for long traces, and run long
recordings a few at a time (ten parallel station traces finished none in 30 minutes; two or three at a time
worked).

## Tools

| Tool | Use |
|---|---|
| `tools/amiga.py` | the machine |
| `tools/emu/game.py` | load a game profile |
| `tools/emu/inputscript.py` | frame-by-frame input scripts, JOY1DAT encoding |
| `tools/emu/play.py` | run with a script, screenshots, save states |
| `tools/emu/finder.py`, `watch.py`, `hotspots.py`, `cover.py`, `snapshot.py` | find, watch, measure, dump |
