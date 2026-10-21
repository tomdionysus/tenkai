# Briefing for reverse engineering Wreckers (Amiga, 1991)

Read TODO/COMPLETED/03d-wreckers.md (this repository) first: it records everything established so far (disk, memory
layout, renderer, world model, rectangle types, occluders, sprites, movement scripts). This file adds how to work.

## Ground rules

- Local only. Never publish, upload or commit anything. Do not use git in this folder or the Tenkai repo.
- Do not edit TODO/COMPLETED/03d-wreckers.md, tools/names.txt, or the remake (the game's folder). Write your findings only to your
  own notes file, notes/<topic>.md, and your proposed names to notes/<topic>-names.txt (same format as
  tools/names.txt: `<address hex> <name> [note]`).
- Method: read the disassembly first (it is the fastest way), and use the emulator to confirm a reading or to see
  data at run time. Be specific: addresses, record layouts, formulas, units, timings in logic ticks.
- No emoji. Plain text. Write findings as you go, so partial work survives.

## Use basemind (required)

You must use basemind for searching and navigating, not grep, rg, sed or cat over the listing. Run it from
examples/wreckers (and tools/amiga for the kit):

    basemind -q code grep '<pattern>'          # full-text search across the listings, notes, tools, remake
    basemind -q code find '<name fragment>'    # find a file by name
    basemind -q code outline <file>            # symbols of a Python/JS file (tools/, src/)
    basemind -q code symbols '<name>'          # where a Python/JS symbol is defined
    basemind -q rescan                         # after you write or change files, so others see them

The listing is in listings/game/<from>-<to>.asm, one file per address range (start a search with a label such
as F_23FE or an address like 0023fe), and listings/title.asm for the title program. Read only the line range
you need (Read with offset/limit) once basemind has told you where. examples/wreckers and tools/amiga are local
git repositories only so basemind can index them: never add a remote, never push, and do not commit.

## Files

- listings/game/*.asm (and build/game.s, the same in one file): the main program disassembled (recursive descent, routine labels F_xxxx, branch labels L_xxxx,
  callers listed after each routine header, data regions with detected routine tables). The program runs at
  $7DC-$398F2 (build/game.bin). Regenerate with names if useful:
  `../../tools/amiga/.venv/bin/python -I ../../tools/amiga/tools/rd.py build/game.bin 7dc 800 1aec 1196 --code=build/coverage.txt --names=tools/names.txt > /tmp/x.s`
- tools/names.txt: names given so far.
- build/states/control.state: a save state in play, officer controllable at X 1020, Y 356, Z 896 (upper deck).
  build/states/ingame.state: just after the game starts. build/states/commander.state: commander selection.

## The emulator (tools/amiga, see its README.md)

Run Python with `../../tools/amiga/.venv/bin/python -I` from examples/wreckers. In a script:

    import sys; sys.path.insert(0, 'tools')
    from wreckers import resume
    from play import joydat
    m = resume('build/states/control.state')     # an emulated Amiga at that point
    m.run_frames(50)                               # 50 PAL frames
    m.read(addr, n) / m.write(addr, bytes) / m.long(addr) / m.reg('d0') / m.reg('d0', value)
    m.trap(addr, fn)        # fn(m) before the instruction at addr runs; return True to return from the routine
    m.replace(addr, fn)     # replace a routine with fn(m)
    m.watch(lo, hi); ...; m.accesses()   # every access to [lo, hi): (pc, address, size, is_write)
    m.clear_coverage(); ...; m.counts()  # executions per instruction address
    m.joy = joydat('up'|'down'|'left'|'right'|'still'); m.fire = True/False
    m.screenshot('build/shots/<topic>-x.png')   # then look at it

Logic ticks: each call of F_1D72 is one movement tick (about 14 a second). Input (F_0C94 via F_0CC8) runs before
movement in each tick. The joystick's up/right/down/left are world +X/+Y/-X/-Y. Characters: 19 records of 40
bytes from $25F30 (player first): +0 type, +1 state flags, +7 command, +8 animation, +9 step, +$A X, +$C Y,
+$E Z, +$10/+$12 screen position, +$14 current script, +$18 script table, +$1C frame table, +$20 frame,
+$22/+$23 sprite width/height, +$24 zone. Game mode / screen: byte $B5E8 (routine table $63E0, 13 modes).

Use build/shots/<topic>-*.png and build/<topic>-* for your own outputs.
