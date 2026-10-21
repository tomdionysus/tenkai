// A sandworm: its one picture whatever its facing, a dithered disc the original draws as a ripple of the sand
// under it (DRAWSPRITE_FLAG_BLUR), here in a darker sand (HouseColours' worm table) mirrored every other step so
// the dither shimmers.

export class WormLook {
  /**
   * @param {object} options
   * @param {integer[]} options.table The colour table that draws the disc in the darker sand
   */
  constructor ({ table }) {
    this.table = table
  }

  show (e, u, info, table, walk, step) {
    e.picture(e, e.sprites.get(info.groundSpriteId, { map: this.table, flip: (step & 1) === 1 }))
    e.turret.visible = false
    e.spray.visible = false
  }
}
