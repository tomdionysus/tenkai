# K240 on Tenkai: completed

## The plan and its decisions (2026-10-19)

- The order: the original, single player, on Tenkai, server-authoritative from the first line (the game in plain
  classes ticked by a Node server, the page a client sending the player's acts and drawing the state), the one
  difference allowed being a resizable screen; then archived as `1.0.0`; then multiplayer and the trimmings.
- The model was Dune II (`examples/duneii`: a mouse-driven real-time strategy game, an AmigaDOS executable run in the
  same emulator, client/server from its first line, checked by scripted play, traces and statistical comparison);
  Paradroid 90 gave the plays-and-checkpoints harness, the per-player scene, the server kit and the lessons of a
  rewrite (write the game as its own concepts from the first class; measure "the same" by what the player sees;
  data by name from the first export, the exporters rerun by a gate; decide the clock early; Tenkai client-only,
  gaps into `lib/`; the code rules; the checks as the gate; a commit per step).
- The six decisions (the user, 2026-10-19): translation as reference only; the belt's time runs on in multiplayer,
  one player keeps the original's rule; the aliens hand-written and checked by simulation; English only; the
  remake's own saves; the client owns the windows and sends orders. For step 7: one shared market; a leaving
  player's corporation kept, idle.

## Steps 0 to 2: the way in, the program, the data (2026-10-19)

- The original: three AmigaDOS disks (OFS, the PDX crack of the multi-language "M3" release). An OS game: disk 1's
  startup runs `loader`, then `intro`, then `k240_2:playk240`, so it runs in the kit's A500 emulator with a real
  Kickstart 1.3 (`native/a500`, the trapdoor memory), not the bare machine of the trackloaded games. `playk240` is
  469,768 bytes: code 109,020, data 94,400, chip data 237,880, unpacked. The data is in `.mgl` files of the game's
  own format; three languages (`english.mgl`, `french.mgl`, `german.mgl`); the speech 23 sampled files.
- The way in: `tools/checks/original-commands.sh` and `original-play.sh` boot the original in the emulator to its
  first game screen (about 12 s of emulation; the pointer then at (275, 187)); `session.mjs` keeps one alive and
  takes commands over HTTP (run, mouse, click, key, shot, palettes, peek, dump, watch, runto, trace);
  `original-ui.sh` shoots 35 of its screens; `OriginalRun.mjs`, `OriginalPlayer.mjs` and `plays/*.json`
  (`scripted-1.json`, `fed-1.json`) drive it through scripted play.
- The program: `tools/image.py` relocates `playk240`'s three hunks to one image (code at $C089A8, data at $C23390,
  chip at $14C20: `build/image/slow.bin` and `chip.bin`); the listing in `listings/game/*.asm` (rd.py, split in
  eight, with coverage from a run into the game). The `.mgl` loader found: `F_c096d4` reads a file into the end of
  its buffer and `F_c097fe` unpacks in place through a 256-entry branch table (literal runs, delta runs, back
  references). The game's clock is counted in the vertical blank: every 100 frames a day tick, with sub-ticks at
  25, 50 and 75; while the window flag is set nothing advances (every window, menu, full screen, a message on the
  line, a building held under the pointer); the pause dims the palette after 7200 frames. The findings are in
  `notes/` (`program.md`, `belt.md`, `rules.md`, `military.md`, `aliens.md`, `graphics.md`, `screens.md`,
  `sound.md`, `checks.md`) with the listing's names in `notes/program-names-*.txt`.
- The data: `tools/mgl.py` runs the game's own unpacking routine in the kit's 68000 machine on every `.mgl` (all 48
  named by the file tables unpack to the length the tables give); the exporters in `tools/export/` (pictures,
  sounds, graphics, rules, belt, military, screens, rotations) write everything into `remake/data/` by name: JSON
  (texts numbered from 1, scenarios, rules, belt, military, aliens, screens with the original's text blocks,
  palettes, rotations), PNG sheets of palette numbers with their pictures' rectangles and anchors, FLAC for the
  sounds; the French and German texts beside the English. `gates.sh` reruns them and checks the data comes out the
  same.

## Steps 4 and 5: the game on the server and the client (2026-10-19)

- `remake/game/`: `World` on the original's clock, the belt, colonies and their day, buildings, the market and the
  Imperial transporter, the random events, sensors, ships, their orders and their flight over surfaces and in space,
  fleets, combat, missiles and warheads, surface damage, explosions, intelligence, the six alien races; the player's
  orders; each player's view (`WorldView`); saves in named slots. `remake/server.mjs` with the server kit
  (`GameServer`, `TickClock`, `WebSocketServer`, `StaticFiles`, `StatusReport`, `GameSaves`, `SaveSlots`,
  `Logger`), the game saved to `build/saves/server-<port>.json` when the server stops and taken up with `--resume`.
- `remake/client/`: `K240Client` (a `GameEngine` stepping 50 times a second, the original's 320 x 200 screen kept
  whole and centred at the largest whole scale), `ClientAssembly` the composition root; the start page, the setup,
  alien choice and briefing, the asteroid view in four rotations with its overlay and space view, the belt map,
  the pop-up menus, every window of the original (`windows/`, each a `GameWindow` on an `IndexedScreen` laid out
  from `screens.json` and drawn by the original's text blocks), Sci-Tek, intelligence, the spy map, saves, the
  version line, the outros, effects and speech, the sounds the original keeps going. Keys as the original's:
  1-9 and 0 the building slots, Space the overlay, D demolish, S ship selection, the arrows rotate, P pauses, V the
  version line, F1-F10 the quick-selection asteroids.

## What was checked against the original (2026-10-19)

- The random draws, one by one (`notes/checks.md` section 1; `original-draws.mjs`, `remake-draws.mjs`,
  `compare-draws.mjs`): from the original's state where it lays the belt out (`f8 09 f6`) the start makes its
  first 381 draws exactly (the player's asteroid, its C.P.U. and transporter, the alien home's three plans and
  two ships, the sixteen tries at more asteroids), the generator then at `ac 80 fd` (`spec/NewGame_spec.js`).
  Replayed on the original's own pass schedule, an idle game (d0, 7272 of 7272 draws, day 256: the colony starved
  on day 253, the C.P.U. blown up) and a scripted one (p1 with `INTERRUPTS=1`, 4933 of 4933, day 256) agree draw
  for draw to the end of their logs; a fed game with seed 3c6ef3 (c1) to day 290 (5414 draws of 7063). Money
  agrees every logged day. At its own pace the remake makes the same kinds and numbers of draws a day, not the
  same order: the original's passes take 4-6 frames by what is drawn (22-25 passes a day), and its first day
  begins at once after the briefing; so exactness is a check, not a property of the game.
- Statistically (section 2; `monte-original.mjs`, `monte-remake.mjs`, `monte-compare.mjs`): 20 + 20 runs each of
  idle, scripted and fed games, 253-500 days: colonies, buildings, ships by code, ships away, missile stores, the
  aliens' decision days, the day the player is found and the second colony's founding agree within chance; two
  measures part, both from the authorisation screen's lost half day.
- The colony's day against a literal reference (`spec/ColonyDay_spec.js`, 40 random colonies) and the belt
  (`spec/Belt_spec.js`).
- The screens: the first game screen rendered from the same seed; every window set beside the original's shot
  (`notes/screens.md`): engineering, colony analysis, geological survey, blueprints, fleets, quick selection,
  colony summary, building counts, rename, demolish, satellite construction, weaponeering, missile control, the
  ore teleporter, the command centre and its transport locations, the space dock order, the ship yard and its
  queue, ship inventory, ship orders, ore transportation, asteroid engines, information, security reports; the
  setup, alien choice, briefing, Sci-Tek, the belt map, pause, version.
- The page as a player plays it: `tools/checks/client-smoke.mjs` (the real client against the real server in Node
  through a `LocalSocket`: every key, every slot clicked over the view, every icon, window, full screen and button,
  days played), clean for all six races; and by hand in the visible tab.
- Every run: `sh tools/checks/gates.sh` (specs, lint, the address lint, the exporters' rerun, the bundle, the
  monte carlo of every race over 400 days, the client smoke): all passing at the archive.

## Step 6: archived (2026-10-19)

The single-player original, complete and playable in the browser, tagged `1.0.0` and `original` in the folder's
repository of the time. What was not checked or differs is carried in `ACTIVE.md` under Fidelity.

## Step 7, first part: several corporations in one belt (2026-10-19)

- Seats: `Corporations` (one `Corporation` a seat, 1..N) on the `World`, each with its money, funds, blueprints,
  quick keys, messages and notices, orders, what it knows (`Asteroid.knownTo`, `surveyedBy`, `spiedBy`), its eight
  fleets, its Imperial transporter and reinforcements, its first asteroid and that asteroid's free gravity field.
  Asteroids, ships, fleets and missiles keep their side (`owner`: player, alien, none) and carry `corporation`.
  `World.tell(seat, m)` and `tellAll(m)`; `World.corporation` left only as the first seat's for checks and tools
  (no rule reads it). The aliens treat every corporation's asteroids as the player's (targets, alarms, salvos).
  Saves carry every seat; a save made before the seats loads as seat 1 (`World.loadOne`, `Asteroid.load`).
- `K240Game`: the starter takes seat 1 (others already connected join as it starts); a player joining later gets a
  new seat drawn as the original's start (`NewGame.join`: the first's region, else a free asteroid drawn), or none
  while no asteroid is free (the view's phase `full`); leaving keeps the seat; the same name takes it back; with one
  player allowed, the one seat whatever the name (the archived behaviour); resumed saves give unclaimed seats to
  the players present. The phase is per player (`phaseOf`): a joiner's briefing, out, the belt's.
- Time: held only with one seat (`World.stopped`, `hold`); with several, unread messages never hold and a
  corporation keeps at most 32 waiting (the oldest read and paid). An event about an asteroid goes to its
  corporation; belt-wide events to every corporation in.
- Client: `?name=` names the player; nothing sends `hold` when several play; the belt map draws a rival's asteroid
  in colour 7 with its player's name under it; the out state on the message line; `full` explained.
- Server: `--players n` (default 1, at most 8). The kit is Wreckers' own files (backpressure, limits, heartbeat
  were there already); its specs copied in (`GameServer`, `ServerHardening`, `WebSocketServer`, `GameState`,
  `Place`); a soak check (`tools/checks/soak.mjs`: three clients in one belt for 200 days, one leaving and coming
  back) in the gates.
- Checks: `spec/Seats_spec.js` (two corporations build, trade on the one market, one leaves and its colonies run
  on, rejoins into its seat, one is out while the other plays, the aliens attack both); `SEATS=n run-game.mjs`;
  `client-several.mjs` (two pages, one server); all in `gates.sh`. Single play: the d0 and p1 replays make the same
  draws (n, answer, state, day) and the same money every day as before, and every spec passes unchanged. Tried by
  hand in two tabs: joining, time running with a window open, leaving and rejoining, building in both, the rival on
  the belt map.
- The decisions taken in building it (no fighting between corporations, out not over, prices moved by sales, who is
  told and paid) are in `ACTIVE.md` under Open decisions, as the user may overturn them.

## Library gaps filled (2026-10-19 and 2026-10-20)

What the remake needed from Tenkai and did not find, now in `lib/` with docs and specs:

- 2026-10-19: `GameEngine.mouseButton`, set before a screen's click (K240's menus open on the right button and its
  lists load with the right and unload with the left). `GameEngine.drawTop`, drawn after the screens (the
  original's pointer sprites as a Tenkai `Cursor` over every window). `IndexedText` (lines, old games' centring,
  wrapping, numbers in places, over an `IndexedFont`) and `TextBlocks` (the original's text runner, values by
  name); the game's `TextPainter` and `TextBlock` are adapters (fonts by name, the window's colours 16 up, the
  margin of 5). `SoundBoard.keep(n)`, `stop(n)`, `playing(n)` (an alarm kept up while a window is open, the
  vortex's and comet's hum, a sound stopped by its number when its cause goes). `GameEngine.attach(element)` and
  `HeadlessCanvas` (the page driven in Node without stubbing `document` or the engine's private mouse binding).
  `IndexedPictures` (named palette pictures with anchors on several sheets; the game's `Pictures` adds only its
  groups). `IndexedScreen` (a screen in palette numbers; `GameWindow` and `FullScreen` extend it).
- 2026-10-20: `IndexedFont.fromSheet` (a font from the exporter's sheet of glyphs). `Typewriter` (the Tetracorp,
  saves and Sci-Tek screens' letters let out a frame; `FullScreen` keeps one, Sci-Tek's clicks in its `letter`
  call). `NameEntry` (the saves screen's and the colony's rename's typing; the colony's own signs as its `signs`).
  `SoundBoard.enable`, `toggle`, `enabled` and a sound's `group` (the setup's FX and SPEECH switches;
  `SoundPlayer` only numbers the speech). `Palette.load(source, start, end, to)` (the window palette: the game's 32
  then the window's 16). `TextBlocks` `skipIfFlag { items }` with `flag` as a function of the flag's ordinal (the
  intelligence menu's rows, one left out while it blinks; the exporter counts the items a skip covers); the
  intelligence screen moved onto `TextBlocks`.
