# Golden Axe on Tenkai: completed

## Before the passes

The remake began as a local experiment with Sega's sprites, music and effects, ripped by fans (sprites from The
Spriters Resource, the title screen from the Arcade Database's MAME capture, music from KHInsider's System 16B rip,
effects from The Sounds Resource's Genesis rip, downloaded 2026-10-08). It drove two of Tenkai's own redesigns:
the animation redesign (Tenkai's `TODO/03a`: shared clips, game-controlled animation, fixed-step time) and the
depth-sorted tiles (`TODO/03b`).

## Stock (2026-10-14)

The user asked for the three passes the other games had: "take stock, reimplement using Tenkai, then IoC and OO on
the codebase. Check everything". The game's experience was not to change. The folder became a git repository (no
remote) with the game as found as its first commit.

- 1,708 lines in ten files, no specs, no tools but the atlas builder: `main.js` (347: the engine subclass and seven
  screens as modes in one file, the far strip's drawing), `stage.js` (331: one round, the camera, the floor bands,
  the waves, the shake and flash, the HUD), `fighter.js` (213: the state machine, attacks as windup/active/recover),
  `player.js` (206), `enemies.js` (217: five enemy types as a table, the AI), `npcs.js` (164: thief, pot, Alex,
  villagers), `sprite.js` (56), `sound.js` (54), `font.js` (31: four fonts as regions of one sheet), `stages.js`
  (89: the two rounds' layouts).
- It stood on Tenkai's `GameEngine` (the fixed 60 Hz step, modes, `after`, `Input` with `axis` and `doubleTapped`,
  `StartScreen`), `Scene` (the far layer and the world in depth order, the world's `timeScale` as the hit-stop),
  `Sheet` (a sheet per character atlas, clips anchored at the feet), `Entity`, `SoundManager`. It reached for
  `window`, `URLSearchParams` and `Math.random`.
- Checked by `node tools/smoke.mjs <dir>`, `frames/play.json` (a scripted play through round 1 and into 2, 2,430
  frames) played headless by `tools/frames/live.mjs`, and the game in a visible tab; `play.baseline.json` never
  compared against nor re-saved (the user's rule).

## Onto Tenkai (2026-10-14, Golden Axe commit f5d6e6e; Tenkai commit 44ad310 with specs and docs)

- `BitmapFont` takes a region of a sheet (`originX`, `originY`, `pitchX`, `pitchY`): the four Golden Axe fonts are
  four `BitmapFont`s on one image, 16 or 8 pixels a glyph on an 18 or 9 pixel pitch, ASCII from space, upper case,
  `align`. `font.js` went.
- `BackgroundScene` repeats across (`repeatX`, `sourceX`, `sourceY`, `span`, `fill`): the far strip is one, with
  `offsetX` a fraction of the camera's scroll and the sky as its `fill`. `drawFar` went.
- `Shake` carries the magic's earthquake: a pattern of random offsets made for the cast, stepped a frame at a time,
  the world moved by it.
- `Page` for the globals: the address's `?round`, the keydown that resumes sound, the random number.

## As objects (2026-10-14)

- 29 files from 10: `GoldenAxe.js` the engine's options and assets; `GameAssembly` the one composition root
  (`Fonts`, the UI art, `Sound`, the character sheets from `atlases.json`, the far and world scenes, the `Flow`);
  `Flow` and seven screens, each a file, given the fonts, art, sound, input and the flow's callbacks, never `game`;
  a round as `StageFactory` making `Stage` from `Floor` (the bands, `along`, `floorAt`, the cliff drop, the clamp),
  `Camera` (forward only, eased in Y, held at an event), `Waves` (the events, the pending spawns, the wave clear,
  the GO), `Arena` (opponents, the attack slots, the hit-stop, the magic), `Spawner` and `StageHud` (pots, bars,
  lives, score, banners); the characters given the arena, their sprite, the sound, the input and the random.
- Data out of code: `data/stages.json`, `data/enemies.json` (types, variants, attacks); `Sound.file` a static; the
  spawn's kinds a switch; the thief's and villagers' sides a table.
- Specs in `spec/` run with a Jasmine config from the Tenkai root: Floor, Camera, Waves, Fighter (with a fake
  sprite and sound), Player (the combo window, the back attack, magic from pots), Enemy (at most two attackers, the
  other side taken, the charge and the leap by a fixed random), Arena.
- Gates: the build; `standard` from inside the folder (clean but for `GoldenAxe.js`'s JSON imports with
  attributes); the specs; the smoke test of every game; `frames/play.json` headless with no page errors (served by
  Python's http.server on 8057, since esbuild's server exits in the background); the sound test, title, select and
  round 1 in a visible tab. The game's experience as it was.

## Gilius Thunderhead and Tyris Flare (2026-10-14)

- Their sheets (`assets/gilius-thunderhead.png`, `assets/tyris-flare.png`) are label-free with regular rows, so
  `tools/build_atlases.py` cuts them by the segmentation's frame numbers, with rectangles for the rows that touch
  (walk over walkUp; the victory poses). The frames of each of the 17 animations were chosen by eye from numbered
  copies of the sheets and checked on the built atlases, one row an animation.
- `data/heroes.json` holds the three heroes' numbers (`ax.json` went into it): Ax as before, Gilius slower and
  harder hitting with weaker magic, Tyris faster and lighter with the strongest magic, after the arcade's balance
  but by chosen numbers, not the arcade's. `Player` takes a hero, `Arena.castMagic` a damage, `StageFactory.make`
  the hero's name, the select screen starts as any of the three, the HUD's bars sit after the hero's name.
- The `.venv` for the atlas tool: `python3 -m venv .venv && .venv/bin/pip install pillow numpy scipy`.

## The walk put right (2026-10-14)

The user: "Ax doesn't walk smoothly, looks like he has a limp", the enemies the same ("a mob Class problem"), then
"a horizontal blip in the animation in the same way but X axis", and "it makes more sense that the offsets should
not be specific to each frame". The page draws every fighter at a constant y while walking (sampled in the tab),
so both faults were in the atlases:

- Every walk row on the ripped sheets ends with the frame it began with (the loop closed on the sheet: the feet's
  spread goes wide, narrow, narrow, narrow, narrow, wide, and frames 1 and 6 match by shape), so played round the
  wide stance showed twice in a row: the limp. Ax's run had one frame twice. The closing frames are left out of the
  tool's lists for every character.
- The sideways blip was the tool's anchor: each frame's x was centred between its feet, which spread and close as
  the legs swing, so the body jumped while the feet stood. Standing and walking frames are now anchored under the
  shoulders (the rows a tenth to a quarter of the way down, which move least and sit below a raised weapon);
  attacks and falls still under the feet.
- A wrong turn: aligning the walks by their top, on the thought that the two taller frames of each cycle were the
  ripper's placement; they are the body rising as the legs pass, and stand on the ground.
- `atlases.json` carries a `version` and the page fetches the sheets by it, after a rebuilt sheet shown through a
  cached one looked like corruption on the enemies.

## Fidelity by emulator assessed and parked (2026-10-14)

The user asked for Monte-Carlo fidelity testing as Wreckers and Dune II had. Found: the remake is of the arcade
game (System 16B) from fan rips and a walkthrough's enemy order; the kit's emulators are Amigas; no original is in
hand. A logic-only System 16B machine in the kit (Musashi 68000 already there; the 315-5195 mapper, RAM, I/O, the
watchdog, the vertical-blank tick, FD1094 decryption; Z80 and sound out) was sized at a few days, video for pixel
checks a few more, and the disassembly as the long pole, Wreckers-sized. Parked by the user; the roads and the
steps to resume are in `ACTIVE.md`.

## What Tenkai took (2026-10-14)

The user: "What can Tenkai take from this remake... bring it in". `UiArt` became Tenkai's `PictureAtlas` (named
rectangles of one picture, drawn whole or in part); the stage's `Camera` became Tenkai's `Camera` (a flat scene's
scroll after a target: lead, speed, forward only, a limit, an eased other axis, the off-screen test; its specs went
with it); `Floor.along` became `Util.along`; the game's random is `Page.fraction`. The fighters, the AI, the waves,
the floor band, the HUD, the factory, the flow and the sprite wrapper stay the game's. Noted in Tenkai's
`TODO/05-rationalise-the-library.md`: what comes in keeps resembling what is there, for a rationalising pass later.

## Last IoC and OO pass (2026-10-14)

- The screen's size comes from the canvas once (`GameAssembly`'s `view`, the engine's width and height) and is
  given to every part that drew or clamped to 320 by 224; the literals are gone.
- `Flow` and `StageFactory` no longer need each other: the factory takes `onNextRound` and `onGameOver` with each
  round it makes and plays the boss music through the sound itself, so the assembly builds the factory first and
  the flow with it.
- The arena no longer makes pots: the thief is given `dropPot(x, y)` by the spawner, so nothing is set on a part
  after its construction. `Spawner` got a spec.

## The state as written up (2026-10-15)

Rounds 1 and 2 as any of the three heroes; on Tenkai the fixed 60 Hz step, modes, the keys with double tap,
depth-sorted entities with clips, the hit-stop as the world's `timeScale`, four `BitmapFont`s on one sheet, the
far strip a `BackgroundScene`, the earthquake a `Shake`, the globals through `Page`, effects and music on
`SoundManager`; the atlases in `build/` built from the rips with the walk rows' loop-closing frames left out and
the standing and walking frames anchored under the shoulders. Nothing was done to the game between then and the
move into `examples/golden-axe` on 2026-10-21.
