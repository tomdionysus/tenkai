// The space view (the original's mode 3, the view menu's icon 43): the space around the watched asteroid without the
// asteroid. The stars (the view unturned), then the ships over the asteroid at their cells' places as the asteroid
// view has them (both sides'), the orbital space dock at its own place; while the dock builds, its work shown as
// sparkles over its site, more as the days go. The player's transporter waiting over the asteroid is parked top left
// as in the asteroid view. The pointer picks ships: a ship opens its orders, the dock its window,
// the dock's site while the dock itself is built its queue. The rest of the screen (the slot button, the status line)
// is the main view's.

import { Hotspots } from '../../../index.ts'
import { AsteroidPainter } from './AsteroidPainter.ts'
import { MainView } from './MainView.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { AsteroidView, PicturesData, RulesData, ShipOverView } from '../common/types.ts'
import type { Pictures } from './Pictures.ts'
import type { WindowOptions } from './types.ts'

/** The options of a {@link SpaceView}. */
export interface SpaceViewOptions {
  pictures: Pictures
  rules: RulesData | null
}

/** The page's view state the space view draws with. */
export interface SpaceViewState {
  frames?: number
  raceKey?: string | null
}

/** Where a kind's build shows its sparkles. */
export interface BuildSite {
  x: number
  y: number
  points: number[][]
}

/** How a click opens a window: by name, with what it is about. */
export type WindowOpener = (name: string, options: WindowOptions) => void

export class SpaceView {
  declare pictures: Pictures
  declare rules: RulesData | null
  declare types: PicturesData['groups']['space']['types']

  /**
   * @param options
   * @param options.pictures
   * @param options.rules rules.json (the ships' build days)
   */
  constructor ({ pictures, rules }: SpaceViewOptions) {
    this.pictures = pictures
    this.rules = rules
    this.types = pictures.groups.space.types
  }

  static get DOCK (): { code: number, name: string, row: number, column: number } { return { code: 57, name: 'ORBITAL SPACE DOCK', row: 18, column: 3 } }
  // Where each kind's build shows its sparkles, and their places (the original's construction scripts)
  static get SITES (): Record<string, BuildSite> {
    return {
      DESTRUCTOR: { x: 174, y: 82, points: [[0, 0], [16, 0], [8, 8]] },
      TERMINATOR: { x: 174, y: 82, points: [[0, 0], [0, 16], [16, 0], [16, 16], [24, 8]] },
      TRANSPORTER: { x: 174, y: 82, points: SpaceView.BIG },
      'FLEET BATTLESHIP': { x: 174, y: 82, points: SpaceView.BIG },
      'ORBITAL SPACE DOCK': { x: 46, y: 84, points: SpaceView.DOCK_POINTS }
    }
  }

  static get BIG (): number[][] {
    return [[0, 0], [0, -16], [0, 16], [-8, 0], [16, 0], [16, -16], [32, -16], [32, 0], [16, 16], [48, -16], [32, -24], [48, 0], [32, 16], [48, 16], [32, 24], [64, 0], [64, -16], [64, 16], [72, 0]]
  }

  static get DOCK_POINTS (): number[][] {
    return [[0, 0], [0, -16], [0, 16], [16, 0], [0, -32], [0, 32], [16, -16], [16, 16], [-8, -16], [-8, 16], [32, -16], [16, -32], [24, -40], [32, -32], [32, 0], [16, 32], [32, 16], [48, -16], [48, 0], [32, 32], [24, 40], [48, -32], [64, -32], [64, -16], [48, 16], [80, -32], [80, -16], [72, -40], [64, 0], [64, 16], [48, 32], [64, 32], [80, 16], [80, 32], [72, 40], [80, 0], [96, 0], [96, -16], [104, -16], [96, 16], [104, 16], [96, -32], [96, 32]]
  }

  // The dock's site, clicked while the dock is built: its queue
  static get DOCK_SITE (): { x0: number, x1: number, y0: number, y1: number } { return { x0: 34, x1: 156, y0: 46, y1: 120 } }
  static get SPARKLES (): string[] { return ['space.spinner1', 'space.spinner2', 'space.spinner3', 'space.spinner4'] }

  /** A ship's picture: its type's frames, by facing; the aliens' by their race. */
  picture (code: number, facing: number, race?: string | null): string | null {
    const t = this.types[code]
    if (!t) return null
    const name = t.frames[(facing || 0) % t.frames.length]
    return race ? name.replace('{race}', race) : name
  }

  /** Where a ship stands: its cell's place (the dock its own), raised by its height. */
  placeOf (ship: ShipOverView): { x: number, y: number } {
    const D = SpaceView.DOCK
    const [row, column] = ship.code === D.code ? [D.row, D.column] : ship.cell
    const p = AsteroidPainter.place(row, column)
    return { x: p.x, y: p.y - (ship.landed ? 0 : ship.height || 0) }
  }

  /**
   * The view.
   * @param frame
   * @param a The watched asteroid (the state's `watching`)
   * @param ui The page's view state ({ frames, raceKey })
   */
  paint (frame: IndexedSurface, a: AsteroidView | null | undefined, ui: SpaceViewState = {}): void {
    this.pictures.draw(frame, 'stars.rotation0', 0, 0)
    if (!a) return
    const ships = (a.ships || []).slice().sort((p, q) => (p.code === SpaceView.DOCK.code ? -1 : q.code === SpaceView.DOCK.code ? 1 : 0) || this.placeOf(p).y - this.placeOf(q).y)
    for (const s of ships) {
      if (MainView.parked(s)) continue
      const name = this.picture(s.code, s.facing, ui.raceKey)
      const p = this.placeOf(s)
      if (name) this.pictures.place(frame, name, p.x, p.y)
    }
    if (ships.some((s) => MainView.parked(s))) this.pictures.draw(frame, 'space.imperialTransporter', MainView.PARKED.x, MainView.PARKED.y)
    this.building(frame, a, ui)
  }

  /** The dock's work: as many sparkles as the days done allow, each a picture at random. */
  building (frame: IndexedSurface, a: AsteroidView, ui: SpaceViewState): void {
    const job = a.colony && a.colony.dockJob
    if (!job) return
    const site = SpaceView.SITES[job.ship]
    const kind = this.rules && this.rules.ships[job.ship]
    if (!site || !kind) return
    const done = Math.max(0, kind.buildDays - job.days)
    const n = Math.min(site.points.length, 1 + Math.floor(done * site.points.length / Math.max(1, kind.buildDays)))
    for (let i = 0; i < n; i++) {
      const [dx, dy] = site.points[i]
      const sparkle = SpaceView.SPARKLES[((ui.frames || 0) + i * 7) & 3]
      this.pictures.draw(frame, sparkle, site.x + dx, site.y + dy)
    }
  }

  /** The player's ship under a point (its picture's box), or null. */
  shipAt (a: AsteroidView | null | undefined, x: number, y: number): ShipOverView | null {
    let best: ShipOverView | null = null
    for (const s of a ? a.ships || [] : []) {
      if (s.owner !== 'player') continue
      const name = this.picture(s.code, s.facing)
      const pic = name && this.pictures.get(name)
      if (!pic) continue
      const p = this.placeOf(s)
      if (Hotspots.inside({ x: p.x - pic.anchor[0], y: p.y - pic.anchor[1], width: pic.w, height: pic.h }, x, y)) best = s
    }
    return best
  }

  /** Whether a point is on the dock's site while the dock itself is being built. */
  dockSite (a: AsteroidView | null | undefined, x: number, y: number): boolean {
    const job = a && a.colony && a.colony.dockJob
    const S = SpaceView.DOCK_SITE
    return !!job && job.ship === SpaceView.DOCK.name && Hotspots.inside({ x: S.x0, y: S.y0, width: S.x1 - S.x0, height: S.y1 - S.y0 }, x, y)
  }

  /**
   * A left click on the view: what it opens, through `open(name, options)` (a window by name), or false.
   */
  press (a: AsteroidView | null | undefined, x: number, y: number, open: WindowOpener): boolean {
    const ship = this.shipAt(a, x, y)
    if (ship) {
      if (ship.code === SpaceView.DOCK.code) open('spaceDock', {})
      else open('shipOrders', { ship })
      return true
    }
    if (this.dockSite(a, x, y)) {
      open('shipYardQueue', { dock: true })
      return true
    }
    return false
  }
}
