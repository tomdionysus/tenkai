import { Fighter } from './Fighter.ts'
import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { Sound } from './Sound.ts'

/**
 * A magic pot knocked from a thief's sack. It hops onto the ground and can be picked up by walking over it.
 */
export class Pot {
  declare arena: Arena
  declare sprite: Sprite
  declare sound: Sound
  declare x: number
  declare y: number
  declare z: number
  declare vz: number
  declare vx: number
  declare removed: boolean

  /**
   * @param arena The player who picks it up is on it
   * @param sprite
   * @param sound
   * @param random `random()`: 0 to 1, for the hop
   * @param x
   * @param y
   */
  constructor (arena: Arena, sprite: Sprite, sound: Sound, random: () => number, x: number, y: number) {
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

  update (): void {
    if (this.z > 0 || this.vz > 0) {
      this.vz -= Fighter.GRAVITY
      this.z = Math.max(0, this.z + this.vz)
      this.x += this.vx
      if (this.z === 0) this.vz = 0
    }
    const p = this.arena.player!
    if (this.z === 0 && p.z === 0 && p.alive && Math.abs(p.x - this.x) < 14 && Math.abs(p.y - this.y) < 8) {
      p.pots = Math.min(9, p.pots + 1)
      this.sound.play('potion')
      this.remove()
      return
    }
    this.sprite.place(this.x, this.y, this.z, 1)
  }

  remove (): void {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
