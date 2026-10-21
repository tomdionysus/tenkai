// DEMOLISH BUILDING: a building clicked in the demolish mode. YOU ARE ABOUT TO DEMOLISH: and its name; ABORT keeps it,
// EXIT pulls it down.

import { GameWindow } from '../GameWindow.js'

export class DemolishWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'demolish' })
    this.building = null
  }

  openWith ({ building }) {
    this.building = building
    this.show()
  }

  acts () {
    return {
      41: () => this.close(),
      10: () => {
        const a = this.state.watching
        if (a && this.building) this.session.act({ type: 'demolish', slot: a.slot, id: this.building.id })
        this.close()
      }
    }
  }

  content (s) {
    const b = this.building
    if (!b) return
    this.write(this.text(235), 48, 50, { colour: 12 })
    this.write(this.gui.buildingName(b.type), 48, 60, { colour: 7 })
    this.write(this.text(333), 48, 80, { colour: 12, wrap: 160 })
  }
}
