// Which look a unit type has: a sandworm's (movement type slither), a winged unit's with the unit or ornithopter
// display mode (a carryall, an ornithopter), else by the unit table's display mode: 0 one picture, 2 rockets, 3 and
// 4 infantry, the others vehicles. Made once from the facings and the worm's colour table.

import { WormLook } from './WormLook.ts'
import { AirLook } from './AirLook.ts'
import { RocketLook } from './RocketLook.ts'
import { InfantryLook } from './InfantryLook.ts'
import { VehicleLook } from './VehicleLook.ts'
import { SingleLook } from './SingleLook.ts'
import type { ColourMap } from '../../../index.ts'
import type { UnitFacings } from './UnitFacings.ts'
import type { UnitEntity } from './UnitEntity.ts'
import type { UnitInfo, UnitSnapshot } from '../common/types.ts'

/** How a unit type is drawn: the entity shown as the unit. */
export interface UnitLook {
  show (e: UnitEntity, u: UnitSnapshot, info: UnitInfo, table: ColourMap, walk: number, step: number): void
}

/** The options of {@link UnitLooks}. */
export interface UnitLooksOptions {
  facings: UnitFacings
  worm: ColourMap
}

export class UnitLooks {
  declare worm: WormLook
  declare air: AirLook
  declare rocket: RocketLook
  declare infantry: InfantryLook
  declare vehicle: VehicleLook
  declare single: SingleLook

  /**
   * @param options
   * @param options.facings
   * @param options.worm The colour table that draws the worm's disc in the darker sand
   */
  constructor ({ facings, worm }: UnitLooksOptions) {
    this.worm = new WormLook({ table: worm })
    this.air = new AirLook({ facings })
    this.rocket = new RocketLook({ facings })
    this.infantry = new InfantryLook({ facings })
    this.vehicle = new VehicleLook({ facings })
    this.single = new SingleLook({ facings })
  }

  // Movement types
  static get WINGED () { return 4 }
  static get SLITHER () { return 5 }
  // Display modes
  static get SINGLE () { return 0 }
  static get UNIT () { return 1 }
  static get ROCKET () { return 2 }
  static get INFANTRY () { return 3 }
  static get INFANTRY_TOO () { return 4 }
  static get ORNITHOPTER () { return 5 }

  /** The look for a unit type (its entry in the unit table). */
  for (info: UnitInfo): UnitLook {
    const mode = info.displayMode
    if (info.movementType === UnitLooks.SLITHER) return this.worm
    if (info.movementType === UnitLooks.WINGED && (mode === UnitLooks.UNIT || mode === UnitLooks.ORNITHOPTER)) return this.air
    switch (mode) {
      case UnitLooks.SINGLE: return this.single
      case UnitLooks.ROCKET: return this.rocket
      case UnitLooks.INFANTRY:
      case UnitLooks.INFANTRY_TOO: return this.infantry
      default: return this.vehicle
    }
  }
}
