# Blood

Blood (Monolith Productions, 1997) remade on Tenkai from the shareware's own files: a Node server runs the game, and
the browser is a Tenkai client that draws what the server says and sends the player's keys. The levels, pictures,
sounds, music, animations, monsters' numbers and weapons' timings are the original's, read out of its archives and
its executable; the movement is checked against the original running headless in DOSBox, tick by tick.

The shareware is not in this repository. `original/` is git-ignored: put the shareware's `blood.exe` (the 1997
self-extracting installer, Blood Shareware v1.11) there and unpack it as below. `data/`, what `npm run data` builds
from it for the client (tile atlases, palettes, maps, sounds, music), is tracked; the server still reads the
originals in `original/` through `formats/`.

## Build and run

```
cd examples/blood
npm install
python3 tools/shr.py original/blood.exe            # see below: unpacks into original/
npx tsx tools/build.ts                             # data/: tiles, palettes, maps, sequences, QAVs, sounds as PNG, JSON and WAV
npx tsx tools/music.ts                             # data/music/: the MIDIs rendered to MP3 (FluidSynth, a GM soundfont)
npm run build                                     # dist/main.js, and dist/fly.js for the fly-through page
npx tsx server/index.ts                            # http://127.0.0.1:8053/
```

`tools/shr.py` reads the installer's SHARE.SHR: unpack `blood.exe` (a PKZIP self-extractor) with `unzip` into a
folder, then run `python3 tools/shr.py <folder>/SHARE.SHR extract original` (see the script's usage). The music
needs a General MIDI soundfont (by default `/usr/share/sounds/sf2/TimGM6mb.sf2`).

The server takes `--port` (or the `PORT` environment variable), `--host`, `--map e1m1`, `--mode single|coop|bloodbath`
(Bloodbath has no monsters unless `--monsters on`), `--difficulty 0-4` (Still Kicking to Extra Crispy; 2 is Lightly
Broiled) and `--cheats` (a test warp, for the checks in `fidelity/`); `/status` reports the players, the tick and
the clock. Several players join the same server from their browsers: open the page on another machine at the
server's address, or give it `?server=ws://host:8053/game`. `npm test` runs the fidelity checks (`fidelity/`); the
types are checked from the repository root by `node_modules/.bin/tsc -p examples/blood`.

## Controls

Click the view to take the mouse (it turns and looks). W, A, S, D or the arrows move; Shift walks; Space jumps;
C or Ctrl crouches; E or Enter opens and uses; the left button or F fires, the right button or X fires the other way;
1 to 0 choose a weapon; Page Up, Page Down and End look up, down and ahead; Tab shows the scores.

## How it is built

- `formats/`: readers for the original's files, as found by reading them: RFF archives (an XORed directory), maps
  (v6.03 with Blood's bit-packed extras), ART tiles, SEQ and QAV animations, SFX, DEM demos, and the tables inside
  BLOOD.EXE (monsters, hitscans, missiles, pickups).
- `common/`: the Build engine's queries (clipmove, getzrange, hitscan, cansee, neartag) in Build's integer
  arithmetic, and the sector links; shared by the server and the client.
- `server/`: the game on Tenkai's server kit (`tenkai/server`, `docs/api/server.md`): `index.ts` the composition
  root (a `TickClock` at 30 ticks a second, `WebSocketServer` at `/game`, `StaticFiles`, `StatusReport`, `Logger`);
  `game/Session.ts` the game as a `GameState` (the players by number, the level's `Game`, the next level when one
  ends, each client's input latched as it arrives); `game/` the level, the player's movement, triggers (Blood's
  channels, busy motions, sliding and turning sectors), sequences, weapons, pickups, combat, missiles, monsters;
  `net/snapshot.ts` what each client is told (every sector, wall and sprite, its own status) and
  the kit's `GameServer` runs it, giving `Session.input` each input message as it arrives.
- `src/`: the client on Tenkai: `ClientAssembly` (an `Assembly`) builds the parts and joins the server through
  `ServerFinder` and `GameClient` (each change of input numbered, acknowledged in the state's `ack`); `BuildView`
  (a `WebGLScene`) draws the map in palette numbers through Blood's shade tables (`ShadeTable`), the whole frame
  presented straight to the page; the status bar, the weapon and the messages are gathered by a `QuadBatch` into
  the same shader in the original's screen placed by `ScreenFit`; the mouse turns through `MouseLook`; sounds come
  from their places (`SoundManager.positional`) and the music through `SoundManager`; `fly.ts` is the fly-through
  of a map with no server (`fly.html`), for checking the view.
- `fidelity/`: the original under js-dos's emulator in Node: `trace.ts` reads its memory as it plays a demo,
  `replay.ts` plays the same inputs through the server and compares, `random.ts` compares the random draws,
  `montecarlo.ts` writes demos of random input for the original to play and scores both.
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done).

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `tsconfig.json`: the type check's settings (the repository's base, over the game's own folders)
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `server/`: the game's server on Node, on Tenkai's server kit; `server/index.ts` is its entry, the game's rules beneath it
- `common/`: what the client and the server both import (no Tenkai, no browser)
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `tools/`: the extraction, data and check tools
- `formats/`: readers of the original's file formats
- `fidelity/`: the checks against the original
- `TODO/`: `ACTIVE.md` (what is open) and `COMPLETED.md` (what is done)
- `original/`: the original's own files (git-ignored: your own copy goes here)
- `dist/`: the built page (git-ignored)
- `fly.html`: the fly-through of a map with no server (`dist/fly.js`)
- `status.html`, `status/`: a status page and the `status.json` that `tools/status.ts` writes for it

## Credits

Blood is © 1997 Monolith Productions; its data comes from your own copy of the shareware and is not distributed
here.
