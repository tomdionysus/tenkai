# Dune II remake: brief for anyone working here

Read `README.md`, `notes/formats.md` and `TODO/ACTIVE.md` first.

## Layout

- `build/` (not in git): `disks/1..5` extracted files, `exe/hunks.bin` the unpacked program from $1088
  (`exe/hunks.json`: hunk addresses), `look/` scratch pictures.
- `listings/game/`: the program disassembled by the kit's rd.py (parts of ~150 KB, named by address range).
- `tools/`: this game's Python tools (exporters, emulator profiles, traces). General Amiga or Westwood tools go in
  `../../tools/amiga` instead.
- `data/`: exported data the remake loads (PNG in the game palette, JSON).
- `common/`: the game logic (no DOM, no drawing, no timers), shared by server and checks.
- `server/`: the Node server. `src/`: the Tenkai page.

## Code rules

One class per file, named after it; no free functions; collaborators injected (IoC); no god classes. No 68k
addresses or constants in the remake's code: provenance in notes, tables in the class that uses them or in JSON.
No emoji anywhere.
