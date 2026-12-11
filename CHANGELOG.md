# Changelog

## Unreleased

### Added

- The engine's `loading` event, with `{ loaded, total }`, as the assets and audio load.
- `GameEngine.pause()` and `resume()`, `paused`, and the events `paused` and `resumed`. `Input.forgetPresses()`.
- `GameEngine`'s `hiDPI` option: the canvas at the screen's own density, with the game's coordinates unchanged, and
  `pixelRatio`. `WebGLScene` follows it.
- Touch and pen: the first finger or a pen plays as the mouse does, in `GameEngine` and `StartScreen`.
- Gamepads, read once a step: their buttons and sticks have codes (`PadA`, `PadLStickLeft`, `Pad2Start`) that the `keys`
  option binds beside the keyboard's. `Gamepads`, `game.gamepads`, and `stick(side)` for how far a stick is pushed.
- `entityAt(x, y)` of `GameEngine`, `Scene` and every `Container`: the entity on top under a point, such as the mouse's, as
  it was drawn. `Entity.contains(x, y)` is the test, for a game to replace; `toLocal` turns a parent's point into one's
  own. `Sheet.bounds(tile)` and `Util.pointInPolygon`.
- `TiledMap`: a map from the Tiled editor, saved as JSON, read for a `TiledScene`, with its objects and custom properties;
  `TiledSheet`, its tilesets as one sheet, with the editor's flips and turns. `TiledScene`'s `size`: a cell in the map with
  no tile is open.
- `TiledScene.solidsIn(bounds)`: the solid cells a rectangle is on.
- `Sheet.reach`: how far a sheet's tiles are drawn from their place.
- An `AbortSignal` cancels a loading: `start({ signal })`, `Asset.load({ signal })`, `Audio.load({ signal })`.
- `Input.unbind(action, codes)`: take keys from an action, for a player who chooses the keys.
- `Audio.hold()` and `release()`: kept silent until released, and then going on.

### Changed

- Streamed music (`SoundManager.playMusic`) stops and goes on with its audio context, and the engine holds the audio from
  `addAudio`, so both are silent while the page is hidden. A stand-in for an `AudioContext` given to a `SoundManager`
  needs an `addEventListener`.
- `Input.bindings` lists every key of an action bound in several calls of `bind`, not only the last call's.
- `Asset.load` also decodes the image, into `Asset.bitmap`, and `Sheet`, `BitmapFont`, `PictureAtlas` and
  `BackgroundScene` draw that, so a large image no longer holds up the frame that first draws it. Their `element` may
  therefore be an `ImageBitmap`; the asset's own is still the `<img>`. `addAsset(name, src, { decode: false })` leaves an
  image undecoded, for a game that only uses the element, as a WebGL texture's source say.
- Loading is by promises: `GameEngine.start`, `loadAssets`, `loadAudio` and `showStartScreen`, `Asset.load` and
  `Audio.load` return one and take no callback. `init` takes none either: it returns, or is `async`.
- The game is paused, and the shared `audioContext` suspended, while the page is hidden; `pauseWhenHidden: false`
  turns this off.
- `GameEngine` listens to pointer events. `mousedown`, `mouseup` and `mousemove` carry a `PointerEvent`; a press is
  followed off the canvas until its release; a finger on the canvas does not scroll the page. A check that calls a
  `HeadlessCanvas`'s listeners calls `pointerdown`, `pointerup` and `pointermove`.
- `TiledScene` draws only the tiles in view in depth too, and no longer drops a packed frame that reaches into view from
  a cell outside it.
- `enableScroll` and `enableZoom` are off unless asked for, so the wheel is the game's, as the `wheel` event.
- `minX`, `minY`, `maxX` and `maxY` limit the viewport offset in game pixels: the scale no longer moves them, nor in the
  debug HUD. Zooming with the wheel and no `minScale` can no longer take the scale to 0 or below.
- An action with several keys stays held until the last of them is let go; it was released with the first.
- A failed `start()` rejects its promise and is no longer logged by the engine.

### Removed

- `GameEngine.each` and `GameEngine.series`, and the `Callback` type.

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
