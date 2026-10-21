import Scene from './Scene.ts'
import type { SceneOptions } from './Scene.ts'
import type Hotspots from './Hotspots.ts'
import type Input from './Input.ts'

/**
 * A screen shown over the game: a menu, a map, a dialogue. It is a {@link Scene} (drawn the same way, over
 * everything else while it is shown) that also takes the player's clicks first and has a step of its own. The
 * engine keeps a stack of them ({@link GameEngine#showScreen}); the top visible one is given each click before the
 * game, and every visible one is stepped after the game's own update. A hidden screen (`visible` false) stays on
 * the stack but is neither drawn, given clicks nor stepped.
 *
 * Subclass it and override `click`, `update` and `background` (or `drawContent`), or pass them as options. A
 * screen given `hotspots` (a {@link Hotspots}) takes the clicks on them by default, in its own coordinates (from
 * its `x` and `y`, so a window can be put anywhere, `centre` putting it in the middle). With `release`, its buttons
 * act as most games' do: pressed, dragged and released (the engine passes the top screen its moves and releases).
 * A `modal` screen takes every click while it shows, so nothing under it sees one.
 *
 * @example
const menu = new Screen({
  background: (context) => context.drawImage(menuPicture, 0, 0),
  click: (x, y) => { if (inside(x, y, quitButton)) game.hideScreen(menu); return true },
  update: (dt, input) => { if (input.pressed('quit')) game.hideScreen(menu) }
})
game.showScreen(menu)
const dialogue = new Screen({ hotspots: buttons, release: true, modal: true, width: 200, height: 80 })
dialogue.centre(320, 200)
game.showScreen(dialogue)
 */
class Screen extends Scene {
  declare shown: (() => unknown) | null
  declare through: ((x: number, y: number) => unknown) | null
  declare hotspots: Hotspots | null
  declare under: boolean
  declare release: boolean
  declare modal: boolean
  declare width: number
  declare height: number
  declare pointer: { x: number, y: number }
  declare _visible: boolean
  /**
   * A key event while the screen is on top and visible (see {@link GameEngine#keyToScreen}): true when the screen
   * took it. A screen that wants keys before the keyboard's sampling defines it.
   */
  declare key?: (event: KeyboardEvent) => boolean

  /**
   * @param {object} options As a {@link Scene}'s, and:
   * @property {function} click `click(x, y)`: a click in the game's coordinates; true when the screen took it, so the
   * game does not see it (optional)
   * @property {function} update `update(dt, input)`: one step while the screen shows (optional)
   * @property {boolean} under Drawn under the game's `drawOver` (its HUD stays on top), before the other screens;
   * it still takes clicks in its place on the stack (optional, default false)
   * @property {Hotspots} hotspots The screen's buttons, in its own coordinates: the default `click` gives each
   * click to them (optional)
   * @property {boolean} release Its buttons are pressed, dragged and released (Hotspots' mouseDown, mouseMove and
   * mouseUp), not answered at the press (optional, default false)
   * @property {boolean} modal It takes every click while it shows (optional, default false)
   * @property {function} shown `shown()`: whether the screen shows now, asked each time (a screen that shows while
   * the game's state says so: `visible` then follows it and cannot be set) (optional)
   * @property {function} through `through(x, y)`: whether a click there, in the game's coordinates, is not the
   * screen's: it falls through to the game (a HUD that stays live over every screen) (optional)
   * @property {number} width, height Its size, for `centre` (optional)
   */
  constructor (options: ScreenOptions = {}) {
    super(options)
    this.shown = options.shown || null
    this.through = options.through || null
    this.hotspots = options.hotspots || null
    /** Drawn under the game's own `drawOver` (a HUD that stays over it), before the other screens. */
    this.under = !!options.under
    this.release = !!options.release
    this.modal = !!options.modal
    this.width = options.width || 0
    this.height = options.height || 0
    /** Where the pointer is, in the screen's own coordinates: set as it is shown, then by each move while it is on top */
    this.pointer = { x: 0, y: 0 }
    if (options.click) this.click = options.click
    if (options.update) this.update = options.update
  }

  /** Whether the screen shows: as set, or with `shown`, as it says now. */
  get visible (): boolean {
    return this.shown ? !!this.shown() : this._visible
  }

  set visible (v: boolean) {
    this._visible = v
  }

  /** A point in the game's coordinates in the screen's own (from its top left). */
  local (x: number, y: number): { x: number, y: number } {
    return { x: Math.floor(x) - this.x, y: Math.floor(y) - this.y }
  }

  /**
   * Whether a click at (x, y), in the game's coordinates, is the screen's to take: not with `through` saying it
   * falls through to the game.
   */
  covers (x: number, y: number): boolean {
    return !(this.through && this.through(x, y))
  }

  /** Puts the screen in the middle of an area of that size (the game's block, the window). */
  centre (width: number, height: number): void {
    this.x = Math.floor((width - this.width) / 2)
    this.y = Math.floor((height - this.height) / 2)
  }

  /**
   * A click at (x, y), in the game's coordinates (the engine's `mouseX`, `mouseY`): by default the screen's
   * hotspots', in its own coordinates (see {@link Hotspots#click}, or with `release` {@link Hotspots#mouseDown}).
   * Override it.
   * @returns {boolean} Whether the screen took the click (the game then does not see it)
   */
  click (x: number, y: number): boolean {
    var taken = false
    if (this.hotspots) {
      var p = this.local(x, y)
      if (this.release) {
        this.hotspots.mouseDown(p.x, p.y)
        taken = !!this.hotspots.pressed
      } else taken = this.hotspots.click(p.x, p.y)
    }
    return taken || this.modal
  }

  /** The pointer moved, while the screen is on top: where it is now, and a pressed button dragged. */
  mouseMove (x: number, y: number): void {
    this.pointer = this.local(x, y)
    if (!this.hotspots) return
    this.hotspots.mouseMove(this.pointer.x, this.pointer.y)
  }

  /** The button came up, while the screen is on top: a pressed button is released. */
  mouseUp (x: number, y: number): void {
    if (!this.hotspots) return
    var p = this.local(x, y)
    this.hotspots.mouseUp(p.x, p.y)
  }

  /** Lets go of any pressed button without acting on it (as the screen goes). */
  letGo (): void {
    if (this.hotspots) this.hotspots.pressed = null
  }

  /**
   * One step while the screen shows, after the game's own update. Override it.
   * @param {number} dt The step's length in seconds
   * @param {Input} input The engine's input, sampled for this step
   */
  update (dt: number, input: Input): void {}
}

/** The options of a {@link Screen}. */
export interface ScreenOptions extends SceneOptions {
  click?: (x: number, y: number) => boolean
  update?: (dt: number, input: Input) => void
  under?: boolean
  hotspots?: Hotspots | null
  release?: boolean
  modal?: boolean
  shown?: (() => unknown) | null
  through?: ((x: number, y: number) => unknown) | null
  width?: number
  height?: number
}

export default Screen
