// The panel's picture for a group of units (several selected; the original selects one unit at a time, so has
// none): the units as the map shows them, on the panel pictures' sand, a combat tank (its turret on it) and a quad
// facing east on the left and an infantry squad on the right, in the house's colours. Made once a house.

import { IndexedSurface } from '../../../index.ts'
import type { ColourMap, IndexedSheet } from '../../../index.ts'
import type { UnitInfo } from '../common/types.ts'

/** The options of a {@link GroupPicture}. */
export interface GroupPictureOptions {
  sprites: IndexedSheet
  units: UnitInfo[]
}

/** A sprite of the group's picture: its unit type, whether its turret, its picture's offset, and its top left. */
export interface GroupPiece {
  type: number
  turret?: boolean
  offset: number
  x: number
  y: number
}

export class GroupPicture {
  declare sprites: IndexedSheet
  declare units: UnitInfo[]
  /** The pictures made, by the house's colour table */
  declare made: Map<ColourMap, IndexedSurface>

  /**
   * @param options
   * @param options.sprites The sprites (Assets.sprites)
   * @param options.units The unit types' info (Assets.units), for their map sprites
   */
  constructor ({ sprites, units }: GroupPictureOptions) {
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
  static get LAYOUT (): GroupPiece[] {
    return [
      { type: GroupPicture.TANK, offset: GroupPicture.EAST, x: 0, y: 0 },
      { type: GroupPicture.TANK, turret: true, offset: GroupPicture.EAST, x: 0, y: 0 },
      { type: GroupPicture.QUAD, offset: GroupPicture.EAST, x: 1, y: 9 },
      { type: GroupPicture.INFANTRY, offset: GroupPicture.SIDE, x: 16, y: 4 }
    ]
  }

  /** The picture in a house's colour table (made the first time for each). */
  get (table: ColourMap): IndexedSurface {
    let picture = this.made.get(table)
    if (!picture) {
      picture = this.make(table)
      this.made.set(table, picture)
    }
    return picture
  }

  make (table: ColourMap): IndexedSurface {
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
