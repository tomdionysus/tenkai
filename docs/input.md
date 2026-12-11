# Input

How a game hears its player: keys, gamepads, the mouse and fingers. The whole of each class is in its reference page;
this one is about which to use, and how they go together.

| For | Use |
|-----|-----|
| Keys and gamepad buttons | `game.input`, an [Input](api/Input.md), with the engine's `keys` option |
| How far a stick is pushed | `game.gamepads`, a [Gamepads](api/Gamepads.md) |
| Clicks, and where the mouse is | the engine's `mousedown`, `mouseup` and `mousemove`, `mouseX` and `mouseY` |
| Which entity is under the mouse | [`game.entityAt`](api/Container.md#entityatx-y-accept) |
| Menus and their buttons | a [Screen](api/Screen.md), which takes clicks before the game does |
| Drags, double clicks, zooming, two fingers | a [Pointer](api/Pointer.md) |
| A first-person view turned by the mouse | a [MouseLook](api/MouseLook.md) |

## A whole game

A ship flown by keys or a gamepad, which fires, and is sent somewhere by a click or a tap:

```js
import { GameEngine, Scene } from 'tenkai'

class Flight extends GameEngine {
  constructor (options) {
    super(Object.assign({
      keys: {
        left: ['ArrowLeft', 'KeyA', 'PadLeft', 'PadLStickLeft'],
        right: ['ArrowRight', 'KeyD', 'PadRight', 'PadLStickRight'],
        fire: ['Space', 'PadA']
      }
    }, options))
  }

  init () {
    this.ship = { x: 320, y: 440 }
    this.target = null
    this.shots = []
    this.addScene('sky', new Scene({ background: (context) => this.paint(context) }))
    this.addEventListener('mousedown', () => { this.target = this.mouseX })
  }

  update (dt) {
    const turn = this.input.axis('left', 'right')
    if (turn) this.target = null                    // the keys take over from a click
    const way = this.target === null ? turn : Math.sign(Math.round(this.target - this.ship.x))
    const far = this.target === null ? Infinity : Math.abs(this.target - this.ship.x)
    this.ship.x += way * Math.min(300 * dt, far)

    if (this.input.pressed('fire')) this.shots.push({ x: this.ship.x, y: this.ship.y })
    for (const shot of this.shots) shot.y -= 600 * dt
    this.shots = this.shots.filter((shot) => shot.y > 0)
  }

  paint (context) {
    context.fillStyle = '#101020'
    context.fillRect(0, 0, this.width, this.height)
    context.fillStyle = '#ffffff'
    context.fillRect(this.ship.x - 12, this.ship.y - 8, 24, 16)
    for (const shot of this.shots) context.fillRect(shot.x - 1, shot.y - 6, 2, 12)
  }
}

new Flight({ targetId: 'game' }).start()
```

## Keys become actions

Name what the player can do, and give each action its keys. The rest of the game asks about `'fire'` and never about
`'Space'`, so a key can be changed, or a gamepad added, in one place.

Ask in `update`, where the answers hold for the whole step:

- `down('fire')` while it is held: an engine, a machine gun.
- `pressed('fire')` once for each press: a jump, a single shot, a menu's choice.
- `axis('left', 'right')` for a pair: -1, 0 or 1, and 0 with both held.
- `latest('up', 'down', 'left', 'right')` for a character who goes one way at a time: the newest key wins, and the
  older one counts again when it is let go.

Two habits to avoid: asking for `down` where one press should do one thing, which repeats it 60 times a second; and
listening for `keydown` yourself in play, which is not in step with the game.

Keys are named by where they are on the keyboard, not by what is printed on them: `'KeyW'` is above `'KeyS'` on every
layout. So W, A, S and D stay a cross in France, but a page that tells the player "press W" may be wrong there. For
text the player types, use a [NameEntry](api/NameEntry.md).

To let players choose their own keys, take the old ones from the action and give it the new one:

```js
input.unbind('fire').bind({ fire: [event.code] })     // from the keydown that answers "press a key"
```

`input.bindings` then holds every action's keys. Keep it (in `localStorage`, say) and give it as `keys` when the game next
starts.

## Gamepads

Their buttons and sticks are codes in the same lists, so most games need no more than the bindings above. A stick
used that way is on or off. Where how far it is pushed matters, add it to the keys:

```js
const stick = this.gamepads.stick('left')
const turn = this.input.axis('left', 'right') || stick.x     // the keys, else the stick by as much as it is pushed
```

With that, leave `PadLStickLeft` and `PadLStickRight` out of the bindings, or the stick is always all the way over.

For two players on two gamepads, bind each one's own codes: `fire1: ['Pad1A'], fire2: ['Pad2A']`.

A browser shows a page no gamepad until a button on it is pressed, and does not let one start the sound. Let the first
click or key start the game (see [Audio](audio.md)).

## The mouse, pens and fingers

`mouseX` and `mouseY` are in the game's coordinates, whatever the size of the canvas on the page, its scale and its
scroll. A pen and the first finger come as the mouse does, so a game played by clicks can be played on a tablet as it
is. But a finger does not hover: nothing may depend on `mousemove` before a press.

For the thing under the mouse, ask the engine rather than comparing places. It follows every scene's scroll, scale and
order:

```js
this.addEventListener('mousedown', (event) => {
  const unit = this.entityAt(this.mouseX, this.mouseY, (entity) => entity instanceof Unit)
  switch (event.detail.button) {
    case 0: this.select(unit); break
    case 2: this.order(this.mouseX, this.mouseY, unit); break
  }
})
```

For the place in one scene, such as a world that scrolls, turn the point into the scene's own:
`world.toLocal(game.mouseX, game.mouseY)`.

## Buttons on the screen

A touch screen has no keys. A button on the page can press one, and the game does not know the difference:

```js
const button = document.getElementById('fire')
button.addEventListener('pointerdown', () => game.input.keyDown({ code: 'Space' }))
button.addEventListener('pointerup', () => game.input.keyUp({ code: 'Space' }))
button.addEventListener('pointercancel', () => game.input.keyUp({ code: 'Space' }))
```

## While the game is paused

A paused game takes no steps, so `update` does not run and nothing in it can resume the game. A
[Screen](api/Screen.md) still has its clicks and keys: show one as the pause menu. What was pressed meanwhile is
forgotten when the game goes on (see [Pausing](api/GameEngine.md#pausing)).

## Trying it in a spec

An `Input` needs no browser. Give it no target, press its keys by hand, and begin a step:

```js
const input = new Input({ target: null, bindings: { fire: ['Space'] } })
input.keyDown({ code: 'Space' })
input.beginStep()
input.pressed('fire')   // true, until the next beginStep()
```
