// The panel's picture for a group of units (several selected; the original selects one unit at a time, so has
// none): the units as the map shows them, on the panel pictures' sand, a combat tank (its turret on it) and a quad
// facing east on the left and an infantry squad on the right, in the house's colours. Made once a house.

import { IndexedSurface } from '../../../../index.js'

export class GroupPicture {
  /**
   * @param {object} options
   * @param {IndexedSheet} options.sprites The sprites (Assets.sprites)
   * @param {object} options.units The unit types' info (Assets.units), for their map sprites
   */
  constructor ({ sprites, units }) {
    this.sprites = sprites
    this.units = units
    this.made = new Map()
  }

  // Unit types
  static get INFANTRY () { return 2 }
  static get TANK () { return 9 }
  static get QUAD () { return 15 }
  // The panel picture's size, and its sand (the colour of the panel pictures' ground)
  static get WIDTH () { return 32 }
  static get HEIGHT () { return 24 }
  static get SAND () { return 15 }
  // The vehicles' picture facing east, and the infantry's side picture (UnitEntity's facings)
  static get EAST () { return 2 }
  static get SIDE () { return 3 }
  // Where each sprite goes (its top left), back to front
  static get LAYOUT () {
    return [
      { type: GroupPicture.TANK, offset: GroupPicture.EAST, x: 0, y: 0 },
      { type: GroupPicture.TANK, turret: true, offset: GroupPicture.EAST, x: 0, y: 0 },
      { type: GroupPicture.QUAD, offset: GroupPicture.EAST, x: 1, y: 9 },
      { type: GroupPicture.INFANTRY, offset: GroupPicture.SIDE, x: 16, y: 4 }
    ]
  }

  /** The picture in a house's colour table (made the first time for each). */
  get (table) {
    if (!this.made.has(table)) this.made.set(table, this.make(table))
    return this.made.get(table)
  }

  make (table) {
    const out = new IndexedSurface({ width: GroupPicture.WIDTH, height: GroupPicture.HEIGHT, transparent: true })
    out.fill(0, 0, GroupPicture.WIDTH, GroupPicture.HEIGHT, GroupPicture.SAND)
    for (const piece of GroupPicture.LAYOUT) {
      const info = this.units[piece.type]
      const sprite = this.sprites.get((piece.turret ? info.turretSpriteId : info.groundSpriteId) + piece.offset)
      if (sprite) out.blit(sprite, { dx: piece.x, dy: piece.y, key: 0, map: table })
    }
    return out
  }
}
