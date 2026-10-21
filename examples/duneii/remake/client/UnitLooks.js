// Which look a unit type has: a sandworm's (movement type slither), a winged unit's with the unit or ornithopter
// display mode (a carryall, an ornithopter), else by the unit table's display mode: 0 one picture, 2 rockets, 3 and
// 4 infantry, the others vehicles. Made once from the facings and the worm's colour table.

import { WormLook } from './WormLook.js'
import { AirLook } from './AirLook.js'
import { RocketLook } from './RocketLook.js'
import { InfantryLook } from './InfantryLook.js'
import { VehicleLook } from './VehicleLook.js'
import { SingleLook } from './SingleLook.js'

export class UnitLooks {
  /**
   * @param {object} options
   * @param {UnitFacings} options.facings
   * @param {integer[]} options.worm The colour table that draws the worm's disc in the darker sand
   */
  constructor ({ facings, worm }) {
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
  for (info) {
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
