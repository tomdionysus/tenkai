# Golden Axe on Tenkai: active plan

Golden Axe (Sega, 1989, arcade, System 16B) rounds 1 and 2, rebuilt on Tenkai in the browser from fan-ripped
sprites, music and sound effects: the arcade's screens (title, select, map, game over, ending, sound test), the
Wilderness and Turtle Village as Ax Battler, Gilius Thunderhead or Tyris Flare, the enemies' waves and AI, and the
Bad Brothers' boss fight. The remake runs on Tenkai's fixed 60 Hz step and is a single bundle served as a page; no
server, no original program: its numbers are chosen, not the arcade's own.

Rules that hold for all of it:

- Sega's copyrighted material stays out of the repository and is never published, packaged or deployed. `build/`
  (the sprite atlases cut from the rips), `.venv/`, `__pycache__/` and `bundle.js` are git-ignored, as are
  `original/`, `reference/` and `listings/` should they ever be made. `assets/` holds the rips themselves (the
  sheets, music and effects): copyrighted too, and never to be committed or published; it is not on the ignore list
  as of 2026-10-21, which must be put right before the folder is committed.
- One class a file named after it, no free functions, no god classes; a class is given its collaborators and never
  reaches into the engine for them; data in `data/`, not code. Nothing reaches for `window` or `Math.random`: the
  page's globals come through Tenkai's `Page`.
- Gates after each change: the bundle built; `standard` from inside the folder (clean but for `GoldenAxe.js`, whose
  JSON imports with attributes the bundled eslint cannot parse); the specs; the smoke test (`node tools/smoke.mjs`
  from the Tenkai root); `frames/play.json` played headless by `tools/frames/live.mjs` against a static server
  (`python3 -m http.server 8057` in the folder: esbuild's server exits in the background) with the whole output
  read for `page error`; then the game in a visible tab. `frames/play.baseline.json` is neither compared against
  nor re-saved (the user's rule).
- What the user reports seeing is taken as correct and investigated as reported.

Finished work is recorded in `COMPLETED.md`.

## Layout

- `src/`: the game, one class a file: `main.js` the entry point, `GoldenAxe.js` the GameEngine subclass (keys,
  assets, the `?round` jump), `GameAssembly.js` the one composition root, `Flow.js` and the seven screens
  (`TitleScreen`, `SelectScreen`, `PlayMode`, `MapScreen`, `GameOverScreen`, `EndingScreen`, `SoundTest`), a round
  as `StageFactory` making `Stage` from `Floor`, Tenkai's `Camera`, `Waves`, `Arena`, `Spawner` and `StageHud`, the
  characters (`Fighter`, `Player`, `Enemy`, `Thief`, `Pot`, `Alex`, `Villager`) on `Sprite` made by
  `CharacterSheets`, `Fonts.js` (four BitmapFonts on one sheet) and `Sound.js` (effects and music on SoundManager).
- `data/`: `stages.json` (the two rounds' floor bands, events and waves), `enemies.json` (the enemy types, variants
  and attacks), `heroes.json` (the three heroes' numbers and attacks).
- `spec/`: seven Jasmine spec files (Arena, Enemy, Fighter, Floor, Player, Spawner, Waves) and `support/jasmine.json`.
- `tools/`: `build_atlases.py`, which cuts the ripped sheets in `assets/` into regular-grid atlases in `build/`.
- `assets/`: the rips (sprite sheets, `music/`, `sfx/`), each folder with a `SOURCES.txt` naming where each file
  came from. Copyrighted; see the rules.
- `build/` (ignored): the atlases and `atlases.json` written by the tool, plus `font.png` and `logo.png` made from
  the rips.
- `frames/`: `play.json`, a scripted play through round 1 and into round 2 (2,430 frames) for the headless gate, and
  `play.baseline.json`.
- `index.html` and `bundle.js` (ignored): the page and the esbuild bundle.
- `TODO/`: this plan and `COMPLETED.md`.

## Where it stands

- 2026-10-14: the three passes the other remakes had (stock, onto Tenkai, as objects), the two other heroes, the
  walk cycles put right, a last IoC pass, and fidelity by emulator assessed and parked, all in one day. The folder
  became its own git repository (no remote) that day; the commit ids in `COMPLETED.md` (f5d6e6e and the like)
  belong to that repository, not to Tenkai's.
- 2026-10-15: the state was written up. Nothing has been done to the game since.
- 2026-10-21: the folder moved from `local/golden-axe` into `examples/golden-axe` of the Tenkai repository, where
  it is untracked. Left over from the move, to be fixed before anything is run from here: `spec/support/jasmine.json`
  still names `local/golden-axe/spec` as its `spec_dir`;
  `assets/sfx/SOURCES.txt` points at `../../sounds.js` for the sound mapping, which is `src/Sound.js`.
- Spec counts disagree between the old notes (23 in the state, 26 in the plan); the seven spec files hold 33 `it`
  blocks today.
- The game as it plays: rounds 1 and 2 (`?round=2` starts at Turtle Village) as any of the three heroes, with the
  three-hit combo, the run and shoulder charge, the jump and downward thrust, the backward slash, magic by pots,
  the sound test on the title. The atlases in `build/` were built by `tools/build_atlases.py` with Pillow, numpy
  and scipy in `.venv`; `atlases.json` carries a version the page fetches the sheets by.

## Open, in the order to take them

### Fidelity by emulator (parked 2026-10-14: "I'll look at that some other time")

The user asked for high-speed Monte-Carlo fidelity testing as Wreckers and Dune II had: the original run in the
kit's emulator with seeded input, its state traced tick by tick, the remake run on the same input and compared, the
first difference reported. It is not a straight repeat: this remake is of the arcade game from fan rips and a
walkthrough's enemy order, the kit's emulators (`tools/amiga`: the Python-chipped machine and `native/a500`) are
Amigas, and no original of any kind is in hand: no arcade ROM set, no Amiga disk image.

- [ ] E1 Get an original into `original/` (ignored): the arcade ROM set with its FD1094 key file (set 3, World,
      317-0120 is the usual one; the US sets carry an i8751 MCU instead, which would need an 8051 core), or the
      Amiga port's disk image (Probe, 1990), and choose the road (see the open decisions).
- [ ] E2 The arcade road: a logic-only System 16B machine in the kit at `native/s16b/` beside `native/a500/`, with
      the same stdin command protocol (`run`, `peek`, `runto`, `regs`, save states). The 68000 is the kit's Musashi
      core already; to add are the 315-5195 memory mapper (register-driven at boot), plain RAM for work, tiles,
      text, sprites and the palette, the I/O ports (joysticks, buttons, coins, dip switches), the watchdog, the
      vertical-blank interrupt as the tick, and the FD1094 decryption. The Z80 and the sound chips stay out (the
      sound latch is write-only from the 68000). A few days; video for pixel checks (two scrolling tile layers with
      row and column scroll, a text layer, the sprite chip with flips and horizontal zoom, shadow and highlight) a
      few more. The alternative is MAME driven from outside for the traces.
- [ ] E3 The Amiga road instead: the port runs in the kit as Wreckers did, with a profile written for it, but is a
      different game in detail (smaller sprites, its own layouts and timings): checking against it re-aims the remake.
- [ ] E4 Either way the long pole: the disassembly of the tick routine, the input path, the player and enemy
      tables, the animation offsets and the stage data, so the tracer knows what to record and the remake can be
      built from the game's own numbers. Wreckers-sized; the kit's tools (`rd.py`, `emu/tracer.py`,
      `emu/tracediff.py`, the guides in its `docs/`) apply. A `tools/goldenaxe.py` profile, then the tracer on the tick.
- [ ] E5 The remake's logic checked against the traces as Wreckers' was (the kit's `docs/05-checking-a-remake.md`);
      then the sprites and stages taken from the ROMs themselves, which would also settle the walk cycles' offsets
      with the game's own tables.

### Content the rips hold that the game does not use

Whatever the engine lacks for these goes in a gaps file, as the Monkey Island 2 port does.

- [ ] C1 Round 3 with Lt. Bitter (`assets/level-3.png`, `assets/lt-bitter.png`).
- [ ] C2 The Bizarrian mounts, Chicken Leg and the dragons (`assets/chicken-leg-and-dragon.png`); Storchinaya and
      Lemanaya, played by Strobaya today.
- [ ] C3 Rounds 4 and 5 with Death Adder (`assets/level-4.png`, `assets/level-5.png`, `assets/death-adder.png`).
- [ ] C4 Grabs and throws; a second player; the bonus stage between rounds.
- [ ] C5 Magic's own graphics: none are in the ripped sheets, so every hero's magic is shown as an earthquake and
      flash today.

### Small habits the plan left

- [ ] H1 The atlas tool's shoulder band (standing and walking frames anchored a tenth to a quarter of the way down)
      is a guess by measurement: one line in `tools/build_atlases.py` to change if a walk still looks off.
- [ ] H2 The three test pages of the other remakes have no counterpart here.
- [ ] H3 The 37 Genesis sound effects are mapped to events from their spectrograms, not by ear: check them in the
      sound test (T on the title) and change the numbers in `src/Sound.js`.
- [ ] H4 The leftovers of the move from `local/golden-axe` (see "Where it stands"): the jasmine config's
      `spec_dir` (done 2026-10-21) and the sfx SOURCES note. (`assets/` stays tracked: the remake's converted
      assets are kept in the repository; only originals are not.)

## Open decisions

- The fidelity road: a System 16B machine in the kit, MAME driven from outside for the traces, or the Amiga port
  (which re-aims the remake at a different game). Nothing moves until an original is in hand.
