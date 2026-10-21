# K240 on Tenkai: active plan

K240 (Gremlin Graphics, Amiga, 1994): a real-time colony and mining game, the sequel to Utopia, in which the player
runs a corporation (Tetra Corp) in the asteroid belt K240, mines ores, builds on asteroid surfaces, researches at
Sci-Tek, trades, launches ships and missiles between asteroids and meets six alien races. It is remade on Tenkai from
the original's own code and data (the three disks' `playk240` read in the Amiga kit's emulator and disassembled, its
`.mgl` files unpacked with the game's own routine): the game in plain classes ticked by a Node server at the
original's rate, the page a Tenkai client that sends the player's orders and draws the state it is sent. The
single-player original is complete and playable in the browser; several corporations in one belt is the work in
hand.

Rules that hold for all of it:

- The original's data stays out of the repository. `original/` (the three disk images), `build/` (what is extracted
  or built from them: the disks' files, the unpacked `.mgl` files, the program's memory images, draw logs, shots,
  saves) and `listings/` (the disassembly) are git-ignored, as a `reference/` folder would be. They hold copyrighted
  material and are never committed or published.
- Every mechanism is found in the original before it is written: the listing (`listings/game/*.asm`), the records
  read from the emulator's memory, the draws and screens logged from scripted play. Provenance (addresses, labels)
  lives in `notes/`; no 68000 address or constant goes in `remake/` (`AddressLint` runs on every folder in the
  gates). The remake is written as the game's own concepts (an asteroid, a colony, a ship, an alien race), not as a
  translation; an intricate calculation gets a literal reference function in `tools/reference/` to compare against.
- Data is exported by name from the disks alone by runnable exporters (`tools/export/`), as JSON, PNG sheets of
  palette numbers and FLAC; the gates rerun them and the committed `remake/data/` must come out the same.
- The checks are the gate: `sh tools/checks/gates.sh` (specs, lint, the address lint, the exporters' rerun, the
  bundle, the monte carlo of every race, the client smoke, two pages on one server, the soak) before a step is
  called done. Specs run with `npx jasmine --config=spec/support/jasmine.json`, never `npm test`.
- The game is tried in the user's visible tab on a test port (8081-8085); 8080 is the user's own server and is never
  used by a check; no headless Chrome is left running.
- Single player stays the archived original draw for draw: the d0 and p1 replays and every spec hold through every
  change.
- One class per file, collaborators injected, no god classes; comments speak of the game, not the 68000. The server
  kit (`remake/server/`) is copied game to game, unchanged where it can be: Tenkai itself is client-only.

Finished work is recorded in `COMPLETED.md`; the findings are in `notes/`.

## Layout

- `notes/`: what was found in the original: `BRIEF.md` (the disks and how it starts), `program.md` (the program,
  its loader and records), `belt.md`, `rules.md`, `military.md`, `aliens.md`, `graphics.md`, `screens.md` (every
  window, the input, what stops the clock), `sound.md`, `checks.md` (the checks against the original and what is
  not ported), `HELPERS.md` and `CLIENT.md` (briefings for helpers), and `program-names-*.txt` (the listing's names).
- `tools/`: `mgl.py` (unpacks every `.mgl` with the game's own routine run in the kit's 68000 machine), `image.py`
  (relocates `playk240` into memory images), `export/` (the exporters writing `remake/data/` by name), `checks/`
  (the way into the original, the draw logs and their comparison, the monte carlo, the client smoke, the soak,
  `gates.sh`, `plays/`), `reference/` (literal reference functions: the belt, the colony's day, the market, the
  random generator, combat and space flight).
- `remake/game/`: the game: `World` on the original's clock, the belt, asteroids and colonies, buildings, the
  market, ships and their orders, flight over surfaces and in space, fleets, combat, missiles, surface damage,
  explosions, sensors, intelligence, the random events, the six alien races (`races/`), `Corporations` (the seats),
  `WorldView` (each player's view), `Orders`, `NewGame`, `K240Game`.
- `remake/src/`: what both sides share: `GameData`, `Catalogue`, `Random`, `GameState`, `Place`.
- `remake/server/` and `remake/server.mjs`: the server kit (`GameServer`, `TickClock`, `WebSocketServer`,
  `StaticFiles`, `StatusReport`, `GameSaves`, `SaveSlots`, `LocalSocket`, `Logger`).
- `remake/client/`: the client on Tenkai: `K240Client`, `ClientAssembly`, the main view, the belt map, the space
  view, the pop-up menus, `windows/` (every window of the original), `screens/` (Sci-Tek, intelligence, the spy
  map, pause, version, the outros), the setup, alien choice and briefing screens, sounds and speech.
- `remake/data/`: the exported data (texts, scenarios, rules, belt, military, aliens, screens, pictures, fonts,
  palettes, rotations, sounds); `remake/index.html` and `remake/out/` (the bundle, ignored).
- `spec/`: Jasmine specs for the game and the server kit.
- `original/`, `build/`, `listings/`: ignored (above).

## Where it stands

- 2026-10-19: the single-player original complete and playable in the browser, archived (plan step 6) as the tags
  `1.0.0` and `original` in the folder's own repository of the time (`local/k240`). The folder is now part of the
  Tenkai repository; whether those tags came with it is not recorded here.
- 2026-10-19: multiplayer (step 7) begun: several corporations in one belt built and checked (`COMPLETED.md`);
  `node remake/server.mjs 8082 127.0.0.1 --players 2`, each page `?name=Ann`. Tried by hand in two tabs; the gates
  run several scripted corporations, two pages on one server and a soak. Single play unchanged draw for draw.
- 2026-10-20: the last library gaps moved into Tenkai (`IndexedFont.fromSheet`, `Typewriter`, `NameEntry`,
  `SoundBoard.enable`, `Palette.load`, `TextBlocks` skips); the intelligence screen moved onto `TextBlocks`.
- The kit the tools call `../amiga-tools` (the Python venv, `adf.py`, `hunk.py`, `native/a500`, `AddressLint.mjs`)
  no longer lives beside this folder: it is at `tools/amiga` in the repository root (`../../tools/amiga` from here).
  The scripts (`gates.sh`, `mgl.py`, `image.py`, the exporters, `original-play.sh`, `original-commands.sh`,
  `original-ui.sh`, `OriginalGame.mjs`, `random_check.py`) still name the old path and will not find it until
  they are pointed at the new one.
- The plan's `notes/formats.md` (step 2) was never written as such: the formats are in `notes/program.md` and
  `notes/graphics.md`. The plan's `tools/original/` witness readers became `tools/checks/OriginalGame.mjs`,
  `OriginalAliens.mjs` and `OriginalPlayer.mjs`.

## Open, in the order to take them

### Multiplayer (plan step 7, the rest)

- [ ] A lobby as the title: the first player sets up the mission; later players join the running belt.
- [ ] The seats on `/status` (who is in which seat, idle seats kept under their names).
- [ ] The display trimmings: the window filled, zoom, 1080p (the view's window grown, the art at whole scales,
      the panels laid out for a wide window). The client now keeps the 320 x 200 screen whole and centred at the
      largest whole scale.
- [ ] Saves on the server for several seats as the user wants them (the belt with every seat is saved and resumed;
      named slots exist from the single-player version), controls, then improvements in the user's order.

### Fidelity (open on main as they are taken up)

- [ ] The authorisation screen (day 60) is not in the remake: the original loses half a day of game work there (a
      pending new day comes at once when it closes, the next at the clock's phase), so the alien population on day
      100 and buildings going up on day 300 differ a little in the statistics.
- [ ] The colony's surface hits: the original counts them (`$AC`) and at the colony's day (`F_c1da20`, 20 for the
      player's; `c20870`, 15 for the aliens') blasts the first building found row by row (`F_c16214`) with 120
      through `F_c17f8c`; the remake blasts a building drawn at random at the hit itself (`Combat.surfaceHit`).
- [ ] START NEW COLONY's approach (verb 27, `F_c161dc`): over column 0 the transporter draws a point
      (random(6) + 10, random(4) + 8) and flies there first; the remake founds at once. The large ships' arrival
      scripts (`F_c17706`: types $37, $38, $42, $43 get `$C272C4`) and the aliens' colony ship's (`$C2734F`).
- [ ] The spy mission's turn at its target in space (the remake lands there, reports and comes back).
- [ ] The player's patrol (`$C272C8`: 3 8 1 8 1 17 8 1 8 1 9 25, waypoints drawn and flown); the remake's
      patrolling ships keep still. The climb (verb 3) for orders without GO TO, the hangar landing (verb 22), the
      survey's steps.
- [ ] One shared space list for a side's missiles and ships (the remake runs a side's ships, then its missiles).
- [ ] The fleets (`F_c220de`) compared against the original; their ships turn to their course in space.
- [ ] The c1 replay (seed 3c6ef3, fed) parts on day 291: the aliens' scout sent out on day 290 leaves into space
      on the half day of 291 in the original (`F_c17460`); the remake's is still flying out to the side (it heads
      down the grid row by row from its landing cell) and leaves about a day later.
- [ ] The aliens' salvos and attacks were never seen in the statistical samples (the player is rarely found);
      races 2-6 were not compared statistically, only played in the monte carlo and the client smoke.
- [ ] Screens: the asteroid view behind the windows differs in places (some ground tiles, building pictures, the
      parked transporter, the slot box not dimmed). Not shot from the original: the space dock in orbit, ore
      transportation with the Imperial transporter, missile control with a target, the teleporter with a
      destination, the inventory with ships in the hangar.
- [ ] Sound is compared by what is asked for, not by ear against the original.
- [ ] The tools' `../amiga-tools` paths pointed at `../../tools/amiga` (above), and `gates.sh` run green again.

## Library gaps

Kept as the port went (`COMPLETED.md` has the ones filled). Still open:

- [ ] A screen's `parent`: Tenkai's `showScreen` sets `screen.parent` to the engine (`lib/GameEngine.js`), so a
      pop-up menu that kept its own `parent` (the menu it opened from) lost it silently. The game names its field
      `opener`; a lib change could keep the engine elsewhere (`screen.engine`), or the docs could name `parent` as
      taken. Unchanged in lib as of 2026-10-21.

Won't fix in lib: a seeded random beside the server kit (the game has the original's generator; Tenkai is
client-only and the server kit is copied game to game).

## Open decisions

Taken by the user on 2026-10-19 and holding: translation as reference only; in multiplayer the belt's time runs on
with no pause at all (one player keeps the original's rule: time held while a window is open); the aliens
hand-written and checked by simulation; English only (French and German exported alongside, unused); the remake's
own saves, named slots on the server; the client owns the windows and sends orders; one shared market for the belt;
a leaving player's corporation kept, idle, its seat taken back on rejoining by the same name.

Taken in building multiplayer (2026-10-19), which the user may overturn:

- No fighting between corporations in the first cut: fleets, missiles and satellites cannot target another
  corporation's asteroids or ships (refused with the original's "YOU CAN'T DO THAT!"); ships are refused an order to
  another corporation's asteroid; silos do not fire at a colony founded on their target since; a start-new-colony
  over one does nothing.
- Out, not over: a corporation that loses its last colony is out (its player sees the lost outro and may watch;
  orders are refused); the belt goes on for the others. The aliens destroyed: every corporation still in has won.
- Prices moved by sales: the original draws prices yearly and has no such rule; with several seats a transporter's
  sale lowers each ore's price a step per container sold, not below its base, until the year's draw
  (`Market.sold`). One seat: unchanged.
- Who is told and paid: an alien colony destroyed pays every corporation in; an alien ship's bounty goes to the
  corporation whose ships were there (else the asteroid's, else the fleet that fought it); the bribe goes to a
  corporation drawn (a draw only with several); the hidden alien asteroid found is made known to every corporation
  in that did not know it, each paid; the new transporter goes to a corporation without one.
