# 1945

A vertically scrolling shoot-em-up on Tenkai: a single-player arcade game whose sprite art
(`assets/sprite.png`) is from [1945](https://github.com/tomdionysus/1945). The game draws from `data/sprites.png`,
the same sheet with the grid lines between its tiles erased (`npm run sheet`, `tools/sheet.ts`), so nothing shows
round a sprite drawn rotated or at a fraction of a pixel.

## Run

```
npm install
npm run example:1945                             # from the repository root; or, from this folder, npm start
```

Then open http://localhost:8045.

## Controls

| Key | Action |
|-----|--------|
| Arrow keys / WASD | Move |
| Space / Z | Fire (Space also starts a game) |

## Gameplay

- Squadrons of small fighters fly curved formations.
- Zeros dive in, then bank towards you and fire.
- Bombers are slow and armoured and fire spreads. They always drop a weapon power-up.
- Battleships fire from fore and aft turrets. They always drop a medal.
- Submarines surface, fire twice and dive. You can only hit them while they are surfaced.
- Weapon power-ups add side guns, up to three levels. Medals restore health.

## What it shows

- The engine's start screen (`startScreen`), which waits for a click or key so sound may play
- A `GameEngine` subclass with `init()` for setup and `update(dt)` for game logic
- Scenes as draw layers: ocean, ships, aircraft, HUD (`Scene` z order)
- A scene's `background` and `foreground` for a procedural background (`Ocean`) and HUD text (`Hud`)
- One image, many `Sheet`s: each a region of the sprite sheet with its offset, tile size and spacing
  (`sprites.ts`), with its clips given as a row's `count` or `columns`, or as `frames` where a frame has its own
  delay
- Looping and one-shot clips with `play`, and a clip's end callback removing an explosion
- Child entities: hit-flash silhouettes drawn over their parent aircraft
- `Page` for the browser's storage (the high score) and random numbers
- Modes: title, playing, game over; timers with `after`

## Files

- `src/main.ts`: the game (modes, spawning, weapons, collisions)
- `src/actor.ts`: a game object wrapping an `Entity`, positioned and rotated about its centre
- `src/scenes.ts`: the `Ocean` and `Hud` scenes
- `src/sprites.ts`: the sprite sheet's regions as sheets, with their clips
- `src/types.ts`: the game's own types (what a pick-up gives)
- `tools/sheet.ts`: makes `data/sprites.png` from `assets/sprite.png` (`npm run sheet`)

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `dist/`: the built page (git-ignored)
