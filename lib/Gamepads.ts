/** The standard gamepad's buttons, in the order the browser gives them. */
const BUTTONS = ['A', 'B', 'X', 'Y', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home']

/** How far a stick or trigger goes to count as pressed, and how far back to count as let go. */
const PRESS = 0.5
const RELEASE = 0.4

/**
 * Gamepads reads the gamepads as the browser has them, and names what is pressed with codes, as a keyboard's keys
 * have. An {@link Input} given one binds those codes to actions beside its keys. Every {@link GameEngine} has one, read
 * once a step.
 *
 * A button's code is `Pad` and its name: `PadA`, `PadStart`, `PadLeft` for the direction pad. A stick pushed over
 * halfway has one too: `PadLStickLeft`, `PadRStickUp`. These are of any gamepad; with its number after `Pad`, from 1,
 * they are of that one: `Pad2A`.
 *
 * @example
new GameEngine({ keys: { left: ['ArrowLeft', 'PadLeft', 'PadLStickLeft'], fire: ['Space', 'PadA'] } })
 */
class Gamepads {
  /** How far a stick may be from its centre and still count as centred, 0 to 1. */
  declare deadZone: number
  /** The codes of everything pressed when last read. */
  declare codes: Set<string>
  declare _source: () => ArrayLike<PadState | null>
  declare _pads: (PadState | null)[]

  /**
   * @param options
   * @param options.source Gives the gamepads, null for a place with none (optional, default the browser's)
   * @param options.deadZone How far a stick may be from its centre and still count as centred (optional, default 0.2)
   */
  constructor (options: GamepadsOptions = {}) {
    this.deadZone = options.deadZone ?? 0.2
    this.codes = new Set()
    this._source = options.source || (() => typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [])
    this._pads = []
  }

  /** Read the gamepads. {@link Input} calls this once a step. */
  read (): void {
    try {
      this._pads = Array.from(this._source())
    } catch {
      // A page in a frame that may not use gamepads: the browser throws
      this._pads = []
    }
    var codes = new Set<string>()
    this._pads.forEach((pad, i) => { if (pad && pad.connected) this._readPad(pad, i + 1, codes) })
    this.codes = codes
  }

  /** The numbers of the gamepads there are, from 1. */
  get connected (): number[] {
    return this._pads.flatMap((pad, i) => pad && pad.connected ? [i + 1] : [])
  }

  /**
   * Where a stick is: `x` to the right and `y` down, the two at most 1 long together, and 0 within the dead zone.
   * @param side
   * @param number The gamepad's number, from 1 (optional, default the one whose stick is pushed furthest)
   */
  stick (side: 'left' | 'right', number?: number): { x: number, y: number } {
    var best = { x: 0, y: 0 }
    var furthest = 0
    for (var n of this.connected) {
      if (number !== undefined && n !== number) continue
      var [x, y] = this._axes(this._pads[n - 1]!, side)
      var length = Math.hypot(x, y)
      if (length <= this.deadZone || length <= furthest) continue
      furthest = length
      // From 0 at the edge of the dead zone to 1 at the stick's end
      var scale = Math.min(1, (length - this.deadZone) / (1 - this.deadZone)) / length
      best = { x: x * scale, y: y * scale }
    }
    return best
  }

  _readPad (pad: PadState, number: number, codes: Set<string>): void {
    var add = (name: string, value: number): void => {
      if (value <= (this.codes.has('Pad' + number + name) ? RELEASE : PRESS)) return
      codes.add('Pad' + name)
      codes.add('Pad' + number + name)
    }
    BUTTONS.forEach((name, i) => {
      var button = pad.buttons[i]
      if (button) add(name, button.pressed ? 1 : button.value)
    })
    for (var [side, prefix] of [['left', 'LStick'], ['right', 'RStick']] as const) {
      var [x, y] = this._axes(pad, side)
      add(prefix + 'Left', -x)
      add(prefix + 'Right', x)
      add(prefix + 'Up', -y)
      add(prefix + 'Down', y)
    }
  }

  // A stick's axes. A gamepad the browser does not know may have anything after its first two, a trigger at rest at -1
  // among them, so it has no right stick
  _axes (pad: PadState, side: 'left' | 'right'): [number, number] {
    if (side === 'left') return [pad.axes[0] || 0, pad.axes[1] || 0]
    return pad.mapping === 'standard' ? [pad.axes[2] || 0, pad.axes[3] || 0] : [0, 0]
  }
}

/** A gamepad as it is now: the browser's Gamepad, or anything with its parts. */
export interface PadState {
  connected: boolean
  mapping: string
  axes: readonly number[]
  buttons: readonly { pressed: boolean, value: number }[]
}

/** The options of {@link Gamepads}. */
export interface GamepadsOptions {
  /** Gives the gamepads, null for a place with none (optional, default the browser's) */
  source?: () => ArrayLike<PadState | null>
  deadZone?: number
}

export default Gamepads
