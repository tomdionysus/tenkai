# GameEngine

`lib/GameEngine.ts`. Extends [Container](Container.md).

The top-level container. It replaces a page element with a canvas, loads assets and audio, runs the game
in fixed steps and draws it every frame. It owns the keyboard and the gamepads (`input`), game-time timers and the current
mode. Write your game as a subclass.

```js
import { GameEngine, Scene } from 'tenkai'

class MyGame extends GameEngine {
  constructor (options) {
    super(Object.assign({
      pixelated: true,
      keys: { left: ['ArrowLeft'], right: ['ArrowRight'], fire: ['Space'] }
    }, options))
    this.addAsset('sprites', 'assets/sprites.png')
  }

  init () {
    this.world = this.addScene('world', new Scene())
  }

  update (dt) {
    // game logic, run 60 times a second
    super.update(dt)
  }
}

new MyGame({ targetId: 'game' }).start()
```

## Constructor options

| Option | Default | Meaning |
|--------|---------|---------|
| `targetId` | required | Id of the element to replace with the canvas. Its `width` and `height` attributes size the canvas. |
| `stepRate` | `60` | Game steps per second. |
| `keys` | none | Key bindings for [`input`](Input.md): `{ action: ['KeyCode', ...] }`, and [gamepad](Gamepads.md) codes. |
| `pixelated` | `false` | Draw images without smoothing, and ask the page to scale the canvas without smoothing, for pixel art. |
| `hiDPI` | `false` | Draw at the screen's own density, for sharp text, shapes and large pictures (see [High-density screens](#high-density-screens)). |
| `fullscreen` | `false` | Size the canvas to the window, and follow window resizes. |
| `showHUD` | `false` | Draw a debug line with the viewport, zoom, mouse position and limits. |
| `scale` | `1` | Zoom; 2 draws everything twice the size. |
| `x`, `y` | `0` | Viewport offset in game pixels, added to everything drawn. |
| `minScale`, `maxScale` | none | Limits for zooming with the wheel; `maxScale` also caps the `block` layout's scale. |
| `block` | none | With `fullscreen`: `{ width, height }`, a block of game pixels kept whole and centred in the window at the largest whole scale that fits (see [The window and the block](#the-window-and-the-block)). |
| `minX`, `minY`, `maxX`, `maxY` | none | Limits for the viewport offset as the wheel moves it, in game pixels as `x` and `y` are, whatever the `scale`. |
| `globalAlpha` | `1` | Opacity for everything drawn. |
| `enableScroll` | `false` | The mouse wheel pans the viewport. |
| `enableZoom` | `false` | Shift with the mouse wheel zooms. |
| `startScreen` | none | Before `init`, show a [StartScreen](StartScreen.md) asking the player to click or press a key, so sound can play: `true`, or its options (`{ title, year, publisher, prompt, logo, ... }`). See [Sound and the start screen](#sound-and-the-start-screen). |
| `pauseWhenHidden` | `true` | Pause the game, and suspend the shared `audioContext`, while the page is hidden (see [Pausing](#pausing)). |
| `assembly` | none | The game's [Assembly](Assembly.md): the default `init` builds its parts and connects to its server. |
| `audioContext` | none | An `AudioContext` to share, instead of the one `unlockAudio` creates. |

## Properties

| Property | Meaning |
|----------|---------|
| `element` | The canvas, after start-up. |
| `width`, `height` | The visible area in game pixels: the canvas's size on the page divided by `scale`. |
| `pixelRatio` | The canvas's pixels to one of the page's: the screen's density with `hiDPI`, else 1 (readonly). |
| `mouseX`, `mouseY` | The last mouse position in game coordinates. |
| `mouseButton` | The button of the last press (the `MouseEvent`'s: 0 left, 1 middle, 2 right), set before a screen's `click` is called, so a screen can answer the right button as its own. |
| `input` | The keyboard and the gamepads, an [Input](Input.md). |
| `gamepads` | The gamepads themselves, for how far a stick is pushed: [Gamepads](Gamepads.md). |
| `time` | Game time in seconds: the steps run so far. |
| `stepTime` | The length of a step in seconds. |
| `mode` | The current mode (see `setMode`). |
| `x`, `y`, `scale`, `globalAlpha` | The viewport. Change them at any time. |
| `assets`, `audio` | The loaded `Asset` and `Audio` objects, by name. |
| `running` | Whether the game is running. |
| `paused` | Whether it is paused: by `pause()`, or because the page is hidden (readonly). |
| `audioContext` | The shared `AudioContext`, once `unlockAudio` has run (the start screen runs it). |
| `audioUnlocked` | Whether the player has clicked or pressed a key to let sound play. |

## Sound and the start screen

Browsers do not let a page play sound until the player has interacted with it: a click, a tap or a key
press. Before that, a Web Audio `AudioContext` stays suspended and `<audio>` elements refuse to play, so a
game that starts its music in `init` would start in silence.

The `startScreen` option deals with this. After loading, the engine shows a screen with the game's title and
a gently pulsing "Click or press any key to start", and waits. When the player clicks, taps
or presses a key, it creates or resumes the shared `audioContext`, sets `audioUnlocked`, triggers
`audiounlocked`, and only then calls `init`, so the game can start its sound straight away:

```js
class MyGame extends GameEngine {
  constructor (options) {
    super(Object.assign({ startScreen: { title: 'My Game' } }, options))
  }

  init () {
    this.sounds = new SoundManager({ context: this.audioContext })
    this.sounds.playMusic('music/theme.mp3')
  }
}
```

The screen is a [StartScreen](StartScreen.md): the title, the year and publisher under it, the prompt and
Tenkai's logo in the corner, covering the window and laid out again as it changes size. Its options are
listed there.

Tab and modifier keys on their own do not start the game, so keyboard users can move focus without
starting it. A game without sound needs no start screen. A game that wants its own title screen can leave
the option out and call `unlockAudio()` from its own click or key handler instead.

### `unlockAudio()`

Creates the shared `audioContext` if there is none, resumes it, sets `audioUnlocked` and triggers
`audiounlocked`. Call it from inside a click, tap or key handler: browsers only allow it there.
Called as a finger comes down on the canvas, it takes effect as the finger lifts. Returns the
context, or `null` in a browser without Web Audio.

### `showStartScreen({ signal })`

Shows a [StartScreen](StartScreen.md) with the `startScreen` options (as `startScreenView`). Returns a promise,
fulfilled once the player has clicked or pressed a key and audio is unlocked. `start()` calls it when the
`startScreen` option is set. If `signal` aborts, the screen goes away and the promise is rejected.

## Time

The game runs in fixed **steps**, `stepRate` per second, whatever the display's frame rate. Each animation
frame, the engine runs as many steps as the time since the last frame holds (catching up at most a
quarter of a second, so a stalled or background tab does not fast-forward the game), then draws once.

Each step:

1. `input` takes the key changes since the last step, and reads the gamepads.
2. `time` advances by one step.
3. [`update(dt)`](#updatedt) runs your game logic, and the mode's.
4. Timers that have come due run, in the order they were due.
5. Animations advance, in every scene and entity.

Because logic, timers and animation all advance together in steps, they stay in step with each other,
pause together, and behave the same at any frame rate.

Each drawn frame then calls [`beforeDraw(dt)`](#beforedrawdt) with the seconds since the last frame, and draws.

### High-density screens

On a phone, or a laptop with a fine screen, one pixel of the page is two or three of the screen's, and the browser
enlarges the canvas to match: text and shapes look soft. With `hiDPI: true` the canvas holds the screen's own pixels
(`devicePixelRatio` to one of the page's) at the same size on the page, and the engine draws through that density.
The game's coordinates do not change: `width`, `height`, `scale` and the mouse are as without it. The engine follows
the density as it changes, with the browser's zoom or a window moved to another screen, and sends `resize`.

It is off by default, because there are four or nine times the pixels to fill, and pixel art gains nothing:
`pixelated` already keeps it sharp. With `block`, a game pixel is a whole number of the canvas's pixels, so the block
can fit more closely (a `scale` of 1.5 at a density of 2).

A game that draws on the canvas itself, past the engine's `draw`, must count in the canvas's pixels: `element.width`
is the page's width times `pixelRatio`. With `hiDPI` the engine sets the canvas's size on the page in its style,
over any the page's style sheet gives it.

### Pausing

`pause()` stops the steps, and with them game time, timers and animation. Frames are still drawn, and the top
[Screen](Screen.md) still takes clicks and keys, so a pause menu can be shown and can call `resume()`; its
`update` waits with the steps. `resume()` goes on from where the game was: the time that passed and the keys
pressed meanwhile are not counted. The engine triggers `paused` and `resumed`.

```js
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyP') game.paused ? game.resume() : game.pause()
})
```

`update` does not run while the game is paused, so what resumes it must be a screen or a listener of the page.
Sound goes on, for the game to silence as it likes: a pause menu may have sounds of its own.

While the page is hidden (another tab, a minimised window) the game is paused too, the shared `audioContext`
suspended, with the music a [SoundManager](SoundManager.md) streams beside it, and the audio from `addAudio` held. All go on when the page comes back, unless the game was paused with `pause()` as well: it then stays
paused. `pauseWhenHidden: false` turns this off; browsers draw no frames in a hidden page, so the steps wait
there in any case, but the sound plays on.

## Methods to override

### `init()`

Called once after assets and audio have loaded and the canvas exists. Build your scenes and entities
here. It can simply return, or be `async`, for loading more data first: the game starts when it is done, and an
error in it fails the start.

### `update(dt)`

Called once per step with the step's length in seconds. Put game logic here. The default runs the current
mode's `update(dt)`; call `super.update(dt)` from your own to keep that.

### `beforeDraw(dt)`

Called once per drawn frame, after the frame's steps (none, one or several at a high frame rate) and before
drawing, with the seconds since the last frame (at most a quarter of a second). Put here what should follow
the display rather than the steps: a view turned by the mouse (see [MouseLook](MouseLook.md)), a camera eased
toward its target. Game logic stays in `update`, at the fixed rate. The default runs the current mode's
`beforeDraw(dt)`; call `super.beforeDraw(dt)` from your own to keep that.

## Modes

A game usually has states: a title screen, play, a pause, game over. A **mode** is an object for one of
them, with any of these optional methods:

| Method | Called |
|--------|--------|
| `enter(previous)` | When the game switches to it. |
| `exit()` | When the game switches away. |
| `update(dt)` | Every step, by the default `update`. |
| `beforeDraw(dt)` | Every drawn frame, by the default `beforeDraw`. |
| `draw(context)` | Every frame, after the scenes and entities, in game coordinates. |

Anything else on it is up to the game, such as a `click` method the game calls from its mouse handler.

### `setMode(mode)`

Switches mode: calls the old one's `exit`, then the new one's `enter`.

```js
class Title {
  constructor (game) { this.game = game }
  update () { if (this.game.input.pressed('start')) this.game.setMode(new Play(this.game)) }
  draw (context) { context.fillText('PRESS START', 120, 100) }
}
```

## The window and the block

A game that draws fixed screens at a fixed size (a 320 by 200 original, say) but wants the rest of a large window
too gives `fullscreen` and `block: { width, height }`. On every resize the engine picks the largest whole scale at
which the block fits (at least 1, at most `maxScale`), sizes `width` and `height` to the window in game pixels, and
sets `x` and `y` so the block is centred: the game's coordinates are the block's, and its fixed screens drawn there
stay centred and the same size. `windowRect` is the whole window in those coordinates (`{ x, y, width, height }`,
x and y 0 or less), for a scene that should fill it; `fitBlock()` redoes the fit, and `resize` is sent after.

```js
const game = new GameEngine({ targetId: 'game', fullscreen: true, block: { width: 320, height: 200 }, maxScale: 3 })
game.addEventListener('resize', () => {
  const w = game.windowRect
  view.x = w.x
  view.y = w.y
})
```

## Screens

Screens ([Screen](Screen.md)) shown over the game, in a stack: the top visible one takes each click first, the
visible ones are stepped after `update` and drawn over everything else.

### `showScreen(screen)`

Shows a screen on top (moving it to the top if it was shown already); returns it.

### `hideScreen(screen)`

Takes a screen off the stack.

### `topScreen`

### `keyToScreen(event)`

A key event given to the top screen's `key(event)`; the engine gives it every `keydown` of the window before the
keyboard samples it. Returns whether the screen took it (it then stops the event).

The top visible screen, or null. `screenStack` lists them all, bottom first.

## Timers

Timers run on game time, so they pause with the game and stay in step with movement.

### `after(seconds, fn)`

Calls `fn` after `seconds` of game time. Returns the timer, which has `cancel()`.

### `every(seconds, fn)`

Calls `fn` every `seconds` of game time. Returns the timer, which has `cancel()`.

### `clearTimers()`

Cancels every timer.

## Other methods

### `start({ signal })`

Loads assets and audio, boots the canvas, shows the start screen if there is one and waits for the player,
calls `init`, then starts the game and triggers `running`. Returns a promise, fulfilled when the game runs and
rejected with the first error on the way; an error nobody handles is reported by the browser. `signal`, an
`AbortSignal` (optional), gives up the start when it aborts, and the promise is rejected with its reason.

While the files load, the engine sends `loading` as each is done, and the element with the id `targetId` is still in
the page (the canvas takes its place afterwards), so it can show how far the loading is:

```js
const game = new MyGame({ targetId: 'game' })
game.addEventListener('loading', ({ detail }) => {
  document.getElementById('progress').textContent = detail.loaded + ' of ' + detail.total
})
await game.start()
```

### `attach(element)`

Uses an element as the canvas without booting from the page: it is drawn on, its size taken, and its mouse
events bound as `start` binds them. For running a game where there is no page: a check in Node gives a stand-in
whose `addEventListener` keeps the listeners, calls them to click, and drives the game with `step` and `draw`.

### `stop()`

Stops the game after the current frame.

### `pause()` / `resume()`

Stop the steps, and go on with them: see [Pausing](#pausing).

### `step(dt)`

Runs one step (see [Time](#time)). The frame loop calls this; call it yourself to drive the game in tests,
step by step, without a clock.

### `draw(context)`

Draws a frame: clears to black, then draws the scenes, the engine's own entities and the mode through the
viewport, then the screens marked `under`, then `drawOver`, then the other screens, then `drawTop`, then the HUD.

### `reportError(error)`

An error thrown in a frame (a step or the drawing) does not stop the game: the frame loop catches it, resets the
canvas's transform, and reports it here, once for each different message, to the `onError` option
(`onError(error)`) or the console. The next frame runs as usual.

### `drawOver(context)`

The game's own drawing over its scenes and under its screens, in the viewport's coordinates: a status panel that
a menu screen covers. Does nothing; override it.

### `drawTop(context)`

The game's own drawing over everything, its screens too, in the viewport's coordinates: a pointer of the game's
own (a [Cursor](Cursor.md)), as old games drew theirs over their menus. Does nothing; override it.

### `addAsset(name, src, { decode })` / `getAsset(name)`

`addAsset` declares an image to load at start-up. `getAsset` returns the loaded [Asset](Asset.md), and
throws `'Asset not found: <name>'` if there is none. Declare assets in the constructor so they are
available in `init`. `decode: false` is for an image the game does not draw on a canvas, such as a WebGL texture: see
[Decoding](Asset.md#decoding).

### `addAudio(name, src, type)` / `getAudio(name)`

The same for [Audio](Audio.md). `type` is the MIME type, such as `'audio/mpeg'`.

### `setGlobalAlpha(alpha)`

Sets `globalAlpha`.

### Lower-level methods

`start()` calls these, and you rarely need them yourself:

- `loadAssets({ signal })` loads all declared assets, and returns a promise.
- `loadAudio({ signal })` loads all declared audio, and returns a promise.
- `bootElement()` creates the canvas and attaches the mouse listeners.
- `recomputeFullScreen()` resizes the canvas to the window and sends `resize`.

### From Container

- Scenes: `addScene`, `removeScene`, `getScene`, `getScenesAtLayer`.
- Entities drawn directly on the engine, over all scenes: `addEntity`, `removeEntity`, `getEntity`.
- Events: `addEventListener`, `removeEventListener`, `emit`, `hasListeners`.

## Events

Each is a `CustomEvent` with the engine as `event.target`.

| Event | `event.detail` | When |
|-------|-----------|------|
| `loading` | `{ loaded, total }` | Another of the declared assets and sounds has loaded. |
| `running` | | The game has started. |
| `paused`, `resumed` | | The game was paused, or goes on: by `pause()` and `resume()`, or with the page hidden and shown. |
| `mousedown` | the DOM `PointerEvent` | A mouse button was pressed on the canvas, or a pen or finger came down on it. |
| `mouseup` | the DOM `PointerEvent` | The button was released, or the pen or finger lifted, on the canvas or off it. |
| `mousemove` | the DOM `PointerEvent` | The mouse, pen or finger moved over the canvas, or anywhere while pressed. |
| `wheel` | the DOM `WheelEvent` | The wheel turned over the canvas, when `enableScroll` and `enableZoom` are both off (the engine neither pans nor zooms). While the game listens, the page under the canvas does not scroll. |
| `resize` | | The canvas was resized: to the window, in fullscreen mode, or to another density, with `hiDPI`. |
| `audiounlocked` | | The player clicked or pressed a key, so sound may play (see `unlockAudio`). |

```js
game.addEventListener('mousedown', (event) => {
  if (event.detail.button === 2) game.cancel()
  else game.select(game.mouseX, game.mouseY)
})
```

`mouseX` and `mouseY` are updated before the event is sent. Listeners run just after the DOM event, so
use `engine.mouseX` rather than the event's own coordinates. A handler that needs the place of its own event (a
press that starts a box round units, when the pointer may have moved on before the handler runs) passes the event
to `pointAt(event)`, which gives `{ x, y }` in game coordinates without touching `mouseX` and `mouseY`.

Which entity is under the mouse: `game.entityAt(game.mouseX, game.mouseY)`
(see [Container](Container.md#entityatx-y-accept)).

## Mouse details

- Mouse positions allow for where the canvas is on the page, CSS scaling of the canvas, `scale`, and the
  viewport offset.
- The wheel pans by the wheel delta when `enableScroll` is on. With shift held, it zooms about the centre
  of the view when `enableZoom` is on. Both keep within the configured limits; without a `minScale`, a
  turn that would take the scale to 0 or below is not followed. While either is on, wheel
  events over the canvas do not scroll the page; with both off, they reach the game as the `wheel` event.
- A press on the canvas is followed until its release, wherever that is, so `mouseup` always comes and `mouseX` and
  `mouseY` may be outside the view meanwhile.
- A pen and the first finger are the mouse, with button 0; `event.detail.pointerType` tells them apart (`mouse`, `pen`
  or `touch`). A finger has no place until it comes down, so a `mousemove` comes before its `mousedown`. Further
  fingers are ignored: for pinches, give a [Pointer](Pointer.md) the canvas.
- A finger on the canvas does not scroll or zoom the page (`touch-action: none`).
- When the browser takes a press for itself, `mouseup` comes with an `event.detail.type` of `pointercancel`, and a
  screen's pressed button does not act.
