// The repair facility, as the original's (OpenDUNE's Unit_EnterStructure and GameLoop_Structure for
// STRUCTURE_REPAIR): a vehicle of its house sent onto it (one its enter filter lets in) drives on and goes in while it
// is free, waiting beside it while another is inside. In, the unit has its hit points back at once, and the facility
// counts down its share of hit points missing times the unit's build time (x64 / 256, at least 1): each structure
// step 256 off (less as the facility is damaged) for 2 / 256 of the unit's cost, waiting while the house cannot pay.
// Done, the facility is ready, and its script (BUILD.EMC's Repair) puts the unit out beside it.

import { Structure } from './Structure.ts'
import { MapGrid } from './MapGrid.ts'
import type { Battle } from './Battle.ts'
import type { Catalogue } from './Catalogue.ts'
import type { House } from './House.ts'
import type { Unit } from './Unit.ts'
import type { UnitMover } from './UnitMover.ts'
import type { StructureInfo } from './types.ts'

/** The options of a {@link RepairFacility}. */
export interface RepairFacilityOptions {
  catalogue: Catalogue
  mover: UnitMover
}

export class RepairFacility {
  declare catalogue: Catalogue
  declare mover: UnitMover

  /**
   * @param options
   * @param options.catalogue
   * @param options.mover
   */
  constructor ({ catalogue, mover }: RepairFacilityOptions) {
    this.catalogue = catalogue
    this.mover = mover
  }

  static get REPAIR () { return 13 }

  /** Whether a structure is a repair facility that lets a unit in (its house's, a type its enter filter takes). */
  takes (s: Structure | null | undefined, unit: Unit): boolean {
    if (!s || s.type !== RepairFacility.REPAIR || s.house !== unit.house) return false
    return ((this.catalogue.structure(s.type).enterFilter >> unit.type) & 1) === 1
  }

  /** A unit sent to a repair facility: on its way to it (it goes in when it gets there and the facility is free). */
  send (battle: Battle, unit: Unit, s: Structure): void {
    unit.dock = s.id
    this.mover.go(battle, unit, s.tile)
  }

  /** Each tick: units sent to a facility go in, wait beside it while it is busy, or go to it once it is free. */
  tick (battle: Battle): void {
    for (const u of battle.units.all()) {
      if (!u.dock || u.inside || u.hp <= 0) continue
      const s = battle.structures.get(u.dock)
      if (!s || s.type !== RepairFacility.REPAIR) continue
      if (s.dying || s.house !== u.house) {
        u.dock = 0
        continue
      }
      const busy = !!s.docked && !!battle.units.get(s.docked)
      if (s.tiles.includes(u.tile)) {
        if (!busy) this.enter(battle, u, s)
        else if (!u.route.length) this.mover.go(battle, u, battle.structures.besideOf(battle, s, u.tile))
        continue
      }
      if (u.route.length) continue
      const beside = s.tiles.some((t) => MapGrid.distance(t, u.tile) <= 1)
      if (!busy) this.mover.go(battle, u, s.tile)
      else if (!beside) this.mover.go(battle, u, battle.structures.besideOf(battle, s, u.tile))
    }
  }

  /** The unit goes in: its hit points back, the facility busy counting down the repair. */
  enter (battle: Battle, u: Unit, s: Structure): void {
    const ui = this.catalogue.unit(u.type)
    battle.units.enter(battle, u, s)
    s.docked = u.id
    const missing = Math.floor((ui.hitpoints - u.hp) * 256 / ui.hitpoints)
    s.countDown = Math.max(1, Math.floor(missing * (ui.buildTime << 6) / 256))
    u.hp = ui.hitpoints
    battle.structures.setState(battle, s, Structure.BUSY)
  }

  /** A structure step of a facility repairing: 256 off its countdown (less when damaged) for the repair's cost. */
  step (battle: Battle, s: Structure, si: StructureInfo, house: House): void {

    if (s.onHold || !s.countDown || !s.docked) return
    const u = battle.units.get(s.docked)
    if (!u) return
    const ui = this.catalogue.unit(u.type)
    let speed = 256
    if (s.hp < si.hitpoints) speed = Math.floor(s.hp * 256 / si.hitpoints)
    const cost = Math.floor(2 * ui.buildCredits / 256)
    if (cost >= house.credits) return
    house.credits -= cost
    if (speed < s.countDown) s.countDown -= speed
    else {
      s.countDown = 0
      battle.structures.setState(battle, s, Structure.READY)
    }
  }
}
