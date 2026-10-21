// A unit's best target anywhere its house has seen (OpenDUNE's Unit_FindBestTargetEncoded, with no reach: mode 0, or
// mode 4, a structure first): each enemy structure's priorities (build and target) divided by its distance, each
// enemy unit's that may be a target (one in the air only for a gun that shoots at the air) divided and plus 1; the
// last of equals. In mode 0 the better of the best unit and the best structure (the structure on a tie; a deviator
// takes no structure); in mode 4 the best structure, else the best unit. Slabs and walls are never targets.

import { MapGrid } from './MapGrid.ts'
import { TileMath } from './TileMath.ts'
import { ObjectFlags } from './ObjectFlags.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { Position, Target, UnitInfo } from './types.ts'
import type { Structure } from './Structure.ts'
import type { Unit } from './Unit.ts'

/** The options of a {@link TargetFinder}. */
export interface TargetFinderOptions {
  catalogue: Catalogue
}

export class TargetFinder {
  declare catalogue: Catalogue

  /**
   * @param options
   * @param options.catalogue
   */
  constructor ({ catalogue }: TargetFinderOptions) {
    this.catalogue = catalogue
  }

  static get WINGED () { return 4 }
  static get DEVIATOR () { return 8 }
  static get NOT_TARGETS (): number[] { return [0, 1, 14] }
  // The modes
  static get ANY () { return 0 }
  static get STRUCTURE_FIRST () { return 4 }

  /** The best target for a unit, { unit } or { structure }, or null. */
  best (battle: Battle, u: Unit, mode = TargetFinder.ANY): Target | null {
    const info = this.catalogue.unit(u.type)
    let unit: Unit | null = null
    let unitPriority = 0
    for (const o of battle.units.all()) {
      const p = this.unitPriority(battle, u, info, o)
      if (p > 0 && p >= unitPriority) {
        unit = o
        unitPriority = p
      }
    }
    let structure: Structure | null = null
    let structurePriority = 0
    if (u.type !== TargetFinder.DEVIATOR || mode === TargetFinder.STRUCTURE_FIRST) {
      for (const s of battle.structures.all()) {
        if (TargetFinder.NOT_TARGETS.includes(s.type)) continue
        const p = this.structurePriority(battle, u, s)
        if (p > 0 && p >= structurePriority) {
          structure = s
          structurePriority = p
        }
      }
    }
    if (mode === TargetFinder.STRUCTURE_FIRST && structure) return { structure: structure.id }
    if (unit && structure) return structurePriority >= unitPriority ? { structure: structure.id } : { unit: unit.id }
    if (unit) return { unit: unit.id }
    if (structure) return { structure: structure.id }
    return null
  }

  /** OpenDUNE's Unit_GetTargetUnitPriority. */
  unitPriority (battle: Battle, u: Unit, info: UnitInfo, o: Unit): number {
    if (o === u || o.inside || o.hp <= 0 || battle.houses.allied(u.house, o.house)) return 0
    if (!battle.landscape.hasSeen(u.house, o.tile)) return 0
    const oi = this.catalogue.unit(o.type)
    if (!ObjectFlags.has(oi, 'priority')) return 0
    if (oi.movementType === TargetFinder.WINGED && !ObjectFlags.has(info, 'targetAir')) return 0
    const distance = TargetFinder.distance(u, o.x, o.y)
    let p = oi.priorityTarget + oi.priorityBuild
    if (distance !== 0) p = Math.floor(p / distance) + 1
    return Math.min(p, 0x7d00)
  }

  /** OpenDUNE's Unit_GetTargetStructurePriority. */
  structurePriority (battle: Battle, u: Unit, s: Structure): number {
    if (s.dying || battle.houses.allied(u.house, s.house) || !battle.landscape.hasSeen(u.house, s.tile)) return 0
    const si = this.catalogue.structure(s.type)
    let p = si.priorityBuild + si.priorityTarget
    const c = MapGrid.centre(s.tile)
    const distance = TargetFinder.distance(u, c.x, c.y)
    if (distance !== 0) p = Math.floor(p / distance)
    return Math.min(p, 32000)
  }

  /** Tile_GetDistanceRoundedUp: the distance in tiles, rounded up. */
  static distance (u: Position, x: number, y: number): number {

    return (TileMath.distance(u.x, u.y, x, y) + 0x80) >> 8
  }
}
