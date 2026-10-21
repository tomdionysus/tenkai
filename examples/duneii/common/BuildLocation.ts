// Where a structure may be put down, as the original decides it (OpenDUNE's Structure_IsValidBuildLocation, the
// same in the Amiga program): every tile inside the playable area, on ground that takes a structure (slabs and
// walls on bare rock only, the others on rock or concrete), with nothing on it; and, but for a construction yard,
// touching one of the house's own structures, slabs or walls. The answer is 0 (no), 1 (yes, all on concrete) or
// minus the number of tiles without concrete, which cost the structure hit points and make it degrade. Also where an
// MCV may unfold, and where a unit may stand.

import { MapGrid } from './MapGrid.ts'
import { StructureLayout } from './StructureLayout.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { LandscapeInfo } from './types.ts'
import type { Unit } from './Unit.ts'

export class BuildLocation {
  declare catalogue: Catalogue

  /**
   * @param options
   * @param options.catalogue
   */
  constructor ({ catalogue }: { catalogue: Catalogue }) {
    this.catalogue = catalogue
  }

  static get CONCRETE () { return 10 }
  static get WALL () { return 11 }
  static get CONSTRUCTION_YARD () { return 8 }
  static get FACTORY () { return 2 }
  // Object flag bit 3, the slabs and the yard (the Amiga's test at $1f670, as OpenDUNE's notOnConcrete)
  static get NOT_ON_CONCRETE () { return 8 }

  /** Whether a packed tile is inside the battle's playable area (OpenDUNE's Map_IsValidPosition). */
  inside (battle: Battle, packed: number): boolean {
    return MapGrid.playable(packed, battle.view && battle.view.limits)
  }

  /**
   * 0, 1 or -(tiles without concrete) for a type at a top-left tile, for a house.
   * @param strict false when the scenario puts things down (no ground or neighbour rules)
   */
  check (battle: Battle, house: number, type: number, position: number, strict = true): number {
    const info = this.catalogue.structure(type)
    const land = battle.landscape
    let needed = 0
    for (const t of StructureLayout.tiles(info.layout, position)) {
      if (!this.inside(battle, t)) return 0
      const kind = land.kind(t)
      // What the ground allows goes by its picture's kind, as the original's (partial rock takes no structure)
      const ground: Partial<LandscapeInfo> = this.catalogue.landscape[land.type(t)] || {}
      if (info.objectFlags & BuildLocation.NOT_ON_CONCRETE) {
        if (!ground.isValidForStructure2 && strict) return 0
      } else {
        if (!ground.isValidForStructure && strict) return 0
        if (kind !== BuildLocation.CONCRETE) needed++
      }
      if (battle.structures.at(t) || battle.units.at(t)) return 0
    }
    if (strict && type !== BuildLocation.CONSTRUCTION_YARD && !this.touches(battle, house, info.layout, position)) return 0
    return needed === 0 ? 1 : -needed
  }

  /** Whether a layout at a tile touches the house's own structure, concrete or wall. */
  touches (battle: Battle, house: number, layout: number, position: number): boolean {
    for (const t of StructureLayout.around(layout, position)) {
      if (t < 0 || t >= 4096) continue
      const s = battle.structures.at(t)
      if (s) {
        if (s.house === house) return true
        continue
      }
      const kind = battle.landscape.kind(t)
      if (kind !== BuildLocation.CONCRETE && kind !== BuildLocation.WALL) continue
      if (battle.landscape.owner(t) === house) return true
    }
    return false
  }

  /**
   * Whether the house has somewhere all of concrete for a type (OpenDUNE's Structure_CheckAvailableConcrete):
   * slabs always; else some top-left tile whose every tile is the house's concrete.
   */
  concreteFor (battle: Battle, house: number, type: number): boolean {
    if (type === 0 || type === 1) return true
    const info = this.catalogue.structure(type)
    const land = battle.landscape
    for (let i = 0; i < 4096; i++) {
      const all = StructureLayout.tiles(info.layout, i).every((t) => t < 4096 && land.kind(t) === BuildLocation.CONCRETE && land.owner(t) === house)
      if (all) return true
    }
    return false
  }

  /** Whether an MCV can unfold into a construction yard where it stands (the 2 x 2 from its tile). */
  canPlaceYard (battle: Battle, unit: Unit): boolean {
    const x0 = MapGrid.x(unit.tile)
    const y0 = MapGrid.y(unit.tile)
    if (x0 + 2 > 64 || y0 + 2 > 64) return false
    for (let y = y0; y < y0 + 2; y++) {
      for (let x = x0; x < x0 + 2; x++) {
        const t = MapGrid.pack(x, y)
        const ground = this.catalogue.landscape[battle.landscape.kind(t)]
        if (!ground || !ground.isValidForStructure || battle.structures.at(t)) return false
        const other = battle.units.at(t)
        if (other && other !== unit) return false
      }
    }
    return true
  }

  /** Whether a unit can stand on a tile (ground its kind can cross). */
  unitCanStand (battle: Battle, tile: number): boolean {
    const ground = this.catalogue.landscape[battle.landscape.kind(tile)]
    return !!ground && ground.movementSpeed[1] > 0
  }

  /** Every top-left tile a house may put a type on now (for the placing outline). */
  places (battle: Battle, house: number, type: number): number[] {
    const out: number[] = []

    for (let t = 0; t < 4096; t++) if (this.check(battle, house, type, t) !== 0) out.push(t)
    return out
  }
}
