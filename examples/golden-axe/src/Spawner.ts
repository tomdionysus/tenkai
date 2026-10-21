// What a wave lists, made and put on the arena: an enemy of a type and variant, a thief with pots, a villager
// running across from the far side; and a pot knocked from a thief's sack.

import { Enemy } from './Enemy.ts'
import { Thief } from './Thief.ts'
import { Villager } from './Villager.ts'
import { Pot } from './Pot.ts'
import type Scene from '../../../lib/Scene.ts'
import type { Arena } from './Arena.ts'
import type { CharacterSheets } from './CharacterSheets.ts'
import type { Sound } from './Sound.ts'
import type { Enemies, EnemySpawn, SpawnEntry, SpawnKind, ThiefSpawn, VillagerSpawn } from './types.ts'

/** What a {@link Spawner} is given. */
export interface SpawnerParts {
  arena: Arena
  sheets: CharacterSheets
  /** The world scene the sprites go in */
  world: Scene
  sound: Sound
  /** `random()`: 0 to 1 */
  random: () => number
  /** data/enemies.json: `types`, `variants`, `maxAttackers` */
  enemies: Enemies
  /** Whether enemies start on the lower level (a stage with a cliff) */
  lowerLevel: boolean
  /** The screen's width (spawns come from just past its edges) */
  viewWidth: number
}

export class Spawner {
  declare arena: Arena
  declare sheets: CharacterSheets
  declare world: Scene
  declare sound: Sound
  declare random: () => number
  declare enemies: Enemies
  declare lowerLevel: boolean
  declare viewWidth: number

  /**
   * @param parts
   * @param parts.arena
   * @param parts.sheets
   * @param parts.world The world scene the sprites go in
   * @param parts.sound
   * @param parts.random `random()`: 0 to 1
   * @param parts.enemies data/enemies.json: `types`, `variants`, `maxAttackers`
   * @param parts.lowerLevel Whether enemies start on the lower level (a stage with a cliff)
   * @param parts.viewWidth The screen's width (spawns come from just past its edges)
   */
  constructor ({ arena, sheets, world, sound, random, enemies, lowerLevel, viewWidth }: SpawnerParts) {
    this.arena = arena
    this.sheets = sheets
    this.world = world
    this.sound = sound
    this.random = random
    this.enemies = enemies
    this.lowerLevel = lowerLevel
    this.viewWidth = viewWidth
  }

  /**
   * One of a wave's entries, by kind, from the side it names (the right unless 'left'), off the screen at camX.
   */
  spawn (kind: SpawnKind, def: SpawnEntry, camX: number): void {
    const fromRight = def.side !== 'left'
    const x = def.x || (fromRight ? camX + this.viewWidth + 30 : camX - 30)
    const facing = fromRight ? -1 : 1
    switch (kind) {
      // An entry is of the kind of the wave's list it is in
      case 'enemy': this.arena.enemies.push(this.enemy(def as EnemySpawn, x, facing)); break
      case 'thief': this.arena.others.push(this.thief(def as ThiefSpawn, x, facing)); break
      case 'villager':
        // Villagers run across from the far side
        this.arena.others.push(this.villager(def as VillagerSpawn, fromRight ? camX - 30 : x, fromRight ? 1 : -1))
        this.sound.play((def as VillagerSpawn).kind === 'woman' ? 'female' : 'scream', 0.5)
        break
    }
  }

  enemy (def: EnemySpawn, x: number, facing: number): Enemy {
    const type = this.enemies.types[def.type]
    const variant = this.enemies.variants[def.variant || 'darkGreen']
    const e = new Enemy({
      arena: this.arena,
      sprite: this.sheets.sprite(this.world, type.atlas),
      sound: this.sound,
      random: this.random,
      type,
      variant,
      maxAttackers: this.enemies.maxAttackers,
      options: { x, y: def.y, wait: def.wait ? this.arena.timer + def.wait : 0, facing }
    })
    e.level = this.lowerLevel ? 1 : 0
    return e
  }

  thief (def: ThiefSpawn, x: number, facing: number): Thief {
    return new Thief(this.arena, this.sheets.sprite(this.world, 'thief'), this.sound, (px, py) => this.arena.others.push(this.pot(px, py)), { x, y: def.y, pots: def.pots, facing })
  }

  villager (def: VillagerSpawn, x: number, facing: number): Villager {
    return new Villager(this.arena, this.sheets.sprite(this.world, 'villagers'), x, def.y, def.kind, facing)
  }

  pot (x: number, y: number): Pot {
    return new Pot(this.arena, this.sheets.sprite(this.world, 'items'), this.sound, this.random, x, y)
  }
}
