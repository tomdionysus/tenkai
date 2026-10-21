// A structure's Repair button, as the original's (OpenDUNE's Structure_SetRepairingState): pressed, a damaged
// structure starts repairing and its production goes on hold ("Repairing starts."); pressed again, it stops and the
// hold is let go ("Repairing stops."). A structure at full hit points does not start. The repair itself is the
// structure loop's, a step at a time for its share of the build cost.

import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { House } from './House.ts'
import type { Structure } from './Structure.ts'

export class StructureRepair {
  declare catalogue: Catalogue

  /**
   * @param options
   * @param options.catalogue
   */
  constructor ({ catalogue }: { catalogue: Catalogue }) {

    this.catalogue = catalogue
  }

  // DUNE.ENG
  static get STOPS () { return 138 }
  static get STARTS () { return 139 }

  /** The button pressed for a house's structure. */
  toggle (battle: Battle, s: Structure, house: House): void {
    if (s.repairing) {
      s.repairing = false
      s.onHold = false
      this.say(battle, house, StructureRepair.STOPS)
      return
    }
    if (s.hp >= this.catalogue.structure(s.type).hitpoints) return
    s.onHold = true
    s.repairing = true
    this.say(battle, house, StructureRepair.STARTS)
  }

  say (battle: Battle, house: House, index: number): void {

    if (house.player) battle.emit({ name: 'message', data: { text: battle.strings[index] || '', importance: 2 }, to: { player: house.player } })
  }
}
