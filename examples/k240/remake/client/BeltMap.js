// The belt map (the original's mode 4): the sector with the stars, the colonies' sensor cover, the known asteroids
// with their names (another corporation's in its own colour, its player's name under it), the fleets (the player's by number, the enemy's seen), the missiles in flight and the comet, a
// crosshair through the pointer. The belt's time runs while it shows. A click on an asteroid makes it the one
// watched and goes back to the asteroid view, or, when a window asked for an asteroid, gives it to that window. The
// right button opens its menu.

import { FullScreen } from './FullScreen.js'

export class BeltMap extends FullScreen {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   * @param {object} options.view The page's view state (names shown)
   * @param {function} options.menu Opens the map's pop-up menu
   */
  constructor ({ gui, view, menu }) {
    super({ gui, holds: false })
    this.picture.palette = gui.palettes.sector
    this.view = view
    this.menu = menu
    this.request = null
  }

  /** Open to watch the belt (the time runs on). */
  show () {
    this.request = null
    this.open()
  }

  /** Open for a window that asks for an asteroid: its prompt shown; the asteroid clicked given to `then`. */
  pick (prompt, then) {
    this.request = { prompt, then }
    this.open()
  }

  /** Open for a window that asks for a place (a sector, a fleet): the point clicked given to `then(x, y)`. */
  pickPoint (prompt, then) {
    this.request = { prompt, then, point: true }
    this.open()
  }

  /** The asteroid nearest a point of the map, within reach, or null. */
  asteroidAt (x, y) {
    let best = null
    let distance = 12
    for (const a of this.state.asteroids || []) {
      const d = Math.abs(a.x - x) + Math.abs(a.y - y)
      if (d < distance) {
        distance = d
        best = a
      }
    }
    return best
  }

  press (x, y, right) {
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

  content (s) {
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
  static colour (owner) {
    switch (owner) {
      case 'player': return 11
      case 'alien': return 9
      case 'rival': return 7
      default: return 12
    }
  }

  /** The sensor cover's one plane drawn in a dark colour. */
  static get COVER () {
    const map = new Array(256).fill(0).map((_, n) => n)
    map[1] = 3
    return map
  }
}
