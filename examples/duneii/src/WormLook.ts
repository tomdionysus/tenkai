// A sandworm: its one picture whatever its facing, a dithered disc the original draws as a ripple of the sand
// under it (DRAWSPRITE_FLAG_BLUR), here in a darker sand (HouseColours' worm table) mirrored every other step so
// the dither shimmers.

import type { ColourMap } from '../../../index.ts'
import type { UnitEntity } from './UnitEntity.ts'
import type { UnitInfo, UnitSnapshot } from '../common/types.ts'

/** The options of a {@link WormLook}. */
export interface WormLookOptions {
  table: ColourMap
}

export class WormLook {
  declare table: ColourMap

  /**
   * @param options
   * @param options.table The colour table that draws the disc in the darker sand
   */
  constructor ({ table }: WormLookOptions) {
    this.table = table
  }

  show (e: UnitEntity, u: UnitSnapshot, info: UnitInfo, table: ColourMap, walk: number, step: number): void {
    e.picture(e, e.sprites.get(info.groundSpriteId, { map: this.table, flip: (step & 1) === 1 }))
    e.turret.visible = false
    e.spray.visible = false
  }
}
