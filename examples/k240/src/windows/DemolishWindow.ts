// DEMOLISH BUILDING: a building clicked in the demolish mode. YOU ARE ABOUT TO DEMOLISH: and its name; ABORT keeps it,
// EXIT pulls it down.

import type { IndexedSurface } from '../../../../index.ts'
import type { BuildingView } from '../../common/types.ts'
import { GameWindow } from '../GameWindow.ts'
import type { WindowActs } from '../GameWindow.ts'
import type { WithGui } from '../types.ts'

export class DemolishWindow extends GameWindow {
  declare building: BuildingView | null

  constructor ({ gui }: WithGui) {
    super({ gui, name: 'demolish' })
    this.building = null
  }

  openWith ({ building }: { building: BuildingView }): void {
    this.building = building
    this.show()
  }

  acts (): WindowActs {
    return {
      41: () => this.close(),
      10: () => {
        const a = this.state.watching
        if (a && this.building) this.session.act({ type: 'demolish', slot: a.slot, id: this.building.id })
        this.close()
      }
    }
  }

  content (s: IndexedSurface): void {
    const b = this.building
    if (!b) return
    this.write(this.text(235), 48, 50, { colour: 12 })
    this.write(this.gui.buildingName(b.type), 48, 60, { colour: 7 })
    this.write(this.text(333), 48, 80, { colour: 12, wrap: 160 })
  }
}
