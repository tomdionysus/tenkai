import { Fighter } from './Fighter.js'

/**
 * A magic pot knocked from a thief's sack. It hops onto the ground and can be picked up by walking over it.
 */
export class Pot {
  /**
   * @param {Arena} arena The player who picks it up is on it
   * @param {Sprite} sprite
   * @param {Sound} sound
   * @param {function} random `random()`: 0 to 1, for the hop
   * @param {number} x
   * @param {number} y
   */
  constructor (arena, sprite, sound, random, x, y) {
    this.arena = arena
    this.sprite = sprite
    this.sound = sound
    this.sprite.play('pot', 0, false)
    this.x = x
    this.y = y
    this.z = 12
    this.vz = 2.5
    this.vx = (random() - 0.5) * 1.5
    this.removed = false
  }

  update () {
    if (this.z > 0 || this.vz > 0) {
      this.vz -= Fighter.GRAVITY
      this.z = Math.max(0, this.z + this.vz)
      this.x += this.vx
      if (this.z === 0) this.vz = 0
    }
    const p = this.arena.player
    if (this.z === 0 && p.z === 0 && p.alive && Math.abs(p.x - this.x) < 14 && Math.abs(p.y - this.y) < 8) {
      p.pots = Math.min(9, p.pots + 1)
      this.sound.play('potion')
      this.remove()
      return
    }
    this.sprite.place(this.x, this.y, this.z, 1)
  }

  remove () {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
