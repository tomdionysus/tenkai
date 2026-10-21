// SCOUT SPY REPORT: what a scout saw spying on an asteroid, from the server's message after the mission: REPORT ON: the
// asteroid, then the numbers of buildings, ships, transporters and battleships there. EXIT tells the server the message
// is read.

import type { IndexedSurface } from '../../../../index.ts'
import type { Message } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

export class ScoutSpyReportWindow extends GameWindow {
  declare message: Message | null

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'scoutSpyReport' })
    this.message = null
  }

  /** The scout's report (`message`: { id, asteroid, buildings, ships, transporters, battleships }). */
  openWith ({ message = null }: { message?: Message | null } = {}): void {
    if (!message) return
    this.message = message
    this.show()
    this.gui.effect(1)
  }

  acts (): WindowActs {
    return {
      10: () => {
        if (this.message) this.session.act({ type: 'read', id: this.message.id })
        this.message = null
        this.close()
      }
    }
  }

  content (s: IndexedSurface): void {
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
