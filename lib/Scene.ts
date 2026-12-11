import Container from './Container.ts'
import Util from './Util.ts'
import type { ContainerOptions } from './Container.ts'
import type Entity from './Entity.ts'
import type GameEngine from './GameEngine.ts'
import type { PictureSource, Rectangle } from './types.ts'

/**
 * Scene is a container for child Scenes and {@link Entity} instances, drawn together: a layer of a game
 * such as a background, a playfield or a HUD.
 *
 * To draw something of its own, a scene can paint under its children in `background(context)` and over
 * them in `foreground(context)`, either by overriding those methods or by passing them as options.
 *
 * @extends Container
 * @example
game.addScene('board', new Scene({
  background: (context) => { context.fillStyle = '#1c2340'; context.fillRect(0, 0, 640, 720) },
  foreground: (context) => context.fillText('SCORE ' + game.score, 16, 40)
}))
 */
class Scene extends Container {
  /** A picture the scene draws, for the scenes that draw one (as {@link BackgroundScene}). */
  declare asset: PictureSource | undefined
  declare perspectiveMode: number
  declare timeScale: number
  /** A polygon, `[[x, y], ...]`, outside which nothing of the scene is drawn; null for none. */
  declare clip: number[][] | null

  /**
   * Create a new Scene.
   * @param options
   * @property x The x-coordinate relative to the parent (optional, default 0)
   * @property y The y-coordinate relative to the parent (optional, default 0)
   * @property z Drawing order among the parent's scenes (optional, default 0)
   * @property scale Scale for the scene and everything in it (optional, default 1)
   * @property rotate Rotation in radians for the scene and everything in it (optional, default 0)
   * @property visible Whether it and its children are drawn (optional, default true)
   * @property perspectiveMode How entities are ordered: `Scene.PERSPECTIVE_OVERHEAD` by `z`, or
   * `Scene.PERSPECTIVE_DEPTH` by where they stand (optional, default overhead)
   * @property timeScale Speed of animation for everything in the scene; 0 pauses it (optional, default 1)
   * @property background Draws under the children, as `background(context)` (optional)
   * @property foreground Draws over the children, as `foreground(context)` (optional)
   * @property clip A polygon, as [[x, y], ...] in the scene's coordinates, outside which nothing
   * of the scene is drawn: for a view inside a shaped frame (optional, default none)
   */
  constructor (options: SceneOptions = {}) {
    super(options)

    this.asset = options.asset
    this.perspectiveMode = options.perspectiveMode || Scene.PERSPECTIVE_OVERHEAD
    this.timeScale = options.timeScale === undefined ? 1 : options.timeScale
    if (options.background) this.background = options.background
    if (options.foreground) this.foreground = options.foreground
    this.clip = options.clip || null
  }

  /** The {@link GameEngine} this scene belongs to, found through its parents. */
  get game (): GameEngine | null {
    var node: Container = this
    while (node.parent) node = node.parent
    return 'isGameEngine' in node && node.isGameEngine ? node as GameEngine : null
  }

  /**
   * Advance the animations of everything in this Scene by the given game time, scaled by `timeScale`.
   * @param ms Milliseconds of game time
   */
  animate (ms: number): void {
    ms *= this.timeScale
    this.animateScenes(ms)
    this.animateEntities(ms)
  }

  /**
   * Draw under the children, in the scene's own coordinates. Override it, or pass it as an option.
   * @param context
   */
  background (context: CanvasRenderingContext2D): void {}

  /**
   * Draw over the children, in the scene's own coordinates. Override it, or pass it as an option.
   * @param context
   */
  foreground (context: CanvasRenderingContext2D): void {}

  /**
   * Draw the scene: its background, child scenes, entities, then its foreground.
   * @param context The context in which to draw
   */
  draw (context: CanvasRenderingContext2D): void {
    if (!this.visible) return
    context.save()
    this.applyTransform(context)
    if (this.clip && this.clip.length > 2) {
      context.beginPath()
      context.moveTo(this.clip[0][0], this.clip[0][1])
      for (var i = 1; i < this.clip.length; i++) context.lineTo(this.clip[i][0], this.clip[i][1])
      context.closePath()
      context.clip()
    }
    this.background(context)
    this.drawContent(context)
    this.foreground(context)
    context.restore()
  }

  /**
   * The entity on top at a point of the scene, as it was drawn (see [Container's entityAt()]{@link Container#entityAt});
   * nothing outside the scene's `clip`.
   * @param x The point in the scene's coordinates
   * @param y
   * @param accept Says whether an entity counts (optional)
   */
  entityAt (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    return this._inView(x, y) ? super.entityAt(x, y, accept) : null
  }

  // Whether anything of the scene is drawn at a point
  _inView (x: number, y: number): boolean {
    return this.visible && !(this.clip && this.clip.length > 2 && !Util.pointInPolygon(x, y, this.clip))
  }

  /** Apply the scene's position, scale and rotation to the context. */
  applyTransform (context: CanvasRenderingContext2D): void {
    context.translate(this.x, this.y)
    if (this.scale !== 1) context.scale(this.scale, this.scale)
    if (this.rotate) context.rotate(this.rotate)
  }

  /**
   * The part of the scene that can be seen, in its own coordinates, worked out from the context's current
   * transform and its canvas: [left, top, right, bottom]. Scenes with a lot to draw use it to skip what is
   * off screen. Null when the context cannot tell (no transform or canvas), in which case draw everything.
   * @param context A context with this scene's transform applied
   * @returns
   */
  visibleBounds (context: CanvasRenderingContext2D): Rectangle | null {
    if (!context.getTransform || !context.canvas) return null
    var m = context.getTransform()
    var det = m.a * m.d - m.b * m.c
    if (!det) return null
    var w = context.canvas.width
    var h = context.canvas.height
    var xs: number[] = []
    var ys: number[] = []
    for (var [cx, cy] of [[0, 0], [w, 0], [0, h], [w, h]]) {
      var tx = cx - m.e
      var ty = cy - m.f
      xs.push((m.d * tx - m.c * ty) / det)
      ys.push((m.a * ty - m.b * tx) / det)
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }

  /** Draw what the scene contains, between its background and foreground. Subclasses replace this. */
  drawContent (context: CanvasRenderingContext2D): void {
    this.drawScenes(context)
    this.drawEntities(context)
  }
}

/** The options of a {@link Scene}. */
export interface SceneOptions extends ContainerOptions {
  asset?: PictureSource
  perspectiveMode?: number
  timeScale?: number
  background?: (context: CanvasRenderingContext2D) => void
  foreground?: (context: CanvasRenderingContext2D) => void
  clip?: number[][] | null
}

export default Scene
