# Finding and disassembling the code

How Wreckers' 233 KB main program was turned into a readable, searchable listing with names. Sources:
`local/wreckers/notes/BRIEF.md` (how the work was organised), `local/wreckers/TODO/COMPLETED/03d-wreckers.md`, `local/wreckers/notes/sound.md`
("A symbol table in the main program"), and the kit's `tools/rd.py`.

## 1. Linear first, recursive descent for real

`tools/disasm.py <file> <offset> <length> [address]` decodes straight through: fine for a bootblock or one routine,
wrong as soon as it crosses data (tables decode as nonsense instructions and swallow the code after them).

For a whole program use `tools/rd.py`, a recursive-descent disassembler (Capstone underneath):

```
python -I tools/rd.py game.bin 7dc 800 1aec 1196 --code=build/coverage.txt --names=names.txt > game.s
```

- Starts from the entry points given (Wreckers: the program's start $800, the level 3 interrupt handler $1AEC,
  another handler $1196) and follows branches, calls and fall-throughs, so code and data stay apart.
- Finds tables of routine addresses loaded with `lea` (jump tables for game modes, state machines) and follows
  them.
- Labels routines `F_xxxx` and branch targets `L_xxxx`, lists each routine's callers after its header, notes
  unresolved `jmp (a0)` / `jsr (a1)`, and prints everything not reached as data (hex with printable runs).
- `--code=<coverage file>`: addresses known to be instructions because the game ran them in the emulator
  (`emu/cover.py`); this reaches interrupt handlers installed at run time and code behind computed jumps.
- `--names=<file>`: lines of `<address hex> <name> [note]`. Names replace the F_/L_ labels and notes appear in the
  headers; any name starting `F_` is also taken as an entry point.

Iterate: run the game in the emulator over every part (title, menus, play, each screen) collecting coverage, run
rd.py again, read what is still data but looks like code (`4e75` = rts, `4e56`/`48e7` = link/movem at a
routine's start), add entries.

## 2. Find the entry points

- The start address from the loader (Wreckers: `jmp $800` after unpacking to $7DC).
- The interrupt vectors the program installs: writes to $64-$7C (levels 1-7 autovectors), especially $6C
  (level 3: vertical blank, copper, blitter) which is the game's heartbeat.
- Jump tables (`lea table(pc),a0; add.w d0,d0; move.w (a0,d0.w),d0; jmp (a0,d0.w)` and similar).
- Routines only reached by self-modifying code or copied code: from coverage.

## 3. Get names

- **A symbol table left in the binary.** Wreckers' main program still carried its assembler's symbol table: 477
  records of 14 bytes (an 8-byte name, a type word $A200 label / $A100 equate / $E000 absolute, a long value)
  at $37EEC-$39902, partly overwritten at run time by the copper list. It named the logic tick (`seqproc`), the
  sound call (`place_ef`), the camera (`fix_hero`) and hundreds more. `program/symtab.py` scans for such tables
  with a configurable record layout and writes them as rd.py names:

  ```
  python -I tools/program/symtab.py game.bin --base=7dc --out=symbols.txt
  ```

  Executables on a DOS disk may carry HUNK_SYMBOL blocks instead: `disk/hunk.py --names=`.
- **Strings** lead to the code that prints them: `program/strings.py --tables` lists printable runs (with the
  game's terminator, Wreckers' $FF) and the pointer tables that reach them. Wreckers' texts also used token
  bytes $80-$FE for common words (a word table at $26C48), which a plain string scan shows as broken runs: the
  break points are the tokens.
- **Your own names**, as each routine is understood, in a names file. Wreckers kept the shared file
  `tools/names.txt` and one `notes/<topic>-names.txt` per subject so several people (or agents) could work at
  once without editing the same file.

## 4. Make the listing searchable

A 7 MB listing is too big for code indexers and for reading whole. `rd.py --split=<dir>` writes it as parts of
about 150 KB named by address range, cut at routine boundaries (`listings/game/0007dc-005808.asm`, ...). Give
the game's folder its own local git repository (no remote) so basemind indexes it, then search by label or
address (`basemind -q code grep 'F_1D72'`) and read only the lines needed.

## 5. Read the code, confirm in the emulator

The method that worked: read the disassembly first (fastest), form a precise hypothesis (addresses, record
layouts, formulas, units, timings in logic ticks), then confirm it in the emulator: trap the routine, watch the
variable, change a value and see the effect. Wreckers' notes mark each statement "Confirmed" (seen in the
emulator) or "Code" (read only). Corrections happen: the table first taken for "the lift table" was the sliding
doors of the battlepod bays and airlocks (`local/wreckers/notes/lifts.md`, section 0), and an early reading said
there was no occlusion because the trace used had the officer where nothing covered him.

Useful emulator tools for this stage (04-emulator.md): `emu/watch.py` (who reads and writes an address),
`emu/finder.py` (which memory changes when the joystick is held), `emu/hotspots.py` (where the time goes, to find
the main loop, the renderer and the logic tick).

## 6. Hand-written assembly habits

Wreckers is hand-written assembly, not compiled C: no `link`/`unlk` frames, no C library, registers passed freely,
`movem` saves, data addressed absolutely, tables interleaved with code. Expect:

- records addressed by a base register and fixed offsets (Wreckers' 40-byte character records at $25F30);
- state machines as tables of routine addresses indexed by a state byte;
- `movep` for writing one byte to each of several bitplanes (a tile row's four planes in one instruction);
- self-modified immediate operands (a counter stored inside an instruction).

## Tools

| Tool | Use |
|---|---|
| `tools/disasm.py` | linear disassembly of a stretch |
| `tools/rd.py` | recursive-descent listing with labels, callers, tables, names, coverage, split parts |
| `tools/program/symtab.py` | find an assembler symbol table and write it as names |
| `tools/program/strings.py` | strings and pointer tables |
| `tools/disk/hunk.py` | relocate an executable into an image for rd.py; HUNK_SYMBOL names |
| `tools/emu/cover.py` | coverage for rd.py --code |
