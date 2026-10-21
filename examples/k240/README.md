# K240

K240 (Gremlin Graphics, Amiga, 1994), the sequel to Utopia: a real-time colony and mining game in which the player
runs a corporation in the asteroid belt K240, mines ores, builds on asteroid surfaces, researches at Sci-Tek,
trades, sends ships and missiles between asteroids and meets six alien races. It is remade on Tenkai from the
original's own code and data: the game in plain TypeScript classes ticked by a Node server at the original's rate,
the browser a Tenkai client that draws what the server sends and sends the player's orders. The rules, the belt, the
colonies' day, the aliens, every window and every text are the original's, read out of `playk240`'s listing and
its `.mgl` files, and checked against the original running in the Amiga kit's emulator, random draw by random draw.

The original is copyrighted and is not in this repository. `original/` (the three disk images), `build/` (what is
extracted or built from them) and `listings/` (the program's disassembly) are git-ignored, as a `reference/` folder
would be: they must never be committed or published. The remake needs your own copy of the disks.

## Getting the data out of the original

Put the three disk images in `examples/k240/original/` as `K240 (1994)(Gremlin)(M3)[cr PDX](Disk 1 of 3).adf`,
`(Disk 2 of 3)` and `(Disk 3 of 3)`. The tools use the Amiga kit at `tools/amiga` in the repository root (its Python venv,
`adf.py`, `hunk.py`, the A500 emulator `native/a500` with `~/Amiga/Kickstart 1.3.rom`, `AddressLint.ts`), as
`../../tools/amiga` from this folder.

```
cd examples/k240
K=../../tools/amiga/.venv/bin/python
for i in 1 2 3; do $K -I ../../tools/amiga/tools/adf.py "original/K240 (1994)(Gremlin)(M3)[cr PDX](Disk $i of 3).adf" --extract=build/disks/$i; done
$K -I ../../tools/amiga/tools/disk/hunk.py build/disks/2/playk240      # the main program's hunks
$K -I tools/mgl.py                                                   # unpacks every .mgl into build/mgl/ with the game's own routine
$K -I tools/image.py                                                 # relocates playk240 into build/image/slow.bin and chip.bin
for e in pictures sounds graphics rules belt military screens rotations; do $K -I tools/export/$e.py; done   # data/ by name
```

The exported data in `data/` is committed (JSON, PNG sheets of palette numbers, FLAC); the exporters are
rerun by the gates and must reproduce it exactly.

## Build and run

```
cd examples/k240
npm run build                                     # dist/main.js
npx tsx server/index.ts 8081 127.0.0.1               # the page at http://127.0.0.1:8081/, the game's socket at /game, /status
```

The server takes a port and a host, `--players <n>` (default 1: the original's single player; with several the
belt's time is never held and a player's seat is kept under their name, each page joining as `?name=Ann`) and
`--resume build/saves/server-<port>.json` (the game saved when the server last stopped; it saves on SIGINT, SIGTERM
and SIGUSR2). Port 8080 is the server's usual port; the checks use 8081-8085.

Checks: `npm test` runs the specs; `../../node_modules/.bin/tsc -p .` checks the types; `sh tools/checks/gates.sh`
runs everything (specs, the type check, the address lint, the exporters' rerun, the bundle, the monte carlo of every race,
the client played in Node, two pages on one server, the soak; logs in `build/gates/`). The checks against the
original (`tools/checks/original-*.sh`, `original-draws.ts`, `monte-original.ts`, `session.ts`) need the disks
and the kit's emulator. `npx tsx tools/checks/client-smoke.ts` plays the page in Node (every key, click, window
and screen), `client-several.ts` two pages on one server, `soak.ts` minutes of play.

## Controls

The original's, with the mouse: the left button builds the selected slot's building on the tile under the pointer,
or opens a building's window (hold it to see its name); the right button opens the pop-up menu on the asteroid
views and, in windows with rows, is the other direction of a left click. Keys on the asteroid views: 1-9 and 0
choose a building slot; Space switches the overlay view; D toggles demolish mode; S toggles ship selection; the
left and right arrows rotate the view a quarter turn; P pauses; V shows the version line; F1-F10 jump to the
asteroid stored in that quick-selection key. Names (a colony's, a save's) are typed with the keys, Backspace and
Return.

## What is in the remake, and where it differs

- `server/game/`: the belt and its asteroids, colonies and their day, buildings, the market and the Imperial
  transporter, Sci-Tek, ships and their orders, flight over surfaces and in space, fleets, combat, missiles,
  surface damage, explosions, sensors, intelligence, the random events, the six alien races, saves; several
  corporations in one belt (seats).
- `src/`: the setup, alien choice and briefing, the asteroid view in four rotations with its overlay and
  space view, the belt map, the menus, every window of the original, Sci-Tek, intelligence, the spy map, saves,
  pause, the version line, the outros, effects and speech.
- Checked against the original: the start's 381 random draws and whole games replayed draw for draw on the
  original's pass schedule (an idle and a scripted game to day 256, a fed one to day 290); 20 + 20 runs of each
  compared statistically; every window set beside the original's shot (`notes/screens.md`, `notes/checks.md`).
- Differences: the original's 320 x 200 screen is kept whole and centred at the largest whole scale in the window.
  The authorisation screen (day 60) is not in the remake, so the original's half day of game work lost there is not
  lost here. Not ported (`notes/checks.md`): the colony's surface hits counted and blasted at its day (the remake
  blasts at the hit), START NEW COLONY's approach over column 0 and the large ships' arrival scripts, the spy
  mission's turn in space, the player's patrol flight, the climb for orders without GO TO, the hangar landing and
  the survey's steps, one shared space list for missiles and ships. The remake's own saves, named slots on the
  server, not the original's format. English only (the French and German texts exported, unused).
- Multiplayer is the remake's own: with several corporations time runs on with no pause, the market is shared, a
  leaving player's corporation runs on idle and the same name takes the seat back, corporations cannot fight each
  other, and a corporation that loses its last colony is out while the belt goes on.

## Layout

- `notes/`: the original read (the program, the belt, the rules, the military, the aliens, graphics, the screens
  and input, sound, the checks); `tools/`: the unpacker and relocator, the exporters, the checks, the reference
  functions; `server/`: the composition root on Tenkai's server kit and the game (`server/game/`); `common/`: the
  data's readers and `types.ts` (the tables' interfaces, the orders, the events and the view each player is sent),
  shared by both sides; `src/`: the client; `data/`: the exported data; `spec/`: the specs;
  `TODO/`: `ACTIVE.md` and `COMPLETED.md`.

## The client's shape

- `src/main.ts` makes the Page, the `ClientAssembly` and the `K240Client` (the engine) and starts it; the assembly
  builds every part and joins the server (Tenkai's Assembly).
- `Gui` is what every screen and window shares: the engine, the session with the server, the assets, the painters
  (`WindowArt`, `TextPainter`, `TextBlock`, `Pictures`), the sounds, the message line (Tenkai's `MessageLog`), and the belt's time held
  while something modal is open (`hold`, `release`).
- A window is a class in `src/windows/` extending `GameWindow` (a modal Tenkai `IndexedScreen` with its own
  320 x 200 surface), laid out from its descriptor in `data/screens.json` (`windows.<name>`: title, body and bar
  frames, icon buttons as Tenkai `Buttons`). It gives `openWith(options)` (what it is about, then `this.show()`),
  `acts()` (`{ icon: () => ... }` for its bar; EXIT, 10, closes by default), `content(surface)` (the body:
  `this.gui.blocks.draw(surface, '<textBlock>', values)` runs one of the original's text blocks, `this.write`,
  `this.number`, `BarPatterns.draw` the bar gauges, `this.gui.pictures.draw` with `map: this.gui.art.upWindow`),
  `press(x, y)` and `right(x, y)` for presses in the body, `key(code)`; `this.state` is the server's view
  (`server/game/WorldView.ts`), `this.session.act({ type, ... })` an order (`server/game/Orders.ts`). Windows are
  registered by name in `src/windows/index.ts`.
- A full screen (the setup, the alien choice, Sci-Tek, intelligence, the spy map, the outros) extends `FullScreen`
  (an `IndexedScreen` with a picture, text typed on a Tenkai `Typewriter`, and a text menu's choices as hotspots);
  the pause and the version line are `HeldScreen`s (plain Tenkai `Screen`s that hold the time). Both are registered
  in `src/screens/index.ts`.
- `tools/checks/look.ts` and `look-window.ts` draw the view, a window or a screen in Node with the client's own
  painters, to set beside the original's shots in `build/screens/`.

## Credits

K240 is copyright 1994 Gremlin Graphics; its data comes from the user's own copy of the game and is not
distributed here.
