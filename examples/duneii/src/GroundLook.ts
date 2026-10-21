// A unit on the ground as the original draws it: its body's picture for its facing (and walk) in a colour table,
// a turret drawn over it the same way for a vehicle with one (a child entity), a hurt vehicle's smoke over it
// (OpenDUNE's viewport: sprites 180-182 in turn, 181 again for the fourth, 14 up), and a harvester's spray while it
// takes spice (sprites $df on, three frames a facing, at an offset by its facing). Which body picture, and whether a
// turret, are each kind's own (VehicleLook, InfantryLook, RocketLook, SingleLook).

import type { ColourMap, FacingPick } from '../../../index.ts'
import type { UnitFacings } from './UnitFacings.ts'
import type { UnitEntity } from './UnitEntity.ts'
import type { UnitInfo, UnitSnapshot } from '../common/types.ts'

/** The options of a look made from the facings. */
export interface LookOptions {
  facings: UnitFacings
}

export class GroundLook {
  declare facings: UnitFacings

  /**
   * @param options
   * @param options.facings
   */
  constructor ({ facings }: LookOptions) {
    this.facings = facings
  }

  static get SPRAY () { return 0xdf }
  static get SPRAY_OFFSETS (): [number, number][] {
    return [[0, 7], [-7, 6], [-14, 1], [-9, -6], [0, -9], [9, -6], [14, 1], [7, 6]]
  }
  static get SMOKE () { return 180 }
  static get SMOKE_UP () { return 14 }
  static get SPRAY_FRAMES () { return 3 }

  /** The body's picture: `{ offset, flip }` from the unit's ground sprite (override). */
  body (u: UnitSnapshot, walk: number): FacingPick {
    return { offset: 0, flip: false }
  }

  /** Whether the kind shows its turret (override). */
  get turret (): boolean {
    return false
  }

  /**
   * The entity shown as the unit.
   * @param e
   * @param u The unit's state
   * @param info Its type's entry in the unit table
   * @param table The colour table
   * @param walk The walking frame (0 standing)
   * @param step The animation step (the spray's, the smoke's)
   */
  show (e: UnitEntity, u: UnitSnapshot, info: UnitInfo, table: ColourMap, walk: number, step: number): void {
    const sprites = e.sprites
    const body = this.body(u, walk)
    e.picture(e, sprites.get(info.groundSpriteId + body.offset, { map: table, flip: body.flip }))
    if (this.turret && info.turretSpriteId >= 0) {
      const t = this.facings.vehicle.pick(u.turret)
      e.picture(e.turret, sprites.get(info.turretSpriteId + t.offset, { map: table, flip: t.flip }))
    } else e.turret.visible = false
    if (u.smoking) {
      const frame = step & 3
      e.picture(e.smoke, sprites.get(GroundLook.SMOKE + (frame === 3 ? 1 : frame)))
      e.smoke.x = 0
      e.smoke.y = -GroundLook.SMOKE_UP
    } else e.smoke.visible = false
    if (u.harvesting) {
      const p = this.facings.vehicle.pick(u.facing)
      const [ox, oy] = GroundLook.SPRAY_OFFSETS[this.facings.vehicle.direction(u.facing)]
      e.picture(e.spray, sprites.get(GroundLook.SPRAY + p.offset * GroundLook.SPRAY_FRAMES + step % GroundLook.SPRAY_FRAMES, { map: table, flip: p.flip }))
      e.spray.x = ox
      e.spray.y = oy
    } else e.spray.visible = false
  }
}
