// A unit on the map as a Tenkai Entity, centred on the unit's position, showing itself as the original draws it
// through its type's look (UnitLooks: a vehicle, infantry, a rocket, a carryall or ornithopter, a sandworm), with
// its turret, its smoke when hurt and its spray when harvesting as child entities.

import { Entity } from '../../../index.ts'
import type { ColourMap, IndexedSprites, Sheet } from '../../../index.ts'
import type { UnitLooks } from './UnitLooks.ts'
import type { Position, UnitInfo, UnitSnapshot } from '../common/types.ts'

/** The options of a {@link UnitEntity}. */
export interface UnitEntityOptions {
  sprites: IndexedSprites
  looks: UnitLooks
}

export class UnitEntity extends Entity {
  declare sprites: IndexedSprites
  declare looks: UnitLooks
  declare turret: Entity
  declare spray: Entity
  declare smoke: Entity
  /** Called once a clip ends, as any Tenkai Entity's (so a UnitEntity is one where an Entity is wanted) */
  declare _onComplete: ((entity: Entity) => void) | null

  /**
   * @param options
   * @param options.sprites The sprites, centred
   * @param options.looks The looks by unit type
   */
  constructor ({ sprites, looks }: UnitEntityOptions) {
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
   * @param u The unit's state
   * @param info Its type's entry in the unit table
   * @param position Where to draw it (between ticks)
   * @param table The colour table
   * @param walk The walking frame (0 standing)
   * @param step The animation step (the spray's)
   */
  show (u: UnitSnapshot, info: UnitInfo, position: Position, table: ColourMap, walk: number, step: number): void {
    this.x = Math.round(position.x / UnitEntity.PIXEL)
    this.y = Math.round(position.y / UnitEntity.PIXEL)
    this.looks.for(info).show(this, u, info, table, walk, step)
  }

  /** An entity shows a picture (a one-picture Sheet), or nothing. */
  picture (e: Entity, sheet: Sheet | null): void {
    e.visible = !!sheet
    if (!sheet) return
    e.sheet = sheet
    e.tile = [0, 0]
  }
}
