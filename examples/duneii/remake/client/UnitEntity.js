// A unit on the map as a Tenkai Entity, centred on the unit's position, showing itself as the original draws it
// through its type's look (UnitLooks: a vehicle, infantry, a rocket, a carryall or ornithopter, a sandworm), with
// its turret, its smoke when hurt and its spray when harvesting as child entities.

import { Entity } from '../../../../index.js'

export class UnitEntity extends Entity {
  /**
   * @param {object} options
   * @param {IndexedSprites} options.sprites The sprites, centred
   * @param {UnitLooks} options.looks The looks by unit type
   */
  constructor ({ sprites, looks }) {
    super({ z: UnitEntity.Z, tile: null })
    this.sprites = sprites
    this.looks = looks
    this.turret = this.addEntity('turret', new Entity({ tile: null, visible: false }))
    this.spray = this.addEntity('spray', new Entity({ tile: null, visible: false }))
    this.smoke = this.addEntity('smoke', new Entity({ tile: null, visible: false }))
  }

  static get Z () { return 1 }
  // The unit's position is in 256ths of a tile, the map's pixels sixteenths
  static get PIXEL () { return 16 }

  /**
   * Shows a unit: at its position (256ths of a tile), its pictures for its facing and walk, in a colour table.
   * @param {object} u The unit's state
   * @param {object} info Its type's entry in the unit table
   * @param {object} position Where to draw it (between ticks)
   * @param {integer[]} table The colour table
   * @param {integer} walk The walking frame (0 standing)
   * @param {integer} step The animation step (the spray's)
   */
  show (u, info, position, table, walk, step) {
    this.x = Math.round(position.x / UnitEntity.PIXEL)
    this.y = Math.round(position.y / UnitEntity.PIXEL)
    this.looks.for(info).show(this, u, info, table, walk, step)
  }

  /** An entity shows a picture (a one-picture Sheet), or nothing. */
  picture (e, sheet) {
    e.visible = !!sheet
    if (!sheet) return
    e.sheet = sheet
    e.tile = [0, 0]
  }
}
