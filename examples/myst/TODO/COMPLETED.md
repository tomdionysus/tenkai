# Myst on Tenkai: completed

## The game built (undated; in place by 2026-10-14)

The intro, Myst Island and D'ni, playable from the first click to the true ending.

### Extraction and formats

- `tools/mohawk.py` reads Cyan's Mohawk archives (the .DAT files) and decompresses their LZ bitmaps.
- `tools/extract_myst.py` turns a stack's cards (VIEW), hotspots (RLST), cursor hints (HINT) and scripts (INIT/EXIT)
  into `build/<stack>/cards.json`, and its images and sounds into `build/<stack>/img/<id>.jpg` (or `.png`) and
  `build/<stack>/snd/<id>.wav`. Card and hotspot data is little-endian. Hotspot area types: 0 forward, 1 left,
  2 right, 3 down, 4 up, 5 action, 6 video, 7 actionSwitch, 8 imageSwitch, 10 slider, 11 drag, 12 videoInfo,
  13 hover. A few QuickDraw images are converted by macOS's `sips`.
- `tools/extract_cursors.py` (Pillow) writes Myst's own cursors to `build/cursors/` and `build/cursors.json`.
- `tools/convert_movies.sh` converts the QuickTime movies (`QTW/<STACK>/*.MOV`) to H.264 MP4 with ffmpeg, padding
  odd sizes by a pixel as H.264 needs even dimensions, into `build/mov/<stack>/`.
- The three stacks INTRO, MYST and DUNNY come to about 200 MB in `build/`.
- The formats and behaviour follow ScummVM's Mohawk engine (`engines/mohawk/myst_card.cpp`, `myst_areas.cpp`,
  `myst_scripts.cpp`).

### What runs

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
- Space or Escape skips a movie; `?card=4134` starts on the dock; `?test=1` mutes movies for automated testing in a
  background tab, where Chrome will not play movies with sound.

### How it is built

- `src/engine.js` is the card engine: card changes, the game's hotspots and cursor hints, and an interpreter for its
  script opcodes (generic, intro, Myst Island, D'ni) and the island's puzzle code.
- `src/state.js` maps the numbered variables in the card data to game state.
- `src/audio.js` names the game's sounds by stack and id and applies cards' sound blocks.
- `src/main.js` is the Tenkai `GameEngine` that loads the data, shows the view and cursor, and passes mouse events
  to the card engine. The view is 544x333, scaled to fit the window by `index.html`.
- Most of the machinery is Tenkai's own point-and-click support, written for this port: `BufferedScene` is the view
  (Myst's back buffer and screen, and its transitions); `Video` entities in the view play the movies, including
  ranges, loops and reverse playback; `Hotspots` holds each card's areas with their cursors, clicks and drags;
  `SoundManager` plays the background loop and the single effect channel; `AssetCache` loads the card images on
  demand; `Cursor` draws Myst's cursors.
- The game's timed puzzle code, such as the clock wheels turning while held, runs on Tenkai's game time, so it
  pauses with the game.

## Stock taken (2026-10-14 and 2026-10-15)

- The folder made a git repository of its own (no remote) on 2026-10-14, with the game as found as its first commit.
- Stock, the first of the three passes the other games had: 1,609 lines in four files, `engine.js` 1,247, `state.js`
  195, `main.js` 109, `audio.js` 58. The globals it reaches for and the passes left are recorded in `ACTIVE.md`.
- One frame script, `frames/dock.json` (`?card=4134`, seed 1, 1,230 frames, nine clicks), with its baseline
  `dock.baseline.json`.
- `TODO/STATE.md` written 2026-10-15; its contents now live in `ACTIVE.md` and here.
