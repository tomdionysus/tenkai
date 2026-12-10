# Examples

The `examples/` folder has three small games written for Tenkai (Arkanoid, 1945, Tim the Enchanter) and the
remakes of old games made from the originals' own code and data. Each is run from its own folder with
`npm run build` and `npm start` (its README says how), and all of them follow [the shape of a game](shape.md).
The three small ones can also be served from the repository root:

```
npm install
npm run example:arkanoid   # http://localhost:8046
npm run example:1945       # http://localhost:8045
npm run example:tim        # http://localhost:8048
```

esbuild rebuilds on every page load, so you can edit the code and refresh.

## The layout of a remake

Every game in `examples/` is laid out the same way, so that one is read like another and the same commands run each:

| | |
|---|---|
| `README.md` | what the game is, how to get its data, build, run and test it, controls, what is in it and how it differs from the original, the layout |
| `package.json` | the scripts, run from the game's folder: `npm run build` (the page into `dist/`), `npm start` (the game's server, or esbuild serving the page), `npm test` (the specs, where there are any), and the data tools where the game has them |
| `index.html` | the page; it loads `dist/main.js` |
| `src/` | the client on Tenkai in TypeScript, entered at `src/main.ts`; its parts built in one place by `src/ClientAssembly.ts` (Tenkai's [Assembly](api/Assembly.md)); its own types in `src/types.ts` |
| `server/` | the game's server on Node (run through tsx), entered at `server/index.ts`, with the game's rules beneath it (`server/game/`); Tenkai only as a library there, if at all |
| `common/` | what the client and the server both import: no Tenkai, no browser |
| `data/` | the converted assets the game loads, made from the original by the tools: tracked, so most games run from a clone without the original (Blood, Monkey Island 2, Myst and Shadow of the Beast II also need files of it) |
| `assets/` | what the remake's authors made or gathered: the cover art, hand-cut pieces, rips |
| `tools/` | the extraction, data and check tools |
| `spec/` | the Vitest specs, with `vitest.config.ts` in the game's folder; `npm test` there runs them, and `npm test` at the repository root runs every game's with the library's |
| `TODO/` | `ACTIVE.md` and `COMPLETED.md` |
| `notes/`, `formats/`, `fidelity/`, `frames/` | as a game needs them: findings about the original, readers of its formats, the checks against it, recorded frames |
| `original/`, `build/`, `listings/`, `reference/`, `dist/` | git-ignored: the original's own files, what is unpacked from them, disassemblies, third-party references, and the built page |

The start screen is Tenkai's `StartScreen` with the game's cover art from `assets/` where there is one. `npx tsx tools/smoke.ts`
from the repository root builds and loads every game headless and reports page errors. `npm run typecheck` type-checks the library and every game, each by its own `tsconfig.json`. `npx tsx tools/shadows.ts examples/*/src` lists any field a game's class assigns that shadows a method or accessor
of the Tenkai class it extends (a screen's picture kept as `background`, which the scene's draw calls as a method).

The remakes from the originals' own code and data, each with its own README: Blood (`examples/blood`), Dune II
(`examples/duneii`), Golden Axe (`examples/golden-axe`), K240 (`examples/k240`), Monkey Island 2 (`examples/monkey2`),
Myst (`examples/myst`), Paradroid 90 (`examples/paradroid-90`), Shadow of the Beast II
(`examples/shadow-of-the-beast-2`) and Wreckers (`examples/wreckers`). Their originals are
not in the repository; the README says what to put in `original/` and how the tools make `data/` from it, or, for
Monkey Island 2 and Myst, which run on the extracted data itself, how to extract it into `build/`.

## Arkanoid

`examples/arkanoid/src/main.ts`, about 210 lines. This is the place to start: a whole game in one file using
`GameEngine`, `Scene`, `Sheet` and `Entity`.

**Set-up.** `Arkanoid` extends `GameEngine`. Its options turn off wheel scrolling and zooming and bind the
keys it uses: `left`, `right` and `launch`. Its constructor declares one asset per sprite image.

**Sprites.** Every sprite is a whole image, so `init` makes a one-tile `Sheet` for each. The paddle, the
ball and the bricks are entities showing those sheets, with `width` and `height` from the sheet; the
collision checks use those.

**The board.** One `Scene` holds everything. Its `background` option fills the colour and its
`foreground` writes the score and messages, so no subclass is needed.

**Input.** The paddle follows the engine's `mousemove` event, using `mouseX`, which is already in game
coordinates however the page scales the canvas. A `mousedown` launches the ball. The arrow keys move the
paddle through `input.axis('left', 'right')`, and Space launches through `input.pressed('launch')`.

**The loop.** All logic is in `update(dt)`, run 60 times a second: it moves the paddle, then the ball.
The ball moves in sub-steps of at most four pixels, so a fast ball cannot pass through a brick within a
step. The angle off the paddle depends on where the ball lands.

**Changing sprites.** A grey brick takes two hits. On the first, the game swaps its `sheet` for the
cracked one. On the last, `removeEntity` takes it off the board.

## 1945

`examples/1945/`, a vertically scrolling shoot-em-up. It builds on Arkanoid with layered scenes, a sprite
sheet with animation clips, sprites rotating about their centres, child entities, timers and modes.

| File | Contents |
|------|----------|
| `main.ts` | The game: modes, spawning, weapons, collisions. |
| `actor.ts` | `Actor`, a game object wrapping an `Entity`. |
| `scenes.ts` | The `Ocean` and `Hud` scenes. |
| `sprites.ts` | The sheets: regions of the sprite image, with their clips. |

**Layers.** `init` adds four scenes with increasing `z`:

| Scene | z | Contains |
|-------|---|----------|
| `Ocean` | 0 | The sea and islands. |
| a plain `Scene` | 1 | Ships. |
| a plain `Scene` | 2 | Aircraft and bullets. |
| `Hud` | 3 | Score and title. |

Aircraft always pass over ships, and the HUD is always on top. `Ocean` paints the water and moving wave
lines in its `background`; `Hud` writes the score and health bar in its `foreground`, over the title and
game-over images.

**One image, many sheets.** Everything comes from `assets/sprite.png`, laid out as several grids of
differently sized tiles with borders between them. `sprites.ts` makes a `Sheet` for each grid, with its
offset, tile size and spacing, anchored at the centre of its tiles, and with its clips: `fly` for the
propellers, `explode`, `surface` and `dive`. The engine's `pixelated` option keeps the scaled pixel art
sharp, so tile borders do not bleed into the sprites.

**Actors.** An `Actor` is the game's own object: a velocity, a hit box, hit points, and an optional
`think(actor, dt)` function for behaviour, around an `Entity`. Its position and angle are the entity's.
Because the sheets are anchored at the centre, rotating an enemy to face its direction of travel turns
it about its middle with no extra arithmetic.

**Animation.** Actors play their sheet's clips: `zero.play('fly')` loops, and
`boom.play('explode', () => boom.remove())` removes the explosion when its clip finishes. How each
animation ends is part of its clip. The explosion and the dive end on a tile with a delay of 0, which only
flashes up for one step. Surfacing plays tiles 5 to 1, and its callback puts up the surfaced tile 0 as the
submarine becomes a target.

**Child entities.** When a plane is hit it flashes white. The flash is a white silhouette from the `flash`
sheet, added as a child of the plane's entity. Children are positioned from their parent's anchor and move,
scale and rotate with it, so the silhouette always lines up; the game only toggles its `visible`.

**Modes.** `Title`, `Playing` and `GameOver` are modes. The title blinks its prompt and starts a game on
fire. Playing moves the player and runs the spawners. Game over shows its message, then uses a timer to go
back to the title after four seconds. The game's own `update` scrolls the ocean and moves every actor in
every mode, then `super.update(dt)` runs the mode's.

**Timers.** Squadrons fly in one plane at a time, submarines fire twice and dive, and hits flash, all
with `game.after(seconds, fn)`. Timers run on game time, in step with movement.

## Tim the Enchanter

`examples/tim-the-enchanter/`, a tile-based room in which Gallagher the cat walks behind, onto and in
front of the furniture, with a map editor built in. It shows `TiledScene` in depth, a tileset described
as data, grid movement, and modes.

| File | Contents |
|------|----------|
| `main.ts` | The game: loading the map, Gallagher, walking. |
| `editor.ts` | The map editor, a mode. |
| `map.json` | The room. |
| `assets/tileset_dungeon.json` | What each tile of the dungeon tileset is. |

**The tileset is data.** `tileset_dungeon.json` describes the tiles:
- Floor and rugs are flat.
- Walls and furniture are upright, with an elevation.
- A chair back, a table top and a bed head stand one row below where they are drawn (`stand: 1`), with
  the seat, legs or foot they belong to.
- Walls, seats and the bed are solid.
- The top wall stands at the line along its top (`stand: -1`) and is not solid, so its own row is the floor in
  front of it: he walks right up against the wall, and the map's edge above holds him in.
- The bookcase stands on that floor against the wall, and the round table at the line behind its legs, so
  he walks in front of their lower halves.
- Things he can stand on carry a `surface` height for the game: chair seats, the bed, the tables, the
  bench.

It also lists the furniture as objects, and holds the torch's clip. The game spreads it into a `Sheet`.

**The map is data.** `map.json` holds the room's layers, passed straight to the `TiledScene`, along with
the exits, the torch and the start position. Solidity comes from the tiles. The one exception is the
doorway in the top wall: its wall tile is overridden to be flat and passable.

**Depth.** The room is a `TiledScene` in `PERSPECTIVE_DEPTH`. Gallagher's sheet is anchored at the bottom
middle of his tile, where he stands, so his position is his feet:
- Behind the chair, he stands nearer the back than the chair does, and the back and table cover him.
- On the seat, his elevation is the seat's, so he is drawn over the seat but under the back.
- In front of the chair, he is drawn over it.

The torch is an entity standing just in front of the wall's base line, so the wall never covers it.

**Moving.** Gallagher is a small `Cat` object: which cell he is in, which way he faces, and how high he
stands. The `Play` mode asks `input.latest('up', 'down', 'left', 'right')` for the most recently pressed
arrow that is still held, so changing direction mid-walk feels right.
- **Walking** goes along open floor, or along the top of something at his height, or down off it. It never
  climbs: walking into furniture just bumps.
- **Jumping** (Space) goes one cell, up onto the lowest `surface` there, or down to the floor. A press in
  the middle of a step is kept until the step ends.

A step glides him to the next cell over `STEP_TIME`, rising in a small arc for a jump or a change of
height. He keeps walking while the arrow is held. Reaching a door shows a message for three seconds,
cleared by a timer.

**Animation.** The cat's sheet defines a walk clip for each direction, the columns `0, 1, 2, 1` of one row.
`play(dir)` is called at every step he takes, and since the clip is already playing the walk runs on
smoothly. When he stops, he shows the middle, standing frame.

**The editor.** Tab switches between the `Play` and `Editor` modes. The editor:
- moves a cursor;
- steps the tile in a layer through the tileset;
- places whole objects from the tileset's description, such as a chair, with its back in the row above;
- overrides a cell's solidity.

It edits the same `layers` the `TiledScene` draws, through `setTile`, so changes show at once. Z keeps the
map in `localStorage`, which the game loads in preference to `map.json`, and prints it as JSON; X goes
back to the original.

## Point-and-click

There is no point-and-click example in the repository yet. [Point-and-click adventures](point-and-click.md)
walks through a small one built from the same classes.

## Blood

`examples/blood/`, a remake of Blood (Monolith, 1997) from the shareware's own files, as a client and a server on
[the server kit](api/server.md): a Node server runs the game and the browser draws it. See its [README](../examples/blood/README.md);
the shareware itself is not in the repository, only the data built from it for the client.

**The view.** `BuildView` extends [WebGLScene](api/WebGLScene.md): the map's sectors and walls as triangles, the
tiles as palette numbers in a texture array, each pixel through its pal's shade table and the palette in one
lookup (a [ShadeTable](api/ShadeTable.md) turned to colours), as the original drew in 256 colours. Room over
room is drawn through the stencil. The whole frame is WebGL, presented straight to the page (`present`); the
status bar, the weapon in hand and the messages are tiles and glyphs gathered by a [QuadBatch](api/QuadBatch.md)
and drawn over the world in the same shader, in the original's 320 by 200 screen placed by
[ScreenFit](api/ScreenFit.md).

**The client.** The engine's `startScreen` (with the box's cover), then `ServerFinder` and `GameClient` find and
join the server; the state comes as `StateDiff` patches each tick and is drawn between the last two. The mouse
turns and looks through [MouseLook](api/MouseLook.md); sounds come from their places through
`SoundManager.positional`, and the music through `SoundManager`.

**Fidelity.** The original runs headless in js-dos's emulator; its memory is read as it plays its own demos and
demos of random input, and the server replays the same inputs to be compared tick by tick.
