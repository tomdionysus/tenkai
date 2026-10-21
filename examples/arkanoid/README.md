# Arkanoid

A minimal brick breaker, and the smallest complete game in the Tenkai examples. Everything is in
`main.ts`. Read it first; [1945](../1945) builds on the same ideas.

## Run

```
npm install
npm run example:arkanoid                             # from the repository root; or, from this folder, npm start
```

Then open http://localhost:8046.

## Controls

Move the paddle with the mouse or the arrow keys. Click or press Space to launch the ball.

## What it shows

- The engine's start screen (`startScreen`): the title, the original's year and publisher, and the click
  that browsers want before a game may play sound
- A `GameEngine` subclass: assets in the constructor, setup in `init()`, game logic in `update(dt)`
- One `Scene` subclass that draws a background and text around its entities
- `Entity` sprites from individual image files, positioned by setting `x` and `y`
- The engine's `mousedown` event, alongside plain DOM keyboard listeners

## Layout

The folder follows the examples' standard layout (`docs/examples.md`):

- `package.json`: the scripts: `npm run build`, `npm start`, `npm test` where there are specs, and the data tools
- `index.html`: the page; it loads `dist/main.js`
- `src/`: the client on Tenkai; `src/main.ts` is its entry
- `assets/`: what the remake's authors made or gathered (the cover art, hand-cut pieces, rips): tracked
- `frames/`: recorded frames the checks compare
- `TODO/`: `ACTIVE.md` (where it stands, what is open) and `COMPLETED.md` (what was done and learned)
- `dist/`: the built page (git-ignored)

## Credits

Sprites from [Puzzle Game Art](https://opengameart.org/content/puzzle-game-art) by
[Kenney](https://www.kenney.nl), released under CC0. See `assets/LICENSE.txt`.
