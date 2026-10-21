# Wreckers

Wreckers (Audiogenic, 1991; developed by Denton Designs, designed by John Heap; music by Warren Cann, effects by
David Whittaker) remade on Tenkai from the Amiga original's own code and data. Space station Beacon 04523N is
attacked by plasmodian spores: three officers and up to ten programmable droids fight them inside with weapons and a
vacuum attachment, and outside in spacesuits with jetpacks as they eat through the hull, while the station's
systems are kept from self-destruct, across two decks joined by an elevator and shuttles. The original's graphics,
map, sounds, music, texts and rules were recovered by disassembling its program and running it in an emulated
Amiga; the remake's game runs in a Node server (`server/index.mjs`, Wreckers' own code), and the page is a Tenkai
client that draws what the server sends. Up to three players, one per officer, play at once.

## The original's data stays out of the repository

The disk image, the manual scans and everything taken or built from them are copyrighted and must never be
committed or published. These folders are git-ignored (the repository's `.gitignore`, `examples/*/...`):

- `original/`: the disk image, `Wreckers (1991)(Audiogenic)[cr CLS].adf`.
- `reference/`: the manual and screenshots.
- `listings/`: the disassembly of the original's program.
- `build/`: what the tools extract, capture, trace or save from the disk and the emulator.
- `dist/`: the built bundle.

`data/` (the graphics, map, texts and sounds the tools generate from the disk) is tracked, as every
remake's converted assets are, so a clone runs without the disk. Note `data/hud.png`, which was cut by hand
and has no tool.

## Getting the data out of the original

`data/` is generated from the disk and from save states of the original, run in the emulated Amiga of the
Amiga kit, which the tools expect beside this folder as `../../tools/amiga` (it was `tools/amiga`; the repository
now has `tools/amiga/` with the kit's layout, so from `examples/wreckers` the `../../tools/amiga` path below resolves to
nothing until a link is made or the path is changed). Set the kit up once (its README: a `.venv` with capstone, the
native Musashi build, its self-test), then from `examples/wreckers`:

```
../../tools/amiga/.venv/bin/python -I tools/play.py "<script>" <frames>     # with save=control: build/states/control.state
../../tools/amiga/.venv/bin/python -I tools/export.py                       # palette, tiles, map, world, sprites, occluders, outside
../../tools/amiga/.venv/bin/python -I tools/bulbscreen.py
../../tools/amiga/.venv/bin/python -I tools/factoryscreen.py
../../tools/amiga/.venv/bin/python -I tools/commander.py
../../tools/amiga/.venv/bin/python -I tools/sounds.py effects
../../tools/amiga/.venv/bin/python -I tools/sounds.py music
../../tools/amiga/.venv/bin/python -I tools/hum_retunes.py              # the Battlepod's retuned hums (after sounds.py effects)
node tools/remake_assets.mjs                                             # HUD pieces, fonts, texts, sounds (FLAC: needs flac)
../../tools/amiga/.venv/bin/python -I tools/screens.py                      # map and information screens: export, reference shots
python3 -I tools/screens_data.py                                         # ... into data (screens.json, screens-*.png)
```

`build/states/control.state` is a save state in play with the officer controllable on the upper deck (X 1020,
Y 356, Z 896; see `notes/BRIEF.md`). `tools/wreckers.py` tells the kit how the game boots; `tools/names.txt` names
the original's addresses as the code was understood; `notes/` holds what the reverse engineering found, by subject,
and `notes/sources/<Class>.md` the link from each class's rules to the original's routines.

## Build and run

The game runs in the Node server; the page is only a client of it, and the server serves the page too, so one port
gives both. From the repository root, build the page, then start the server:

```
npm run build                                     # dist/: the page and the test pages
npm start                                         # or: node server/index.mjs 8053 0.0.0.0,            # or: ... server.mjs 8053 0.0.0.0, for other machines
```

Open http://127.0.0.1:8053 (up to three players, each in a browser of their own), click the start screen (the
browser wants a click before sound), then pick a commander. The page finds the game at its own host's `/game`;
failing that, at `?server=ws://...` if given, or the address chosen last; failing all, it shows a config screen for
the server's address (kept in the browser for next time), which also comes up when the connection is lost. `?notitle`
skips the title. `curl http://127.0.0.1:8053/status` says how the game stands (players, tick, clock, connections,
memory, uptime). Stopping the server (Ctrl-C) ends the game in every page; restart it after changing the game's
logic, and rebuild the page after changing the client. `WRECKERS_LOG=debug` makes the server say more.

While working on the client, esbuild can serve it with rebuilds on every load (the page then shows the config screen
once, for ws://127.0.0.1:8053/game):

```
../../node_modules/.bin/esbuild src/main.js src/check.js --bundle --format=esm --outdir=dist --servedir=. --serve=127.0.0.1:8052
```

The four test pages (`menu.html`, `screens.html`, `terminals.html`, `frontend.html`; their scripts are the
`*-test.js` entries beside `main.js`) are served that way too, not by the game server. They are from before the
fullscreen window and the split HUD: they show that the screens' modules load and draw, not how the game looks.

## Checks

The remake is compared with the original tick by tick from recorded traces (fidelity was closed on 2026-10-11, so no
new traces are made, but one player alone must still play the original's game tick for tick). From `examples/wreckers`:

```
npm test                                                                  # 60 specs
node tools/stationcheck.mjs build/mc/station-2500.json                  # the whole station standing still
node tools/stationcheck.mjs build/mc/station-s31.json                   # the station with the officer walking
TRACE=build/mc/move-11.json node tools/movecheck.mjs 11 2000            # movement under random commands, seed 11
node tools/checks/roundtrip.mjs                                         # a station restored through JSON runs on identically
node tools/checks/players.mjs                                           # four clients on one sector, in Node
node --expose-gc tools/checks/soak.mjs [minutes]                        # three clients for minutes of game time: tick cost, bytes, heap
```

Each check reports the first tick where the remake differs; `WATCH`, `MAPS`, `HITS` and `DEBUG` in the environment
print more. New traces, should they ever be wanted, come from `tools/stationtrace.py 2500 > build/mc/station-2500.json`
(`--seed 31` for the walking one) and `tools/movetrace.py`, run on the kit. The same checks run in a browser,
drawing the original's characters and the remake's on the map as they go: `check.html` on the esbuild server, which
reads the traces through `traces`, a link to `build/mc` (`ln -s ../build/mc traces`); `?only=station-s31`
runs some, `?speed=1` runs slowly.

The frame scripts in `frames/` are played live against a running server from the repository root (`node
tools/frames/live.mjs examples/wreckers/frames/play.json --url http://127.0.0.1:8054/?notitle --shots <dir>`, and
`consoles.json`), the whole output read for `page error`; a lint with `standard` is run from inside `examples/wreckers`.
Testing uses a private server (`node server/index.mjs 8054 127.0.0.1`), never the user's own on 8053. The map and
information screens are checked against the emulator's pictures with `tools/screens_verify.py` and
`tools/screens_probe.mjs` (the `screens-test.js` entry built first), the menu and scanner with `tools/menu_scanner_*`.

## Controls

| Key | Action |
|-----|--------|
| Arrows or WASD | Walk. One key is one direction of the isometric grid (up is up-left, right is up-right, down is down-right, left is down-left); two keys walk a diagonal of the screen. Outside, they fly the jetpack. |
| Space, Ctrl or X | Fire (outside: spray) |
| F1 to F10, or a click on a slot | Choose a droid and open the map (from any screen); click a room to send it there. At the factory desk: the command port |
| Tab | The map screen for the selected slot; again, back to play |
| M | The archive (from any screen); again, back to play. On the map with a droid selected (not View Droid): move, the '>' icon, so a room click sends it there; again, stop picking |
| G, or a click on the lifeforce panel | The game control menu: NEW (RS, RL, S, L, HS and HL are drawn but do nothing: no saving, and no high score table). Y and N answer its questions |
| B, or a click on the scanner panel | The long range scanner (from any screen); again for the next battlepod |
| V | View Droid, on the map or the droid information |
| Q or Escape | Back to play from any screen (map, archive, terminal, console, factory, menu, scanner, the promotion letter) |
| 1, 2, 3 (or a click) | Commander screen choices |

Walk into a console, a cryo pod, a lift or an airlock to use it. The console's sliders take a click or the arrow keys.

As in the original, F1-F10, Tab, Q, Escape, B and M do nothing while the officer goes through a hatch or a bay door,
drifts out of or is lowered into an airlock, or stands in an open cryo pod (unless he has just woken there and not
moved yet); with the officer lying dead they (and V) bring the commander screen. G always works.

## What is in the remake, and how it differs from the original

The whole game: the title and credits, the commander screen with the officer dossier, play on both decks (the
scripted movement, the lifts, the twelve doors, the cryo pods, the consoles and bulb rooms, the data terminals and
the promotion letters, the droid factory, the map and information screens with View Droid, the archive, the long
range scanner, the game control menu), the aliens (waves, spores, hull eating, the big and small forms, spit, the
systems and the self-destruct, the plasmozomb and its grab), the droids (eight models, orders, patrol, combat, the
elevator queue, speech, the doctor, the cleaner, the recharge pad, floating without gravity, out of control), the
outside (jetpack, suit, spray, re-entry) and the Battlepod, the HUD (ticker, score box, slots, gauges, countdown),
the sounds and the four tunes rendered through the original's own driver, and the end sequences.

Differences from the original, on purpose:

- Three players at once, one per officer, over a Node server, instead of one controllable officer at a time with
  the others asleep; the commander screen is the lobby. Aliens and droids go for the nearest officer; a player who
  leaves frees his officer where he stands; a dead officer rises as his plasmozomb only when a plasmodian reaches
  the body; the last officer alive is warned.
- The game runs at its own clock and stops for no one: no pause, no saving or loading, no high score table. The
  menu's NEW starts over.
- The page fills the window: the view is as large as the window and the frame round it is gone; the HUD's bottom
  panel is split into two halves at the window's bottom corners; the static screens are centred at the original's
  size and fade at twice its speed; the title takes a click from 300 ms after it shows.
- The large font's one-pixel gaps through its strokes are filled at load, and the factory desk's description text
  is lined up with its headings (x 80, not 72).
- Keys walk screen diagonals on two keys; a droid is ordered by one room click (the original asks for the '>' icon
  first); an officer outside comes back in through any airlock (the original: only the one he left by); the alien
  noise plays instead of being cut by the station hum (a flaw of the original's driver).
- No pointer mode (Space fires; the mouse is the pointer). Officers behind walls that hide them were drawn as
  faint silhouettes, since turned down.
- Known small differences: the officer comes out of an airlock 4 pixels off in Y; the Battlepod hum changes pitch
  at once rather than at the driver's next reset; once docked the Battlepod cannot be left, as in the original.

## How it is put together

- `server/index.mjs`: the composition root under Node; `server/`: `GameServer` (the game state and its
  clock, connections, input, actions, ticks; the protocol Tenkai's `GameClient` speaks), `TickClock` (drift-free,
  catching up at most 4 ticks), `WebSocketServer` and `WebSocketConnection` (real WebSockets with no dependencies,
  permessage-deflate, backpressure, a heartbeat), `StaticFiles` (`index.html`, `out/` and `data/` only),
  `StatusReport` (`/status`), `Logger`, `LocalSocket` (several clients in one process, for the Node checks); a README
  of how they fit and the server's limits.
- `src/`: the game's classes the server runs (`Sector`, the game: its stations, players and clock; `Station`,
  one place with its agents ticked in the original's phase order: `Officer`s, `Droids`, `Aliens`, `AlienWaves`,
  `StationSystems`, `Lifts`, `DroidLift`, `Doors`, `Bulbs`, `Factory`, `Shots`, `Outside`, `Battlepod`, `Speech`, each
  with `snapshot` and `restore`; `Mover` on Tenkai's `Motion` and `IsometricWorld` used as a library; `Random`, the
  original's generator) and the client's (`Wreckers.js`, the `GameEngine` subclass; `ClientAssembly`, the composition
  root; the ports `Orders`, `PlayerView`, `StatusText`, `FactoryDesk`, `ScreenModePort`, `CommanderLobby`; the parts
  `FrontEnd`, `PlayInput`, `SeatScreens`, `StationEvents`, `ViewCamera`, `StationGround`, `StarField`,
  `AirlockArrows`, `PanelButtons`, `ConsoleControls`, `Gauges`; the screens, each a Tenkai `Screen` over the live
  game; `CharacterView` drawing between ticks through `Trails`; `ServerLink` on `GameClient`; `GameSound` on
  `SoundVoices`). The page keeps no rules: keys and buttons go to the server, which applies the original's guard.
- `data/`: 22 JSON tables and the pictures and sounds, generated as above.
- `tools/`: the export, capture and tracing tools, `tools/checks/` the Node checks.
- `spec/`: the Jasmine specs of the server's classes and the client's parts.
- `frames/`: the frame scripts for `tools/frames/live.mjs`, and their old baselines (kept, not compared).
- `notes/`: the reverse-engineering notes; `TODO/`: the plan (`ACTIVE.md`) and the record (`COMPLETED.md`).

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
- `frames/`: recorded frames the checks compare
- `notes/`: findings about the original
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `original/`: the original's own files (git-ignored: your own copy goes here)
- `build/`: what is unpacked or captured from the original on the way (git-ignored)
- `listings/`: disassembly listings of the original's program (git-ignored)
- `reference/`: third-party sources and scans kept for reference (git-ignored)
- `dist/`: the built page (git-ignored)
- `check.html`: another page of the game (a test page or a tool)
- `frontend.html`: another page of the game (a test page or a tool)
- `menu.html`: another page of the game (a test page or a tool)
- `screens.html`: another page of the game (a test page or a tool)
- `terminals.html`: another page of the game (a test page or a tool)

## Credits

Wreckers is the work of Denton Designs and Audiogenic (1991); its data comes from the user's own copy of the disk
and is not distributed here.
