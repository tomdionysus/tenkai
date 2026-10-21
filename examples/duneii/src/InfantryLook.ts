// Infantry: three facings (north, side, south) of three walking frames, mirrored for the west side.

import type { FacingPick } from '../../../index.ts'
import { GroundLook } from './GroundLook.ts'
import type { UnitSnapshot } from '../common/types.ts'

export class InfantryLook extends GroundLook {
  body (u: UnitSnapshot, walk: number): FacingPick {
    return this.facings.infantry.pick(u.facing, walk)
  }
}
