// A vehicle: five pictures from north round to south, mirrored for the west side, and its turret over it.

import { GroundLook } from './GroundLook.js'

export class VehicleLook extends GroundLook {
  body (u, walk) {
    return this.facings.vehicle.pick(u.facing)
  }

  get turret () {
    return true
  }
}
