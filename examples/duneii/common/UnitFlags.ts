// The unit table's flags (units.json keeps them raw, `unitFlags`), by OpenDUNE's names: each set on the same types in
// the Amiga's table as OpenDUNE's flag of that name.

import type { UnitInfo } from './types.ts'

/** A flag of the unit table, by OpenDUNE's name. */
export type UnitFlag = keyof typeof UnitFlags.BITS

export class UnitFlags {
  static get BITS () {
    return {
      isBullet: 1, explodeOnDeath: 2, sonicProtection: 3, canWobble: 4, isTracked: 5, isGroundUnit: 6, mustStayInMap: 7,
      firesTwice: 10, impactOnSand: 11, isNotDeviatable: 12, hasAnimationSet: 13, notAccurate: 14, isNormalUnit: 15
    }
  }

  /** Whether a unit type's info has a flag. */
  static has (info: UnitInfo | null | undefined, name: UnitFlag): boolean {

    return !!info && ((info.unitFlags >> UnitFlags.BITS[name]) & 1) === 1
  }
}
