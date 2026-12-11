import type Gamepads from './Gamepads.ts'

/**
 * Input is the keyboard, and the gamepads, sampled once per game step. Keys are bound to named actions, so game code asks
 * about `'jump'` rather than `'KeyX'`; one action can have several keys, and one key can be in several actions.
 *
 * Within a step, `down` says whether an action is held, `pressed` and `released` whether it went down or
 * up since the previous step, and `latest` which of several held actions was pressed most recently, which
 * is how a direction pad should feel. A key that is not bound can be asked about by its code. A gamepad's
 * buttons and sticks have codes beside the keys' (see {@link Gamepads}).
 *
 * Every {@link GameEngine} has one, as `game.input`.
 *
 * @example
game.input.bind({ left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], fire: ['Space'] })
// in update():
if (game.input.pressed('fire')) shoot()
player.x += game.input.axis('left', 'right') * speed * dt
 */
class Input {
  /** The keys of each action. */
  declare bindings: Bindings
  /** The gamepads read with each step, or null. */
  declare gamepads: Gamepads | null
  declare _codes: Record<string, string[]>
  /** The codes held, of keys and gamepads. */
  declare _heldCodes: Set<string>
  /** What the gamepads had pressed when last read. */
  declare _padCodes: Set<string>
  declare _held: Map<string, number>
  declare _pressed: Set<string>
  declare _released: Set<string>
  declare _queuedDown: Set<string>
  declare _queuedUp: Set<string>
  declare _lastPress: Record<string, number>
  declare _pressStep: Record<string, number>
  declare _doubleTapped: Set<string>
  /** The steps begun. */
  declare step: number
  declare _order: number
  /** Steps within which a second press is a double tap. */
  declare doubleTapSteps: number

  /**
   * @param options
   * @param options.target Where to listen for keys (optional, default window)
   * @param options.bindings Initial bindings (optional, see [bind()]{@link Input#bind})
   * @param options.gamepads The gamepads to read with each step (optional, default none)
   */
  constructor (options: InputOptions = {}) {
    this.bindings = {}
    this.gamepads = options.gamepads || null
    this._codes = {}
    this._heldCodes = new Set()
    this._padCodes = new Set()
    this._held = new Map()
    this._pressed = new Set()
    this._released = new Set()
    this._queuedDown = new Set()
    this._queuedUp = new Set()
    this._lastPress = {}
    this._pressStep = {}
    this._doubleTapped = new Set()
    this.step = 0
    this._order = 0
    this.doubleTapSteps = 14
    if (options.bindings) this.bind(options.bindings)

    var target = options.target || (typeof window !== 'undefined' ? window : null)
    if (target) {
      target.addEventListener('keydown', (e) => this.keyDown(e as KeyboardEvent))
      target.addEventListener('keyup', (e) => this.keyUp(e as KeyboardEvent))
      target.addEventListener('blur', () => this.releaseAll())
    }
  }

  /**
   * Bind keys to actions. Adds to any existing bindings; [unbind()]{@link Input#unbind} takes away.
   * @param bindings `{ action: ['KeyCode', ...] }`, using `KeyboardEvent.code` values
   */
  bind (bindings: Bindings): this {
    for (const [action, codes] of Object.entries(bindings)) {
      const keys = this.bindings[action] || (this.bindings[action] = [])
      for (const code of codes) {
        if (!keys.includes(code)) keys.push(code)
        const actions = this._codes[code] || (this._codes[code] = [])
        if (!actions.includes(action)) actions.push(action)
      }
    }
    this._releaseLost()
    return this
  }

  /**
   * Take keys from an action, as when the player chooses others. The action is let go if no other key of it is held.
   * @param action
   * @param codes The keys to take (optional, default all the action has)
   */
  unbind (action: string, codes: string[] = this.bindings[action] || []): this {
    const keys = this.bindings[action] || []
    for (const code of codes.filter((c) => keys.includes(c))) {
      const actions = this._codes[code].filter((a) => a !== action)
      if (actions.length) this._codes[code] = actions
      else delete this._codes[code]
    }
    const left = keys.filter((code) => !codes.includes(code))
    if (left.length) this.bindings[action] = left
    else delete this.bindings[action]
    this._releaseLost()
    return this
  }

  // Let go of what no held key stands for any more, after a change of the bindings
  _releaseLost (): void {
    for (const action of [...this._held.keys()]) {
      if (this._isHeld(action)) continue
      this._held.delete(action)
      this._queuedUp.add(action)
    }
  }

  // The actions a key code belongs to (a key can be in several), or the code itself if it is not bound
  _actions (code: string): string[] {
    return this._codes[code] || [code]
  }

  /**
   * Handle a key going down. Called by the listener; call it yourself to feed input from elsewhere, such as
   * on-screen buttons, with any object that has a `code`.
   */
  keyDown (e: KeyPress): void {
    if (this._codes[e.code] && e.preventDefault) e.preventDefault()
    if (e.repeat) return
    this._heldCodes.add(e.code)
    for (var action of this._actions(e.code)) {
      if (this._held.has(action)) continue
      this._held.set(action, ++this._order)
      this._queuedDown.add(action)
    }
  }

  /** Handle a key coming up. An action stays held while another of its keys is. */
  keyUp (e: KeyPress): void {
    this._heldCodes.delete(e.code)
    for (var action of this._actions(e.code)) {
      if (!this._held.has(action) || this._isHeld(action)) continue
      this._held.delete(action)
      this._queuedUp.add(action)
    }
  }

  // Whether any key of an action is held
  _isHeld (action: string): boolean {
    for (var code of this._heldCodes) if (this._actions(code).includes(action)) return true
    return false
  }

  // The gamepads' buttons that went down or came up since they were last read, as keys do
  _readGamepads (): void {
    if (!this.gamepads) return
    this.gamepads.read()
    var before = this._padCodes
    this._padCodes = this.gamepads.codes
    for (var code of this._padCodes) if (!before.has(code)) this.keyDown({ code })
    for (code of before) if (!this._padCodes.has(code)) this.keyUp({ code })
  }

  /** Release everything, as when the window loses focus. A key or button still held must be pressed again. */
  releaseAll (): void {
    for (var action of this._held.keys()) this._queuedUp.add(action)
    this._held.clear()
    this._heldCodes.clear()
  }

  /**
   * Forget the presses no step has taken yet, as those made while the game was paused. A key still held stays held,
   * and one let go counts as released in the next step.
   */
  forgetPresses (): void {
    this._readGamepads()
    this._queuedDown.clear()
  }

  /** Take the key changes since the last step. The {@link GameEngine} calls this at the start of each step. */
  beginStep (): void {
    this._readGamepads()
    this.step++
    this._pressed = this._queuedDown
    this._released = this._queuedUp
    this._queuedDown = new Set()
    this._queuedUp = new Set()
    this._doubleTapped = new Set()
    for (var action of this._pressed) {
      if (this.step - (this._pressStep[action] || -Infinity) <= this.doubleTapSteps) this._doubleTapped.add(action)
      this._pressStep[action] = this.step
    }
  }

  /** Whether an action is held. */
  down (action: string): boolean { return this._held.has(action) }

  /** Whether an action went down since the previous step. */
  pressed (action: string): boolean { return this._pressed.has(action) }

  /** Whether an action came up since the previous step. */
  released (action: string): boolean { return this._released.has(action) }

  /** Whether an action was pressed this step within `doubleTapSteps` steps of the previous press. */
  doubleTapped (action: string): boolean { return this._doubleTapped.has(action) }

  /** Whether any key went down since the previous step (a title that any key ends). */
  pressedAny (): boolean { return this._pressed.size > 0 }

  /** Whether any key came up since the previous step. */
  releasedAny (): boolean { return this._released.size > 0 }

  /**
   * Of the given actions, the one held that was pressed most recently, or null. With the four directions,
   * this makes a newly pressed direction win while an earlier one is still held.
   */
  latest<A extends string> (...actions: A[]): A | null {
    var best: A | null = null
    var order = -1
    for (var action of actions) {
      var o = this._held.get(action)
      if (o !== undefined && o > order) { best = action; order = o }
    }
    return best
  }

  /** -1, 0 or 1 from a pair of opposing actions, such as `axis('left', 'right')`. */
  axis (negative: string, positive: string): number {
    return (this.down(positive) ? 1 : 0) - (this.down(negative) ? 1 : 0)
  }
}

/** Keys bound to actions: `{ action: ['KeyCode', ...] }`, using `KeyboardEvent.code` values. */
export type Bindings = Record<string, string[]>

/** A key going down or up: a KeyboardEvent, or anything with its `code`. */
export interface KeyPress {
  code: string
  repeat?: boolean
  preventDefault? (): void
}

/** The options of an {@link Input}. */
export interface InputOptions {
  /** Where to listen for keys (optional, default the window) */
  target?: EventTarget | null
  bindings?: Bindings
  /** The gamepads to read with each step (optional, default none) */
  gamepads?: Gamepads | null
}

export default Input
