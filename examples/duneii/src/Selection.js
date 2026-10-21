// What the player has selected: units of their own house, or one unit of another (clicked on, never boxed: its
// name, picture and health, no orders), or one structure (of any house: another's shows its name, picture and
// health, as the original's Map_SetSelection selects any structure it is shown). The page's own state (the server
// is told only orders); the ids are the server's.

export class Selection {
  constructor () {
    this.units = []
    this.structure = null
  }

  clear () {
    this.units = []
    this.structure = null
  }

  /**
   * Selects the house's own unit on a tile, else another house's unit there, else any house's structure, if there
   * is one; returns whether it did. The page is sent only what its house has seen.
   */
  pick (state, tile, house) {
    const on = (u) => !u.inside && ((u.y >> 8) << 6 | (u.x >> 8)) === tile
    const ids = Object.keys(state.units || {})
    // The house's own first; else another house's (to see what it is and how hurt: it takes no orders)
    const id = ids.find((i) => state.units[i].house === house && on(state.units[i])) ?? ids.find((i) => on(state.units[i]))
    if (id !== undefined) {
      this.units = [Number(id)]
      this.structure = null
      return true
    }
    for (const id of Object.keys(state.structures || {})) {
      const s = state.structures[id]
      if (s.tiles && s.tiles.includes(tile)) {
        this.units = []
        this.structure = Number(id)
        return true
      }
    }
    return false
  }

  /** Selects the house's construction yard (structure type 8), as the original does when a battle starts. */
  pickYard (state, house) {
    for (const id of Object.keys(state.structures || {})) {
      const s = state.structures[id]
      if (s.house === house && s.type === Selection.CONSTRUCTION_YARD) {
        this.units = []
        this.structure = Number(id)
        return true
      }
    }
    return false
  }

  static get CONSTRUCTION_YARD () {
    return 8
  }

  /** Drops what is no longer there (destroyed, or out of sight). */
  keep (state) {
    this.units = this.units.filter((id) => state.units && state.units[id] && !state.units[id].inside)
    if (this.structure !== null && !(state.structures && state.structures[this.structure])) this.structure = null
  }
}
