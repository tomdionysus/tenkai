// The battlefield as its fighters see it: who is on it (the player, the enemies, the others), who fights whom,
// the attack slots (at most so many enemies attack at once), the hit-stop that freezes it for a few steps, the
// floor and the camera that keep a fighter on screen, the player's magic (every enemy on screen hurt, an
// earthquake and a flash), and the game over.

import { Shake } from '../../../index.js'

export class Arena {
  /**
   * @param {object} parts
   * @param {Floor} parts.floor
   * @param {Camera} parts.camera
   * @param {GameSound} parts.sound
   * @param {function} parts.random `random()`: 0 to 1
   * @param {function} parts.onGameOver `onGameOver()`: the player is out of lives
   */
  constructor ({ floor, camera, sound, random, onGameOver }) {
    this.floor = floor
    this.camera = camera
    this.sound = sound
    this.random = random
    this.onGameOver = onGameOver
    this.player = null
    this.enemies = []
    this.others = []
    this.attackers = new Set()
    /** The stage's step count */
    this.timer = 0
    /** Steps left of a hit-stop */
    this.stop = 0
    /** Steps left of the magic's flash */
    this.flash = 0
    /** The magic's earthquake (Tenkai's Shake), a pattern made for each cast */
    this.quake = new Shake({ pattern: [] })
  }

  /** The fighters a fighter can hit: the player's are the enemies and the thieves; an enemy's is the player. */
  opponentsOf (fighter) {
    if (fighter.team === 'player') return this.enemies.concat(this.others.filter((o) => o.isThief))
    return [this.player]
  }

  /** Whether no enemy is left and no thief still runs. */
  get clear () {
    return this.enemies.length === 0 && !this.others.some((o) => o.isThief)
  }

  hitStop (steps) {
    this.stop = Math.max(this.stop, steps)
  }

  offscreen (x, margin) {
    return this.camera.offscreen(x, margin)
  }

  clamp (fighter) {
    this.floor.clamp(fighter, this.camera.x)
  }

  /**
   * The player's magic: every enemy on screen hurt by `damage` and knocked down, the ground shaken (longer the
   * stronger), a flash.
   */
  castMagic (player, damage) {
    this.sound.play('magic')
    // An earthquake of 50 steps and 10 more a pot's worth, a random jolt a step
    const steps = 50 + Math.round(damage / 8) * 10
    this.quake.pattern = Array.from({ length: steps }, () => [Math.round((this.random() - 0.5) * 6), Math.round((this.random() - 0.5) * 4)])
    this.quake.start()
    this.flash = 30
    for (const e of this.enemies) {
      if (!e.alive || e.isDown || this.offscreen(e.x, 0)) continue
      e.hp = Math.max(0, e.hp - damage)
      e.knockdown(e.x < player.x ? -1 : 1, 1.2)
    }
  }

  gameOver () {
    this.onGameOver()
  }

  /** One step of the arena's own clocks (the flash, the quake), after the hit-stop has passed. */
  tick () {
    this.timer++
    if (this.flash > 0) this.flash--
    this.quake.step()
  }

  /** Everyone updated, the removed forgotten. */
  updateAll () {
    this.player.update()
    for (const e of this.enemies) e.update()
    for (const o of this.others) o.update()
    this.enemies = this.enemies.filter((e) => !e.removed)
    this.others = this.others.filter((o) => !o.removed)
  }

  /** Everyone off the world scene. */
  removeAll () {
    this.player.remove()
    for (const e of this.enemies) e.remove()
    for (const o of this.others) o.remove()
  }
}
