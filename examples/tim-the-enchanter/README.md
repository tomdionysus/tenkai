# Tim the Enchanter

Gallagher the cat explores a dungeon room, one tile at a time, behind the furniture and up onto it, with a
flickering torch, walls and exits. A map editor in the same page edits the room in place.

## Run

```
npm install
npm run example:tim                             # from the repository root; or, from this folder, npm start
```

Then open http://localhost:8048.

## Controls

| Key | Play | Editor |
|-----|------|--------|
| Arrow keys | Walk (hold to keep walking); walk off something to hop down | Move the cursor (or click a cell) |
| Space | Jump up onto a chair, the bed or a table, the way he faces or the arrow held | |
| Tab | Open the editor | Back to the game |
| Q / E | | Previous / next layer |
| A / D, W / S | | Step the tile in this layer across / down the tileset |
| Backspace | | Clear this layer of the cell |
| O / Enter | | Choose a piece of furniture / place it at the cursor |
| B | | Force the cell solid or open, or back to what its tiles say |
| Z | | Save the map in this browser, and print it to the console as JSON |
| X | | Revert to the original map |

In the editor, solid cells are tinted red and exits are outlined in green. To change the map for good,
save it with Z and paste the JSON from the console into `data/map.json`.

## What it shows

- The engine's start screen (`startScreen`), which waits for a click or key before the game begins
- `TiledScene` in depth: Gallagher passes behind and in front of the furniture, and jumps up onto chairs,
  the bed and the tables, with no drawing code of his own.
- A tileset described as data (`assets/tileset_dungeon.json`): which tiles are flat and which upright, how
  high each is, which row its object stands in, which are solid, and the furniture as whole objects.
- A map that is plain data (`data/map.json`), with solidity coming from the tiles; the editor's copy kept in
  the browser's storage through `Page`.
- Grid movement with smooth steps between cells, driven by `update(dt)` and `input.latest(...)`.
- Clips from a character sheet anchored at the feet, and a torch clip from the tileset.
- Modes: playing and editing.

## Files

- `src/main.ts`: the game, Gallagher and walking.
- `src/editor.ts`: the map editor, a mode.
- `data/map.json`: the room.
- `assets/tileset_dungeon.json`: what each tile of the dungeon tileset is.

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `data/`: the converted assets the game loads, made by the tools from the original: tracked
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `dist/`: the built page (git-ignored)

## Credits

The game, its design and the map are by Tom Cully. The art is open assets, used with credit; see
`assets/CREDITS.txt` for sources and licences.

- Dungeon tileset (`assets/tileset_dungeon.png`): art by Stephen Challener (Redshrike), commissioned by
  OpenGameArt.org, from [16x16 Indoor RPG Tileset: The Baseline](https://opengameart.org/content/16x16-indoor-rpg-tileset-the-baseline),
  licensed under CC-BY 3.0 / OGA-BY 3.0. Scaled to 64x64 tiles, with editor marker tiles added.
- Gallagher (`assets/gallagher.png`): by [Elizabeth Gray](https://www.pinterest.nz/pin/280560251767070376).
- Cat and dog sprites (`assets/catdog.png`): by Cait, from
  [Updated Cat & Dog Sprites](https://www.rpgmakercentral.com/topic/24679-updated-cat-dog-sprites) on
  RPG Maker Central.

`assets/animals.png` and `assets/tileset_world.png` are not used by the game.
