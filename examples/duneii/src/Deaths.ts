// A thing's death on the map, as the page shows it: a vehicle's explosion (a tank's or a wheeled one's; aircraft
// crash), a structure's over each of its tiles, and a foot soldier's death cry where the player has seen. The
// original's unit script chooses these; until it is translated, by movement type.

import type { Battle } from './Battle.ts'
import type { Explosions } from './Explosions.ts'
import type { GameSounds } from './GameSounds.ts'
import type { StructureDestroyed, StructureInfo, UnitDestroyed, UnitInfo } from '../common/types.ts'

/** The options of {@link Deaths}. */
export interface DeathsOptions {
  explosions: Explosions
  sounds: GameSounds
  battle: Battle
  units: UnitInfo[]
  structures: StructureInfo[]
}

export class Deaths {
  declare explosions: Explosions
  declare sounds: GameSounds
  declare battle: Battle
  declare units: UnitInfo[]
  declare structures: StructureInfo[]

  /**
   * @param options
   * @param options.explosions
   * @param options.sounds
   * @param options.battle What the player has seen
   * @param options.units The unit table
   * @param options.structures The structure table
   */
  constructor ({ explosions, sounds, battle, units, structures }: DeathsOptions) {
    this.explosions = explosions
    this.sounds = sounds
    this.battle = battle
    this.units = units
    this.structures = structures
  }

  // Explosion types for deaths, by movement type (foot none, tracked and harvester a tank's, wheeled a wheeled
  // vehicle's, winged a crash) and for a structure
  static get DEATHS (): Record<number, number> { return { 1: 6, 2: 6, 3: 10, 4: 16 } }
  static get STRUCTURE_EXPLOSION () { return 14 }
  static get FOOT () { return 0 }
  // The original's sound id of a soldier's death cry (UNIT.EMC's VoicePlay(6) for every foot soldier dying)
  static get DEATH_CRY () { return 6 }

  /** A unit ({ unit, type, x, y }) or a structure ({ type, tile }) destroyed. */
  died (data: UnitDestroyed | StructureDestroyed): void {
    if (data.unit !== undefined) return this.unit(data)
    this.structure(data)
  }

  unit (data: UnitDestroyed): void {
    const info = this.units[data.type]
    // Driven over or shot
    if (info && info.movementType === Deaths.FOOT && this.battle.seen(data)) this.sounds.play(Deaths.DEATH_CRY)
    const type = info ? Deaths.DEATHS[info.movementType] : undefined
    if (type !== undefined) this.explosions.start(type, data.x, data.y)
  }

  structure (data: StructureDestroyed): void {
    const info = this.structures[data.type]
    if (!info) return
    const [w, h] = info.size
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) this.explosions.start(Deaths.STRUCTURE_EXPLOSION, ((data.tile & 63) + dx) * 256 + 128, ((data.tile >> 6) + dy) * 256 + 128)
    }
  }
}
