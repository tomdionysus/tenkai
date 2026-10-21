# Wreckers on Tenkai: active plan

Wreckers (Audiogenic, 1991, developed by Denton Designs, designed by John Heap; music by Warren Cann, effects by
David Whittaker) is an isometric Amiga game: the crew of space station Beacon 04523N, three officers and up to
ten programmable droids, against the plasmodian spores eating through the hull, inside with weapons and outside in
spacesuits with jetpacks, while the station's systems are kept from self-destruct. The remake was reverse engineered
from the original's own 68000 code and data (disassembled, and run in the emulated Amiga of the Amiga kit) and built
on Tenkai: the game runs in a Node server (`server/index.mjs`, on Tenkai's server kit), and the page is
a Tenkai client that draws what the server sends and sends what its player holds and does. Up to three players, one
per officer, play at once.

Rules that hold for all of it:

- The original's data stays out of the repository. `original/` (the disk image), `reference/` (the manual scans and
  screenshots), `listings/` (the disassembly), `build/` (what is extracted, captured or traced from the disk and the
  emulator) and `dist/` (the built bundle) are git-ignored: they hold copyrighted material or what is built from
  it and are never committed or published. `data/` (graphics, map, texts, sounds, generated from the disk
  by the tools) is tracked, as every remake's converted assets are, so a clone runs without the disk.
- Nothing of the game's rules is Tenkai's. Mechanisms another game would need with
  different data go into `lib/` (extend, never change what other games get); what makes it Wreckers stays here.
  Tooling whose only purpose is remaking a game lives in the Amiga kit, not in `lib/`.
- One class per file, named after it; no free functions beyond trivial private helpers; no god classes;
  collaborators given to a class, never reached for; a switch over one value, not an if chain.
- No address of the original in `src`: a rule's comment says what the rule is; the link to the original's
  routine is in `notes/sources/<Class>.md`. `tools/noaddresses.mjs` keeps it so.
- Fidelity is closed (the user, 2026-10-11: "we're beyond fidelity now"): the game is improved on, not matched, and
  no new comparisons with the original are made. But one player alone must still play the original's game tick for
  tick, and the recorded traces are the gates after every change: `npx jasmine
  --config=examples/wreckers/spec/support/jasmine.json` (60 specs); `node tools/stationcheck.mjs
  build/mc/station-2500.json` and `station-s31.json`; `TRACE=build/mc/move-11.json node tools/movecheck.mjs 11 2000`;
  `node tools/checks/roundtrip.mjs`; `node tools/checks/players.mjs`; the frame scripts played live headless (`node
  tools/frames/live.mjs examples/wreckers/frames/play.json --url ... --shots <dir>`, and `consoles.json`), the whole
  output read for `page error`; a lint with `standard` run from inside `examples/wreckers`; the four test pages loaded
  without errors; then the game in a visible tab. Not the frame baselines in `frames/*.baseline.json` (the user,
  2026-10-12: "we're beyond that").
- Testing uses a private server (`node server/index.mjs 8054 127.0.0.1`), never the user's own on 8053.
- What the user reports seeing is taken as correct and investigated as reported.

Finished work is recorded in `COMPLETED.md`.

## Reported, not yet reproduced

- Occlusion: the player's officer drawn in front of the bulkhead between the yellow-tiled room (zone 0) and the
  corridor (zone 7) while walking behind it, seen in play. Standing in that doorway (1276, 372) he is hidden
  correctly, the zone0 and zone7 pieces of that bulkhead have identical masks, and the server and client agree on
  his zone through a crossing, so the fault is transient. A debug mode (`?occlusion`) logging every frame where an
  occluder overlapping him is skipped or leaves him showing would catch it when it happens.

## Layout

- `original/` (ignored): the disk image, `Wreckers (1991)(Audiogenic)[cr CLS].adf`.
- `reference/` (ignored): the manual and screenshots.
- `listings/` (ignored): the disassembly split for indexing, `listings/game/<from>-<to>.asm` and
  `listings/title.asm`.
- `build/` (ignored): what the tools make from the disk and the emulator: `build/game.bin` and `build/game.s`,
  the coverage, extracted data, screenshots (`build/shots`), save states (`build/states/control.state`,
  `ingame.state`, `commander.state`), the recorded traces (`build/mc`), the screen verifications
  (`build/screens/verify`).
- `notes/`: what the reverse engineering found, by subject (`aliens`, `battlepod`, `droidlift`, `droids`,
  `frontend`, `lifts`, `menu`, `officers`, `outside`, `screens`, `sound`, `terminals`, `ui`, `weapons`), the names
  given to routines in `*-names.txt`, `notes/BRIEF.md` (how the reverse engineering was worked), and
  `notes/sources/<Class>.md`, the links from each class's rules to the original's routines and tables.
- `tools/`: the export, capture and tracing tools for this game (Python on the Amiga kit: `play.py`, `export.py`,
  `sounds.py`, `screens*.py`, `terminals_*.py`, `battlepod*.py`, `frontend_*.py`, `stationtrace.py`,
  `movetrace.py`...; Node: `remake_assets.mjs`, `stationcheck.mjs`, `movecheck.mjs`, `noaddresses.mjs`,
  `samecode.mjs`, `sources.mjs`, the probes), `tools/checks/` (`station.js`, `move.js`, `roundtrip.mjs`,
  `players.mjs`, `second-player.mjs`, `soak.mjs`), and `names.txt`, the names given to the original's addresses.
- ``: the game. `server.mjs` (the composition root under Node), `server/` (`GameServer`, `TickClock`,
  `WebSocketServer`, `WebSocketConnection`, `StaticFiles`, `StatusReport`, `Logger`, `LocalSocket`, and a README of
  how they fit), `src/` (the game's classes the server runs, `Sector`, `Station` and its agents, and the client's,
  `Wreckers.js`, `ClientAssembly` and its ports and parts), `data/` (the 22 JSON tables, the pictures as PNG, and
  `sound/effects` and `sound/music` as FLAC), `out/` (ignored, the built bundle), `index.html`, `check.html` (the
  station and movement checks drawn in the browser), the four test pages (`menu.html`, `screens.html`,
  `terminals.html`, `frontend.html`), and `traces`, a link to `build/mc` for `check.html`.
- `spec/`: 13 Jasmine spec files, 60 specs, of the server's classes and the client's parts; `support/jasmine.json`.
- `frames/`: the frame scripts (`play.json`, `consoles.json`, `two.json`, `podflight.json`, `lifts.json`,
  `outside.json`, `death.json`...) that `tools/frames/live.mjs` plays against a running server, and their
  `.baseline.json` from before the fidelity line was drawn (kept, not compared).
- `TODO/`: this plan and `COMPLETED.md`.

## Where it stands

- 2026-10-11: 1.0.0, the whole game from the start screen and title through play to the end sequences and the high
  score table, with save and load, checked against the original: the 12 recorded station traces and the movement
  traces for seeds 11-14 identical tick for tick. It was tagged `1.0.0` on a branch `original` (commit 4f4531d) in
  the folder's own git repository of the time; that repository is gone now that the folder is part of the main one,
  so the tag and the branch are not reachable from here. Fidelity was closed the same day.
- 2026-10-12: the remake's own architecture, in one day: every address out of the source, pause and the saves
  removed, the station as agents with snapshots, the game behind a socket, then in a Worker, then in Node only, and
  three players over the Node server with the multiplayer rules settled in the user's play-testing; the server
  hardened for days of play; the page filling the window with the HUD split into two halves; most of the drawing
  onto Tenkai (screens, indexed surfaces, fades, fonts, hotspots, sound voices). The user drew a line under Wreckers
  that evening.
- 2026-10-14: taken up again for Tenkai 0.4.0 (the `Page`, `Input` keys, `Hotspots` by box), a third pass that gave
  the engine `FrameClock`, `Ticker`, `Page.download` and `pickJson`, `Screen.shown` and `through`,
  `IsometricScene.glide` and `Palette.map`, and the client rebuilt as objects (`Wreckers.js` from 1,190 lines to
  330; `ClientAssembly`, six ports and eleven parts, 60 specs). The gates above all held at the end of it.
- The playable game today: three players over `server/index.mjs`, each page a client with no game rules in it;
  every screen that filled the original's frame is a Tenkai `Screen` over the live game; the commander screen is the
  lobby; one player alone plays the original's game tick for tick. No pause, no saving, no high score table.
- Unclear or disagreeing in the old files, to check in a tab: `LOCAL-ONLY.md` (2026-10-14) says the menu's RS, RL,
  S, L, HS and HL are drawn but do nothing and that G and P always work; the architecture plan (2026-10-12) says
  the menu's dead buttons are gone (only NEW and quit left) and pause with them, and that the score is gone. The
  README's controls follow `LOCAL-ONLY.md`, the later of the two, except P, which is left out as pause is gone.
- The Amiga kit the tools import was `tools/amiga`; the tools and the old notes still name it so, as
  `../../tools/amiga` from this folder, and `tools/wreckers.py`, `tools/sources.mjs`, `tools/samecode.mjs`,
  `tools/noaddresses.mjs`, `tools/checks/roundtrip.mjs`, the two probes, `server/index.mjs`,
  `server/README.md` and `notes/BRIEF.md` still say `examples/wreckers` in their comments. `spec/support/jasmine.json`
  has `"spec_dir": "examples/wreckers/spec"`, so the specs will not be found from the new place until it is changed.
  The repository has a `tools/amiga/` folder with the kit's layout (its README still says `examples/wreckers/`).
- `data/` (graphics, the map, texts and sounds taken from the disk, 48 files and the sound folders) is
  generated from `original/` by the tools and tracked, as every remake's converted assets are (decided 2026-10-21).
- `traces` is a link to `../build/mc` stored as a plain file (an `XSym` record, as a symlink copied through a
  file system without links); it is ignored by the folder's `.gitignore`, and `check.html` needs it remade with
  `ln -s ../build/mc traces`.
- Tenkai has gained, since these plans were written, `Typewriter` (a screen's words let out a letter at a time) and
  `Buttons` (a screen's buttons as a set on its hotspots), which bear on the two open items of the port below, and
  `NameEntry`, `IsometricScene`, `IsometricWorld`, `Motion`, `GameClient`, `StateDiff`, `Trails`, `ServerFinder`,
  `ServerConfig`, `StartScreen` with cover art and `GameEngine.frame(dt)`, which the client could use as they are.

## Open, in the order to take them

### The remake's architecture (the server's classes)

- [ ] A1 The server's big classes as objects, under the identical-output gates: `Station` (870 lines), `Droids`
      (893), `Aliens` (825), `Officer` (425). The target shape: `Droid` (one droid: state, stats, orders,
      walking), `DroidFleet` (a station's ten slots, the cursor of off-screen updates), `Doctor`, `Cleaner`,
      `RechargePad`, `Targeting` (the line tests shared with the aliens and the officers); `Alien` (one entity's
      state and AI), `AlienHorde` (the 256 entities, the live records, streaming), `Plasmozomb`. `DroidLift`,
      `DroidStates`, `AlienWaves` and `StationSystems` are out already. One class out at a time, its spec written
      with stand-ins, every gate identical.
- [ ] A2 The on-screen and off-screen AI of droids and aliens as classes of their own (part of A1).
- [ ] A3 `StationRules` and `StationTick` given only what they use (the rules need `lifts`, `power`, `useHatch`,
      `inPod`, `droids`; the tick the station's parts and the officers' phase calls), not the whole station; the
      magic numbers of each class named as it becomes an agent (state numbers such as `0x0a`-`0x11`, flag bits,
      packed encodings unpacked into fields).
- [ ] A4 Each server class loading its own data file (a static `files` list or `load(loader)`): `server/index.mjs`
      still reads the 12 tables (`world`, `officer`, `shots`, `lifts`, `aliens`, `messages`, `officers`, `droids`,
      `outside`, `battlepod`, `screens`, `terminals`) and hands them to `Sector`; a station's own data (map, world,
      occluders, entry points) loaded per station, so a second station can have different data.
- [ ] A5 The data files' keys renamed to game names (`aliens.json`'s `table`, `zombie`, `e`, `f` and the rest): the
      export tools (`tools/*.py`, `tools/remake_assets.mjs`) changed to write them and re-run against the
      emulator's captures, since the files are regenerated from the disk and never edited by hand. Until then the
      classes read the keys as they are.
- [ ] A6 The snapshot check (`tools/checks/snapshot.js`, not written): a `Sector` with one station run scripted in
      Node equals the browser's after the same commands; a sector with two stations of the same data and different
      seeds (each station's `Random` seeded from the sector's seed and the station's number) ticks both, and each
      station's snapshot equals that station run alone. `tools/checks/roundtrip.mjs` covers one station today.
- [ ] A7 `window.game` kept only as a debugging handle (the frame scripts' hooks `game.act`, `game.screens`,
      `game.console`, `game.zone`, `game.factoryOpen`, `game.ticker`, `game.archive`, `game.scanner`,
      `game.topScreen` still use it).
- [ ] A8 A test that drives two or three browser windows at once against the Node server (today: `frames/two.json`
      played with `tools/checks/second-player.mjs` as the other player, and `tools/checks/players.mjs` with four
      clients on one sector in Node).
- [ ] A9 A second station: the structure allows it (the sector ticks its stations in a fixed order; moving an officer
      between stations is a sector operation at an entry point, with no caller yet). What it is and how officers
      travel to it is a design for the user (see "Open decisions").

### The Tenkai port (the client)

- [ ] T1 Typed text through a `BitmapFont`: the dossier's and the terminals' typing follow the original's back-buffer
      routines (offsets, a counter over a list of entries) rather than a string a font could type. Tenkai now has
      `Typewriter`; the terminals and the dossier are its candidates.
- [ ] T2 `Buttons` for the commander lobby once its clicks are its own (the commander screen's and the dossier's
      buttons are a `Hotspots` group each, in `CommanderMenu`). Tenkai now has `Buttons`.
- [ ] T3 The screens' keys into their screens, with the original's guard (F1-F10, Tab, Q, Escape, B and M do nothing
      through a hatch or a bay door, in an airlock, or in an open pod): they are read in one place (`PlayInput`
      since 2026-10-14) rather than by each `Screen`.
- [ ] T4 The rest of indexed drawing: `ViewPicture` and `Screens` (pictures of the view with their own pixel arrays
      and the back buffer's text routines) wholly onto `IndexedSurface`; the HUD's split at line 135;
      `BackBuffer`'s picture and font loading; the front end's `Screen` with its held snapshot.
- [ ] T5 Left as they are on 2026-10-14, to revisit only if they get in the way: the screens' pointer (the engine's
      `mouseX` is current whether or not a screen is on top, `Screen.pointer` only while it is); `OutsideClear` (an
      RGBA flood with a dark threshold, not `clearEdges`' one colour); the view's shake (a count from the server,
      not a pattern); `check.js` and the four test pages as scripts (they are from before the fullscreen window and
      the split HUD: they show that the screens' modules load and draw, not how the game looks).

### Improvements beyond the original

- [ ] I1 The title's scrolling credits spaced so no lines touch ("PAUL SALMON" over "HERMAN SERRANO"): the strip is a
      picture (`data/frontend-scroller.png`), so those blocks must be rebuilt from the fonts;
      `tools/frontend_data.py` already draws the remake's own credit block that way.
- [ ] I2 The larger improvements, when wanted. The resizable-HUD plan of 2026-10-11 (the HUD cut into anchored
      pieces and tiled border runs by a `tools/hudpieces.py`, an atlas with a layout file, the moving parts placed
      by their anchors, a Tenkai nine-slice-and-beyond frame builder) was superseded on 2026-10-12 by the window
      layout, which drops the frame instead of rebuilding it; a setting to switch between the original's fonts and
      the cleaned ones was dropped (the user: no setting, the cleaned font is the only one).

## Open decisions

- A second station: another beacon, a different map, a reason to go there, and the way to it (the Battlepod, a
  shuttle, or a menu). The user's design when the rest is done.
- Watching: a fourth client is refused; watching the game as a spectator was left for later.
- The start screen's leaking click: the title takes a click from 300 ms after it shows because the start screen's
  click leaks through. A fix in Tenkai's `StartScreen` would change the engine's timing for every game; the guard
  stays in `FrontEnd` for now.
- Amiga Power's complaints about the original (diagonal movement on a joystick, uneven difficulty, droid
  programming for little visible return, re-entry only by the airlock left from) are open to improvement: the
  remake already walks a screen diagonal on two keys, orders a droid by one room click (no '>' icon first) and
  lets an officer back in through any airlock.
- Not pursued since 1.0.0 unless they come up as improvements: Monte Carlo fidelity runs (ten recordings at once
  finished none in 30 minutes on 2026-10-11; two or three at a time, overnight, if ever), the shared monitor
  counter, clicks only with the pointer on, Q recentring the view, the officer coming out of an airlock 4 pixels off
  in Y, the Battlepod hum changing pitch at once rather than at the driver's next reset, and two oddities seen once
  each in the original (a bay door that did not open, solid green droid heads in the Battlepod).
