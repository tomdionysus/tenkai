// GRAVITY NULLIFIER: GRAVITY NULLIFIER IS: ACTIVE. or INACTIVE., and what that means for the asteroids nearby; the
// switch (24) turns it over. Refused with BUILDING WITHOUT POWER! when the colony's power runs short of it.

import type { IndexedSurface } from '../../../../index.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

export class GravityNullifierWindow extends GameWindow {
  constructor ({ gui }: WithGui) {
    super({ gui, name: 'gravityNullifier' })
  }

  openWith (): void {
    const a = this.state.watching
    if (!a || !a.colony) return
    if (a.colony.shortfall >= 3) {
      this.gui.say(210)
      return
    }
    this.show()
  }

  acts (): WindowActs {
    return {
      24: () => {
        const a = this.state.watching
        if (a) this.session.act({ type: 'nullifier', slot: a.slot, on: !a.nullifier })
      }
    }
  }

  content (s: IndexedSurface): void {
    const a = this.state.watching
    if (!a) return
    this.gui.blocks.draw(s, 'gravityNullifier', { param1: a.nullifier ? 121 : 122, param2: a.nullifier ? 123 : 124 })
  }
}
