# Dune II on Tenkai: active plan

Dune II: The Building of a Dynasty (Westwood Studios / Virgin Games, Amiga, 1993) remade on Tenkai from the
original's own code and data. The game runs in a Node server (`remake/src`, plain classes with no drawing, no DOM
and no timers of their own, ticked at the original's 50 a second by `remake/server.mjs`); the browser page
(`remake/client`, on Tenkai) draws the state and sends orders. It must play exactly like the original, checked
against the original running in the Amiga kit's emulator; resizable screens are the one difference allowed from
the start, and the whole is laid out so allied, PvP or mixed multiplayer can follow. Started 2026-10-13.

Rules that hold for all of it:

- The original's data stays out of the repository: `original/` (the five disk images), `build/` (what is extracted
  and unpacked from them, the emulator's saves and shots), `reference/` (captures of the original and third-party
  sources kept to compare against) and `listings/` (the program and scripts disassembled) are git-ignored and are
  never committed, published, packaged or deployed. The remake is private and local unless the user reaches an
  agreement with the IP owner.
- Every mechanism is found in the original before it is written: the program unpacked and disassembled (the kit's
  rd.py, routines named after OpenDUNE's, the same Westwood C code base), the original run in the kit's A500
  emulator and traced. No 68k addresses or constants in the remake's code: provenance in `notes/`, tables in the
  class that uses them or in `remake/data` JSON.
- Code rules (the user, 2026-10-11): one class per file named after it; no free functions; collaborators injected
  at construction (never a shared `game` object, module singletons or fields patched afterwards); no god classes;
  a switch or a table over an if chain. No emoji anywhere.
- Tenkai is a client-side framework and an engine, not a remake kit: mechanisms move into `lib/` (each with specs
  and API docs, the other games checked after), decisions and data stay with the game; extend rather than change.
  `GameState` and `Place` stay in the game's server code for that reason.
- Pixels are checked by eye and side by side (`tools/checks/screenshot.mjs` against `reference/`), not by baseline
  gating (the user). The specs are of decisions, not pictures.
- Order of work (the user, 2026-10-13): a faithful remake checked against the original; archive that version (a
  standalone snapshot, as `~/devroot/Wreckers2026` was); then a 1080p-capable display and networked multiplayer.
- One commit per step; the live game on port 8060 is restarted only for a client build.

Finished work is recorded in `COMPLETED.md`; the findings about the original are in `notes/`.

## Layout

- `original/` (git-ignored): the five disk images `DUNE2-1.ADF` to `DUNE2-5.ADF`.
- `build/` (git-ignored): `disks/1..5` the extracted files, `exe/hunks.bin` the unpacked program from $1088 with
  `exe/hunks.json` (hunk addresses), `look/` scratch pictures, `saves/` the server's saves, `shots/` and `a500/`
  the emulator's output, `monte/` the Monte-Carlo runs.
- `listings/` (git-ignored): `game/` the program disassembled in parts of about 150 KB named by address range
  (`001088-007164.asm` ...), `scripts/` the three EMC scripts as listings.
- `reference/` (git-ignored): captures of the original from the emulator (`atreides1`, `factory`, `place`,
  `refinery`).
- `notes/`: what was found. `BRIEF.md` (how to work here), `formats.md` (every file format on the disks),
  `program.md` (the unpacked program, its tables), `program-names.txt` (routines by address), `records.md` (the
  game's records in memory), `scripts.md` and `script-functions.md` (the EMC machine and its function tables),
  `logic.md` (matching the battle tick for tick), `sound.md` (MXTX music and effects).
- `tools/`: this game's exporters and checks. `unpack.py` (the program unpacked by running its own decruncher),
  `export.py` (palette, tiles, shapes, pictures, animations, fonts, strings into `remake/data`), `export_tables.py`
  (the program's unit, structure, house, action and landscape tables), `export_widgets.py` (the play screen's
  widget table at $40668), `scenario.py` (the tokenised scenarios), `export-sound.mjs`, `export-explosions.mjs`,
  `bake-factory.mjs`, `emc-list.mjs`, `emurun.py` (the original under the kit's AmigaOS shim); `checks/` the gates
  (`build-check.mjs`, `battle.mjs`, `screenshot.mjs`, `fog-compare.mjs`, `original-play.sh`, `original-trace.mjs`,
  `original-refinery.mjs`, `original-mentat.sh`, `original-campaign.mjs`, `compare-trace.mjs`, `mapcheck.py`,
  `mapgen.mjs`, the `monte-*.mjs` scripts).
- `remake/data/`: the exported data the remake loads (PNG in the game palette, JSON tables, strings, scripts,
  scenarios, sounds).
- `remake/src/`: the game logic, shared by the server and the checks. `remake/server/`: the Node server's parts
  (`GameServer`, `TickClock`, `WebSocketServer`, `StaticFiles`, `StatusReport`, `Logger`, `GameSaves`,
  `SaveSlots`). `remake/server.mjs` puts them together. `remake/client/`: the Tenkai page (built into
  `remake/out/main.js`, git-ignored); `remake/index.html` the page.
- `spec/`: the client's Jasmine specs (43 files) and `support/jasmine.json`.
- `TODO/`: this plan and `COMPLETED.md`.

## Where it stands

As of 2026-10-14 (the last date in the old plans):

- The server has, ported from the Amiga program and OpenDUNE: the game timer (50 ticks a second) and game speed;
  the structure, house and production loops (building checked against the original's log, 0 differing);
  BUILD.EMC on the script machine (states, delivery, refining); structure animations; power and storage; unit speed
  and movement ticks; harvesting and spice; the refinery calling, docking and unloading a harvester; friendly
  fire; win and lose (WinFlags, LoseFlags, the 7200-tick minimum); impacts and craters, remains, tracks; the
  campaign (`Campaign`: house, mission, regions, the map's offer); computer players (`ComputerPlayer`, seated at
  every house no person plays); houses on teams; saves in named slots. Still the remake's own, not the original's:
  the route finder (A*), unit behaviour (`UnitBrain` in place of UNIT.EMC), turrets, the team AI; shots land at
  once (the original flies a bullet that bursts where the target was).
- The client is objects with injected collaborators (`ClientAssembly` the one composition root), on Tenkai 0.4.0,
  with 43 specs. Pixel for pixel with the original: the play screen, the factory window, the placing panel and
  cursor, the hints, the herald, the Bene Gesserit, the Mentats' briefings, Options, the Mentat's help; the map of
  Dune by OpenDUNE where no capture exists.
- Screen: in a battle the play screen fills the window at the zoom (the map the whole width, the sidebar laid
  over it); between battles the original's 320 x 200 centred. Game controls holds Full screen and Zoom.
- The old plans refer to a separate repository `local/duneii-unit`, where the original's UNIT.EMC was run by
  translation, as the reference to compare the hand-written unit behaviours against. `local/` no longer exists in
  this checkout, so that reference is not at hand; the decision it records (the user: never merge it) stands.
- The tools find the Amiga kit at `../amiga-tools` (and the shell scripts at `local/amiga-tools/native/a500`),
  which no longer exists; the kit is now `tools/amiga` at the repository root (`../../tools/amiga` from here).
  Every script that imports the kit (`unpack.py`, `export.py`, `emurun.py`, `emc-list.mjs`, `export-sound.mjs`,
  `checks/mapcheck.py`, `fog-compare.mjs`, `original-refinery.mjs`, `original-play.sh`, `original-mentat.sh`,
  `original-commands.sh`) needs its path changed before it runs again. The usage comments still say
  `node local/duneii/...`.
- The fog at 40 s: 50 tiles uncovered in both, 5 only in the original (the diagonal neighbours of infantry, whose
  sight is 1), which neither the Amiga's fog routine ($10b7e, the rounded distance $2182a) nor OpenDUNE's would
  uncover as read: unexplained.

### Running it

- Build the client: `npx esbuild remake/client/main.js --bundle --format=esm --outfile=remake/out/main.js` from
  `examples/duneii`.
- The user's game is on 8060 (`node remake/server.mjs 8060 127.0.0.1 --resume <save>`; restart it only for a
  client build); test servers on private ports (8061, 8064, 8065). A scenario: `node remake/server.mjs 8064
  127.0.0.1 SCENA004`.
- Gates after every change: `npx jasmine --config=spec/support/jasmine.json` (never `npm test`);
  `node tools/checks/build-check.mjs` ("compared 23 differing 0"); `tools/checks/battle.mjs`; the round trip on
  SCENA004 and SCENA007; `tools/checks/screenshot.mjs <out.png> --url http://127.0.0.1:8064/ --wait 5` headless
  (it always kills its Chrome and has a time limit); then the page in a visible tab on the private port against
  the same save as before the change.
- The original in the kit's emulator: `tools/checks/original-play.sh` boots to Atreides mission 1,
  `original-trace.mjs` logs the battle's records, `original-refinery.mjs` scripts a game to a docked harvester,
  `fog-compare.mjs` sets the emulator's map beside the remake's; captures in `reference/`.

## Open, in the order to take them

### Fidelity left on what exists

- [ ] The harvester's leaving time against `original-refinery.mjs` (it moves off the pad at once now, as the
      original's; whether it also leaves too soon is unchecked).
- [ ] Bullets that fly: the original flies a bullet that bursts where the target was; the remake's shots land at
      once.
- [ ] The turrets' guns (provisional).
- [ ] The panel's positions for the windtrap's power, the refinery's and silo's spice and the outpost's radar
      count: the Amiga's own positions are still to find, as no capture shows these panels yet.
- [ ] The fog's five tiles at 40 s (above): step the emulator from the first frame.
- [ ] The ground's kinds from the tiles' pictures on the server: the original reads a tile's kind from its picture
      (the Amiga's table at $3d59a: partial rock, mostly rock, partial dunes and partial mountain at the edges,
      with their own speeds and building rules); the server's `Landscape` keeps only the map generator's six plain
      kinds, so units cross edges at the plain kind's speed and partial rock takes structures. The radar already
      reads the pictures (`client/LandscapeTypes.js`).
- [ ] Smaller: the credits boxes' edge columns and red marks (29 pixels); the refinery pad's red lamp (4 pixels);
      the yard hint's last full stop, which the original drops; two stray blitter pixels by pictures; the
      just-built structure animation (unchecked); 7 of 150 tiles revealed differently at the start; the deployed
      text over the map; the carryall fetching harvesters; foot soldiers' deaths; the explosion table and unit
      deaths from the Amiga's own code (now OpenDUNE's table, and deaths by movement type).
- [ ] The PC's crush animation plays a squish (voice 35) as well as the soldier's death cry (UNIT.EMC's sound 6);
      its Amiga counterpart is not known.

### Sound

- [ ] A Paula capture in the emulator (log AUDx in `native/a500`) to check every effect's pitch and volume: the
      user hears the Attack acknowledgement as wrong; by the Amiga's action table it is effect 1, three times.
- [ ] Explosion sounds.
- [ ] The in-game ambient track (DUNEGAME track 19, an MX sequencer).
- [ ] The intro's and finale's sound.

### Logic from the original (the plan in `notes/logic.md`)

- [ ] UNIT.EMC's behaviours hand-written on master in place of `UnitBrain`, checked by simulation against
      emulator traces (and against `duneii-unit`, if it is found again).
- [ ] The original's route finder in place of A*.
- [ ] Turrets (BUILD.EMC's turret functions).
- [ ] The AI teams (TEAM.EMC) in `ComputerPlayer`.
- [ ] Carryalls, the starport, repair, upgrades.
- [ ] Reinforcements and the sandworm.

### Screens

- [ ] The intro and finale.
- [ ] The score and the Hall of Fame.
- [ ] Music.
- [ ] Game controls' own rows (music, sounds, game speed, hints, auto scroll); Quit playing in Options.
- [ ] Colours by player, not by house (a house is capabilities, a player picks their colour).
- [ ] A computer player taking over a person's seat when they leave.
- [ ] The map of Dune checked against the original: the emulator hangs in an input wait after the Hall of Fame
      ($1aee6 to $351b8), so there is no capture; the strip's text colour (black), the arrows' flash colours and
      the planet's colours (beside the map's, 32-63) are guesses. The Mentat's help: the original took no clicks
      or keys on its list in the emulator, so a subject's page follows OpenDUNE and the selected subject's colour
      (OpenDUNE's darker ink, 19 here) is unchecked.

### The client's shape (left from 03j)

- [ ] The Options window's `saveLoad` and `controls` and Game controls' `back` closures (the two windows open each
      other): a `Windows` navigator, or the assembly giving each the other after construction.
- [ ] `MentatHelpScreen`'s keys (`HelpKeys`) and scroll bar (`ScrollBar`, which `MentatHelpList` already half is)
      as their own classes.
- [ ] `Radar.draw`'s colour lambda as a table.

### Library gaps (03i's proposals: Tenkai mechanisms the client still builds for itself)

Since 03i was written Tenkai gained `Camera` (a side-scroller's scroll after a target: not the zoom-about-a-point
camera A asks for), `IndexedScreen` (a Screen in palette numbers) and `Typewriter`; the Dune II client is on none
of them yet. Each step is behaviour-neutral: the page draws the same pixels and sends the same orders after it.

- [ ] A. A camera for the map (from `MapView`, `DuneClient.wheel` and the right-button drag): a scene's offset and
      zoom with `zoomAbout(x, y, step)` keeping the tile under the pointer, `dragBy(dx, dy)`, limits (the map's
      edges, `leastMapZoom`), a shake offset; `MapView.toMap` becomes its `toWorld`. Whether `lib/Camera.js` can
      grow this or a second class is wanted is to decide first.
- [ ] B. Box selection (from `PlayInput.endBox` and the marks): a drag that is not a click becomes a box with a
      minimum size (`BOX_MIN`), drawn while dragged, picking entities from a `Roster` (`roster.within(rect)`, not
      in `lib/Roster.js` yet).
- [ ] F. `ModalScreen` as a thin subclass of `lib/IndexedScreen.js`: its palette bands (`palettes()`), its own
      `Hotspots`, the border and the fade in through `PaletteFade` from the colours of the screen it replaces.
- [ ] G. `IndexedFont.wrap(text, maxWidth, spacing)` (not in `lib/IndexedFont.js` yet): `HintBox.wrap` is the
      original's own split, to be checked against `BitmapFont.wrap`'s before one serves both. `MentatSpeech`'s
      letter every 4 ticks with a pause after could be `lib/Typewriter.js`.
- [ ] H. Derived tiles and composed pictures (from `MapCanvases`): `IndexedSheet.derive(n, options)` (a copy of a
      tile with a colour keyed out, appended to the sheet) and a `PictureCache` keyed by the caller's string, so a
      structure in a house's colours is one blit.
- [ ] I. A panel layout round a view that fills the window (from `Layout` and `ScreenFrame`): parts anchored to
      edges and corners, the rest the view, `overInset`; a `PictureFrame` drawing it from a 320 x 200 picture's
      strips.
- [ ] 5. `GameEngine.fitBlock` taking its scale limit from an option that may be a function (`maxScale: () => n`),
      so `DuneClient.fit`'s between-battles case is the engine's; the smallest gain, last, if it still pays.
- [ ] D. The engine tracking a held button to the window until it is released and reporting `button` and
      `buttons` with its events (part of Pointer Events in the engine plan), so `DuneClient.grab` and its
      window-level listeners go. E. A `Display` in `lib/` (a remembered zoom under a key in `localStorage`, capped
      at the most that fits, the browser's full screen). Each when a second game wants it.

### After all of it

- [ ] Archive the faithful version as a standalone snapshot.
- [ ] Then a 1080p-capable display and networked multiplayer.

## Open decisions

- K. The root of the client's own mouse conversion is `HasEventsMixin.trigger` queueing handlers with a zero
  timeout, so `engine.mouseX` is stale in a `mousedown` handler. Handlers running during the DOM event would end
  it for every game, but that is a behaviour change and belongs to the engine's own plan (02), not here.
- Whether 03i's step 5 (`maxScale` as a function) pays at all.
- No edge scrolling with the pointer (left out by request); the map's zoom and drag are the remake's own
  additions.
