// COMMAND CENTRE, opened by a click on the command centre: the ore market's prices per unit, "H<n>" by a price the
// Imperial treasury has held for n more years, and the days until the Imperial transporter comes. 20 replaces the list
// with the transport locations: where each of the player's transporters is (IN SPACE for one flying). Without an
// orbital space dock on the asteroid (built or being built) the bar has 48 too, which closes this window and opens the
// ship yard's window for ordering a space dock (`spaceDock`).

import type { IndexedSurface, TextValues } from '../../../../index.ts'
import type { BuildingView, ShipView } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

/** A bar of the window: its frame, its height, and its buttons (icon, x, y). */
export interface CommandCentreBar {
  frame: string
  height: number
  buttons: [number, number, number][]
}

export class CommandCentreWindow extends GameWindow {
  declare building: BuildingView | null
  declare locations: boolean

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'commandCentre' })
    this.building = null
    this.locations = false
  }

  /** The two button bars: without a space dock (48, 20, EXIT) and with one (20, EXIT). */
  static get BARS (): Record<'noDock' | 'dock', CommandCentreBar> {
    return {
      noDock: { frame: 'frame3by7', height: 56, buttons: [[48, 232, 61], [20, 232, 76], [10, 232, 91]] },
      dock: { frame: 'frame3by5', height: 40, buttons: [[20, 232, 61], [10, 232, 76]] }
    }
  }

  /** The held prices' marks and the locations list. */
  static get LAYOUT (): { heldX: number, firstY: number, titleX: number, titleY: number, namesY: number, most: number } {
    return { heldX: 188, firstY: 52, titleX: 78, titleY: 44, namesY: 64, most: 10 }
  }

  openWith ({ building = null }: { building?: BuildingView | null } = {}): void {
    this.building = building
    this.locations = false
    const a = this.state.watching
    const c = a && a.colony
    const docked = !!(a && a.spaceDock) || !!(c && c.dockJob && c.dockJob.ship === 'ORBITAL SPACE DOCK')
    const bar = CommandCentreWindow.BARS[docked ? 'dock' : 'noDock']
    const base = this.gui.layout.windows.commandCentre
    this.descriptor = Object.assign({}, base, {
      bar: Object.assign({}, base.bar, { frame: bar.frame, frameHeight: bar.height, height: bar.height }),
      buttons: bar.buttons.map(([icon, x, y]) => ({ icon, x, y, w: 32, h: 15 }))
    })
    this.show()
  }

  acts (): WindowActs {
    return {
      20: () => { this.locations = true },
      48: () => {
        this.close()
        this.gui.windows!.open('spaceDock', { building: this.building })
      }
    }
  }

  content (s: IndexedSurface): void {
    if (this.locations) this.transportLocations()
    else this.market(s)
  }

  market (s: IndexedSurface): void {
    const m = this.state.market
    if (!m) return
    const L = CommandCentreWindow.LAYOUT
    m.held.forEach((years, i) => {
      if (years > 0) this.write('H' + years, L.heldX, L.firstY + 10 * i, { colour: 7 })
    })
    const values: TextValues = { transportDays: Math.max(0, m.transporter.countdown) }
    m.prices.forEach((price, i) => { values['rows[' + i + ']'] = price })
    this.gui.blocks.draw(s, 'market', values)
  }

  /** The player's transporters: at an asteroid (its name) or flying (IN SPACE), at most ten. */
  transportLocations (): void {
    const L = CommandCentreWindow.LAYOUT
    this.write(this.text(590), L.titleX, L.titleY, { colour: 7 })
    const names = new Map((this.state.asteroids || []).map((a) => [a.slot, a.name]))
    for (const c of this.state.colonies || []) names.set(c.slot, c.name)
    const transporters = (this.state.ships || []).filter((s) => s.kind === 'TRANSPORTER')
    const docked = transporters.filter((s): s is ShipView & { at: number } => s.at !== null && s.at !== undefined).sort((a, b) => a.at - b.at)
    const flying = transporters.filter((s) => s.at === null || s.at === undefined)
    const lines = [...docked.map((s) => names.get(s.at) || ''), ...flying.map(() => this.text(555))].slice(0, L.most)
    lines.forEach((line, i) => this.write(line, L.titleX, L.namesY + 10 * i, { colour: 12 }))
  }
}
