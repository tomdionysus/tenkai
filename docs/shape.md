# The shape of a Tenkai game

Every game on Tenkai is put together the same way, so that someone who knows one finds their way round another
at once. This page is that shape: the standard path from the page to the play, what each stage is called, which
Tenkai class does it, and where a game's own code goes. The [layout of a remake](examples.md#the-layout-of-a-remake)
says which folder each stage lives in.

```
index.html ─ src/main.ts ─ the engine (GameEngine) ─ src/ClientAssembly.ts (Assembly) ─ the parts
                                                                                      │
                     ┌── scenes (what is drawn) ── screens (what is shown over it) ── sound ── input
                     │
  a game behind a server:  GameClient ──── WebSocket ──── server/index.ts (the server kit) ── server/game/ (the rules)
                                                                                                └── common/ (shared)
```

## 1. The page

`index.html` holds one placeholder element, `<div id="game">`, and loads the bundle, `dist/main.js`. The
engine replaces the placeholder with its canvas. The page has no game code: everything is in the bundle, which
esbuild makes from `src/main.ts` (`npm run build`).

## 2. main.ts: three lines

`src/main.ts` makes the page's globals into a [Page](api/Page.md), the game's [Assembly](api/Assembly.md), and the
engine, then starts it:

```js
const browser = new Page({ window })
const assembly = new ClientAssembly({ browser, server: 'ws://' + browser.hostname + ':8070/game' })
const game = new MyClient({ assembly, browser })
game.start()
window.game = game
```

The `?original` query (where a game has it) asks for the original's screen at its own size, with no start
screen; checks drive the page through `window.game`.

## 3. The engine: the game's subclass of GameEngine

`src/MyClient.ts` (`DuneClient`, `K240Client`, `ParadroidClient`, `Wreckers`, `GoldenAxe`, `BloodClient`) extends
[GameEngine](api/GameEngine.md). It is the game's options and its frame, nothing else:

- **The options**, in the constructor: `startScreen` with the game's title, year, publisher and the cover from
  `assets/`; `keys`, the keyboard bound to named actions; `pixelated`; the screen's size as `block` with the
  window fitted to it, or `fullscreen`. Assets a game lists up front are
  declared here with `addAsset`, so they are loaded before `init`.
- **`init`** builds the parts: through the assembly (`await this.assembly.build(this)`, the parts kept, then
  `await this.assembly.connect()` for a game behind a server), or the engine's default `init` does both when it is
  given the `assembly` option. The scenes are added to the engine here.
- **`update(dt)`** is a step, sixty a second: the keys read through `input`, and, behind a server, sent as the
  player's input (`client.input`); a page-only game runs its mode here.
- **`beforeDraw(dt)`** is a frame: what moves with the display rather than the step (the mouse's look).
- **`draw`** is the engine's own unless the game draws some other way (Blood presents a WebGL frame).

The engine's own events (`mousedown`, `mouseup`, `mousemove`, `wheel`, `resize`) are wired here to the parts.

## 4. The assembly: the one place the game is put together

`src/ClientAssembly.ts` extends [Assembly](api/Assembly.md) (Golden Axe's is `GameAssembly`, Blood's keeps the
name). It is the composition root: it loads the data (`AssetLoader`, [Page](api/Page.md)'s `json` and `image`),
makes every part with the collaborators it uses, makes the [GameClient](api/GameClient.md) before the server is
found, and returns the parts by name. `wire(client, address)` sets the client's callbacks to the parts
(`onWelcome`, `onTick`, `onEvent`); the base `connect` finds and joins the server ([ServerFinder](api/ServerFinder.md),
the page's own `/game` first, then the address the player gives on [ServerConfig](api/ServerFinder.md)) and reloads
the page when the connection is lost. Nothing in it decides anything about the game. A check builds the same
assembly with a `LocalSocket` instead of a found server.

## 5. The parts

The parts are small classes, each given what it uses, each with a spec. They come in the same kinds in every
game:

| Kind | What it is | Tenkai |
|---|---|---|
| The view | what the game draws every frame | a [Scene](api/Scene.md): [IndexedScene](api/IndexedScene.md) over an [IndexedSurface](api/IndexedSurface.md) for 256-colour games (with [Palette](api/Palette.md), [IndexedSheet](api/IndexedSheet.md), [IndexedTileMap](api/IndexedTileMap.md), [IndexedSprites](api/IndexedSprites.md), [IndexedFont](api/IndexedFont.md)); [TiledScene](api/TiledScene.md) and [Entity](api/Entity.md) with [Sheet](api/Sheet.md) for sprite games; [IsometricScene](api/IsometricScene.md); [BufferedScene](api/BufferedScene.md) with [Video](api/Video.md) for slideshow adventures; [WebGLScene](api/WebGLScene.md) with [QuadBatch](api/QuadBatch.md) and [ShadeTable](api/ShadeTable.md) for early 3D |
| The painters | the game's own drawing onto the view, one class a thing drawn (`DeckPicture`, `ObjectPainter`, `PanelPainter`, `UnitSprites`, `MapView`) | [IndexedSurface](api/IndexedSurface.md)'s `blit`, `fill`, `bits`, `line`, `outline`; [IndexedText](api/IndexedText.md), [TextBlocks](api/TextBlocks.md), [BitmapFont](api/BitmapFont.md), [PictureAtlas](api/PictureAtlas.md) |
| The screens | what is shown over the game and takes the clicks and keys first: menus, windows, maps, dialogues; the engine keeps a stack of them | [Screen](api/Screen.md), [IndexedScreen](api/IndexedScreen.md) (painted each frame), with [Hotspots](api/Hotspots.md), [Buttons](api/Buttons.md), [NameEntry](api/NameEntry.md), [MessageQueue](api/MessageQueue.md), [Typewriter](api/Typewriter.md) |
| The HUD | the status line, timed messages, counters, the ticker | [MessageLine](api/MessageLine.md), [MessageLog](api/MessageLog.md), [Ticker](api/Ticker.md), [RollingCounter](api/RollingCounter.md), [Minimap](api/Minimap.md), [Marks](api/Marks.md) |
| The input | the keys, the gamepads and the mouse turned into the player's commands (`PlayInput`) | [Input](api/Input.md), [Gamepads](api/Gamepads.md), [Hotspots](api/Hotspots.md), [MouseLook](api/MouseLook.md); then `client.input`, `command`, `act` |
| The sound | effects and music | [SoundManager](api/SoundManager.md) (files, music, positional), [SoundBoard](api/SoundBoard.md) (numbered effects on a few voices), [SoundVoices](api/SoundVoices.md) (a chip's channels) |
| The motion | where things are between ticks, cameras, shakes | [Trails](api/Trails.md), [Camera](api/Camera.md), [Shake](api/Shake.md), [Motion](api/Motion.md), [FrameClock](api/FrameClock.md), [PaletteFade](api/PaletteFade.md), [Dissolve](api/Dissolve.md) |
| The client | the game's state as the server sends it, drawn between the last two ticks | [GameClient](api/GameClient.md), [StateDiff](api/GameClient.md#statediff) |

A page-only game (Golden Axe, Myst, Monkey Island 2, the three small examples) has the same parts without the
client; its rules run in the engine's `update` and its modes.

## 6. The server

A game behind a server runs its rules under Node, in `server/`, and the page is only a client of it. The server
is on [the server kit](api/server.md) (`tenkai/server`):

- **`server/index.ts`** is the composition root and nothing else: a `Logger`, the game as a `GameState`, the
  `GameServer` over it, a `TickClock` at the original's rate, `StaticFiles` for the page, a `WebSocketServer` at
  `/game` and a `StatusReport` at `/status`, all on one port. The standard one is in the kit's doc.
- **`server/game/`** is the game's rules: a `GameState` (`DuneGame`, `K240Game`, `Voyage`, `Sector`) of `Place`s
  (a level, a map, a station) whose agents are ticked in the original's order, each with `snapshot` and
  `restore` so the game can be saved, sent and checked. No canvas, no document, no Tenkai but the kit.
- **`common/`** is what both sides import: the data's readers, the geometry, the names of things. No Tenkai, no
  browser, no Node.

The protocol between them is [GameClient](api/GameClient.md)'s: `join`, `input`, `command`, `act`; `welcome`,
`tick` (a `StateDiff` patch and the player's events), `refused`. The same server takes several players, so every
game behind a server is multiplayer-ready.

## 7. The data

The original's files go in `original/` (never in the repository); `tools/` reads them (Tenkai's [PNG](api/PNG.md)
for pictures, exactly) and writes `data/`: PNG,
WAV or MP3, and JSON, which is tracked, so a clone runs without the original. `assets/` holds what the remake's
authors made: the cover art and hand-cut pieces. `formats/` holds the readers of the original's formats where a
game needs them at run time.

## 8. The checks

- **`spec/`**: Vitest specs of the parts and the rules, run with `npm test` from the game's folder.
- **`tools/checks/`**: the page run headless in Node ([HeadlessCanvas](api/HeadlessCanvas.md), `GameEngine.attach`)
  and several clients on one server (`LocalSocket`): every screen opened, every button pressed, a soak of
  minutes of play.
- **`frames/`**: recorded frames of play compared picture for picture (`tools/frames/frames.ts` from the
  repository root).
- **`fidelity/`**: the original run in an emulator beside the remake, compared tick by tick.
- **`npx tsx tools/smoke.ts`** from the repository root builds and loads every game headless.

## 9. Where to look

| To find | Look in |
|---|---|
| how the game starts | `src/main.ts`, then the engine's constructor and `init` |
| what is built from what | `src/ClientAssembly.ts` |
| what a key does | the engine's `keys` option, then `src/PlayInput.ts` |
| what is drawn | the view and the painters (the scene added in `init`) |
| a menu or window | `src/screens/` or the `*Screen.ts` and `*Window.ts` parts |
| a rule of the game | `server/game/` (behind a server) or the engine's modes |
| how the server is set up | `server/index.ts` |
| what the original did | `notes/`, `formats/`, `fidelity/`, the README |

## The remakes on the path

| Game | View | Screens | Sound | Server |
|---|---|---|---|---|
| Arkanoid, 1945, Tim the Enchanter | Scene, Entity, Sheet; TiledScene | modes | | |
| Golden Axe | Scene, BackgroundScene, Entity, Camera, Shake | modes | SoundManager | |
| Myst | BufferedScene, Video, Hotspots, Cursor | | SoundManager | |
| Monkey Island 2 | IndexedScene | | SoundManager | |
| Paradroid 90 | IndexedScene, IndexedTileMap, IndexedSheet | | SoundVoices | the kit |
| Dune II | IndexedScene, TiledScene, IndexedSprites, Minimap, Shroud | Screen, MessageQueue, MessageLine | SoundBoard | the kit |
| K240 | IndexedScene, IndexedPictures, IndexedText | Screen, IndexedScreen, Hotspots, Buttons, Typewriter, NameEntry | SoundBoard | the kit |
| Wreckers | IsometricScene, IndexedScene, Trails | Screen, Ticker | SoundManager, SoundVoices | the kit |
| Blood | WebGLScene, QuadBatch, ShadeTable, ScreenFit, MouseLook | | SoundManager (positional) | the kit |
