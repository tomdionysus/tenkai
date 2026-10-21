// The player's hands on the asteroid view: the left button on the slot button (the next building slot) and on the
// buttons taken out of the menus, then by the click mode on the surface: build the slot's building on free ground, or
// open a building's window; pull a building down; pick a ship for its orders. The right button opens the main menu.
// The keys: 0-9 a building slot, space the overlay, D the demolish mode, S the ship selection, F1-F10 the quick
// selection's asteroids, the arrows to turn the view, V the version. The pointer picks one of the view's places, then the cell the
// view's rotation draws there.

import { Hotspots } from '../../../index.ts'
import { AsteroidPainter } from './AsteroidPainter.ts'
import { MainView } from './MainView.ts'
import type { BuildingView, K240View, ScreensData, ShipOverView } from '../common/types.ts'
import type { Commands } from './Commands.ts'
import type { Gui } from './Gui.ts'
import type { CellAt, ViewRotation } from './ViewRotation.ts'
import type { ViewButton, ViewState, WindowOptions } from './types.ts'

/** What the view's input opens. */
export interface PlayInputOpen {
  menu (): void
  window (name: string, options?: WindowOptions): void
  building (building: BuildingView): void
  shipOrders (ship: ShipOverView): void
  demolish (building: BuildingView): void
  version (): void
}

/** The options of a {@link PlayInput}. */
export interface PlayInputOptions {
  gui: Gui
  view: ViewState
  commands: Commands
  open: PlayInputOpen
}

/** What the left button holds down: a button (since a frame), or a building (its name shown). */
export type Held =
  | { button: ViewButton, at: number, building?: undefined }
  | { building: BuildingView, button?: undefined, at?: undefined }

export class PlayInput {
  declare gui: Gui
  declare view: ViewState
  declare commands: Commands
  declare open: PlayInputOpen
  declare held: Held | null
  /** The asteroid view, for its space view's clicks. */
  declare mainView?: MainView

  /**
   * @param options
   * @param options.gui
   * @param options.view The page's view state
   * @param options.commands
   * @param options.open { menu(), window(name, options), building(building), shipOrders(ship), demolish(building),
   *   version() }
   */
  constructor ({ gui, view, commands, open }: PlayInputOptions) {
    this.gui = gui
    this.view = view
    this.commands = commands
    this.open = open
    this.held = null
  }

  get state (): K240View | null {
    return this.gui.session.state
  }

  /** The view's place under a point of the screen, as the original finds it (the diamond of the tile map), or null. */
  static placeAt (x: number, y: number, layout: ScreensData): CellAt | null {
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
   * @param rotations
   */
  static cell (x: number, y: number, layout: ScreensData, rotations: ViewRotation | null = null, rotation = 0): CellAt | null {
    const p = PlayInput.placeAt(x, y, layout)
    if (!p || !rotations) return p
    return rotations.cellAt(rotation, p.row * layout.mainView.surface.columns + p.column)
  }

  /**
   * Where a large building (four cells) clicked on a cell goes, as the cell the server takes for its top: the
   * server's four cells from a top (the top, the two below it on the next row, one two rows down) whose highest on
   * the screen in this rotation is the clicked cell, so the building stands under the pointer as in rotation 0.
   */
  static bigTop (cell: CellAt | null, rotations: ViewRotation | null, rotation: number): CellAt | null {
    if (!cell || !rotations || !rotation) return cell
    const { row, column } = cell
    const four = (r: number, c: number): number[][] => {
      const left = r % 2 ? c : c - 1
      return [[r, c], [r + 1, left], [r + 1, left + 1], [r + 2, c]]
    }
    const tops = [[row, column], [row - 1, column], [row - 1, column + 1], [row - 1, column - 1], [row - 2, column]]
    for (const [r, c] of tops) {
      const cells = four(r, c)
      if (!cells.some(([x, y]) => x === row && y === column)) continue
      const places = cells.map(([x, y]) => rotations.placeOfCell(rotation, x, y))
      if (places.some((q) => !q)) continue
      // The clicked cell is one of the four, all placed
      const mine = rotations.placeOfCell(rotation, row, column)!
      if (places.every((q) => q !== null && q.y >= mine.y)) return { row: r, column: c }
    }
    return null
  }

  /** The buttons on the view: the slot button, then those taken out of the menus (33 by 16, their edges included). */
  buttonAt (x: number, y: number): ViewButton | null {
    return this.view.extracted.find((b) => b.icon && Hotspots.inside({ x: b.x, y: b.y, width: 33, height: 16 }, x, y)) || null
  }

  mouseDown (x: number, y: number, button: number): void {
    const state = this.state
    const a = state && state.watching
    if (!state || !a || state.phase !== 'playing') return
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
      const windows = this.gui.windows
      if (this.mainView && windows) this.mainView.spaceView.press(a, x, y, (name, o) => windows.open(name, o))
      return
    }
    const rotations = this.gui.assets.rotations || null
    const cell = PlayInput.cell(x, y, this.gui.layout, rotations, this.view.rotation)
    if (!cell) return
    const id = a.surface.buildings[cell.row][cell.column]
    if (this.view.click === 'ships') {
      const I = MainView.IMPERIAL
      const P = MainView.PARKED
      if (a.transporter && Hotspots.inside({ x: I.x, y: I.y, width: I.w, height: I.h }, x, y)) {
        this.open.window('oreTransportation', { imperial: true })
        return
      }
      const parked = (a.ships || []).find((s) => MainView.parked(s))
      if (parked && Hotspots.inside({ x: P.x, y: P.y, width: 80, height: 39 }, x, y)) {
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
    // A mission under way: the corporation is sent
    const name = state.corporation!.quickKeys[this.view.slot]
    if (!name) return
    const at = this.cells(name) === 4 ? PlayInput.bigTop(cell, rotations, this.view.rotation) : cell
    if (!at) {
      this.gui.say(this.gui.text.text(65))
      return
    }
    this.gui.session.act({ type: 'build', slot: a.slot, name, row: at.row, column: at.column })
  }

  mouseUp (x: number, y: number): void {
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
    this.gui.line.clear()
    if (held.building) {
      if (this.view.click === 'demolish') this.open.demolish(held.building)
      else this.open.building(held.building)
    }
  }

  /** How many cells a building of this name takes (1, or 4 for the large ones). */
  cells (name: string): number {
    const rules = this.gui.assets.rules.buildings[name]
    return rules ? rules.cells : 1
  }

  buildingName (type: number): string {
    const b = this.gui.pictures.groups.surface.buildings[type]
    if (b) return b.name
    const state = this.state
    // A building is named in a mission, its race chosen
    const race = this.gui.assets.races[state!.race!]
    const k = race && race.scenario.data.buildings.find((x) => x && x.type === type)
    return k && k.name ? this.gui.text.text(k.name) || String(k.name) : ''
  }

  /** A key (its KeyboardEvent code) pressed on the view. */
  key (code: string): void {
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
}
