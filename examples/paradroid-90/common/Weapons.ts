// The original's weapons: the shot table (the init list of the shot a weapon fires in each of eight directions,
// 32 bits each, from the weapon's offset in the table) and the classes' shot places (where a shot starts in each
// direction, across and down from the shooter). A direction is a place in the table, four a direction.

import type { Table } from './Table.ts'

const ENTRY = 4

export class Weapons {
  declare shots: Table
  declare places: Map<number, number[][]>

  /**
   * @param values
   * @param values.shots the shot table
   * @param values.places each class's shot places by its place: [[across, down], ...] a direction
   */
  constructor ({ shots, places }: { shots: Table, places: Record<string, number[][]> }) {
    this.shots = shots
    this.places = new Map(Object.entries(places).map(([k, v]) => [parseInt(k, 16), v]))
  }

  /** The init list of the shot at an offset in the shot table (a weapon's offset with its direction). */
  shot (offset: number): number { return this.shots.offset(offset) }

  /** Where a shot starts from its shooter in a direction, by a class's shot places: [across, down]. */
  place (places: number, direction: number): number[] {
    const p = this.places.get(places)
    if (!p) throw new Error('no shot places at ' + places.toString(16))
    return p[direction / ENTRY]
  }
}
