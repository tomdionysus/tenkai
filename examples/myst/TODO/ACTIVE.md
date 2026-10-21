# Myst on Tenkai: active plan

Myst (Cyan, 1993), Masterpiece Edition: the opening, Myst Island and D'ni, rebuilt on Tenkai from the data files of
the player's own copy of the game. It is a port that drove engine work rather than a remake with a plan of its own:
the point-and-click pieces of the engine core (hotspots, cursors, video; the repository's `TODO/03-engine-core.md`)
were added for it. It is playable from the first click to the true ending. The formats and behaviour follow
ScummVM's open-source Mohawk engine, which was used as the reference.

Rules that hold for all of it:

- The game data stays out of the repository. `build/` holds what is extracted from the player's copy (about 200 MB:
  every card image, sound, card and hotspot definition, Myst's cursors, the movies as MP4) and is Cyan's copyrighted
  material; `original/`, `reference/` and `listings/` are ignored for the same reason wherever they exist. None of
  it may be committed, published or deployed.
- Run from the repository root with esbuild (see "Running it"); the game is kept running by the smoke test of every
  game, `node tools/smoke.mjs <dir>`.
- `?test=1` mutes the movies, for automated testing in a background tab, where Chrome will not play movies with
  sound. `?card=4134` starts on the dock, skipping the intro.
- One commit per step, no attribution lines.

Finished work is recorded in `COMPLETED.md`.

## Layout

- `src/`: the game on Tenkai. `engine.js` the card engine (card changes, hotspots and cursor hints, the script
  opcodes, the island's puzzle code), `state.js` the numbered variables as game state, `audio.js` the sounds by
  stack and id on `SoundManager`, `main.js` the `GameEngine` subclass with the view, the cursor and the mouse.
- `tools/`: the extraction. `mohawk.py` reads Cyan's Mohawk archives (the .DAT files), `extract_myst.py` writes
  a stack's cards, images and sounds, `extract_cursors.py` Myst's cursors, `convert_movies.sh` the QuickTime
  movies to MP4.
- `frames/`: the frame script `dock.json` (`?card=4134`, 1,230 frames, nine clicks) and its baseline
  `dock.baseline.json`.
- `build/` (git-ignored): the extracted data, `cursors/`, `cursors.json`, `intro/`, `myst/`, `dunny/` and `mov/`.
- `index.html`: the page, a 544x333 view scaled to fit the window. `bundle.js` is built by esbuild and ignored.
- `TODO/`: this plan and `COMPLETED.md`.

## Running it

From the repository root:

```
npx esbuild examples/myst/src/main.js --bundle --outfile=examples/myst/bundle.js --servedir=examples/myst --serve=8049
```

Open http://localhost:8049 and click to begin. Space or Escape skips a movie.

## Where it stands

- Stock, 2026-10-14 (the first of the three passes the other games had): 1,609 lines in four files. `engine.js`
  (1,247 lines) holds the card engine, the script opcodes (generic, intro, Myst Island, D'ni) and the island's
  puzzle code (the imager, the clock tower, the tower rotation map, the bookcase, the books, the fireplace) in one
  class. On Tenkai already: `GameEngine`, `BufferedScene` (the back buffer, screen and transitions), `Video`
  entities for the movies, `Hotspots`, `AssetCache`, `Cursor`, `SoundManager`. It reaches for `fetch`,
  `window.Image` and `window.location` directly (`main.js`), and `performance` and `setTimeout` (`engine.js`, five
  places). No specs. One frame script, `frames/dock.json`.
- The folder was its own git repository (no remote) from 2026-10-14, with the game as found as its first commit; it
  is now a folder of the main repository (2026-10-21).
- The island's remaining mechanical puzzles run custom code in the original (ScummVM's `myst_stacks/myst.cpp`) and
  do nothing here: the generator room and rocket, the cabin safe and boiler, the observatory, the ship and the
  courtyard boxes. The Ages (Selenitic, Stoneship, Mechanical, Channelwood) are not included; their linking books
  show a message. Transitions are approximated; the Masterpiece Edition menu bar and zip mode are left out.
- Gates: the smoke test and Tenkai's specs. Note that the repository's `tools/smoke.mjs` still lists the game at
  `local/myst` (line 32), so its smoke test does not find it until that entry is moved to `examples/myst`.

## Open, in the order to take them

### Onto Tenkai (the second pass)

- [ ] The globals through `Page`: `fetch`, `window.Image` and `window.location` in `main.js`; `performance` and
      `setTimeout` in `engine.js`.
- [ ] What of the card engine is a mechanism, moved into the library: a card stack with transitions, a script runner
      with timed runners, the sound block.
- [ ] The gates the other games use: the frame script headless (`frames/dock.json` against its baseline), the smoke
      test (its entry moved to `examples/myst`), the visible tab.

### As objects (the third pass)

- [ ] `engine.js` split by its headings: cards and drawing, movies, input, the opcodes; each puzzle its own class
      given the engine's ports (the imager, the clock tower, the tower rotation map, the bookcase, the books, the
      fireplace).
- [ ] Specs for the state (`state.js`) and the puzzles.

### Then, if wanted

- [ ] The island's other puzzles, from ScummVM's `myst_stacks/myst.cpp`: the generator room and rocket, the cabin
      safe and boiler, the observatory, the ship, the courtyard boxes.
- [ ] The Ages: Selenitic, Stoneship, Mechanical, Channelwood (their stacks extracted the same way).
- [ ] Transitions as the original's rather than approximated; the Masterpiece Edition menu bar and zip mode.
- [ ] Whatever the engine lacks on the way, recorded in a gaps file as the Monkey Island 2 port does.
