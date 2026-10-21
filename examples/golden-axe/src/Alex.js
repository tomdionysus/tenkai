/**
 * Alex, the wounded warrior of the first stage's opening, staggers in and collapses.
 */
export class Alex {
  /**
   * @param {Sprite} sprite
   * @param {Sound} sound
   * @param {number} x
   * @param {number} y
   */
  constructor (sprite, sound, x, y) {
    this.sprite = sprite
    this.sound = sound
    this.sprite.play('walk', 10)
    this.x = x
    this.y = y
    this.timer = 0
    this.removed = false
    this.state = 'walk'
  }

  update () {
    this.timer++
    switch (this.state) {
      case 'walk':
        this.x -= 0.5
        if (this.timer > 90) {
          this.state = 'collapse'
          this.sprite.play('collapse', 14, false)
        }
        break
      case 'collapse':
        if (this.sprite.done) {
          this.state = 'lie'
          this.sprite.play('lie', 0, false)
          this.sound.play('thud', 0.6)
        }
        break
    }
    this.sprite.place(this.x, this.y, 0, -1)
  }

  remove () {
    if (this.removed) return
    this.removed = true
    this.sprite.remove()
  }
}
