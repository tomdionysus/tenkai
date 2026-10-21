// SHIP INVENTORY: a landing pad clicked. The asteroid's name, then the kinds of ship over it (not in a fleet nor
// under orders) and, for the three small kinds, in its hangar (HANGER): per row a bar of how many (green) with how
// many are selected over it (orange) and "selected/count". A right click selects one more, a left one less; 41
// clears the selection; 20 launches it into the ship orders (the first ship's shown, the orders given to all). Opened
// by the fleets window's JOIN (`{ joining: fleet }`) it shows only the ships over the asteroid, with 41 and EXIT: EXIT
// then puts the selected ships in that fleet and goes back to the fleets window.

import type { IndexedSurface } from '../../../../index.ts'
import type { WindowLayout } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WindowOptions, WindowShip, WithGui } from '../types.ts'
import { BarPatterns } from './BarPatterns.ts'

export class ShipInventoryWindow extends GameWindow {
  declare base: WindowLayout | null
  declare joining: number
  declare selected: number[]

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'shipInventory' })
    this.base = this.descriptor
    this.joining = 0
    this.selected = new Array<number>(10).fill(0)
  }

  // The rows: a kind and whether they are the hangar's
  static get ROWS (): [string, boolean][] {
    return [
      ['ASSAULT FIGHTER', false], ['ASSAULT FIGHTER', true],
      ['COMBAT EAGLE', false], ['COMBAT EAGLE', true],
      ['SCOUTSHIP', false], ['SCOUTSHIP', true],
      ['DESTRUCTOR', false], ['TERMINATOR', false], ['TRANSPORTER', false], ['FLEET BATTLESHIP', false]
    ]
  }

  // The bars and counts: rows from y = 64 (clicks 64-163), bars at x = 106, "sel/count" from (186, 62 + 10 i)
  static get LIST (): { top: number, bottom: number, bar: number, count: number, textY: number, row: number } { return { top: 64, bottom: 164, bar: 106, count: 186, textY: 62, row: 10 } }
  // Joining a fleet: the bar's two buttons
  static get JOIN_BAR (): { frame: string, x: number, y: number, buttons: number[][] } { return { frame: 'frame5by3', x: 144, y: 176, buttons: [[41, 150, 181], [10, 184, 181]] } }

  openWith ({ joining = 0 }: WindowOptions = {}): void {
    if (!this.state.watching) return
    this.joining = joining || 0
    this.selected.fill(0)
    const J = ShipInventoryWindow.JOIN_BAR
    // The landing pad's window has its descriptor
    const base = this.base!
    this.descriptor = this.joining
      ? Object.assign({}, base, {
        bar: Object.assign({}, base.bar, { frame: J.frame, frameX: J.x, frameY: J.y }),
        buttons: J.buttons.map(([icon, x, y]) => ({ icon, x, y, w: 32, h: 15 }))
      })
      : this.base
    this.show()
  }

  /** The ships of each row: those over the asteroid ({ id }), or the hangar's ({ hangar: kind, armour, weapons }). */
  get rows (): WindowShip[][] {
    // Open only over a watched asteroid
    const a = this.state.watching!
    const over = (a.ships || []).filter((s) => s.owner === 'player' && !s.fleet && !s.busy)
    const hangar = (a.colony && a.colony.hangar) || {}
    return ShipInventoryWindow.ROWS.map(([kind, inHangar]) => {
      if (!inHangar) return over.filter((s) => s.kind === kind).map((s): WindowShip => Object.assign({ kind }, s))
      if (this.joining) return []
      return (hangar[kind] || []).map((h): WindowShip => ({ hangar: kind, kind, armour: h.armour, weapons: h.weapons }))
    })
  }

  acts (): WindowActs {
    return {
      41: () => this.selected.fill(0),
      20: () => this.launch(),
      10: () => {
        if (this.joining) this.join()
        this.close()
        if (this.joining && this.gui.windows) this.gui.windows.open('fleets', { number: this.joining })
      }
    }
  }

  /** The row under a point, or -1. */
  rowAt (y: number): number {
    const L = ShipInventoryWindow.LIST
    if (y < L.top || y >= L.bottom) return -1
    return Math.floor((y - L.top) / L.row)
  }

  right (x: number, y: number): void {
    const r = this.rowAt(y)
    if (r < 0) return
    if (this.selected[r] >= this.rows[r].length) return
    this.selected[r]++
    this.gui.effect(2)
  }

  press (x: number, y: number): void {
    const r = this.rowAt(y)
    if (r < 0 || !this.selected[r]) return
    this.selected[r]--
    this.gui.effect(2)
  }

  /** The ships selected, row by row. */
  chosen (): WindowShip[] {
    const rows = this.rows
    return rows.flatMap((ships, r) => ships.slice(0, this.selected[r]))
  }

  /** 20: the selection into the ship orders. */
  launch (): void {
    if (this.joining) return
    const group = this.chosen()
    if (!group.length) return
    this.close()
    // Ships were chosen from the watched asteroid
    const a = this.state.watching!
    if (this.gui.windows) this.gui.windows.open('shipOrders', { group, slot: a.slot })
  }

  /** EXIT when joining: each ship selected into the fleet. */
  join (): void {
    for (const s of this.chosen()) if (s.id !== undefined) this.session.act({ type: 'ship', ship: s.id, then: 'join', fleet: this.joining })
  }

  content (s: IndexedSurface): void {
    // Open only over a watched asteroid
    const a = this.state.watching!
    this.gui.blocks.draw(s, 'shipInventory', { param1: a.name })
    const L = ShipInventoryWindow.LIST
    this.rows.forEach((ships, r) => {
      const y = L.top + r * L.row
      BarPatterns.draw(s, L.bar, y, ships.length, 'base')
      BarPatterns.draw(s, L.bar, y, this.selected[r], 'selection')
      // Three places, the slash, two places (leading places as spaces), as the original builds it
      const text = String(this.selected[r]).padStart(3, ' ') + '/' + String(ships.length).padStart(2, ' ')
      this.write(text, L.count, L.textY + r * L.row, { colour: 11 })
    })
  }
}
