// A structure's Repair button, as the original's (OpenDUNE's Structure_SetRepairingState): pressed, a damaged
// structure starts repairing and its production goes on hold ("Repairing starts."); pressed again, it stops and the
// hold is let go ("Repairing stops."). A structure at full hit points does not start. The repair itself is the
// structure loop's, a step at a time for its share of the build cost.

export class StructureRepair {
  /**
   * @param {object} options
   * @param {Catalogue} options.catalogue
   */
  constructor ({ catalogue }) {
    this.catalogue = catalogue
  }

  // DUNE.ENG
  static get STOPS () { return 138 }
  static get STARTS () { return 139 }

  /** The button pressed for a house's structure. */
  toggle (battle, s, house) {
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

  say (battle, house, index) {
    if (house.player) battle.emit({ name: 'message', data: { text: battle.strings[index] || '', importance: 2 }, to: { player: house.player } })
  }
}
