// The units on the map: one UnitEntity each (kept by a Tenkai Roster), in step with the state and placed where the
// unit is between the server's ticks (Trails). In the house's colours; white while it blinks (a targeted unit:
// OpenDUNE's blinkCounter of 8, counted down every 3 GUI ticks, odd showing white). A unit inside a structure is not
// shown.

import { Roster } from '../../../index.ts'
import { UnitEntity } from './UnitEntity.ts'
import type { RosterScene } from '../../../index.ts'
import type { HouseColours } from './HouseColours.ts'
import type { MapCanvases } from './MapCanvases.ts'
import type { UnitLooks } from './UnitLooks.ts'
import type { DuneState, Position, UnitInfo, UnitSnapshot } from '../common/types.ts'

/** The options of {@link UnitSprites}. */
export interface UnitSpritesOptions {
  units: UnitInfo[]
  canvases: MapCanvases
  colours: HouseColours
  scene: RosterScene
  looks: UnitLooks
}

export class UnitSprites {
  declare units: UnitInfo[]
  declare colours: HouseColours
  declare roster: Roster<UnitSnapshot, UnitEntity>
  /** Blinks left, by unit id */
  declare blinks: Record<string, number>
  declare ticks: number
  declare white: number[]

  /**
   * @param options
   * @param options.units The unit table
   * @param options.canvases
   * @param options.colours
   * @param options.scene Where the entities go (the map's things)
   * @param options.looks How each unit type is drawn
   */
  constructor ({ units, canvases, colours, scene, looks }: UnitSpritesOptions) {
    this.units = units
    this.colours = colours
    this.roster = new Roster({ scene, name: 'unit', make: () => new UnitEntity({ sprites: canvases.sprites, looks }) })
    this.blinks = {}
    this.ticks = 0
    this.white = new Array(32).fill(UnitSprites.WHITE)
  }

  static get BLINK () { return 8 }
  static get BLINK_EVERY () { return 3 }
  static get WHITE () { return 28 }
  // GUI ticks a walking frame or spray frame shows
  static get FRAME_TICKS () { return 5 }

  /** A unit targeted: it blinks. */
  blink (id: number): void {
    this.blinks[id] = UnitSprites.BLINK
  }

  /** One GUI tick: the frames move on; every 3, the blink counters count down (as the original's unit loop). */
  tick (): void {
    if (++this.ticks % UnitSprites.BLINK_EVERY) return
    for (const id of Object.keys(this.blinks)) if (--this.blinks[id] <= 0) delete this.blinks[id]
  }

  /** A unit's entity, if it is shown. */
  entity (id: number): UnitEntity | undefined {
    return this.roster.get(id)
  }

  /** The units' entities brought up to date: each at its position between ticks (`where`, 256ths of a tile). */
  update (state: DuneState, where: Record<string, Position>): void {
    const units = state.units || {}
    const shown = Object.keys(units).filter((id) => !units[id].inside && this.units[units[id].type])
    const step = Math.floor(this.ticks / UnitSprites.FRAME_TICKS)
    this.roster.update(shown.map((id) => [id, units[id]]), (e, u, id) => {
      const p = where[String(id)] || u
      const moving = p.x !== u.x || p.y !== u.y
      const table = (this.blinks[String(id)] || 0) % 2 ? this.white : this.colours.of(u.house)
      e.show(u, this.units[u.type], p, table, moving ? step : 0, step)
    })
  }
}
