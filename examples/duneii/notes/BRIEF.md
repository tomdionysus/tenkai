# Dune II remake: brief for anyone working here

Read `LOCAL-ONLY.md`, `notes/formats.md` and `TODO/ACTIVE/03h-duneii.md` (this repository) first.

## Use basemind (required)

Code lookups go through basemind (MCP `code` modes grep/symbols/outline/references, or `basemind -q code ...` from
the Tenkai repo root, which indexes local/). A hook blocks grep, rg, sed, awk, head, tail and cat over files in
Bash: use the Read tool with offset/limit, and Python scripts for edits and searches over binary data.

## Layout

- `build/` (not in git): `disks/1..5` extracted files, `exe/hunks.bin` the unpacked program from $1088
  (`exe/hunks.json`: hunk addresses), `look/` scratch pictures.
- `listings/game/`: the program disassembled by the kit's rd.py (parts of ~150 KB, named by address range).
- `tools/`: this game's Python tools (exporters, emulator profiles, traces). General Amiga or Westwood tools go in
  `../amiga-tools` instead.
- `remake/data/`: exported data the remake loads (PNG in the game palette, JSON).
- `remake/src/`: the game logic (no DOM, no drawing, no timers), shared by server and checks.
- `remake/server/`: the Node server. `remake/client/`: the Tenkai page.

## Code rules

One class per file, named after it; no free functions; collaborators injected (IoC); no god classes. No 68k
addresses or constants in the remake's code: provenance in notes, tables in the class that uses them or in JSON.
No emoji anywhere. Do not commit; leave commits to the lead.
