// Infantry: three facings (north, side, south) of three walking frames, mirrored for the west side.

import { GroundLook } from './GroundLook.js'

export class InfantryLook extends GroundLook {
  body (u, walk) {
    return this.facings.infantry.pick(u.facing, walk)
  }
}
