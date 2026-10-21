// A vehicle: five pictures from north round to south, mirrored for the west side, and its turret over it.

import type { FacingPick } from '../../../index.ts'
import { GroundLook } from './GroundLook.ts'
import type { UnitSnapshot } from '../common/types.ts'

export class VehicleLook extends GroundLook {
  body (u: UnitSnapshot, walk: number): FacingPick {
    return this.facings.vehicle.pick(u.facing)
  }

  get turret (): boolean {
    return true
  }
}
