import { Entity } from '../../../index.ts'
import type Scene from '../../../lib/Scene.ts'
import type Sheet from '../../../lib/Sheet.ts'

/**
 * A character on screen: a Tenkai Entity showing a frame of the packed sprite sheet (see tools/build_atlases.py),
 * whose sheet is anchored at the feet. Animations count frames in game steps, like the arcade board, and
 * Tenkai advances them with the game's fixed step, so they stay in sync with attacks and pause with the
 * battlefield during a hit-stop. Made by CharacterSheets.
 */
export class Sprite {
  declare sheet: Sheet
  declare facesLeft: boolean
  declare layer: Scene
  declare entity: Entity

  /**
   * @param layer The world scene the entity is added to
   * @param name The entity's name in the layer
   * @param sheet The character's sheet, its animations as clips
   * @param facesLeft Whether the sheet is drawn facing left (mirrored to face right)
   */
  constructor (layer: Scene, name: string, sheet: Sheet, facesLeft: boolean) {
    this.sheet = sheet
    this.facesLeft = facesLeft
    this.layer = layer
    this.entity = layer.addEntity(name, new Entity({ sheet }))
  }

  has (anim: string): boolean { return !!this.sheet.clips[anim] }

  /** The number of frames in the animation playing. */
  get frames (): number { return this.entity.clip!.frames.length }

  /** Whether an animation that does not loop has finished. */
  get done (): boolean { return this.entity.done }

  /**
   * Play an animation, each frame lasting `steps` game steps; 0 holds the first frame for game logic to
   * choose frames with setFrame. Does nothing if it is already playing, unless restart is set.
   */
  play (anim: string, steps = 8, loop = true, restart = false): void {
    if (this.has(anim)) this.entity.play(anim, { speed: steps > 0 ? 1 / steps : 0, loop, restart })
  }

  setFrame (frame: number): void { this.entity.setFrame(frame) }

  /**
   * Stand the sprite's feet at ground position (x, y), raised by z. Depth sorting uses the ground y, so a
   * jumping character stays in front of or behind others correctly. Facing is the direction on screen
   * (1 right, -1 left); sheets drawn facing left are mirrored accordingly.
   */
  place (x: number, y: number, z = 0, facing = 1): void {
    const e = this.entity
    e.x = Math.round(x)
    e.y = Math.round(y)
    e.elevation = Math.round(z)
    e.flipX = (facing < 0) !== this.facesLeft
  }

  set visible (v: boolean) { this.entity.visible = v }
  get visible (): boolean { return this.entity.visible }

  remove (): void {
    this.layer.removeEntity(this.entity.name!)
  }
}
