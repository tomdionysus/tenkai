import { Entity } from '../../../index.js'

/**
 * A character on screen: a Tenkai Entity showing a frame of the packed sprite sheet (see tools/build_atlases.py),
 * whose sheet is anchored at the feet. Animations count frames in game steps, like the arcade board, and
 * Tenkai advances them with the game's fixed step, so they stay in sync with attacks and pause with the
 * battlefield during a hit-stop. Made by CharacterSheets.
 */
export class Sprite {
  /**
   * @param {Scene} layer The world scene the entity is added to
   * @param {string} name The entity's name in the layer
   * @param {Sheet} sheet The character's sheet, its animations as clips
   * @param {boolean} facesLeft Whether the sheet is drawn facing left (mirrored to face right)
   */
  constructor (layer, name, sheet, facesLeft) {
    this.sheet = sheet
    this.facesLeft = facesLeft
    this.layer = layer
    this.entity = layer.addEntity(name, new Entity({ sheet }))
  }

  has (anim) { return !!this.sheet.clips[anim] }

  /** The number of frames in the animation playing. */
  get frames () { return this.entity.clip.frames.length }

  /** Whether an animation that does not loop has finished. */
  get done () { return this.entity.done }

  /**
   * Play an animation, each frame lasting `steps` game steps; 0 holds the first frame for game logic to
   * choose frames with setFrame. Does nothing if it is already playing, unless restart is set.
   */
  play (anim, steps = 8, loop = true, restart = false) {
    if (this.has(anim)) this.entity.play(anim, { speed: steps > 0 ? 1 / steps : 0, loop, restart })
  }

  setFrame (frame) { this.entity.setFrame(frame) }

  /**
   * Stand the sprite's feet at ground position (x, y), raised by z. Depth sorting uses the ground y, so a
   * jumping character stays in front of or behind others correctly. Facing is the direction on screen
   * (1 right, -1 left); sheets drawn facing left are mirrored accordingly.
   */
  place (x, y, z = 0, facing = 1) {
    const e = this.entity
    e.x = Math.round(x)
    e.y = Math.round(y)
    e.elevation = Math.round(z)
    e.flipX = (facing < 0) !== this.facesLeft
  }

  set visible (v) { this.entity.visible = v }
  get visible () { return this.entity.visible }

  remove () {
    this.layer.removeEntity(this.entity.name)
  }
}
