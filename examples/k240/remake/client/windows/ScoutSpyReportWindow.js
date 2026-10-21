// SCOUT SPY REPORT: what a scout saw spying on an asteroid, from the server's message after the mission: REPORT ON: the
// asteroid, then the numbers of buildings, ships, transporters and battleships there. EXIT tells the server the message
// is read.

import { GameWindow } from '../GameWindow.js'

export class ScoutSpyReportWindow extends GameWindow {
  constructor ({ gui }) {
    super({ gui, name: 'scoutSpyReport' })
    this.message = null
  }

  /** The scout's report (`message`: { id, asteroid, buildings, ships, transporters, battleships }). */
  openWith ({ message = null } = {}) {
    if (!message) return
    this.message = message
    this.show()
    this.gui.effect(1)
  }

  acts () {
    return {
      10: () => {
        if (this.message) this.session.act({ type: 'read', id: this.message.id })
        this.message = null
        this.close()
      }
    }
  }

  content (s) {
    const m = this.message
    if (!m) return
    this.gui.blocks.draw(s, 'scoutSpyReport', {
      param1: m.asteroid,
      param2: m.buildings || 0,
      param3: m.ships || 0,
      param4: m.transporters || 0,
      param5: m.battleships || 0
    })
  }
}
