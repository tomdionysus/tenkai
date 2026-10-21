// ORE TRANSPORTATION: the asteroid's stores against a transporter's cargo, ore by ore: a bar of the asteroid's stock
// (a step is the ore's unit), the stock and the cargo. A right click in a row loads a unit's worth onto the ship, a
// left click unloads one (TRANSPORTER CARGO BAY FULL! at 2000, ASTEROID STORES FULL! when the stores are). Opened for
// one of the player's transporters over the asteroid (`{ ship }`, its id) from its orders, or for the Imperial
// transporter waiting over the asteroid (`{ imperial: true }`), when the window is wider and shows the prices each
// unit will fetch.

import type { IndexedSurface, TextValues } from '../../../../index.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowOptions, WithGui } from '../types.ts'
import { BarPatterns } from './BarPatterns.ts'

export class OreTransportationWindow extends GameWindow {
  /** The transporter's id, or null for the Imperial one. */
  declare ship: number | null | undefined
  declare imperial: boolean

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'oreTransportation' })
    this.ship = null
    this.imperial = false
  }

  /** The rows: the bars' x and first y, the rows clicked. */
  static get ROWS (): { barX: number, barY: number, top: number, bottom: number } {
    return { barX: 80, barY: 56, top: 56, bottom: 155 }
  }

  /** The Imperial transporter's wider body (with the price column). */
  static get WIDE (): { frame: string, width: number, frameWidth: number, frameHeight: number } {
    return { frame: 'frame20by17', width: 320, frameWidth: 320, frameHeight: 136 }
  }

  openWith ({ ship = null, imperial = false }: WindowOptions = {}): void {
    const a = this.state.watching
    if (!a || !a.colony) return
    this.imperial = !!imperial
    this.ship = imperial ? null : (ship && typeof ship === 'object' ? ship.id : ship)
    const base = this.gui.layout.windows.oreTransportation
    this.descriptor = this.imperial ? Object.assign({}, base, { body: Object.assign({}, base.body, OreTransportationWindow.WIDE) }) : base
    this.show()
  }

  /** The cargo now: the Imperial transporter's or the ship's. */
  get cargo (): number[] {
    if (this.imperial) return this.state.market ? this.state.market.transporter.cargo : new Array<number>(10).fill(0)
    const s = (this.state.ships || []).find((x) => x.id === this.ship)
    return s && s.cargo ? s.cargo : new Array<number>(10).fill(0)
  }

  /** Whether what it is about is still there (the transporter waiting, the ship over the asteroid). */
  get there (): boolean {
    const a = this.state.watching
    if (!a || !a.colony) return false
    if (this.imperial) return !!a.transporter
    const s = (this.state.ships || []).find((x) => x.id === this.ship)
    return !!s && s.at === a.slot
  }

  row (y: number): number {
    const r = OreTransportationWindow.ROWS
    return y >= r.top && y <= r.bottom ? Math.floor((y - r.top) / 10) : -1
  }

  /** A unit of the row's ore moved: loaded onto the ship, or unloaded. */
  move (y: number, load: boolean): void {
    const ore = this.row(y)
    if (ore < 0 || !this.there) return
    // There: the watched asteroid has its colony, and the ship (or the Imperial transporter) is over it
    const a = this.state.watching!
    const from = load ? a.colony!.stores[ore] : this.cargo[ore]
    if (!from) return
    this.session.act({ type: 'ore', slot: a.slot, ship: this.imperial ? 'imperial' : this.ship!, ore, load })
    this.gui.effect(2)
  }

  press (x: number, y: number): void {
    this.move(y, false)
  }

  right (x: number, y: number): void {
    this.move(y, true)
  }

  content (s: IndexedSurface): void {
    const a = this.state.watching
    if (!a || !a.colony) return
    const stores = a.colony.stores
    const units = this.gui.layout.bars.oreUnits
    const r = OreTransportationWindow.ROWS
    stores.forEach((n, i) => {
      if (n > 0) BarPatterns.draw(s, r.barX, r.barY + 10 * i, Math.trunc(n / units[i]), BarPatterns.forUnit(units[i]))
    })
    const values: TextValues = { flag: !this.imperial }
    const cargo = this.cargo
    const prices = this.state.market ? this.state.market.prices : []
    for (let i = 0; i < 10; i++) {
      values['rows[' + i + ']'] = stores[i]
      values['second[' + i + ']'] = cargo[i] || 0
      values['prices[' + i + ']'] = prices[i] || 0
    }
    this.gui.blocks.draw(s, 'oreTransportation', values)
  }
}
