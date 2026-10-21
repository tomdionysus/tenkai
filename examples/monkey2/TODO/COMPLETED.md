# Monkey Island 2 on Tenkai: completed

## The data out of the GOG install

- The Special Edition's `monkey2.pak` is a KAPL archive (`tools/pak.py`): 'KAPL', a float version, then eight
  little-endian uint32s (the offsets of the index, the file entries, the file names and the data, and the sizes
  of each); each file entry five uint32s (data offset from the start of the data, a name offset, size, size again,
  a compressed flag); the names NUL-terminated in the entries' order. `--classic` writes the classic game's
  `monkey2.000` and `monkey2.001` to `build/classic/`.
- The SCUMM v5 files (`tools/scumm.py`, `src/resources.js`): the index (.000) and the resources (.001), both
  XOR-encoded with 0x69, each a tree of blocks (a four-letter tag, a big-endian uint32 size that includes the
  eight header bytes, then data or more blocks). Images are bitmaps of vertical strips eight pixels wide (SMAP),
  each compressed with one of several codecs, and up to four z-planes (ZP01 to ZP04) of one bit a pixel saying
  which pixels stand in front of actors in each plane. Costumes have up to sixteen limbs, each animation stored for
  four directions as runs of commands in a shared command table, cels run-length encoded down their columns.
  Charsets: colour 1 of a glyph is the text colour, colours 2 and 3 come from the charset's own colour map.
- The audio (`tools/audio.py`, about 15 minutes, needs ffmpeg): XACT wave banks (.xwb: codec, channels, rate,
  length, name; `tools/xwb.py`) named through sound banks (.xsb, cue names and the wave each plays, read as ScummVM
  reads MI2's speech cues; `tools/xsb.py`). Music is MusicOriginal.xwb through MusicCuesOriginal.xsb (cues
  "track<n>", "track<n>_<k>" for the song's other MIDI tracks; MS ADPCM); effects SFXOriginal.xwb, one entry a game
  sound number, mostly headerless WMA; speech Speech.xwb through SpeechCues.xsb with Patch.xwb replacements (MS
  ADPCM), and speech.info saying which line of text each file speaks. Converted to AAC (`.m4a`, 232 MB) in
  `build/audio/` with a manifest.
- iMUSE songs are format 2 MIDI files: several independent tracks with iMUSE system-exclusive events. The
  original songs play silently (`src/midi.js`) for their timing: scripts wait on beats and markers (the credits,
  for one, are cut to the music); what is heard is the Special Edition's recording of the same cue, its clips
  instrument layers that play together. Speech is matched to each line of text as it is shown, as the Special
  Edition does.

## The interpreter (the reference)

- `src/engine.js`: a SCUMM v5 virtual machine modelled on ScummVM's: script slots run cooperatively, rooms hold
  objects and walk boxes, actors walk and talk, verbs make the interface, the screen is three virtual screens
  (text line, room view, verb area) of one 320 by 200 indexed frame. The host calls `tick()` once a jiffy (a
  sixtieth of a second); Tenkai runs the fixed 60 Hz step, scales the screen to the canvas and turns the mouse
  into game coordinates. `opcodes.js` keeps ScummVM's names so the two read side by side.
- Walk boxes are quadrilaterals with a matrix saying, for each pair, which box to walk into next; each box
  carries a z-plane mask number, flags and a scale. Actors follow v5 closely because scripts wait on its details
  (when an actor stops, which frame it shows, which box it is in).
- The copy protection screen accepts any answer.

## Stages 1 to 3: the scripts as JavaScript (by 2026-10-09)

- Stage 1, the decompiler: `tools/descumm.js` decodes every script to readable pseudo-code; `tools/gen/decode.js`
  decodes all 2,937 scripts (69,370 instructions) to instruction objects (SCUMM's conditional jumps all read
  "unless"). `tools/gen/structure.js` recovers control flow by Ramsey's "Beyond Relooper" (2022): dominators,
  loop headers as labelled loops, merge nodes as labelled blocks, cutscene override regions carved out as try
  blocks. It structures 2,909 scripts; 28 do not (7 irreducible loops, 21 overrides whose resume point jumps
  backwards or across regions).
- Stage 2, the emitter: `tools/gen/emit.js` and `simplify.js`; `node tools/gen/build.js` writes
  `build/game/scripts.js` (3.1 MB). Each script is a generator function over the runtime (`game`) and its locals
  (`L`): `yield` where SCUMM's breakHere gives up the frame, waits as `while (...) yield` re-checked every frame,
  operations that can start, stop or freeze scripts run with `yield*` so a caller can be stopped (STOP thrown) or
  suspended; a cutscene override is a try block that a skip (SKIP) throws into (`src/signals.js`). The 28 that do
  not structure are emitted as state machines (`emitStateMachine`), so every script is JavaScript and the
  bytecode interpreter is not needed to play.
- Stage 3, the hybrid check: `src/runtime.js` is what generated code calls, following the interpreter's handlers
  exactly; the engine runs generated and bytecode scripts side by side. The differential harness
  (`tools/harness.js`) replays a recording (clicks and keys at given jiffies) and hashes the state after every
  SCUMM frame: variables, bit variables, object states, owners and classes, actor positions, costume frames and
  boxes, room, camera, palette and the 320x200 frame. On `recordings/opening.json` (boot, copy protection, the
  opening, Woodtick and the Largo scene, 1,600 frames) all 44 scripts used run as generated JavaScript and every
  frame's hash matches the interpreter.
- `tools/fuzz.js` plays seeded random input after the opening (in the room, on verbs and dialogue lines) on the
  interpreter and the generated scripts in lockstep, comparing every frame: 12 seeds of 30 minutes (original data)
  and 12 of 20 minutes (exported data) were identical. It found one bug: expression division needs SCUMM's
  integer division.

## Stage 4: the assets out of SCUMM's files (by 2026-10-09)

- `node tools/export.js` writes `build/game/data/` (9.3 MB): `game.json` (the initial object tables, room names,
  limits), and per room, costume, charset and song, JSON plus grey PNGs whose values are palette indices,
  costume colours or z-plane bits (`rooms/NNN.json`: palette, colour cycles, walk boxes, scales, objects and their
  verbs; `rooms/NNN.png`: the images in one atlas, grey the index, alpha whether drawn; `rooms/NNN-masks.png`: the
  z-planes as bits of the grey value). Images stay palette indices on purpose: colour cycling and fades need them.
- `src/data-exported.js` rebuilds the engine's models from those files, and the opening on exported data with
  generated scripts matches the interpreter on the original files frame for frame. A few limb tables point into
  other data and give cels larger than the screen; they are stored flat (their pixels in order, up to the last
  non-zero one), keeping every costume identical while the largest sheet is 320 by 2,112.
- The browser plays the exported data and generated scripts by default; `?original` runs the interpreter on the
  SCUMM files. PNGs are decoded by `src/png.js` (the browser's DecompressionStream, then our own unfiltering:
  8-bit, non-interlaced grey, grey with alpha, RGB or RGBA, values as stored with no colour management) rather than
  through a canvas: exact, and everything loads in about 2 seconds instead of 8.

## Stage 5 begun: the engine onto Tenkai (2026-10-09 to 2026-10-10)

- Before it started, `node tools/baseline.js save` kept per-frame state hashes for the opening and six 10-minute
  fuzz runs (46,000 frames) in `build/baselines/`; `check` reports the first frame that differs in each. Every
  step since has left them identical.
- Indexed colour: `Palette`, `IndexedSurface` and `IndexedScene` added to Tenkai (below). The adapter's frame,
  text and verb screen, overlays, room layer, palette, colour cycles, fades and shadow table use them; the host's
  hand-written conversion and cursor drawing became an `IndexedScene` with a cursor layer. Baselines identical.
- ES modules: Tenkai and the adapter and its tools converted (below); baselines, the generated scripts and the
  export byte-for-byte unchanged.
- Sound: the port's own Web Audio player became a thin mapping from the game's sound numbers to `SoundManager`
  handles (below). Checked in a visible tab with real audio: a music cue decodes and plays (audio time advancing),
  a speech line counts as speaking from the request until it ends.
- A frame script for the repository's `tools/frames/frames.mjs` (`frames/opening.json`, the opening played in
  headless Chrome against the served page at a 1600x1000 canvas) and its baseline of picture hashes
  (`frames/opening.baseline.json`, 2026-10-11).

## Library gaps filled

What Tenkai had when the port started using it on 2026-10-09: a canvas engine with fixed-step `update(dt)` at
`stepRate`, game-time timers (`after`, `every`), modes, scenes (plain, buffered with transitions, tiled,
background), entities with clip animation from a `Sheet`, keyboard `Input` with bindings, `Hotspots`, a `Cursor`,
`Asset` and `Audio` loading, a `SoundManager` (one music track, effects, a background loop), and the start screen
added for this port. Everything the port then added, each in `lib/` with docs in `docs/api/` and specs:

- Indexed colour and palettes. Palette games draw 8-bit indices into a frame buffer shown through a palette that
  changes (cycling for water and fire, fades, darkened ranges, shadow remapping), which cannot be done on
  true-colour images after the fact. `Palette`: entries as a Uint8Array; `set`, `get`, `load`; `scale` for fades
  and lighting (with a cap for palettes whose top colours are reserved); `nearest` with an optional lower
  precision (VGA's 6-bit registers); `rotate`; colour cycles (`addCycle`, `advanceCycles` with a rotation
  callback, `clearCycles`); the static `rotateRange` and `rotateRemap` to keep fade targets and shadow tables in
  step with a rotation. `IndexedSurface`: opaque (Uint8Array) or transparent (Int16Array, -1 for nothing) pixels;
  `clear`, `fill`, `get`, `set`, `rows`, `blit` with clipping, a colour key and a one-bit `mask`; `toRGBA` and
  `toRGBAAt` through a palette. `IndexedScene`: a surface through a palette as the background, with `layers` (a
  cursor in the game's colours) composed only into what is shown.
- Bitmap fonts, first version: `BitmapFont`, a glyph sheet of equal cells, characters mapped by string or object,
  fixed or proportional widths, a line-break character, wrapping by pixel width, measuring, alignment, a clip
  window, recolouring of one ink colour (cached per colour, outlines kept). Shaped by this port and by Wreckers
  (two fixed-cell LCD fonts and a digit strip, its ticker, score and message archive). The charset fonts have not
  yet moved onto it (see ACTIVE.md).
- Sound: `SoundManager.play(src, options)` returning a handle (`playing`, `ended`, `stop()`, `seek(seconds)`,
  `volume`), `src` may be a list of layers that start together, each looping or not; channels (`music`,
  `effects`, `background`, `voice`) with their own volumes under the overall one; `playVoice()`, `stopVoice()`
  and `voicePlaying` (true while the line loads, too).
- Module format and test tooling (2026-10-09): Tenkai from CommonJS to ES modules (`"type": "module"` with an
  `exports` map, `.js` extensions on relative imports, `index.js` as named re-exports, docs showing `import`).
  Jasmine 2.8 cannot load ES module specs, so Jasmine 7 (its config under `env`; one duplicate suite name, now an
  error, renamed; strict mode caught an undeclared variable in a spec). nyc cannot instrument ES modules, so
  coverage is c8 (99.4% of statements). The jsdoc config is `.jsdoc.json`.
- Recorded here from the Wreckers remake, which shares the record: large tile maps (`Scene.visibleBounds(context)`,
  `TiledScene`'s flat drawing skipping cells outside it); shaped views (`Scene`'s `clip` option, a polygon);
  isometric games, first version (`IsometricProjection`, `IsometricWorld`, `IsometricScene`, with live occluders:
  the `source` option of `addOccluder`, `invalidateOccluders`, `occluderArt`).
- Since the port stopped, Tenkai has also gained `Page` (JSON and images by path, a file saved or picked), the
  indexed family (`IndexedScreen`, `IndexedSheet`, `IndexedFont`, `IndexedText`, `IndexedPictures`,
  `IndexedSprites`, `IndexedTileMap`, `PaletteFade`, `Dissolve`), `CommandList` (command-table animations),
  `Motion`, `Facings`, `TextBlocks`, `Typewriter`, `Buttons` and more, which the remaining stage 5 work should
  build on rather than beside.
