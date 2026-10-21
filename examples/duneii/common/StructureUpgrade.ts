// A structure's Upgrade button, as the original's (OpenDUNE's Structure_SetUpgradingState): pressed, a structure with
// an upgrade waiting (upgradeTimeLeft) starts upgrading, its production on hold and any repair stopped ("Upgrading
// starts."); pressed again, it stops and the hold is let go ("Upgrading stops."). The upgrade itself is the structure
// loop's, 5 of its 100 a step for a fortieth of the structure's cost.

import type { Battle } from './Battle.ts'
import type { House } from './House.ts'
import type { Structure } from './Structure.ts'

export class StructureUpgrade {

  // DUNE.ENG
  static get STOPS () { return 140 }
  static get STARTS () { return 141 }

  /** The button pressed for a house's structure. */
  toggle (battle: Battle, s: Structure, house: House): void {
    if (s.upgrading) {
      s.upgrading = false
      s.onHold = false
      this.say(battle, house, StructureUpgrade.STOPS)
      return
    }
    if (!s.upgradeTimeLeft) return
    s.onHold = true
    s.repairing = false
    s.upgrading = true
    this.say(battle, house, StructureUpgrade.STARTS)
  }

  say (battle: Battle, house: House, index: number): void {

    if (house.player) battle.emit({ name: 'message', data: { text: battle.strings[index] || '', importance: 2 }, to: { player: house.player } })
  }
}
