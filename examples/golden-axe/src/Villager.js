/**
 * A villager running across the screen in a panic.
 */
export class Villager {
  /**
   * @param {Arena} arena Gone once off its screen
   * @param {Sprite} sprite
   * @param {number} x
   * @param {number} y
   * @param {string} kind The animation: 'man' or 'woman'
   * @param {number} facing 1 or -1
   */
  constructor (arena, sprite, x, y, kind, facing) {
    this.arena = arena
    this.sprite = sprite
    this.sprite.play(kind, 6)
    this.x = x
    this.y = y
    this.facing = facing
    this.removed = false
  }

  update () {
    this.x += this.facing * 1.8
    this.sprite.place(this.x, this.y, 0, this.facing)
    if (this.arena.offscreen(this.x, 60)) this.remove()
  }

  remove () {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
