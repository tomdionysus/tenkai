/**
 * A blue thief runs across the screen with a sack of magic pots. Each hit knocks a pot loose; when the
 * sack is empty he flees.
 */
export class Thief {
  /**
   * @param {Arena} arena He leaves once off its screen
   * @param {Sprite} sprite
   * @param {Sound} sound
   * @param {function} dropPot `dropPot(x, y)`: a pot knocked loose, put on the ground there
   * @param {object} options x, y, pots, facing
   */
  constructor (arena, sprite, sound, dropPot, options) {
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
  get isThief () { return true }
  get hittable () { return !this.removed && this.stun <= 0 && this.pots > 0 }
  get alive () { return !this.removed }

  takeHit (attacker) {
    this.sound.play('thief')
    this.stun = 24
    this.sprite.play('hit', 12, false, true)
    this.pots--
    this.dropPot(this.x, this.y)
    // Out of pots: run away from the player
    if (this.pots <= 0) this.facing = attacker.x < this.x ? 1 : -1
  }

  update () {
    if (this.stun > 0) {
      this.stun--
      if (this.stun === 0) this.sprite.play('run', this.pots > 0 ? 5 : 3)
    } else {
      this.x += this.facing * (this.pots > 0 ? 1.2 : 2.4)
    }
    this.sprite.place(this.x, this.y, 0, this.facing)
    if (this.arena.offscreen(this.x, 60)) this.remove()
  }

  remove () {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
