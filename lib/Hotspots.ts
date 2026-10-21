/**
 * Hotspots are clickable regions of the screen, each with a cursor and handlers for click, press, drag
 * and release, for point-and-click games. Bind them to a {@link GameEngine} to receive its mouse events,
 * and draw the matching cursor with a {@link Cursor}.
 *
 * A hotspot's `enabled` and `cursor` may be functions, so they can follow game state. Hotspots can be put in a
 * `group` and switched on and off together (`setGroup`), as a screen's buttons are while it shows. `click` answers a
 * single click at once, for a {@link Screen} whose clicks come one at a time (pass the hotspots to it).
 *
 * @example
const hotspots = new Hotspots()
hotspots.add({ rect: [214, 0, 525, 332], cursor: 'forward', onClick: () => goTo('path') })
hotspots.add({ circle: [320, 222, 74], cursor: 'hand', enabled: () => !doorOpen, onClick: openDoor })
hotspots.bind(game)
// a dialogue's buttons, only while it shows
hotspots.add({ rect: [100, 150, 140, 166], group: 'dialogue', onClick: closeDialogue })
hotspots.setGroup('dialogue', false)
 */
import type GameEngine from './GameEngine.ts'
import type { CursorId } from './Cursor.ts'
import type { Rect, Rectangle } from './types.ts'

class Hotspots {
  declare list: Hotspot[]
  /** The hotspot pressed and not yet released, or null. */
  declare pressed: Hotspot | null
  declare groupsOff: Set<string>

  constructor () {
    this.list = []
    this.pressed = null
    this.groupsOff = new Set()
  }

  /**
   * Add a hotspot. Earlier hotspots win where they overlap.
   * @param spot
   * @param spot.rect [left, top, right, bottom], right and bottom exclusive
   * @param spot.box { x, y, width, height }, or a function returning one (a button whose place
   *   follows the window's layout), instead of rect
   * @param spot.circle [x, y, radius], instead of rect
   * @param spot.contains (x, y) => boolean, instead of rect, box or circle
   * @param spot.cursor A cursor id, or a function returning one (optional)
   * @param spot.enabled (optional, default true)
   * @param spot.group A group switched on and off with others (optional)
   * @param spot.onClick Called with the spot on release over a pressed spot (optional)
   * @param spot.onDown Called on press (optional)
   * @param spot.onDrag Called on mouse movement while pressed (optional)
   * @param spot.onUp Called on release, wherever the mouse is (optional)
   * @returns The hotspot
   */
  add<S extends Hotspot> (spot: S): S {
    this.list.push(spot)
    return spot
  }

  /** Remove every hotspot. */
  clear (): void {
    this.list = []
    this.pressed = null
  }

  /**
   * Switch a group of hotspots on or off (every group is on until switched off).
   * @param group
   * @param on
   */
  setGroup (group: string, on: boolean): void {
    if (on) this.groupsOff.delete(group)
    else this.groupsOff.add(group)
  }

  /** Whether a group is on. */
  groupOn (group: string): boolean {
    return !this.groupsOff.has(group)
  }

  isEnabled (spot: Hotspot): boolean {
    if (spot.group !== undefined && this.groupsOff.has(spot.group)) return false
    return typeof spot.enabled === 'function' ? !!spot.enabled() : spot.enabled !== false
  }

  contains (spot: Hotspot, x: number, y: number): boolean {
    if (spot.contains) return spot.contains(x, y)
    if (spot.circle) return Math.hypot(x - spot.circle[0], y - spot.circle[1]) <= spot.circle[2]
    if (spot.box) return Hotspots.inside(typeof spot.box === 'function' ? spot.box() : spot.box, x, y)
    var [l, t, r, b] = spot.rect!
    return x >= l && x < r && y >= t && y < b
  }

  /**
   * Whether a point is in a box ({ x, y, width, height }; its right and bottom edges exclusive).
   * @param box
   * @param x
   * @param y
   */
  static inside (box: Rect, x: number, y: number): boolean {
    return x >= box.x && y >= box.y && x < box.x + box.width && y < box.y + box.height
  }

  /**
   * The first enabled hotspot at a point, or null.
   */
  at (x: number, y: number): Hotspot | null {
    for (var spot of this.list) {
      if (this.isEnabled(spot) && this.contains(spot, x, y)) return spot
    }
    return null
  }

  /**
   * The cursor for a point: the hotspot's while one is pressed or under the mouse, otherwise the default.
   */
  cursorAt<D> (x: number, y: number, defaultCursor: D): CursorId | D {
    var spot = this.pressed || this.at(x, y)
    if (!spot || spot.cursor == null) return defaultCursor
    var cursor = typeof spot.cursor === 'function' ? spot.cursor() : spot.cursor
    return cursor == null ? defaultCursor : cursor
  }

  /** Whether a hotspot is the one pressed and the point is still over it: a button drawn pushed in. */
  held (spot: Hotspot, x: number, y: number): boolean {
    return this.pressed === spot && this.at(x, y) === spot
  }

  /** The pressed hotspot let go without a release: a screen closing over it. */
  letGo (): void {
    this.pressed = null
  }

  mouseDown (x: number, y: number): unknown {
    this.pressed = this.at(x, y)
    if (this.pressed && this.pressed.onDown) return this.pressed.onDown(this.pressed, x, y)
  }

  mouseMove (x: number, y: number): unknown {
    if (this.pressed && this.pressed.onDrag) return this.pressed.onDrag(this.pressed, x, y)
  }

  mouseUp (x: number, y: number): unknown {
    var spot = this.pressed
    this.pressed = null
    if (!spot) return
    if (spot.onUp) return spot.onUp(spot, x, y)
    if (spot.onClick && this.contains(spot, x, y) && this.isEnabled(spot)) return spot.onClick(spot, x, y)
  }

  /**
   * A single click, answered at once: the first enabled hotspot at (x, y) has its `onClick` called.
   * @returns Whether a hotspot was there (so the click was taken)
   */
  click (x: number, y: number): boolean {
    var spot = this.at(x, y)
    if (!spot) return false
    if (spot.onClick) spot.onClick(spot, x, y)
    return true
  }

  /**
   * Receive mouse events from a {@link GameEngine}.
   * @param engine
   */
  bind (engine: GameEngine): void {
    engine.addEventListener('mousedown', () => this.mouseDown(engine.mouseX, engine.mouseY))
    engine.addEventListener('mousemove', () => this.mouseMove(engine.mouseX, engine.mouseY))
    engine.addEventListener('mouseup', () => this.mouseUp(engine.mouseX, engine.mouseY))
  }
}

/** What a hotspot calls with itself and the point: on press, drag, release or click. */
export type HotspotHandler = (spot: Hotspot, x: number, y: number) => unknown

/** A hotspot, as given to {@link Hotspots#add}: its place is `rect`, `box`, `circle` or `contains`. */
export interface Hotspot {
  /** [left, top, right, bottom], right and bottom exclusive */
  rect?: Rectangle
  /** { x, y, width, height }, or a function returning one */
  box?: Rect | (() => Rect)
  /** [x, y, radius] */
  circle?: [number, number, number]
  contains?: (x: number, y: number) => boolean
  cursor?: CursorId | (() => CursorId | null | undefined) | null
  enabled?: boolean | (() => unknown)
  group?: string
  onClick?: HotspotHandler
  onDown?: HotspotHandler
  onDrag?: HotspotHandler
  onUp?: HotspotHandler
}

export default Hotspots
