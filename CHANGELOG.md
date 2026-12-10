# Changelog

## 0.5.0 (2026-12-10)

Breaking changes are expected before 1.0.

### Added

- `OrbitCamera`, the view of a 3D scene: it glides, is dragged, zooms towards the mouse and turns about its target.
  Every smoothing is configurable, and 0 switches it off.
- `Pointer` (clicks, double clicks, drags and zooms told apart, for mouse, pen and touch), `Ray` (what is under a
  point of the screen) and `EasedPath`.
- 3D through WebGL 2: `WebGLScene`, `QuadBatch`, `ShadeTable`, `ScreenFit`, `MouseLook`.
- The server kit, `tenkai/server`: `GameServer`, `TickClock`, `WebSocketServer`, `StaticFiles`, `GameSaves` and the
  rest; `GameState` and `Place` in both entry points.
- `Assembly`, the one place a game is put together.
- Pictures and text: `PNG`, `PictureAtlas`, `IndexedScreen`, `IndexedPictures`, `IndexedText`, `TextBlocks`, `Ticker`,
  `Typewriter`, `MessageLog`, `NameEntry`.
- `Camera` for flat scenes, `FrameClock`, and `HeadlessCanvas` for running a page's code under Node.
- The remakes, in `examples/`.

### Changed

- The whole library is in TypeScript, and the package has its declarations.
- `Container`, an `EventTarget`, is the base of `GameEngine`, `Scene` and `Entity`. Events are `CustomEvent`s, heard
  with `addEventListener`.
- The specs run on Vitest.
- The licence is GPL-3.0-or-later.
- The package builds itself when it is installed from git, and carries its TypeScript source.

### Removed

- `Mixin`, `HasEntitiesMixin`, `HasEventsMixin` and `HasScenesMixin`, replaced by `Container`.
