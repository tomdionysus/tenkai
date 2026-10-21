// ORE TELEPORTER, opened by a click on an ore teleporter: FROM this asteroid TO the destination (picked on the belt
// map with 4: another colony with an ore teleporter, else DESTINATION HAS NO ORE TELEPORTER! and none), the ores with
// this asteroid's stock (and a bar of it) and the destination's. A right click in a row sends a unit's worth there, a
// left click brings one back; without a destination NO DESTINATION TELEPORTER SPECIFIED!. The destination is
// forgotten when the window is opened from the building again.

import { GameWindow } from '../GameWindow.js'
import { BarPatterns } from './BarPatterns.js'

export class OreTeleporterWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'oreTeleporter' })
    this.building = null
    this.to = null
  }

  /** The rows: the bars' x and first y, the rows clicked. */
  static get ROWS () {
    return { barX: 80, barY: 66, top: 66, bottom: 165 }
  }

  /** What shows with no destination (the program's own string, not among the texts). */
  static get NONE () {
    return GameWindow.NONE
  }

  /** From the building (no destination yet), or again after the belt map (`picked`: the asteroid clicked). */
  openWith ({ building = null, picked } = {}) {
    if (building) this.building = building
    if (picked === undefined) this.to = null
    else {
      const here = this.state.watching
      const d = (this.state.colonies || []).find((c) => c.slot === picked)
      this.to = d && d.teleporters && (!here || d.slot !== here.slot) ? d.slot : null
      if (this.to === null) this.gui.say(422)
    }
    this.show()
  }

  get destination () {
    return this.to === null ? null : (this.state.colonies || []).find((c) => c.slot === this.to) || null
  }

  acts () {
    return {
      4: () => {
        this.close()
        this.gui.pick(103, (slot) => this.gui.windows.open('oreTeleporter', { building: this.building, picked: slot }))
      }
    }
  }

  row (y) {
    const r = OreTeleporterWindow.ROWS
    return y >= r.top && y <= r.bottom ? Math.floor((y - r.top) / 10) : -1
  }

  /** A unit of the row's ore sent there (`send`) or brought back. */
  move (y, send) {
    const ore = this.row(y)
    const a = this.state.watching
    if (ore < 0 || !a || !a.colony) return
    const d = this.destination
    if (!d) return this.gui.say(421)
    const from = send ? a.colony.stores[ore] : d.stores[ore]
    if (!from) return
    this.session.act({ type: 'teleport', slot: a.slot, to: d.slot, ore, send })
    this.gui.effect(2)
  }

  press (x, y) {
    this.move(y, false)
  }

  right (x, y) {
    this.move(y, true)
  }

  content (s) {
    const a = this.state.watching
    if (!a || !a.colony) return
    const d = this.destination
    const stores = a.colony.stores
    const units = this.gui.layout.bars.oreUnits
    const r = OreTeleporterWindow.ROWS
    stores.forEach((n, i) => {
      if (n > 0) BarPatterns.draw(s, r.barX, r.barY + 10 * i, Math.trunc(n / units[i]), BarPatterns.forUnit(units[i]))
    })
    const values = { param1: this.text(588) + a.name + this.text(589) + (d ? d.name : OreTeleporterWindow.NONE) }
    for (let i = 0; i < 10; i++) {
      values['rows[' + i + ']'] = stores[i]
      values['second[' + i + ']'] = d ? d.stores[i] : 0
    }
    this.gui.blocks.draw(s, 'oreTeleporter', values)
  }
}
