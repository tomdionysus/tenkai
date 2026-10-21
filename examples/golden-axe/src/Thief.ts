import type { Arena } from './Arena.ts'
import type { Sprite } from './Sprite.ts'
import type { Sound } from './Sound.ts'

/** The options of a {@link Thief}. */
export interface ThiefOptions {
  x: number
  y: number
  /** The pots in his sack (default 1) */
  pots?: number
  /** 1 right or -1 left (default 1) */
  facing?: number
}

/**
 * A blue thief runs across the screen with a sack of magic pots. Each hit knocks a pot loose; when the
 * sack is empty he flees.
 */
export class Thief {
  declare arena: Arena
  declare sprite: Sprite
  declare sound: Sound
  declare dropPot: (x: number, y: number) => void
  declare x: number
  declare y: number
  declare z: number
  declare facing: number
  /** The pots left in his sack */
  declare pots: number
  declare width: number
  declare removed: boolean
  /** Steps left of the stagger from a hit */
  declare stun: number

  /**
   * @param arena He leaves once off its screen
   * @param sprite
   * @param sound
   * @param dropPot `dropPot(x, y)`: a pot knocked loose, put on the ground there
   * @param options x, y, pots, facing
   */
  constructor (arena: Arena, sprite: Sprite, sound: Sound, dropPot: (x: number, y: number) => void, options: ThiefOptions) {
    this.arena = arena
    this.sprite = sprite
    this.sound = sound
    this.dropPot = dropPot
    this.x = options.x
    this.y = options.y
    this.z = 0
    this.facing = options.facing || 1
    this.pots = options.pots || 1
    this.width = 8
    this.removed = false
    this.stun = 0
    this.sprite.play('run', 5)
  }

  /** A thief counts as one until he has run off (the wave is not clear while he runs). */
  get isThief (): boolean { return true }
  get hittable (): boolean { return !this.removed && this.stun <= 0 && this.pots > 0 }
  get alive (): boolean { return !this.removed }

  takeHit (attacker: { x: number }): void {
    this.sound.play('thief')
    this.stun = 24
    this.sprite.play('hit', 12, false, true)
    this.pots--
    this.dropPot(this.x, this.y)
    // Out of pots: run away from the player
    if (this.pots <= 0) this.facing = attacker.x < this.x ? 1 : -1
  }

  update (): void {
    if (this.stun > 0) {
      this.stun--
      if (this.stun === 0) this.sprite.play('run', this.pots > 0 ? 5 : 3)
    } else {
      this.x += this.facing * (this.pots > 0 ? 1.2 : 2.4)
    }
    this.sprite.place(this.x, this.y, 0, this.facing)
    if (this.arena.offscreen(this.x, 60)) this.remove()
  }

  remove (): void {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
