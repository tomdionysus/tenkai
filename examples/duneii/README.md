# Dune II

Dune II: The Building of a Dynasty (Westwood Studios / Virgin Games, Amiga, 1993) remade on Tenkai from the
original's own code and data. A Node server runs the game (the logic in plain classes, ticked at the original's
50 a second); the browser page is a Tenkai client that draws what the server says and sends the player's orders.
The pictures, tables, scripts, strings, scenarios and sounds are the original's, read out of its five disks and
its unpacked program; the logic is ported from the program's disassembly (with OpenDUNE, the PC version's
reconstructed source, as the guide) and checked against the original running in the Amiga kit's emulator.

The original is not in this repository. `original/` (the disk images), `build/` (what is extracted and unpacked
from them, and the emulator's output), `reference/` (captures of the original and third-party sources kept to
compare against) and `listings/` (the disassembly of the program and its scripts) are git-ignored: they hold
copyrighted material and must never be committed or published. The remake is private and local unless an
agreement is reached with the IP owner.

## Getting the data out

Put the five disk images in `examples/duneii/original/` as `DUNE2-1.ADF` to `DUNE2-5.ADF`. Then, from
`examples/duneii`:

```
for i in 1 2 3 4 5; do ../../tools/amiga/.venv/bin/python -I ../../tools/amiga/tools/adf.py original/DUNE2-$i.ADF --extract=build/disks/$i; done
../../tools/amiga/.venv/bin/python -I tools/unpack.py build/disks/1/DuneII build/exe     # the program, unpacked
../../tools/amiga/.venv/bin/python -I tools/export.py                                   # data: palette, tiles, shapes, pictures, animations, fonts, strings
../../tools/amiga/.venv/bin/python -I tools/export_tables.py                            # the program's unit, structure, house, action and landscape tables
../../tools/amiga/.venv/bin/python -I tools/export_widgets.py                           # the play screen's widget table
node tools/export-sound.mjs                                                          # data/sound: DUNEGAME.ENG's effects and speech as WAV
node tools/export-explosions.mjs                                                     # data/explosions.json
node tools/bake-factory.mjs                                                          # data/factory from reference/factory
```

These paths are as the tools were written, when the Amiga kit lived beside this folder as `../../tools/amiga`. That
folder no longer exists: the kit is now `tools/amiga` at the repository root (`../../tools/amiga` from here, with
its own `.venv` made by its README's setup), and the scripts that import it (`tools/unpack.py`, `export.py`,
`emurun.py`, `emc-list.mjs`, `export-sound.mjs`, and `checks/mapcheck.py`, `fog-compare.mjs`,
`original-refinery.mjs`, `original-play.sh`, `original-mentat.sh`, `original-commands.sh`) still point at the old
place and need that path changed before they run. The emulator checks also need a Kickstart 1.3 ROM (the user's
own, at `~/Amiga/Kickstart 1.3.rom`) and the kit's `native/a500` built.

What each format is and how it was decoded is in `notes/formats.md`; the program's tables and their addresses in
`notes/program.md`.

## Build and run

```
cd examples/duneii
npm run build                                     # dist/main.js
node server/index.mjs 8060 127.0.0.1                 # http://127.0.0.1:8060/
```

The server takes a port, a host and a start: a scenario such as `SCENA001` starts in its battle, `MAPA2W` (house
letter, mission, W or L) opens on the map of Dune after a win, and nothing opens on the house choice.
`--resume <file>` takes up a saved game. The game is saved to `build/saves/server-<port>.json` when the server stops
(SIGINT, SIGTERM) and on SIGUSR2, so a restart with newer code keeps the game. The page connects to the server on
port 8060 at its own host; the same port serves the page and a `/status` page.

Checks: `npm test` runs the client's specs; `node tools/checks/build-check.mjs`
compares building with the original's log ("compared 23 differing 0"); `node tools/checks/battle.mjs [scenario]
[seconds]` runs a battle headless; `node tools/checks/screenshot.mjs <out.png> --url http://127.0.0.1:8064/`
shots the page at `?original` (320 x 200, scale 1) to set beside the emulator's captures in `reference/`.

## Controls

The left button selects (the house's own unit or any structure, to see its health) and presses the sidebar's
buttons; with an order waiting for a target, a click on the map or the radar gives it. A press on the map dragged
out is a box selecting the house's own units inside it. The right button held down drags the map a tile at a
time; the mouse wheel zooms the map about the tile under the pointer. The arrow keys scroll the map; with a unit
selected, a letter presses the order button whose name starts with it (Attack, Move, Retreat, Guard), and R the
structure's Repair button. The top bar's Options opens the original's window (Continue, Restart, Pick another
house, Load, Save, Game controls with Full screen and Zoom); MENTAT opens the Mentat's help. The system's pointer
is used, not a drawn one, and there is no edge scrolling.

## What is in the remake

- `common/`: the game. Ported from the program and OpenDUNE: the game timer and speed, the structure, house
  and production loops, BUILD.EMC on the script machine, structure animations, power and storage, unit movement,
  harvesting and spice, the refinery, friendly fire, win and lose, impacts and craters, remains and tracks, the
  campaign, computer players seated at every house no person plays, houses on teams, saves in named slots.
- `server/`: the Node server's parts; `server/index.mjs` puts them together.
- `src/`: the Tenkai page, objects with injected collaborators built by `ClientAssembly`; the map a
  `TiledScene` with `Shroud`, units, structures and explosions as entities in `Roster`s, the panels an
  `IndexedScene`, the windows `Screen`s with `Buttons`, the Mentats, the herald, the Bene Gesserit, the map of
  Dune. Pixel for pixel with the original where a capture exists; the map of Dune follows OpenDUNE where none does.
- `data/`: the exported data; `notes/`: what was found about the original; `tools/`: the exporters and
  checks; `spec/`: the client's specs; `TODO/`: the plan (`ACTIVE.md`) and the record (`COMPLETED.md`).

## Where it differs from the original

- Resizable screens: in a battle the play screen fills the window at the chosen zoom (the map the whole width, the
  sidebar laid over it); between battles the original's 320 x 200 is centred. The map's zoom and right-button
  drag, the box selection of several units, and letting go of a selection on empty ground are the remake's own.
- Still the remake's own, not yet the original's: the route finder (A*), unit behaviour (`UnitBrain` in place of
  UNIT.EMC), turrets, the team AI, and shots that land at once where the original flies a bullet. The intro and
  finale, the score, the Hall of Fame and the music are not there yet. `TODO/ACTIVE.md` has the list.

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.js` is its entry
- `server/`: the game's server on Node (Tenkai only as a library, if at all); `server/index.mjs` is its entry, the game's rules beneath it
- `common/`: what the client and the server both import (no Tenkai, no browser)
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `tools/`: the extraction, data and check tools
- `spec/`: the jasmine specs, run by `npm test` from this folder
- `notes/`: findings about the original
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `original/`: the original's own files (git-ignored: your own copy goes here)
- `build/`: what is unpacked or captured from the original on the way (git-ignored)
- `listings/`: disassembly listings of the original's program (git-ignored)
- `reference/`: third-party sources and scans kept for reference (git-ignored)
- `dist/`: the built page (git-ignored)

## Credits

Dune II is © 1993 Westwood Studios and Virgin Games; its data comes from the user's own disks and is not
distributed here. OpenDUNE served as the guide to the PC code base the Amiga program shares.
