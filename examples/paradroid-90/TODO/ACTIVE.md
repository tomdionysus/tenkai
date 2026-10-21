# Paradroid 90 on Tenkai: active plan

Paradroid 90 (Hewson / Graftgold, Andrew Braybrook, Amiga, 1990): an Influence Device (droid 001) boards a ship
deck by deck, shoots robots or takes them over in the transfer game, clears the ship and moves on. The remake is a
Node server running the game in plain classes (`server/game`, `common`: one ship, every deck live at once, up to
four players on different decks, 25 logic passes a second) and a browser client on Tenkai (`src`) that
draws each player's scene from PNG sheets of palette numbers and plays FLAC sound. It is the second remake: the
first ran the original's object scripts through an interpreter, checked byte for byte against the original's memory,
and was retired once this one, rewritten as behaviour classes, drew and sounded the same at every checkpoint.

Rules that hold for all of it:

- The original's data stays out of the repository: `original/` (the disk image), `build/` (what the tools make
  from it: the program image, dumps, counts, shots, the reference build), `listings/` (the disassembly) and
  `reference/` (captures, if made) are git-ignored and must never be committed or published.
- No 68k addresses or constants in ``: provenance lives in `notes/` and the exporters; the kit's address lint
  (`AddressLint.mjs`) checks it. One class per file, named after it; collaborators injected; one composition root
  per side (`ClientAssembly`, `server/index.mjs`).
- Tenkai is client-only by decision: the server uses none of it; the game's logic is the game's own.
- The remake is checked against the original running in the kit's A500 emulator through scripted plays
  (`tools/checks/plays/*.json`, the stick read by read with checkpoints) and against the retired scripts build
  (`build/scripts-build`) read by read: facts, random draws, screens pixel for pixel, sound. `tools/checks/gates.sh`
  runs all of it; nothing is called done with a gate red.
- The game is tried on a private port (8071-8075), never the user's own server on 8070.

Finished work is recorded in `COMPLETED.md`.

## Layout

- `notes/`: the reverse engineering: `program.md` (loading, the object system, the frame and the logic pass),
  `decks.md` (the ship record and the decks' bit stream), `graphics.md` (the screen, tiles, frames, palettes).
- `server/game/`: the game on the server, about 70 classes (`Voyage`, `Voyager`, `Ship`, `Deck`, `Droid`, `Robot`,
  `Shot`, the furniture, the screens, `Scene`, `Display`, `Sounds`).
- `common/`: shared by the server and the tools: the exported data and its decoders (`GameData`, `GameTables`,
  `ShipData`, fonts, inks, robot classes, weapons), `Random`, `Geometry`, `Player`, the transfer game's rules.
- `src/`: the client on Tenkai (`ParadroidClient`, `ClientAssembly`, `PictureSheets`, `CellPainter`,
  `DeckPicture`, `ObjectPainter`, `LetterPainter`, `PanelPainter`, `PlayScreen`, `PlayInput`, `SoundPlayer`).
- `server/`: the Node pieces (`GameServer`, `TickClock`, `WebSocketServer`, `StaticFiles`, `StatusReport`,
  `Logger`); `server/index.mjs` puts them together; `index.html` the page; `dist/` the bundle (ignored).
- `data/`: JSON for layout and the original's tables, PNG sheets in `pictures/`, FLAC in `sounds/`, and
  `start/` (chip.bin, slow.bin: the original's memory at its title, which the exporters read).
- `spec/`: Jasmine specs for the shared classes, the game (`spec/game`) and the original's readers.
- `tools/`: `image.mjs` (the program image), `coverage.mjs`, `coverage-plan.mjs`, `hotspots.mjs`, `scripts.mjs`
  (an object script listed), `original-commands.sh` and `original-play.sh` (the way in), `names.txt`;
  `tools/export/` the exporters; `tools/original/` the readers of the original's memory (the first remake's models,
  kept for the checks and the exporters); `tools/checks/` the plays and the comparison tools.

## Where it stands

- 2026-10-18: the rewrite, the same to the player as the original, was tagged `1.0.0`. Checked: every play against
  the original through the emulator (what the player could see at every checkpoint, the screens) and against the
  scripts build at every read (facts, random draws, screens pixel for pixel, sound); the high score entry and the
  ship cleared by plays that change the start; two players on one ship (`crew-two`).
- 2026-10-19: bug fixes after the archive, with the tag `original` moved to them: a transfer broken off when the
  droid is attacked (nobody harmed, a form kept), the title without the crack's words and with the remake's credit,
  the lift no longer taking the droid again as it comes back, the away droid standing with fire let go.
- Not fully gated: the last full `gates.sh` before the last two changes (the title not compared, the away droid's
  fire let go) was green but for the title at read 34 (its words changed on purpose) and `raiders`' six known
  checkpoints; after them only consoles, ship-report, lift, deck2, transfer, transfer-won, start and high-score were
  run.
- The folder was a nested git repository (`examples/paradroid-90`) with the tags `scripts-final`, `1.0.0` and
  `original`; it is now a folder of the main repository and its `.git` is gone. The reference build is still on
  disk at `build/scripts-build` (ignored); `tools/checks/ScriptsBuild.mjs` still says to make it with
  `git worktree add --detach build/scripts-build scripts-final`, which the main repository may not be able to do.
  Whether those tags survive is not known from the folder.
- The tools find the kit at `../../tools/amiga` (`tools/checks/OriginalGame.mjs`, `original-play.sh`,
  `tools/export/frames.py`, `tools/export/sounds.mjs`); no such folder exists beside `examples/paradroid-90`. The
  kit appears to be at the repository's `tools/amiga` now; the paths are not updated.
- `data/` (the exported pictures and sounds, about 18 MB) is tracked, as every remake's converted assets
  are; its `start/chip.bin` and `slow.bin` (512 KB each, the original's memory at its title) are git-ignored and
  come from the kit's emulator (2026-10-21).
- The user saw "Deadlock" after a transfer game they had clearly won; not reproduced (the screens agree with the
  reference to the end of every transfer play).

## Open, in the order to take them

- [ ] Run `tools/checks/gates.sh` first (a few minutes; `build/scripts-build` must exist): expected all green but
      `raiders`' six known checkpoints and the title's words at read 34.
- [ ] Fix the tools' kit paths (`../../tools/amiga` in `OriginalGame.mjs`, `original-play.sh`, `frames.py`,
      `sounds.mjs`) to wherever the kit now lives, and decide how the reference build is made now that the nested
      repository's tags are gone.
- [ ] The transfer game's verdict: a game won 4 rows to 3 was called lost (seen in play, 2026-10-21; the right side's
      won play agrees with the original to read 412, and the sum of the rows' owners is symmetric). Watch for it;
      log the rows' owners and the player's side at each verdict. Also the "Deadlock" after a won game: check the lights against the result. Add a
      play for the attack that breaks a transfer off (the droid hurt during the "Attempting transfer" message and
      during the game).
- [ ] After a robot is taken over nothing is checked: the scripts build cannot take a form (its export lacks the
      form's body lists at 9722, 9748, 975e, 977c, 97aa, 97e0) and the transfer plays' checkpoints end at read 412.
      A play that plays on in a form is wanted.
- [ ] Plays that destroy a robot of each kind and ride every lift (checks.md's "still to add").
- [ ] The deck runs on during screens (the decision): robots walk up to a droid standing at a console, a lift or
      the transfer game; with the break-off an attack no longer harms it, but a returning player can meet robots
      the original would have kept away. The alternative left open: a deck stands still while every player on it
      is away. Decide.
- [ ] Two furniture kinds are not identified on screen (the explosive fixture, SH type 4, and the touch light, ST
      type 24): no play reaches one; the emulator will show them when one does.
- [ ] `GAME=scripts plays.mjs` no longer draws furnished cells (the scripts build sends overlay places, the client
      wants numbers; `looks.mjs` numbers them, `plays.mjs` does not). Either number them there or drop the mode.
- [ ] The title is not compared by `looks.mjs` (its words changed on purpose): compare it with the words masked, or
      record the decision.
- [ ] The title's splash picture is not on the cracked disk the remake is made from: nothing to do unless another
      image turns up.
- [ ] The trimmings (the plan's section 7), in the user's order: display (full screen, zoom, 1080p; the Game
      controls screen with music, sound, zoom, controls); players (a lobby as the title's attract pages, joining a
      running ship, a leaving player's droid left or removed, the server hardened: clock, backpressure, limits,
      heartbeat, soak check; client-side prediction measured and decided); comforts (saves in named slots on the
      server, the Hall of Fame kept by the server, keyboard and gamepad with the original's options, the attract
      pages and the intro kept); improvements (the user's list when playing; the original's rough edges first: the
      transfer game's readability, the controls' diagonals).
- [ ] Decide whether `data` (the exported pictures and sounds, and the `start/` memory dumps) should be
      ignored as Blood's `data/` is, and rebuilt by the exporters.

## Library gaps

What the port needed from Tenkai and did not find, checked against `lib/` on 2026-10-21. Entries 1 and 2 of the
old list (a sound played only so long, `IndexedSurface.shade`) were filled and are in `COMPLETED.md`. The client
uses 12 Tenkai classes: GameEngine, IndexedScene, IndexedSurface, IndexedSheet, IndexedTileMap, Palette,
GameClient, ServerFinder, ServerConfig, Page, SoundManager, SoundVoices.

- [ ] A seeded random generator: the game keeps the original's (`common/Random`, with its noise table); Dune II
      and Wreckers keep their own; `Page.random` cannot be seeded. Belongs beside a server kit, not `lib/`, as only
      servers draw. Still absent.
- [ ] Angles, sines and 16.16 movement: `common/Geometry` (256 to a turn with 0 along +x and 64 down the
      screen, a sine table, the angle and range to a point, turning toward a way). Tenkai's `Facings` counts 0
      north (a fixed offset of 64: facing = (angle + 64) & 255) and `Motion` moves by floats. An `Angles` helper
      would serve three games; server-side, so it waits on where server helpers live. Still absent.
- [ ] Text with control codes typed a letter at a time: `TextCursor`, `TextReader`, `Typist`, `Typewriter` (the
      game's own). Partly covered now: `lib/Typewriter` lets letters out one at a time with a call for each, and
      `IndexedFont.fromSheet` reads a font from a picture sheet (both from K240). Still missing: a runner with
      margin, leading, spacing and control codes by callback, per-row ink tables and waves, letters flying in by an
      entrance.
- [ ] Colour bars, a colour or two changed a line: the copper sets colours 2 and 3 line by line; `IndexedScene.regions`
      still switches a whole palette from a line down, so the client makes a palette per changed line
      (`PlayScreen.barRegions`, cached). A region that sets a few entries over the palette in force would carry it.
- [ ] A screen that keeps what was drawn on it: `Display` and `ScreenRecord` (letters and pictures stay until drawn
      over). `lib/IndexedScreen` now exists but paints afresh each frame; `BufferedScene` keeps RGBA, which palette
      fades cannot reach. Not yet clear it is more than this game's.
- [ ] Contacts by cell: `Contacts` (things in strips of 32 by their boxes, kinds watched for). No `SpatialGrid` in
      `lib/`; Dune II and Golden Axe test all against all. Server code.
- [ ] Things taking turns as generators: `Thing` and `Things` (a behaviour a generator, a `yield` a turn, children
      after their parent in the same pass, drawing order by band). Nothing in `lib/` schedules coroutines; the same
      need as Monkey Island 2's scripts. Server-side.
- [ ] The server kit: `GameState`, `Place`, `GameServer`, `TickClock`, `WebSocketServer` and friends are copied
      unchanged into Wreckers, Dune II and Paradroid. A package beside `lib/`, not `lib/` (Tenkai owns no server
      machinery by decision). Still copied.
- [ ] From the rewrite plan, not promised: an `IndexedTileMap` pixel scroll and a `Camera` option that follows a
      target by a band and an overshoot at most N a step (the original's view rule); `IndexedFont` with picture
      glyphs and a colour table per row; `CommandList` driving an `Entity`'s tile. None seen in `lib/` yet.

Won't fix: the ship's palettes and the original's blend (`ShipColours`: a component at a time, rounded down; the
variants are this game's) and held input for a slow server (`PlayInput` holds a press a few steps so a 25 Hz server
sees it; tied to how this server reads its sticks).

## Open decisions

- The world never freezes (the user, 2026-10-16): a deck runs on while a player is at a screen, while the droid
  flies to the robot it won, and for the two frames before the ship cleared's fade. The alternative, a deck standing
  still while every player on it is away, is left open (above).
- Client-side prediction for a twitch game over a network: not done in the fidelity version; to be measured with
  the players' trimming before anything is promised.
- The original's uncleared records (a new robot keeps the facing or speed of whatever last used its record) are
  not copied: uninitialised memory, not the game. Plays are checked against the original only up to the first deck
  change that meets it.
