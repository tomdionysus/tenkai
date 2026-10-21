// A rocket (the unit table's display mode 2): sixteen facings, mirrored for the west side.

import type { FacingPick } from '../../../index.ts'
import { GroundLook } from './GroundLook.ts'
import type { UnitSnapshot } from '../common/types.ts'

export class RocketLook extends GroundLook {
  body (u: UnitSnapshot, walk: number): FacingPick {
    return this.facings.rocket.pick(u.facing)
  }
}
