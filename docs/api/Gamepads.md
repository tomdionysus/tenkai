# Gamepads

`lib/Gamepads.ts`

The gamepads, read once per game step. What is pressed on one has a code, as a keyboard's keys have, so the engine's
`keys` option binds both to the same actions and the game asks [Input](Input.md) as before. Every
[GameEngine](GameEngine.md) has one, as `game.gamepads`.

```js
class MyGame extends GameEngine {
  constructor (options) {
    super(Object.assign({
      keys: {
        left: ['ArrowLeft', 'PadLeft', 'PadLStickLeft'],
        right: ['ArrowRight', 'PadRight', 'PadLStickRight'],
        fire: ['Space', 'PadA']
      }
    }, options))
  }

  update (dt) {
    if (this.input.pressed('fire')) this.shoot()
    const aim = this.gamepads.stick('right')
    this.turret.turn(aim.x * dt)
  }
}
```

## Codes

| Code | What |
|------|------|
| `PadA`, `PadB`, `PadX`, `PadY` | The four buttons under the right thumb, by place: bottom, right, left, top. |
| `PadL1`, `PadR1`, `PadL2`, `PadR2` | The shoulder buttons, and the triggers, pressed past halfway. |
| `PadSelect`, `PadStart`, `PadHome` | The middle buttons. |
| `PadL3`, `PadR3` | The sticks pressed in. |
| `PadUp`, `PadDown`, `PadLeft`, `PadRight` | The direction pad. |
| `PadLStickUp`, `PadLStickDown`, `PadLStickLeft`, `PadLStickRight` | The left stick, pushed past halfway. |
| `PadRStickUp`, `PadRStickDown`, `PadRStickLeft`, `PadRStickRight` | The right stick, pushed past halfway. |

These are of any gamepad. With several players, a gamepad's number after `Pad`, from 1, makes the code that one's:
`Pad1A`, `Pad2LStickLeft`.

## Methods and properties

| Member | Meaning |
|--------|---------|
| `stick(side, number)` | How far the `'left'` or `'right'` stick is pushed: `{ x, y }`, `x` to the right and `y` down, at most 1 long. Without a number, of the gamepad whose stick is pushed furthest. |
| `connected` | The numbers of the gamepads there are. |
| `deadZone` | How far a stick may be from its centre and still count as centred (0.2). `stick` goes from 0 at its edge to 1. |
| `codes` | The codes of everything pressed when last read. |
| `read()` | Reads the gamepads. `Input` calls it at the start of each step. |

## What browsers do

- A gamepad is not there until the player presses something on it.
- A button pressed and let go between two steps is not seen: the browser tells how a gamepad is, not what happened.
- A paused game takes no steps, so a gamepad cannot resume it; nor does a button count as the click or key that sound
  waits for (see [StartScreen](StartScreen.md)).
- A gamepad the browser does not know (its `mapping` is not `standard`) is read by the same button numbers, which may be
  in other places, and has no right stick.
- In a frame of another site, the page needs `allow="gamepad"` on the frame. Without it there are no gamepads.

## Constructor options

| Option | Default | Meaning |
|--------|---------|---------|
| `source` | the browser's | A function giving the gamepads, as `navigator.getGamepads` does. |
| `deadZone` | `0.2` | See above. |
