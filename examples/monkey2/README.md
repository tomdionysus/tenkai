# Monkey Island 2

Monkey Island 2: LeChuck's Revenge (LucasArts, 1991) on Tenkai, through a SCUMM v5 adapter written for this
folder. The game's data comes from the player's own GOG Special Edition install and is read out of it by the
tools here: the classic game's SCUMM files from `monkey2.pak`, and the Special Edition's recordings of the
original music, effects and speech from its XACT banks. The scripts are decompiled to JavaScript generator
functions and the rooms, costumes, fonts and song timing exported to JSON and PNG, so the browser reads no SCUMM
bytecode and no SCUMM files while playing; the interpreter stays as the reference every change is checked against,
frame for frame.

The game is not in this repository. `build/` holds the files unpacked from the GOG install, the converted audio,
the export and the generated scripts, all copyrighted; `reference/` holds ScummVM's SCUMM engine sources (GPL),
read for the formats. Both are git-ignored and must never be committed or published.

## Extracting the data

From this folder, with the GOG install under Wine:

```
python3 tools/pak.py ~/.wine/drive_c/"GOG Games/Monkey Island 2 SE/monkey2.pak" --classic   # writes build/classic/monkey2.000 and .001
python3 tools/audio.py ~/.wine/drive_c/"GOG Games/Monkey Island 2 SE/audio"                # writes build/audio/ (about 15 minutes, needs ffmpeg)
npx tsx tools/gen/build.ts                                                                    # writes build/game/scripts.js, the scripts as JavaScript, and scripts.d.ts, their types
npx tsx tools/export.ts                                                                       # writes build/game/data/, the rooms, costumes, fonts and songs
```

## Build and run

From this folder:

```
npm start                                         # builds and serves the page at http://127.0.0.1:8050/ (from this folder)
```

Open http://127.0.0.1:8050. The page plays the exported data and the generated scripts; `?original` runs the
interpreter on the SCUMM files instead.

The copy protection screen accepts any answer: press Enter, then type two digits for each blank. Then pick a
difficulty.

## Controls

| Input | Action |
|-------|--------|
| Left click | Walk, choose a verb or object, pick a dialogue line |
| Right click | The verb an object suggests |
| Escape | Skip a cutscene |
| Full stop | Skip a line of speech |
| Enter, Tab | Left and right click |

## Sound

The Special Edition's recordings of the original audio, converted to AAC by `tools/audio.py`:

- Music: each iMUSE song is a cue `track<n>`, with `track<n>_<k>` for the song's other MIDI tracks; a cue's clips
  are instrument layers that play together. The original MIDI songs also play silently (`src/midi.ts`) for their
  timing: scripts wait on beats and markers, and the credits, for one, are cut to the music.
- Effects: one recording per game sound number.
- Speech: matched to each line of text as it is shown, the way the Special Edition does (`src/sound.ts`).

All of it plays through Tenkai's `SoundManager` (layered handles, channels, a voice for spoken lines).

## Checks and headless runs

- `npx tsx tools/baseline.ts check` (about 11 seconds) replays the opening and six 10-minute fuzz runs on the
  current code and reports the first frame whose state hash differs from the saved baselines; `save` keeps new
  ones. `npx tsx tools/fuzz.ts <seed> [minutes]` plays seeded random input on the interpreter and the generated
  scripts in lockstep. `npx tsx tools/harness.ts run|compare` is the differential harness underneath both.
- `npx tsx tools/run.ts <seconds> <snapshot every n seconds> "<t>:key=<code>;<t>:<x>,<y>"` boots the game in Node,
  presses keys and clicks at the given times and writes frames to `build/frames/`.
  `npx tsx tools/rooms.ts [room...]` renders room backgrounds to `build/rooms/`.
- `npx tsx tools/frames/frames.ts check examples/monkey2/frames/opening.json` (from the repository root, with the
  page served) plays the opening in headless Chrome and compares every frame's picture with
  `frames/opening.baseline.json`.

## Files

- `src/resources.ts`: the index and resource files, rooms, objects, verb tables
- `src/gfx.ts`: strip-compressed images and z-plane masks
- `src/boxes.ts`: walk boxes and routes between them
- `src/costume.ts`: costumes, their animation and scaled drawing
- `src/charset.ts`: bitmap fonts
- `src/actor.ts`: actors walking, turning, animating and talking
- `src/engine.ts`: the machine: scripts, variables, objects, rooms, text, verbs, camera, palette, the frame loop
- `src/opcodes.ts`: the v5 instruction set
- `src/runtime.ts`: the operations the generated scripts call; `src/signals.ts`: STOP and SKIP thrown through them
- `src/data.ts`, `src/data-exported.ts`: the engine's models from the SCUMM files or from the export;
  `src/png.ts` decodes the export's PNGs exactly through Tenkai's `PNG`
- `src/midi.ts`, `src/sound.ts`: iMUSE timing and the Special Edition's recordings
- `src/types.ts`: the shapes of the data models, the export's files, the audio manifest and the generated scripts
- `src/main.ts`: the Tenkai host: a 60 Hz step per jiffy, the screen scaled to the canvas, mouse and keys, the
  page's files and storage through Tenkai's `Page`
- `tools/`: `pak.py`, `scumm.py`, `xwb.py`, `xsb.py`, `audio.py` read the GOG files; `descumm.ts` and `gen/`
  decompile and generate the scripts; `export.ts` and `png.ts` write the data; `harness.ts`, `fuzz.ts` and
  `baseline.ts` prove fidelity; `run.ts` and `rooms.ts` run headless (all through tsx)
- `recordings/`: the harness's recorded input; `frames/`: the frame script and baseline for `tools/frames`
- `TODO/`: the plan (`ACTIVE.md`) and the record of what was found (`COMPLETED.md`)

## What is in the port

- All 2,937 scripts as JavaScript (28 as state machines), proven against the interpreter through the opening
  recording and 24 seeded random-play runs.
- The data out of SCUMM's formats: images as palette indices (colour cycling and fades need them), masks as bits,
  the rest as JSON.
- On Tenkai: the page (`Page`), indexed colour (`Palette`, `IndexedSurface`, `IndexedScene`) and sound
  (`SoundManager`). SCUMM underneath: the engine, the scripts' one-for-one calls and numbered variables, costumes,
  walk boxes and song timing in SCUMM's shapes. What is open is in `TODO/ACTIVE.md`.
- Not done: saving and loading, the F5 menu, pausing. Screen transition effects, the flashlight lighting mode and
  some palette effects are approximated.

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `tools/`: the extraction, data and check tools
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `build/`: what is unpacked or captured from the original on the way (git-ignored)
- `reference/`: third-party sources and scans kept for reference (git-ignored)
- `dist/`: the built page (git-ignored)
- `recordings/`: the game's own (see above)

## Credits

Monkey Island 2 and its Special Edition are © LucasArts. The data comes from the player's own
copy and is not distributed here.
