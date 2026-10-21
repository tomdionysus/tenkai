// What a wave lists, made and put on the arena: an enemy of a type and variant, a thief with pots, a villager
// running across from the far side; and a pot knocked from a thief's sack.

import { Enemy } from './Enemy.js'
import { Thief } from './Thief.js'
import { Villager } from './Villager.js'
import { Pot } from './Pot.js'

export class Spawner {
  /**
   * @param {object} parts
   * @param {Arena} parts.arena
   * @param {CharacterSheets} parts.sheets
   * @param {Scene} parts.world The world scene the sprites go in
   * @param {Sound} parts.sound
   * @param {function} parts.random `random()`: 0 to 1
   * @param {object} parts.enemies data/enemies.json: `types`, `variants`, `maxAttackers`
   * @param {boolean} parts.lowerLevel Whether enemies start on the lower level (a stage with a cliff)
   * @param {number} parts.viewWidth The screen's width (spawns come from just past its edges)
   */
  constructor ({ arena, sheets, world, sound, random, enemies, lowerLevel, viewWidth }) {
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
  spawn (kind, def, camX) {
    const fromRight = def.side !== 'left'
    const x = def.x || (fromRight ? camX + this.viewWidth + 30 : camX - 30)
    const facing = fromRight ? -1 : 1
    switch (kind) {
      case 'enemy': this.arena.enemies.push(this.enemy(def, x, facing)); break
      case 'thief': this.arena.others.push(this.thief(def, x, facing)); break
      case 'villager':
        // Villagers run across from the far side
        this.arena.others.push(this.villager(def, fromRight ? camX - 30 : x, fromRight ? 1 : -1))
        this.sound.play(def.kind === 'woman' ? 'female' : 'scream', 0.5)
        break
    }
  }

  enemy (def, x, facing) {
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

  thief (def, x, facing) {
    return new Thief(this.arena, this.sheets.sprite(this.world, 'thief'), this.sound, (px, py) => this.arena.others.push(this.pot(px, py)), { x, y: def.y, pots: def.pots, facing })
  }

  villager (def, x, facing) {
    return new Villager(this.arena, this.sheets.sprite(this.world, 'villagers'), x, def.y, def.kind, facing)
  }

  pot (x, y) {
    return new Pot(this.arena, this.sheets.sprite(this.world, 'items'), this.sound, this.random, x, y)
  }
}
