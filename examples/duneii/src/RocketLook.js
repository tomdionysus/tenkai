// A rocket (the unit table's display mode 2): sixteen facings, mirrored for the west side.

import { GroundLook } from './GroundLook.js'

export class RocketLook extends GroundLook {
  body (u, walk) {
    return this.facings.rocket.pick(u.facing)
  }
}
