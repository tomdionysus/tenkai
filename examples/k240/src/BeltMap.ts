// The belt map (the original's mode 4): the sector with the stars, the colonies' sensor cover, the known asteroids
// with their names (another corporation's in its own colour, its player's name under it), the fleets (the player's by number, the enemy's seen), the missiles in flight and the comet, a
// crosshair through the pointer. The belt's time runs while it shows. A click on an asteroid makes it the one
// watched and goes back to the asteroid view, or, when a window asked for an asteroid, gives it to that window. The
// right button opens its menu.

import { FullScreen } from './FullScreen.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { AsteroidSide, AsteroidSummary } from '../common/types.ts'
import type { Gui } from './Gui.ts'
import type { ViewState } from './types.ts'

/** The options of a {@link BeltMap}. */
export interface BeltMapOptions {
  gui: Gui
  view: ViewState
  menu: () => void
}

/** A window's request: an asteroid (`then(slot)`) or, with `point`, a place of the map (`then(x, y)`). */
export type MapRequest =
  | { prompt: number | string | null, then: (slot: number) => void, point?: false }
  | { prompt: number | string | null, then: (x: number, y: number) => void, point: true }

export class BeltMap extends FullScreen {
  declare view: ViewState
  declare menu: () => void
  declare request: MapRequest | null

  /**
   * @param options
   * @param options.gui
   * @param options.view The page's view state (names shown)
   * @param options.menu Opens the map's pop-up menu
   */
  constructor ({ gui, view, menu }: BeltMapOptions) {
    super({ gui, holds: false })
    this.picture.palette = gui.palettes.sector
    this.view = view
    this.menu = menu
    this.request = null
  }

  /** Open to watch the belt (the time runs on). */
  show (): void {
    this.request = null
    this.open()
  }

  /** Open for a window that asks for an asteroid: its prompt shown; the asteroid clicked given to `then`. */
  pick (prompt: number | string | null, then: (slot: number) => void): void {
    this.request = { prompt, then }
    this.open()
  }

  /** Open for a window that asks for a place (a sector, a fleet): the point clicked given to `then(x, y)`. */
  pickPoint (prompt: number | string | null, then: (x: number, y: number) => void): void {
    this.request = { prompt, then, point: true }
    this.open()
  }

  /** The asteroid nearest a point of the map, within reach, or null. */
  asteroidAt (x: number, y: number): AsteroidSummary | null {
    const state = this.state
    let best: AsteroidSummary | null = null
    let distance = 12
    for (const a of (state && state.asteroids) || []) {
      const d = Math.abs(a.x - x) + Math.abs(a.y - y)
      if (d < distance) {
        distance = d
        best = a
      }
    }
    return best
  }

  press (x: number, y: number, right: boolean): void {
    if (right) {
      if (!this.request) this.menu()
      return
    }
    if (this.request && this.request.point) {
      const r = this.request
      this.request = null
      this.close()
      r.then(x, y)
      return
    }
    const a = this.asteroidAt(x, y)
    if (!a) return
    if (this.request) {
      const r = this.request
      this.request = null
      this.close()
      r.then(a.slot)
      return
    }
    this.gui.session.act({ type: 'watch', slot: a.slot })
    this.close()
  }

  content (s: IndexedSurface): void {
    const state = this.state
    if (!state || !state.asteroids) return
    const P = this.gui.pictures
    P.draw(s, 'stars.rotation0', 0, 0)
    for (const c of state.cover || []) {
      const name = c.size === 'large' ? 'marker.sensorRangeLarge' : 'marker.sensorRangeSmall'
      const p = P.get(name)
      if (p) s.blit(p.surface, { dx: c.x, dy: c.y, map: BeltMap.COVER, key: 0 })
    }
    const types = P.groups.space.types
    for (const a of state.asteroids) {
      const t = types[5 + a.number]
      if (t) P.place(s, t.frames[0], a.x, a.y)
      if (!this.view.names) continue
      this.gui.text.draw(s, a.name, a.x - 20, a.y + 8, { font: 'game', colour: BeltMap.colour(a.owner), window: false })
      if (a.owner === 'rival' && a.by) this.gui.text.draw(s, a.by, a.x - 20, a.y + 15, { font: 'game', colour: BeltMap.colour(a.owner), window: false })
    }
    if (state.comet) P.draw(s, 'space.comet1', state.comet.x, state.comet.y)
    for (const f of state.fleets || []) if (f.ships.length && f.at === null) P.draw(s, 'marker.fleet' + Math.min(5, f.number), f.x - 8, f.y - 4)
    for (const f of state.enemyFleets || []) P.draw(s, 'marker.enemyFleet', f.x - 8, f.y - 4)
    for (const m of state.missiles || []) P.draw(s, 'space.missileSmall1', m.x - 4, m.y - 4)
    const x = Math.floor(this.gui.engine.mouseX)
    const y = Math.floor(this.gui.engine.mouseY)
    s.line(0, y, 320, 6)
    s.line(x, 0, 200, 2, true)
    const text = this.request ? this.request.prompt : null
    if (text) this.gui.text.draw(s, this.gui.text.text(text), 88, 24, { font: 'game', colour: 7, window: false })
    this.gui.text.draw(s, state.date || '', 4, 190, { font: 'game', colour: 12, window: false })
  }

  /** An asteroid's name's colour by whose it is: the player's, the aliens', another corporation's, nobody's. */
  static colour (owner: AsteroidSide | null): number {
    switch (owner) {
      case 'player': return 11
      case 'alien': return 9
      case 'rival': return 7
      default: return 12
    }
  }

  /** The sensor cover's one plane drawn in a dark colour. */
  static get COVER (): number[] {
    const map = new Array(256).fill(0).map((_, n) => n)
    map[1] = 3
    return map
  }
}
