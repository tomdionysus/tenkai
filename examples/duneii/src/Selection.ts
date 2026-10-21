// What the player has selected: units of their own house, or one unit of another (clicked on, never boxed: its
// name, picture and health, no orders), or one structure (of any house: another's shows its name, picture and
// health, as the original's Map_SetSelection selects any structure it is shown). The page's own state (the server
// is told only orders); the ids are the server's.

import type { DuneState, UnitSnapshot } from '../common/types.ts'

export class Selection {
  declare units: number[]
  declare structure: number | null

  constructor () {
    this.units = []
    this.structure = null
  }

  clear (): void {
    this.units = []
    this.structure = null
  }

  /**
   * Selects the house's own unit on a tile, else another house's unit there, else any house's structure, if there
   * is one; returns whether it did. The page is sent only what its house has seen.
   */
  pick (state: DuneState, tile: number, house: number | null): boolean {
    const on = (u: UnitSnapshot) => !u.inside && ((u.y >> 8) << 6 | (u.x >> 8)) === tile
    const units = state.units || {}
    const ids = Object.keys(units)
    // The house's own first; else another house's (to see what it is and how hurt: it takes no orders)
    const id = ids.find((i) => units[i].house === house && on(units[i])) ?? ids.find((i) => on(units[i]))
    if (id !== undefined) {
      this.units = [Number(id)]
      this.structure = null
      return true
    }
    const structures = state.structures || {}
    for (const id of Object.keys(structures)) {
      const s = structures[id]
      if (s.tiles && s.tiles.includes(tile)) {
        this.units = []
        this.structure = Number(id)
        return true
      }
    }
    return false
  }

  /** Selects the house's construction yard (structure type 8), as the original does when a battle starts. */
  pickYard (state: DuneState, house: number): boolean {
    const structures = state.structures || {}
    for (const id of Object.keys(structures)) {
      const s = structures[id]
      if (s.house === house && s.type === Selection.CONSTRUCTION_YARD) {
        this.units = []
        this.structure = Number(id)
        return true
      }
    }
    return false
  }

  static get CONSTRUCTION_YARD (): number {
    return 8
  }

  /** Drops what is no longer there (destroyed, or out of sight). */
  keep (state: DuneState): void {
    const units = state.units
    const structures = state.structures
    this.units = this.units.filter((id) => units && units[id] && !units[id].inside)
    if (this.structure !== null && !(structures && structures[this.structure])) this.structure = null
  }
}
