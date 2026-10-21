// A unit in the air with the unit display mode (the carryall): three pictures (north, north-east, east) mirrored
// either way for the other facings (OpenDUNE's viewport.c values_32E4), its three carrying a unit after them; an
// ornithopter three pictures a heading, its wings beating (OpenDUNE's values_33AE).

import type { ColourMap } from '../../../index.ts'
import type { LookOptions } from './GroundLook.ts'
import type { UnitFacings } from './UnitFacings.ts'
import type { UnitEntity } from './UnitEntity.ts'
import type { UnitInfo, UnitSnapshot } from '../common/types.ts'

export class AirLook {
  declare facings: UnitFacings

  /**
   * @param options
   * @param options.facings
   */
  constructor ({ facings }: LookOptions) {
    this.facings = facings
  }

  static get ORNITHOPTER () { return 5 }
  static get WINGS () { return [2, 1, 0, 1] }
  // By facing (north first, clockwise), its picture and whether mirrored left to right and upside down
  static get AIR (): [number, boolean, boolean][] {
    return [[0, false, false], [1, false, false], [2, false, false], [1, false, true], [0, false, true], [1, true, true], [2, true, false], [1, true, false]]
  }
  static get CARRYING () { return 3 }
  static get HEADING_PICTURES () { return 3 }

  show (e: UnitEntity, u: UnitSnapshot, info: UnitInfo, table: ColourMap, walk: number, step: number): void {
    const [picture, flip, upsideDown] = AirLook.AIR[this.facings.vehicle.direction(u.facing)]
    // A carryall carrying shows its loaded pictures; an ornithopter three a heading, its wings beating
    const carrying = u.carry && u.carry.lifted ? AirLook.CARRYING : 0
    const offset = info.displayMode === AirLook.ORNITHOPTER ? picture * AirLook.HEADING_PICTURES + AirLook.WINGS[step & 3] : picture + carrying
    e.picture(e, e.sprites.get(info.groundSpriteId + offset, { map: table, flip, upsideDown }))
    e.turret.visible = false
    e.spray.visible = false
  }
}
