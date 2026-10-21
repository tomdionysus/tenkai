# Paradroid 90

Paradroid 90 (Hewson / Graftgold, 1990, by Andrew Braybrook; graphics Michael A. Field, John Cumming, John W.
Lilley; music and sound Jason Page): the Amiga sequel to the C64 Paradroid. An Influence Device (droid 001) boards
a ship deck by deck, shoots robots or takes them over in the transfer game (a circuit mini-game), clears the ship and
moves on, with lifts between decks, consoles (ship data, deck data, the droid library, statistics), an alert level
and a Hall of Fame.

The remake is taken apart from the original's own program and data and rebuilt on Tenkai: a Node server runs the
game (one ship with every deck live, up to four players who may be on different decks, 25 logic passes a second,
the original's rate), and the browser is a Tenkai client that draws what the server sends and sends the player's
stick. The decks, tiles, frames, fonts, palettes, texts, robot classes, weapons, sounds and tunes are the original's,
exported from its memory under the kit's A500 emulator; the game's behaviour is decoded from the original's object
scripts and is checked against the original running in that emulator, play by play, and against a reference build
that runs those scripts through an interpreter (`tools/checks/ScriptsBuild.ts`), read by read.

## The original's data stays out of the repository

`original/` (the disk image `Paradroid 90 (1990)(Hewson)[cr Angels].adf`), `build/` (the program image, memory
dumps, counts, shots, the reference build), `listings/` (the disassembly) and `reference/` (captures, if made) hold
copyrighted material and are git-ignored. They must never be committed or published. Put your own copy of the disk
image in `original/` and make the rest with the tools below. `data/` holds what the exporters make from it (PNG
sheets of palette numbers, FLAC sound, JSON tables) and is tracked, as every remake's converted assets are, so a
clone runs without the disk; the two 512 KB dumps of the original's memory at its title in `start/` (chip.bin and
slow.bin, which the exporters read) are the original's and are git-ignored, made again by the kit's emulator.

## Getting the data out

The tools drive the kit's A500 emulator: the repository's `tools/amiga` (its `native/a500/a500` built, and
`~/Amiga/Kickstart 1.3.rom` present).

- `sh tools/original-play.sh <out-dir>`: boots the original to the first deck (the cracker's intro clicked away at
  frame 900, fire on the title at 2,400, play by 2,900: `tools/original-commands.sh`) and saves a shot, the per-line
  palettes and chip and slow memory.
- `npx tsx tools/image.ts`: the program image as it stands after the executable has relocated itself to `$1000`
  (`build/image.bin`), for the listing and the deck exporter.
- `npx tsx tools/export/decks.ts`: `decks.json`, `tiles.json`, `deck-palettes.json` from the image.
- `npx tsx tools/export/start.ts`: the original booted to the start of its title, its chip and slow memory saved as
  `data/start/chip.bin` and `slow.bin`; everything else is read from these.
- `python -I tools/export/frames.py <chip.bin> <palette.json> <out dir>`: the 406 object frames from the table at
  `$3B416`.
- `npx tsx tools/export/scripts.ts`: the object scripts walked from the game's roots into `scripts.json`.
- `npx tsx tools/export/data.ts`: `tables.json` (the small tables, robot classes, weapons, the sine table, contact
  boxes, clip boxes, bar frames, animation lists, furniture groups, palettes) and `texts.json`.
- `npx tsx tools/export/state.ts`: `start.json`, where the game stands at the start of its title.
- `tools/export/fonts.ts`, `panel.ts`, `ship.ts`, `stars.ts`, `effects.ts`: the rest of the JSON.
- `npx tsx tools/export/pictures.ts`: the PNG sheets in `data/pictures/` (frames, tiles, overlays, fonts, the
  panel). Run it after any of the exporters above.
- `npx tsx tools/export/sounds.ts`: each effect and tune played alone through the original's driver, Paula logged and
  mixed through the kit's model, encoded with the `flac` tool into `data/sounds/`.

Also in `tools/`: `coverage.ts` and `coverage-plan.ts` (coverage of the original for the listing),
`hotspots.ts` (where the original spends its time), `scripts.ts` (an object script listed from the image),
`names.txt`; `tools/original/` the readers of the original's memory.

## Build, run, test

From `examples/paradroid-90`:

```
npm run build                                     # dist/main.js
npx tsx server/index.ts 8071 127.0.0.1          # http://127.0.0.1:8071/ (npm start serves 8070; the checks use 8071-8075)
npm test                                        # the specs
npx tsc -p .                                     # the type check (tsconfig.json)
```

The page at `?original` shows the 320 x 200 screen at scale 1 from the corner. `/status` on the server's port
reports it. Several players join the same server from their browsers.

The checks against the original and the reference build (`build/scripts-build`: a build of the game that runs the
original's object scripts through an interpreter and agrees with the original on every play; it is the tag
`scripts-final` of the game's former repository, kept as the bundle named in `TODO/README.md`, cloned there with
`git clone -b scripts-final <the bundle> build/scripts-build`):

- `npx tsx tools/checks/plays.ts [play ...]`: every play in `tools/checks/plays/*.json` run on the emulator and the
  remake, what the player could see and the screens compared at each checkpoint; `DRY=1` the remake alone,
  `GAME=scripts` the reference instead. Screens and diffs in `build/plays/<play>/`.
- `npx tsx tools/checks/versus.ts <play>`, `looks.ts <play>`, `sounds.ts <play>`: the facts and random draws, the
  screens pixel for pixel, the sound, against the reference at every read.
- `npx tsx tools/checks/crew.ts crew-two`: two players, the ship of a piece at every read.
- `tools/checks/gates.sh`: all of them and the specs; logs in `build/gates/`. Green but for `raiders`' six known
  checkpoints (a materialising raider's leftover facing in the original, not copied).
- `npx tsx tools/checks/explore.ts <name> <route> [reads] [hunt|take|stand|transmit]` and `hunt.ts` make new plays.

## Controls

The arrows, WASD or the numeric pad's eight ways are the stick; Space, Ctrl or X fire. Fire held with the stick
still enters transfer mode (lifts, consoles, the probe). P pauses (the original's Help key) and Q quits while paused
(its Esc). A press is held a few steps so a tap is never lost between passes.

## What is in the remake

- `server/game/`: the game on the server, about 70 classes, one a file: `Voyage` (the ship, the players, the shared
  dice and data), `Voyager` (one player and its screens), `Ship`, `Deck`, `DeckKeeper`, the things on a deck as
  generators taking turns in the original's order (`Droid`, `Robot`, `Head`, `Shot` and its kinds, `Probe`, the
  particles and sparks, `Door`, `Lift`, `Energiser`, `Console`, `Breakable`, `TransmitPad`, `ShotTrap`,
  `TouchLight`, `AlertLight`), the screens (`TitleShow`, `GetReady`, `LiftRide`, `TransferGame`, `ConsoleMenu`,
  `DeckPlans`, `DeckReport`, `RobotDatabase`, `ShipReport`, `EndShow`, `HighScoreShow`), the typing (`Typist`,
  `Typewriter`, `Letter`), and per player a `Scene` (what is sent), a `Display` (what the original's drawing leaves
  on the screen) and `Sounds`.
- `common/`: shared decoders and rules: `GameData`, `GameTables`, `ShipData`, `RobotClasses`, `Weapons`,
  `Fonts`, `Inks`, `Texts`, `TextCursor`, `Random` (the original's generator), `Geometry` (256 to a turn, a sine
  table), `Player`, `Transfer` and the board, `ShipColours`.
- `src/`: the client on Tenkai's `GameEngine`, `IndexedScene`, `IndexedSurface`, `IndexedSheet`,
  `IndexedTileMap`, `Palette`, `GameClient`, `ServerFinder`, `ServerConfig`, `Page`, `SoundManager` and
  `SoundVoices`: `ClientAssembly` the one composition root, `PictureSheets`, `CellPainter`, `DeckPicture`,
  `ObjectPainter`, `LetterPainter`, `PanelPainter`, `PanelLayout`, `PlayScreen` (its palettes from the original's
  $RGB colours through `Palette.setLevels`), `PlayInput`, `SoundPlayer`.
- `server/index.ts`: the composition root on Tenkai's server kit (`tenkai/server`: `GameServer`, `TickClock`, `WebSocketServer`, `StaticFiles`, `StatusReport`, `Logger`).
- `notes/`: the reverse engineering (the program, the decks, the graphics). `TODO/`: the plan (`ACTIVE.md`) and
  the record of what was found (`COMPLETED.md`).

## Where it differs from the original

- Up to four players on one ship, on different decks, each with its own screens; the original has one.
- The world never freezes: a deck runs on while a player is at a console, a lift ride or the transfer game, while a
  droid flies to the robot it won, and in the two frames before the ship cleared's fade. The original pauses the
  deck then. A transfer broken off by an attack harms nobody and keeps the form.
- The original's uncleared records (a new robot keeps the facing or speed of whatever last used its record) are
  not copied: every object starts from zero.
- The title has the remake's credit in place of the crack's words; the title's splash picture is not on the
  cracked disk and is absent.
- The transfer game's side is chosen at the original's pace (a cycle every five frames) rather than the scripts
  build's.
- Two furniture kinds (the explosive fixture and the touch light) are decoded from the scripts but no play has
  reached one on screen to confirm their look.

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `server/`: the game's server on Node (Tenkai only as a library, if at all); `server/index.ts` is its entry, the game's rules beneath it
- `common/`: what the client and the server both import (no Tenkai, no browser)
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `tools/`: the extraction, data and check tools
- `spec/`: the Vitest specs, run by `npm test` from this folder (`vitest.config.ts`)
- `notes/`: findings about the original
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `original/`: the original's own files (git-ignored: your own copy goes here)
- `build/`: what is unpacked or captured from the original on the way (git-ignored)
- `listings/`: disassembly listings of the original's program (git-ignored)
- `dist/`: the built page (git-ignored)

## Credits

Paradroid 90 is © 1990 Hewson Consultants and Graftgold. Its data comes from your own copy of the disk and is not
distributed here.
