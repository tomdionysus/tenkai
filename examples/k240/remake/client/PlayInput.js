// The player's hands on the asteroid view: the left button on the slot button (the next building slot) and on the
// buttons taken out of the menus, then by the click mode on the surface: build the slot's building on free ground, or
// open a building's window; pull a building down; pick a ship for its orders. The right button opens the main menu.
// The keys: 0-9 a building slot, space the overlay, D the demolish mode, S the ship selection, F1-F10 the quick
// selection's asteroids, the arrows to turn the view, V the version. The pointer picks one of the view's places, then the cell the
// view's rotation draws there.

import { AsteroidPainter } from './AsteroidPainter.js'
import { MainView } from './MainView.js'

export class PlayInput {
  /**
   * @param {object} options
   * @param {Gui} options.gui
   * @param {object} options.view The page's view state
   * @param {Commands} options.commands
   * @param {object} options.open { menu(), window(name, options), building(building), shipOrders(ship), demolish(building),
   *   version() }
   */
  constructor ({ gui, view, commands, open }) {
    this.gui = gui
    this.view = view
    this.commands = commands
    this.open = open
    this.held = null
  }

  get state () {
    return this.gui.session.state
  }

  /** The view's place under a point of the screen, as the original finds it (the diamond of the tile map), or null. */
  static placeAt (x, y, layout) {
    const s = layout.mainView.surface
    if (y < s.yMin || y >= s.yEnd || x >= s.xEnd) return null
    const X = x / 16
    const Y = y / 8
    const a = Math.floor(X + Y - 6)
    const b = Math.floor(X - Y + 6)
    const column = (a + b) >> 1
    const row = a - b
    if (row < 0 || row >= s.rows || column < 0 || column >= s.columns) return null
    return { row, column }
  }

  /**
   * The cell under a point of the screen in a rotation, or null: the place's cell (the place itself without the
   * rotations, or in rotation 0).
   * @param {ViewRotation} [rotations]
   */
  static cell (x, y, layout, rotations = null, rotation = 0) {
    const p = PlayInput.placeAt(x, y, layout)
    if (!p || !rotations) return p
    return rotations.cellAt(rotation, p.row * layout.mainView.surface.columns + p.column)
  }

  /**
   * Where a large building (four cells) clicked on a cell goes, as the cell the server takes for its top: the
   * server's four cells from a top (the top, the two below it on the next row, one two rows down) whose highest on
   * the screen in this rotation is the clicked cell, so the building stands under the pointer as in rotation 0.
   */
  static bigTop (cell, rotations, rotation) {
    if (!cell || !rotations || !rotation) return cell
    const { row, column } = cell
    const four = (r, c) => {
      const left = r % 2 ? c : c - 1
      return [[r, c], [r + 1, left], [r + 1, left + 1], [r + 2, c]]
    }
    const tops = [[row, column], [row - 1, column], [row - 1, column + 1], [row - 1, column - 1], [row - 2, column]]
    for (const [r, c] of tops) {
      const cells = four(r, c)
      if (!cells.some(([x, y]) => x === row && y === column)) continue
      const places = cells.map(([x, y]) => rotations.placeOfCell(rotation, x, y))
      if (places.some((q) => !q)) continue
      const mine = rotations.placeOfCell(rotation, row, column)
      if (places.every((q) => q.y >= mine.y)) return { row: r, column: c }
    }
    return null
  }

  /** The buttons on the view: the slot button, then those taken out of the menus. */
  buttonAt (x, y) {
    for (const b of this.view.extracted) {
      if (b.icon && x >= b.x && x <= b.x + 32 && y >= b.y && y <= b.y + 15) return b
    }
    return null
  }

  mouseDown (x, y, button) {
    const a = this.state && this.state.watching
    if (!a || this.state.phase !== 'playing') return
    if (button === 2) {
      this.open.menu()
      return
    }
    const b = this.buttonAt(x, y)
    if (b) {
      b.pressed = true
      this.held = { button: b, at: this.gui.frames || 0 }
      this.gui.effect(4)
      return
    }
    if (this.view.mode === 'space') {
      if (this.mainView) this.mainView.spaceView.press(a, x, y, (name, o) => this.gui.windows.open(name, o))
      return
    }
    const rotations = this.gui.assets.rotations || null
    const cell = PlayInput.cell(x, y, this.gui.layout, rotations, this.view.rotation)
    if (!cell) return
    const id = a.surface.buildings[cell.row][cell.column]
    if (this.view.click === 'ships') {
      const I = MainView.IMPERIAL
      const P = MainView.PARKED
      if (a.transporter && x >= I.x && x < I.x + I.w && y >= I.y && y < I.y + I.h) {
        this.open.window('oreTransportation', { imperial: true })
        return
      }
      const parked = (a.ships || []).find((s) => MainView.parked(s))
      if (parked && x >= P.x && x < P.x + 80 && y >= P.y && y < P.y + 39) {
        this.open.shipOrders(parked)
        return
      }
      const ship = (a.ships || []).find((s) => s.owner === 'player' && Math.abs(s.cell[0] - cell.row) <= 2 && Math.abs(s.cell[1] - cell.column) <= 1)
      if (ship) this.open.shipOrders(ship)
      return
    }
    if (id) {
      const building = a.buildings.find((x) => x.cells.some(([r, c]) => r === cell.row && c === cell.column))
      if (!building) return
      this.held = { building }
      const name = this.buildingName(building.type)
      this.gui.say(building.days ? name + '  ' + this.gui.text.text(building.days === 1 ? 560 : 559).replace(/\s+DAYS/, ' ' + building.days + ' DAYS') : name, 1000)
      return
    }
    if (this.view.click === 'demolish') return
    const name = this.state.corporation.quickKeys[this.view.slot]
    if (!name) return
    const at = this.cells(name) === 4 ? PlayInput.bigTop(cell, rotations, this.view.rotation) : cell
    if (!at) {
      this.gui.say(this.gui.text.text(65))
      return
    }
    this.gui.session.act({ type: 'build', slot: a.slot, name, row: at.row, column: at.column })
  }

  mouseUp (x, y) {
    const held = this.held
    this.held = null
    if (!held) return
    if (held.button) {
      held.button.pressed = false
      if (held.button.slot) this.view.slot = (this.view.slot + 1) % 10
      else if ((this.gui.frames || 0) - held.at >= 50) held.button.icon = 0
      else this.commands.run(held.button.icon)
      return
    }
    this.gui.line.frames = 0
    if (held.building) {
      if (this.view.click === 'demolish') this.open.demolish(held.building)
      else this.open.building(held.building)
    }
  }

  /** How many cells a building of this name takes (1, or 4 for the large ones). */
  cells (name) {
    const rules = this.gui.assets.rules.buildings[name]
    return rules ? rules.cells : 1
  }

  buildingName (type) {
    const b = this.gui.pictures.groups.surface.buildings[type]
    if (b) return b.name
    const race = this.gui.assets.races[this.state.race]
    const k = race && race.scenario.data.buildings.find((x) => x && x.type === type)
    return k && k.name ? this.gui.text.text(k.name) || String(k.name) : ''
  }

  /** A key (its KeyboardEvent code) pressed on the view. */
  key (code) {
    const v = this.view
    const digit = /^Digit(\d)$/.exec(code)
    if (digit) {
      v.slot = Number(digit[1])
      return
    }
    const f = /^F(\d+)$/.exec(code)
    if (f) {
      const slot = v.quick[Number(f[1]) - 1]
      if (slot !== undefined && slot !== null) this.gui.session.act({ type: 'watch', slot })
      return
    }
    switch (code) {
      case 'Space': v.mode = v.mode === 'overlay' ? 'asteroid' : 'overlay'; break
      case 'KeyD': v.click = v.click === 'demolish' ? 'build' : 'demolish'; break
      case 'KeyS': v.click = v.click === 'ships' ? 'build' : 'ships'; break
      case 'ArrowRight': this.commands.run(35); break
      case 'ArrowLeft': this.commands.run(36); break
      case 'KeyP': this.commands.run(32); break
      case 'KeyV': this.open.version(); break
    }
  }

  static place (row, column) {
    return AsteroidPainter.place(row, column)
  }
}
