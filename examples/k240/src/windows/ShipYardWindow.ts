// SHIP YARD: a construction yard clicked. The small ships (ASSAULT FIGHTER, COMBAT EAGLE, SCOUTSHIP) with their
// equipment, 1-3 at a time (1-6 with the construction droids); EXIT gives the yard the job. A yard already at work
// shows its queue instead; a yard short of power answers BUILDING WITHOUT POWER!

import { ShipDesignWindow } from './ShipDesignWindow.ts'
import type { BuildingView } from '../../common/types.ts'
import type { WindowOptions, WithGui } from '../types.ts'

export class ShipYardWindow extends ShipDesignWindow {
  declare building: BuildingView | null

  constructor ({ gui }: WithGui) {
    super({ gui })
    this.building = null
  }

  static get KINDS (): string[] { return ['ASSAULT FIGHTER', 'COMBAT EAGLE', 'SCOUTSHIP'] }
  // The yards stop when the colony's power falls this short
  static get SHORT (): number { return 11 }

  get kinds (): string[] {
    return ShipYardWindow.KINDS
  }

  openWith ({ building }: WindowOptions): void {
    const a = this.state.watching
    if (!a || !building) return
    if (a.colony && a.colony.shortfall >= ShipYardWindow.SHORT) {
      this.gui.say(210)
      return
    }
    if (building.job) {
      if (this.gui.windows) this.gui.windows.open('shipYardQueue', { building })
      return
    }
    this.building = building
    this.kindAt = 0
    this.reset()
    this.show()
  }

  order (): void {
    const a = this.state.watching
    if (!a || !this.building) return
    // The yard always offers its kinds
    this.session.act({ type: 'yard', slot: a.slot, building: this.building.id, ship: this.kind!, weapons: this.weapons, count: this.count })
  }
}
