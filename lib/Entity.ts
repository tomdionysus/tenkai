import Container from './Container.ts'
import type { ContainerOptions } from './Container.ts'
import Sheet from './Sheet.ts'
import type { Clip, ClipFrame } from './Sheet.ts'
import type GameEngine from './GameEngine.ts'
import type { PictureSource, Tile } from './types.ts'

/**
 * Entity is a sprite: one tile of a {@link Sheet}, drawn at a position, which can play animation clips
 * from the sheet and hold child entities that move, scale and rotate with it.
 *
 * An entity's position is where its anchor is. The anchor is a point within the tile, such as a
 * character's feet or the centre of a ship, and rotation, scaling and flipping happen about it. Children
 * are positioned relative to it.
 *
 * @extends Container
 * @example
const cat = new Entity({ sheet: catSheet, tile: [1, 0], x: 224, y: 316 })
scene.addEntity('cat', cat)
cat.play('walkRight')
 */
class Entity extends Container {
  declare sheet: Sheet | null
  /** The tile shown, `[column, row]`; null for none. */
  declare tile: Tile | ClipFrame | null
  declare anchor: [number, number] | null
  declare elevation: number
  declare flipX: boolean
  declare alpha: number
  /** Moves the entity's place in depth order by this much (see {@link Container#sortedEntities}). */
  declare sortOffset?: number
  declare clip: Clip | null
  declare frame: number
  declare animating: boolean
  declare done: boolean
  declare speed: number
  declare loop: boolean
  declare _frameTime: number
  declare _onComplete: ((entity: this) => void) | null

  /**
   * Create a new Entity.
   * @param options
   * @property sheet The sheet whose tiles the entity shows (optional)
   * @property image A single image to show whole, instead of a sheet (optional)
   * @property tile The tile to show, [column, row] (optional, default [0, 0] with a sheet or image)
   * @property anchor [x, y] within the tile that the position refers to (optional, default the sheet's anchor)
   * @property x The anchor's x-coordinate relative to the parent (optional, default 0)
   * @property y The anchor's y-coordinate relative to the parent (optional, default 0)
   * @property z Drawing order among the parent's entities (optional, default 0)
   * @property elevation Pixels above the ground: drawn this much higher, and sorted above things at
   * the same depth that are lower (optional, default 0)
   * @property scale Scale about the anchor (optional, default 1)
   * @property rotate Rotation in radians about the anchor (optional, default 0)
   * @property flipX Mirror horizontally about the anchor (optional, default false)
   * @property visible Whether it and its children are drawn (optional, default true)
   */
  constructor (options: EntityOptions = {}) {
    // Entities can have child entities
    super(options)

    this.sheet = options.sheet || (options.image ? new Sheet({ image: options.image, tileWidth: options.tileWidth, tileHeight: options.tileHeight }) : null)
    this.tile = options.tile !== undefined ? options.tile : (this.sheet ? [0, 0] : null)
    this.anchor = options.anchor || null

    this.elevation = options.elevation || 0
    this.flipX = !!options.flipX
    // How opaque it is drawn, 0 to 1 (its children too)
    this.alpha = options.alpha === undefined ? 1 : options.alpha

    // Animation state
    this.clip = null
    this.frame = 0
    this.animating = false
    this.done = false
    this.speed = 1
    this.loop = false
    this._frameTime = 0
    this._onComplete = null
  }

  /** The width of one tile, in pixels. */
  get width (): number { return this.sheet ? this.sheet.tileWidth : 0 }

  /** The height of one tile, in pixels. */
  get height (): number { return this.sheet ? this.sheet.tileHeight : 0 }

  /** The anchor in use: the entity's own, else its sheet's, else the top-left. */
  get origin (): [number, number] { return this.anchor || (this.sheet && this.sheet.anchor) || [0, 0] }

  /** The {@link GameEngine} this entity belongs to, found through its parents. */
  get game (): GameEngine | null {
    var node = this.parent
    while (node && node.parent) node = node.parent
    return node && 'isGameEngine' in node && node.isGameEngine ? node as GameEngine : null
  }

  // Animation

  /**
   * Play a clip from the sheet. If that clip is already animating, only its options change, unless
   * `restart` is set, so this can be called every step without restarting the animation. A clip that was
   * stopped or has finished starts again from its first frame.
   * @param clip The clip's name in the sheet, or a clip
   * @param options
   * @param options.restart Start from the first frame even if this clip is already playing
   * @param options.speed Scales the frame delays: 2 is twice as fast, 0 holds the current frame
   * (optional, default 1)
   * @param options.loop Loop or not, overriding the clip (optional, default the clip's own)
   * @param options.onComplete Called with the entity when a clip that does not loop has shown
   * its last frame for its delay (optional)
   */
  play (name: string | Clip, options: PlayOptions<this> = {}): void {
    const clip = this.sheet ? this.sheet.clip(name) : typeof name === 'string' ? undefined : name
    if (!clip) throw new Error('No such clip: ' + (typeof name === 'string' ? name : name.name))
    this.speed = options.speed === undefined ? 1 : options.speed
    this.loop = options.loop === undefined ? clip.loop : !!options.loop
    this._onComplete = options.onComplete || null
    // Asking for the clip that is animating only updates its options; a stopped or finished clip starts again
    if (clip === this.clip && this.animating && !options.restart) return
    this.clip = clip
    this.done = false
    this.animating = true
    this.setFrame(0)
  }

  /**
   * Show a frame of the current clip and start its delay afresh. With a speed of 0 the frame is held, so
   * game logic can choose frames itself.
   * @param frame The frame's index in the clip
   */
  setFrame (frame: number): void {
    if (!this.clip) return
    this._show(Math.max(0, Math.min(frame, this.clip.frames.length - 1)))
    this._frameTime = 0
  }

  _show (frame: number): void {
    if (!this.clip) return
    this.frame = frame
    var f = this.clip.frames[frame]
    this.tile = [f[0], f[1]]
  }

  /** Stop animating, keeping the current tile. */
  stop (): void {
    this.animating = false
  }

  /**
   * Advance the animation, and those of child entities, by the given game time. The {@link GameEngine}
   * does this every step; call it yourself only for entities outside the engine's scenes.
   * @param ms Milliseconds of game time
   */
  animate (ms: number): void {
    if (this.animating && this.speed > 0) {
      this._frameTime += ms * this.speed
      // Each frame is shown for its delay. A frame with a delay of 0 is shown for one step: it is left
      // alone in the step it appears and moved on from in the next.
      var changed = false
      while (this.animating) {
        var delay = this._delay()
        if (delay > 0 ? this._frameTime < delay - 1e-6 : changed) break
        this._frameTime = delay > 0 ? this._frameTime - delay : 0
        this._advance()
        changed = true
      }
    }
    this.animateEntities(ms)
  }

  _delay (): number {
    if (!this.clip) return 0
    var f = this.clip.frames[this.frame]
    return f.length > 2 && f[2] != null ? f[2] : this.clip.delay
  }

  // Move on from the current frame: to the next, back to the first, or to the end of the clip
  _advance (): void {
    if (!this.clip) return
    if (this.frame + 1 < this.clip.frames.length) return this._show(this.frame + 1)
    if (this.loop) return this._show(0)
    this.animating = false
    this.done = true
    if (this._onComplete) {
      var fn = this._onComplete
      this._onComplete = null
      fn(this)
    }
  }

  // Where it is

  /** A point of the parent's coordinates in the entity's own, where (0, 0) is the anchor. */
  toLocal (x: number, y: number): [number, number] {
    const [lx, ly] = super.toLocal(x, y + this.elevation)
    return [this.flipX ? 0 - lx : lx, ly]
  }

  /**
   * Whether a point is on the entity itself, its children apart: within the rectangle its tile is drawn in, the see-through
   * parts of the picture included. Replace it for another shape.
   * @param x The point in the entity's own coordinates, from its anchor
   * @param y
   */
  contains (x: number, y: number): boolean {
    if (!this.sheet || !this.tile) return false
    const [ax, ay] = this.origin
    const [left, top, right, bottom] = this.sheet.bounds(this.tile)
    return x + ax >= left && x + ax < right && y + ay >= top && y + ay < bottom
  }

  /**
   * The entity on top at a point, of this one and its children, which are drawn over it
   * (see [Container's entityAt()]{@link Container#entityAt}).
   * @param x The point in the entity's own coordinates, from its anchor
   * @param y
   * @param accept Says whether an entity counts (optional)
   */
  entityAt (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    if (!this.visible || this.alpha <= 0) return null
    const child = super.entityAt(x, y, accept)
    if (child) return child
    return this.contains(x, y) && (!accept || accept(this)) ? this : null
  }

  // Drawing

  /**
   * Apply the entity's position, elevation, scale, rotation and flip to the context. After this, (0, 0) is
   * the anchor.
   */
  applyTransform (context: CanvasRenderingContext2D): void {
    context.translate(this.x, this.y - this.elevation)
    if (this.scale !== 1) context.scale(this.scale, this.scale)
    if (this.rotate) context.rotate(this.rotate)
    if (this.flipX) context.scale(-1, 1)
  }

  /**
   * Draw the entity and its children.
   * @param context The context in which to draw
   */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.visible || this.alpha <= 0) return
    context.save()
    if (this.alpha < 1) context.globalAlpha *= this.alpha
    this.applyTransform(context)
    if (this.sheet && this.tile) {
      var [ax, ay] = this.origin
      this.sheet.draw(context, this.tile, 0 - ax, 0 - ay)
    }
    this.drawEntities(context)
    context.restore()
  }
}

/** The options of an {@link Entity}. */
export interface EntityOptions extends ContainerOptions {
  sheet?: Sheet | null
  image?: PictureSource
  tileWidth?: number
  tileHeight?: number
  tile?: Tile | null
  anchor?: [number, number] | null
  elevation?: number
  flipX?: boolean
  alpha?: number
}

/** How an {@link Entity} plays a clip. */
export interface PlayOptions<E> {
  restart?: boolean
  speed?: number
  loop?: boolean
  onComplete?: ((entity: E) => void) | null
}

export default Entity
