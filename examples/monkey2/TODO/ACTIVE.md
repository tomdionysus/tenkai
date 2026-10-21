# Monkey Island 2 on Tenkai: active plan

Monkey Island 2 (LucasArts, 1991) on Tenkai through a SCUMM v5 adapter written for this folder. The game's data
comes from the player's own GOG Special Edition install (`monkey2.pak`), unpacked and converted by the tools here.
The port has two aims of equal weight: the game running with no SCUMM code and no SCUMM data formats left, as
generated JavaScript on Tenkai's primitives, and Tenkai improved by everything the port needs. It is part of
Phase 3 of the Tenkai plan: a large, real adventure game as the test of whether the engine core is enough.

Rules that hold for all of it:

- The game's data and the reference sources never enter the repository. `build/` (the unpacked SCUMM files, the
  converted audio, the export, the generated scripts, the baselines) and `reference/` (ScummVM's SCUMM engine
  sources, GPL, kept only to read the formats) are git-ignored, as `original/` and `listings/` would be. Nothing
  derived from the game is committed or published.
- Every place Tenkai falls short is recorded here under "Library gaps", and the fix goes into `lib/` as a general
  feature with docs and specs, not into the game.
- The interpreter in `src/` is the reference. Every step is checked against the saved baselines
  (`npx tsx tools/baseline.ts check`, about 11 seconds, every baseline identical); larger changes also against
  fresh seeded random play (`npx tsx tools/fuzz.ts`). A step is done when the baselines are identical, Tenkai's
  specs pass and the game runs in the browser.

Finished work is recorded in `COMPLETED.md`.

## Layout

- `src/`: the adapter: `resources.ts` (the SCUMM index and resource files), `gfx.ts` (strip-compressed images and
  z-planes), `boxes.ts` (walk boxes and routes), `costume.ts`, `charset.ts`, `actor.ts`, `engine.ts` (the machine:
  scripts, variables, objects, rooms, text, verbs, camera, palette, the frame loop), `opcodes.ts` (the v5
  instruction set), `runtime.ts` (what generated scripts call), `signals.ts`, `data.ts` and `data-exported.ts`
  (the models from the SCUMM files or from the export), `png.ts` (exact PNG decoding), `midi.ts` (iMUSE timing),
  `sound.ts`, `types.ts` (the shapes of the data, the export and the generated scripts), `main.ts` (the Tenkai
  host).
- `tools/`: `pak.py`, `scumm.py`, `xwb.py`, `xsb.py`, `audio.py` (reading the GOG files), `descumm.ts`,
  `gen/` (decode, structure, simplify, emit, build: the scripts as JavaScript with their types), `export.ts` and
  `png.ts` (the data out of SCUMM's formats), `harness.ts`, `fuzz.ts`, `baseline.ts` (fidelity), `run.ts` and
  `rooms.ts` (headless runs).
- `recordings/`: the harness's recorded input (`opening.json`: boot, copy protection, the opening, Woodtick and
  the Largo scene, 1,600 frames).
- `frames/`: a script for the repository's `tools/frames/frames.ts` (`opening.json`, run in headless Chrome
  against the served page) and its baseline of per-frame picture hashes (`opening.baseline.json`).
- `index.html`: the page; it loads `dist/main.js`, built from `src/main.ts` (ignored).
- `build/` (ignored): `classic/` the SCUMM files from the pak, `audio/` the converted recordings, `game/` the
  generated scripts and the exported data, `baselines/` the per-frame state hashes, `frames/` and `rooms/` the
  headless runs' output.
- `reference/` (ignored): ScummVM's SCUMM sources.

## Where it stands

As of 2026-10-10, with no work on the port since (the plan was last brought up to date on 2026-10-14, and the
folder moved into the main repository on 2026-10-21):

- The game plays from the opening through Woodtick in the browser, from generated JavaScript (all 2,937 scripts
  decompiled to generator functions, 28 of them as state machines) on exported data (rooms, objects, costumes,
  fonts and song timing as JSON and PNG; images as palette indices), with the Special Edition's music, effects and
  speech. No SCUMM bytecode and no SCUMM files are read while playing; `?original` runs the interpreter on them.
- Fidelity is proven by the differential harness: the generated scripts on the exported data match the interpreter
  frame for frame through the opening recording and 24 seeded random-play runs of 20 to 30 minutes; per-frame
  hashes from seven recordings (46,000 frames) are the baselines every step must keep identical.
- Stage 5, the engine onto Tenkai, is under way: indexed colour, ES modules and the test tooling, and sound are
  done. The plan file listed "sound (finish: browser check with real audio)" as remaining while the gaps record
  says that check was made (a music cue plays, a speech line counts as speaking from the request until it ends);
  the gaps record is the later word and sound is taken as done.
- Still SCUMM: the engine underneath (`src/engine.ts`, 2,270 lines, with its actors, costumes, boxes, charset and
  runtime, modelled on ScummVM); the scripts call SCUMM operations one for one (`game.print`,
  `game.animateActor`, `game.startScript`, ...) and use numbered variables; costumes are SCUMM animation command
  tables, walk boxes and the box matrix are SCUMM's, songs are iMUSE timing data. About halfway.
- Not done at all: saving and loading, the F5 menu, pausing. Screen transition effects, the flashlight lighting
  mode and some palette effects are approximated.

## Open, in the order to take them

### Stage 5: the engine onto Tenkai

One piece at a time, each a general Tenkai feature, with the game moved onto it and its data converted to match,
and the baselines identical after each.

- [ ] A coroutine scheduler for generator scripts: one resume per step, in a defined order, with sleeping,
      waiting on a condition, freezing, killing and nested calls (`yield*`). Decide the Promise conventions first
      (see "Open decisions").
- [ ] Bitmap fonts: the charset fonts moved onto `BitmapFont` (SCUMM fonts are proportional with per-glyph widths,
      which the class takes; colour 1 is the text colour, colours 2 and 3 the charset's own outline and shadow).
- [ ] Multi-limb sprites: an entity made of limbs each playing its own clip, mirrored when facing left, scaled;
      costumes converted from command tables to clips.
- [ ] Walk areas: connected regions, routing between them, the nearest walkable point to a click, per-region
      scale and flags; the walk boxes and box matrix converted.
- [ ] Occlusion masks: entities drawn behind a chosen mask plane of a scene; the z-planes moved onto them.

### Stage 5 and after

- [ ] Scripts on Tenkai's terms: generate the scripts against Tenkai-level operations instead of SCUMM's, and
      name the numbered variables, mechanically where use makes them clear, by hand for the rest.
- [ ] A full playthrough: recordings extended from Woodtick to the end of the game (part 1, then on), every
      divergence fixed.
- [ ] Remove SCUMM: drop the interpreter (`opcodes.ts`, `resources.ts`, `gfx.ts`, `data.ts`, `midi.ts`) and the
      original files once the playthrough recordings no longer need them as the reference.
- [ ] Saving and loading, the F5 menu and pausing (how, see "Open decisions").
- [ ] Screen transition effects, the flashlight lighting mode and the approximated palette effects made exact.
- [ ] The 28 scripts that do not structure (7 irreducible loops, 21 overrides whose resume point jumps backwards
      or across regions): structured if a way is found, else they stay state machines.

## Library gaps

What the port needs from Tenkai and has not found, checked against `lib/` and `docs/README.md` on 2026-10-21.
Each is worked around in the adapter until it is added to `lib/` with docs and specs; a gap filled goes to
`COMPLETED.md`.

- [ ] Scripts as coroutines. Tenkai has timers and `update(dt)`; a script that waits (for a walk, a line, a
      number of frames) is a state machine by hand. Nothing in `lib/` runs generator functions as coroutines
      (`CommandList` runs command tables, not generators).
- [ ] Occlusion masks. Room foreground (a tree, a counter) hides actors behind it. Scenes sort entities by `z`
      and have no per-pixel masks; `IsometricScene`'s occluders are the nearest thing but are tied to its world.
- [ ] Walk areas. No walkable areas or pathfinding (`Motion` moves a character through scripted steps only).
- [ ] Multi-limb sprites. An entity plays one clip from one sheet. `Entity` has child entities that move and
      scale with it and `Facings` mirrors halves, but nothing plays a limb's own clip with its own frames and
      offsets, mirrored and scaled as a costume needs.
- [ ] Loading many small files. The export is about 850 small JSON and PNG files. `Page.json` now loads JSON by
      path, but images still come through `<img>` (true colour, colour managed): no exact PNG values (palette
      indices, mask bits) and no loader with progress. The adapter decodes PNGs itself (`src/png.ts`).
- [ ] Resizable pre-drawn frames: a frame or HUD rebuilt from anchored corners and ornaments and tiled border
      runs (nine-slice generalised), to show more of a game at a larger size. Wanted by the Wreckers remake.

## Open decisions

- Promises: conventions for Tenkai's async APIs (handles with `stop()` and a `done` that always settles,
  rejecting only for loading; game-time `game.wait()`; plain state alongside every Promise; the `async` library
  removed), to be decided before the coroutine scheduler, since scripts will wait on these handles. Ties in with
  Phase 2's "Promises, no legacy deps".
- Saving: generator state cannot be serialised. Either replay the input log at full speed on load (exact, simple,
  slower to load), or generate scripts as resumable state machines (serialisable, less readable).
- Naming: how readable names reach the scripts. Object and actor names come from the data; global variables are
  numbers until inferred from use or named by hand.
