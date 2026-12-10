# Tenkai's plan

The engine's open work and the decisions that hold. What is done is in [CHANGELOG.md](../CHANGELOG.md). Each game's
plan is its own, in its `TODO/` (`ACTIVE.md`: where it stands and the open work; `COMPLETED.md`: what was done and
learned).

## Open work

Tooling:

- [ ] GitHub Actions: install, type check, the specs; dependency updates.
- [ ] A linter for the style the code is written in.
- [ ] Specs of the canvas and the DOM in a real browser (Vitest's browser mode), beside the mocked ones.
- [ ] npm: the version there is 0.1.2, from before all of this.

The public API:

- [ ] Loading by promises (`init`, `Asset.load`, `Audio.load`), cancelled by an `AbortSignal`; progress for a
      loading screen.
- [ ] Images decoded off the main thread (`createImageBitmap` or `img.decode()`).

The engine:

- [ ] `pause()` and `resume()`, and a pause when the page is hidden.
- [ ] HiDPI: the canvas's backing store sized by `devicePixelRatio`.
- [ ] `TiledScene`: only the tiles in view drawn; layers that do not change drawn once.
- [ ] Wheel panning and zooming off unless asked for; the scale's scroll limits put right.
- [ ] `GameEngine` on pointer events, so that touch and pen work (`Pointer` has them for an element of its own).
- [ ] Gamepads, read once a step.
- [ ] Which entity is under the pointer; solid tiles within a rectangle.
- [ ] Maps read from the Tiled editor's JSON.

The documentation:

- [ ] Guides to input, tile maps and audio.
- [ ] The examples running on a web page, linked from the guides.

The library as a whole: [05-rationalise-the-library.md](05-rationalise-the-library.md), the ideas that several
classes share, for a pass of its own.

## Guiding decisions

- **The engine is the client's side, and a kit for the server's.** A game's rules run in the page, or on a Node
  server built from `tenkai/server`; the page is then a `GameClient`. The rules themselves are the game's own.
- **Mechanisms in, decisions out.** A game's generic mechanism moves into `lib/` with a spec and a doc page; the
  game keeps its data and its decisions.
- **Every game follows the standard shape** (`docs/shape.md`) and the standard layout (`docs/examples.md`).
- **Evergreen browsers only**; Node 24 for tooling and servers.
- **TypeScript, strict, as ES modules.**
- **No runtime dependencies.**
- **Small and readable over complete.** No physics engine, no ECS.
- **Breaking changes are fine before 1.0.**
- **The originals' own files are never committed**: each game's `original/`, `build/`, `reference/` and `listings/`
  are git-ignored. The converted assets (`data/`, `assets/`) are tracked, so a clone runs without the originals,
  but for Blood, Monkey Island 2, Myst and Shadow of the Beast II, which also need files from one's own copy.
