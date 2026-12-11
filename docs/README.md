# Tenkai Documentation

Tenkai is a game engine for the browser, made for remaking old games faithfully. It draws to an HTML5 canvas
(or WebGL), organises a game as a tree of scenes and entities with screens over them, and loads images and sound
for you. It has the pieces of the old machines' ways of drawing (256-colour surfaces and palettes, copper
regions, bit fonts, isometric worlds, early 3D), the pieces for slideshow-style point-and-click adventures, and,
for a game whose rules run on a server, the client's side and the server kit (`tenkai/server`).

The engine is around 14,000 lines of TypeScript, one class a file, with its types exported beside its classes.
When these docs and the code disagree, the code in `lib/` wins.

## Start here

- [Getting started](getting-started.md): install Tenkai, put a sprite on the screen and move it.
- [Architecture](architecture.md): how the pieces fit together, the frame loop, coordinates and drawing
  order.
- [The shape of a game](shape.md): the standard path every game on Tenkai follows, from the page through the
  engine, the assembly and the parts to the server, and where to look for anything.
- [Examples](examples.md): the layout of a remake, and a walkthrough of the Arkanoid, 1945 and Tim the
  Enchanter example games.
- [Input](input.md): keys, gamepads, the mouse and fingers, and which to use for what.
- [Tile maps](tile-maps.md): a world of tiles, from the Tiled editor or from code, walked about in, scrolled and changed.
- [Audio](audio.md): effects, music and speech, and keeping them right when the game is paused, hidden or muted.
- [Point-and-click adventures](point-and-click.md): building a Myst-style game with `BufferedScene`,
  `Video`, `Hotspots`, `Cursor`, `SoundManager` and `AssetCache`.

## API reference

Everything below is exported from the package (`import { ... } from 'tenkai'`) unless marked as internal.

### Engine

- [GameEngine](api/GameEngine.md): the top-level container. It owns the canvas, fixed-step time, modes,
  timers, mouse events, and loading of assets and audio.
- [Input](api/Input.md): the keyboard, with keys bound to actions, sampled once per step.
- [Gamepads](api/Gamepads.md): the gamepads, their buttons and sticks bound to actions as keys are, and how far a stick
  is pushed.
- [Page](api/Page.md): the page's globals as one object a game is given: window and document, clock, random,
  reload, address, JSON and images by path, a file saved or picked by the player.
- [FrameClock](api/FrameClock.md): elapsed seconds as whole frames of a fixed rate, for what runs at its own
  rate apart from the engine's steps.
- [StartScreen](api/StartScreen.md): the click-to-start screen browsers need before sound, with the Tenkai
  logo.
- [Screen](api/Screen.md): a scene shown over the game (a menu, a map, a dialogue) that takes the clicks
  first, steps on its own and can be drawn under the game's own HUD; the engine keeps a stack of them. Its
  buttons can act on release, in its own coordinates, a modal screen takes every click, one can show while the
  game's state says so, and a region's clicks can fall through to the game.
- [MessageQueue](api/MessageQueue.md): a modal message box's messages, shown in turn, each held before a click can
  dismiss it.
- [MessageLine](api/MessageLine.md): a status line whose messages wait by importance, are held, and scroll in.
- [MessageLog](api/MessageLog.md): the last few messages, each shown for so many steps, the oldest dropped: a
  status line that clears itself, a shooter's corner messages.
- [Ticker](api/Ticker.md): a status strip run as a ticker tape, messages crossing it a pixel column a frame,
  with a text held alone for a pause.
- [RollingCounter](api/RollingCounter.md): money or a score running toward its value, its digits rolling.
- [Typewriter](api/Typewriter.md): a screen's words let out a letter at a time, a call for each as it comes, the
  rest at once on a press.
- [NameEntry](api/NameEntry.md): a name typed with the keys (a saved game's, a colony's): letters, digits and signs
  by key code, Backspace, Enter and Escape.
- [Shake](api/Shake.md): a screen shake, a part of the screen jolted by a pattern of offsets a frame.

### Scenes

- [Scene](api/Scene.md): the base container for child scenes and entities.
- [BackgroundScene](api/BackgroundScene.md): a scene with a single background image, or a strip repeated
  across as a parallax layer over a fill.
- [TiledScene](api/TiledScene.md): a scene drawn from a tile map, flat or in depth with characters among
  the scenery.
- [TiledMap](api/TiledMap.md): a map from the Tiled editor, read for a TiledScene, with its objects.
- [Shroud](api/Shroud.md): the fog of war over a TiledScene: unseen cells covered, seen ground edged by its seen
  neighbours.
- [BufferedScene](api/BufferedScene.md): a back buffer and screen with dissolve and wipe transitions.
- [IndexedScene](api/IndexedScene.md): shows an indexed surface through a palette, with layers such as a
  cursor over it, and other palettes for ranges of lines.
- [IndexedScreen](api/IndexedScreen.md): a Screen in palette numbers: its own surface and palette, painted afresh
  each frame (old games' windows and full screens).

### Sprites and tiles

- [Sheet](api/Sheet.md): an image divided into tiles, with an anchor, animation clips, and for tilesets,
  what each tile is.
- [TiledSheet](api/TiledSheet.md): the tilesets of a map from the Tiled editor as one sheet, with its flips.
- [BitmapFont](api/BitmapFont.md): text from a sheet of glyph cells, recoloured, wrapped, measured and
  clipped, for the fonts of old games.
- [Entity](api/Entity.md): a sprite showing a tile of a sheet, positioned by its anchor, playing clips, with
  child entities.
- [Roster](api/Roster.md): an entity for each thing of a changing collection (a game state's units), made, shown
  and taken off as things come and go.
- [Facings](api/Facings.md): the picture for the way a sprite faces: directions, mirrored halves, frames.
- [CommandList](api/CommandList.md): an animation as a list of commands (show, wait, wait at random, go back,
  stop), as old games script explosions and buildings.
- [Video](api/Video.md): an entity that plays a movie.

### Isometric

- [IsometricProjection](api/IsometricProjection.md): world (x, y, z) to screen and back, for any isometric or
  dimetric view.
- [IsometricWorld](api/IsometricWorld.md): the game's model of the world: regions, typed colliders with
  handlers, and bodies that move and block each other.
- [IsometricScene](api/IsometricScene.md): shows the world: entities placed by world position, drawn in
  depth order over a ground, with a camera that can glide between the game's ticks.
- [WebGLScene](api/WebGLScene.md): a scene drawn through WebGL 2 on a canvas of its own, put into the game's
  canvas under its children, for a 3D view in the scene tree.
- [QuadBatch](api/QuadBatch.md): quads gathered into one vertex array for one WebGL draw call (sprites, a HUD,
  glyphs over a 3D view).
- [ShadeTable](api/ShadeTable.md): a 256-colour game's shade table (Build's palookups, Doom's COLORMAP) turned
  to colours through a palette, for a shader's one lookup; palettes read from an image.
- [ScreenFit](api/ScreenFit.md): where a fixed-size screen (320 by 200, its pixels taller than wide) goes in a
  window of any size.
- [MouseLook](api/MouseLook.md): the mouse as a first-person game reads it: pointer lock, how far it moved since
  the last frame, its buttons; taken by a click, let go by Escape or leaving the page.
- [Pointer](api/Pointer.md): the mouse, a pen or fingers told apart into clicks, double clicks, drags and zooms.
- [OrbitCamera](api/OrbitCamera.md): the view of a 3D scene: it glides, is dragged, zooms towards the mouse and turns
  about its target, gives a shader its matrix, and turns world places to screen places and back.
- [Ray](api/Ray.md): what is under a point of the screen in a 3D scene, and where it meets a flat panel.
- [EasedPath](api/EasedPath.md): a number's way to another over a time, from the speed it already has.
- [Camera](api/Camera.md): the scroll of a flat scene after a target: a lead, a speed, forward only or both
  ways, a limit, an eased other axis, and what is off screen.
- [Motion](api/Motion.md): a character's movement through scripted steps and animation frames.

### Indexed colour

- [Palette](api/Palette.md): colours for indexed images, with colour cycling, scaling for fades, variants by
  a function, and nearest-colour search.
- [IndexedSurface](api/IndexedSurface.md): a picture of palette indices, opaque or with transparency, with
  fills, lines, glyph bits, blits through colour tables or mirrored, remapping, and reading from (in colours or as
  palette numbers) and drawing to images.
- [PaletteFade](api/PaletteFade.md): the old machines' palette fade, a level a step, and the same fade for a
  held picture.
- [Dissolve](api/Dissolve.md): a picture dissolving in over another, scattered dots filling in, as old games
  faded a picture in without touching the palette.
- [IndexedSheet](api/IndexedSheet.md): pictures in palette numbers by number, cut from a grid or an atlas, joined
  into one numbering, drawn through colour tables or mirrored.
- [IndexedFont](api/IndexedFont.md): text in palette colours from glyphs kept as bits, a colour per layer (letter,
  shadow), or read from a sheet of glyphs.
- [IndexedText](api/IndexedText.md): text laid out with an IndexedFont: lines, centring as old games centre,
  wrapping, numbers right-aligned in places.
- [TextBlocks](api/TextBlocks.md): windows' laid-out words by name, items run in order with the values given.
- [IndexedPictures](api/IndexedPictures.md): pictures in palette numbers by name, cut from several sheets, each
  with its anchor.
- [IndexedTileMap](api/IndexedTileMap.md): a tile map drawn into a window of a surface, with a scrolling view,
  hidden cells and the cell under a point.
- [IndexedSprites](api/IndexedSprites.md): an indexed sheet's pictures as Sheets for entities, in colour tables
  and mirrored, made once and kept.
- [Minimap](api/Minimap.md): a tile map drawn small (a radar): cells in colours, dots, the view's outline, the cell
  under a point.
- [Marks](api/Marks.md): outlines, corner marks and crossed boxes over a map, in palette colours.
- [Autotile](api/Autotile.md): which piece of a run a cell shows by which neighbours it joins, so a map laid out in
  kinds of ground draws its own edges and corners.

### Images and sound

- [Asset](api/Asset.md): an image, loaded by the engine at start-up.
- [PNG](api/PNG.md): PNG files read and written exactly, without a library, in a page or under Node: a game's
  tools' exported pictures, numbers kept as stored.
- [AssetCache](api/AssetCache.md): images loaded by path when first needed.
- [Audio](api/Audio.md): a sound or music track in an HTML audio element, loaded at start-up.
- [SoundManager](api/SoundManager.md): Web Audio background loops and sound effects.
- [SoundVoices](api/SoundVoices.md): a fixed number of voices, a new sound replacing the old unless held or
  of a higher priority, as old sound chips worked.
- [SoundBoard](api/SoundBoard.md): sounds by number, phrases played part after part, effects taking turns on
  voices, speech on its own channel, groups switched off and on, silent until the first gesture.

### Point-and-click

- [Hotspots](api/Hotspots.md): clickable and draggable regions with cursors.
- [Buttons](api/Buttons.md): a screen's buttons as a set shown at a time, boxes on its hotspots acting at the
  press, drawn by the game's painter.
- [Cursor](api/Cursor.md): image cursors drawn on the canvas.
- [PictureAtlas](api/PictureAtlas.md): one picture holding many, each a named rectangle drawn by name, whole or
  in part.

### Games behind a server

Tenkai is client side: a game whose logic runs on a server (its own code) is a client of it.

- [GameClient](api/GameClient.md): the client of a game server: joining, input, commands and actions, each
  tick's state (as `StateDiff` patches) and events, and how far into the next tick it is.
- [Trails](api/Trails.md): where things were at the last two ticks, to draw them between ticks.
- [HeadlessCanvas](api/HeadlessCanvas.md): a canvas that draws nothing, to run the page in Node for checks
  (with `GameEngine.attach`).
- [ServerFinder](api/ServerFinder.md): finding the server for the page, and `ServerConfig`, the screen that asks
  the player for its address.
- [Assembly](api/Assembly.md): the one place a game is put together: its parts built with what they are given,
  the client made, the server found and joined, the callbacks wired.
- [The server kit](api/server.md) (`tenkai/server`): the server's side under Node: `GameState` and `Place` (the
  game's state, ticked by commands, also in the main entry), `GameServer` (the protocol `GameClient` speaks),
  `TickClock`, `WebSocketServer` with no dependencies, `LocalSocket` for checks in one process, `StaticFiles`,
  `StatusReport`, `Logger`, `GameSaves` and `SaveSlots`.

### Building blocks

- [Container](api/Container.md): the base of the engine, scenes and entities: a place, named child scenes
  and entities in z order, and events.
- [Logger](api/Logger.md): levelled, printf-style console logging.
- [Util](api/Util.md): rectangle helpers, a value along points, sorting, delay and debounce (internal).

## Conventions used in these docs

- **Rectangle**: an array `[left, top, right, bottom]` in pixels. Where it matters, right and bottom are
  exclusive.
- **Tile**: an array `[x, y]` that picks a tile by column and row, counted in tiles, not pixels.
- **Frame**: an animation frame, `[tileX, tileY]`, or `[tileX, tileY, delay]` to give it its own delay.
- **Anchor**: the point within a tile, `[x, y]`, that an entity's position refers to.
- Times are in milliseconds unless a page says otherwise. `GameEngine.update(dt)`, game timers, `Video` and
  `SoundManager` work in seconds, because that is what the browser media APIs use.
