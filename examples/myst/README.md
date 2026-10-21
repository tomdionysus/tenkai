# Myst

Myst (Cyan, 1993), Masterpiece Edition: the opening, Myst Island and D'ni, rebuilt on Tenkai from the data files of
the player's own copy of the game. The card images, sounds, hotspots, cursors, scripts and movies are the original's,
read out of its Mohawk archives; the formats and behaviour follow ScummVM's open-source Mohawk engine, the
reference for how the original works. It is playable from the first click to the true ending.

The game is not in this repository. `build/` is git-ignored (as are `original/`, `reference/` and `listings/`, for
any example): everything in it is extracted from the player's copy and is Cyan's copyrighted material. It must never
be committed, published or deployed.

## Extract the game data

Needs Python 3 with Pillow, macOS (`sips` converts a few QuickDraw images) and ffmpeg.

```
cd examples/myst
MYST="$HOME/.wine/drive_c/GOG Games/Myst Masterpiece Edition"
for stack in INTRO MYST DUNNY; do python3 tools/extract_myst.py "$MYST" $stack; done
python3 tools/extract_cursors.py "$MYST"        # needs Pillow
tools/convert_movies.sh "$MYST" INTRO MYST DUNNY
```

This writes about 200 MB to `build/`: every card image, sound, card and hotspot definition, Myst's own cursors, and
the movies converted from QuickTime to MP4.

## Build and run

From this folder:

```
npm start                                         # builds and serves the page at http://127.0.0.1:8049/ (from this folder)
```

Open http://localhost:8049 and click to begin. `?card=4134` starts on the dock, skipping the intro. `?test=1` mutes
the movies, for automated testing in a background tab, where Chrome will not play movies with sound.

## Controls

The mouse, as in the original: the cursor shows what a spot does (forward, left, right, up, down, an action, a
thing to drag) and a click does it. Drags hold the button: the clock wheels turn while held, the tower on the
rotation map is held and released on a marker switch line. Space or Escape skips a movie.

## What is in it

- The opening exactly as the game runs it: the publisher and Cyan logos, the book falling into the fissure, the book
  under the stars, the fly-by in the linking panel, and linking to the dock.
- All 309 cards of Myst Island, walkable, with the game's own hotspots, cursors (including cursor hints),
  conditional images, background sounds, effects and movies.
- The eight marker switches and the dock vault: with every switch on, turn the dock's off to open the vault and take
  Atrus's white page.
- The forechamber imager: dial a number and press play. 40 raises the mountain, 67 the water, 08 plays Atrus's
  message and 47 the marker switch hint; the red button erases a selection, as in the original.
- The library: Atrus's journals turn their pages; the red and blue pages go into Sirrus's and Achenar's books and
  their messages play.
- The fireplace: enter the pattern from the combination book, press the button and the fireplace turns into the
  hidden room with the green book and the fireplace pages.
- The library's tower rotation map: hold the tower and release it on a marker switch line to point the tower at it.
  The bookcase swings round to the stairs.
- The clock tower: set the wheels to 2:40 and press the button to raise the gear bridge. Inside, the levers turn the
  gears and drop the weight.
- The green book: Atrus pleads for the white page and the book links to D'ni.
- D'ni: Atrus at his desk. Arrive with the white page and give it to him for the good ending (he leaves, and comes
  back a minute later having dealt with his sons); arrive without it and he is trapped.
- Linking books to the other Ages show a message: the Ages are not part of the remake.

Not yet: the island's other mechanical puzzles (the generator room and rocket, the cabin safe and boiler, the
observatory, the ship, the courtyard boxes), the Ages (Selenitic, Stoneship, Mechanical, Channelwood), exact
transitions, and the Masterpiece Edition menu bar and zip mode. See `TODO/ACTIVE.md`.

## How it is built

- `tools/`: `mohawk.py` reads Cyan's Mohawk archives (the .DAT files) and decompresses their LZ bitmaps;
  `extract_myst.py` turns a stack's cards (VIEW), hotspots (RLST), cursor hints (HINT) and scripts (INIT/EXIT) into
  `cards.json`, and its images and sounds into files; `extract_cursors.py` writes Myst's cursors;
  `convert_movies.sh` converts the movies with ffmpeg.
- `src/`: `engine.ts` is the card engine (card changes, the game's hotspots and cursor hints, an interpreter for its
  script opcodes and the island's puzzle code); `state.ts` maps the numbered variables in the card data to game
  state; `audio.ts` names the game's sounds by stack and id and applies cards' sound blocks; `main.ts` is the Tenkai
  `GameEngine` that loads the data, shows the view and cursor, and passes mouse events to the card engine;
  `types.ts` types what it reads from `build/` (the cards, their areas, sound blocks and scripts, the image lists and cursors).
- The machinery is Tenkai's point-and-click support: `BufferedScene` is the view
  (Myst's back buffer and screen, and its transitions); `Video` entities play the movies, including ranges, loops
  and reverse playback; `Hotspots` holds each card's areas with their cursors, clicks and drags; `SoundManager`
  plays the background loop and the single effect channel; `AssetCache` loads the card images and the cursors on
  demand; `Cursor` draws Myst's cursors, hidden and shown by the scripts; `Page` reads the query and the JSON. The game's timed puzzle code, such as the clock wheels turning while held, runs on Tenkai's
  game time, so it pauses with the game.
- `frames/`: the frame script `dock.json` and its baseline, for the headless check.
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done).

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `tools/`: the extraction, data and check tools
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done)
- `build/`: what is unpacked or captured from the original on the way (git-ignored)
- `dist/`: the built page (git-ignored)

## Credits

Myst is © 1993 Cyan, Inc.; its data comes from the player's own copy of Myst: Masterpiece Edition and is not
distributed here.
