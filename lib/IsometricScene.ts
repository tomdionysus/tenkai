import Scene from './Scene.ts'
import type { SceneOptions } from './Scene.ts'
import IsometricProjection from './IsometricProjection.ts'
import type Entity from './Entity.ts'
import type { Picture, Rectangle } from './types.ts'

/**
 * IsometricScene shows a 3D world in isometric view: entities placed by world position are projected onto
 * the screen and drawn in depth order, farthest first, over a ground drawn by child scenes.
 *
 * An entity is placed in the world by giving it a `world` position, `{ x, y, z }` (see
 * [place()]{@link IsometricScene#place}). Each frame, before drawing, the scene sets the entity's `x` and `y`
 * to the point on the ground below it and its `elevation` to its height in pixels, through the scene's
 * {@link IsometricProjection}; the scene draws in `PERSPECTIVE_DEPTH` order, so nearer things cover farther
 * ones and, at the same depth, higher things cover lower. Entities without a `world` position keep their own
 * `x` and `y`, so labels and effects can be placed on the screen directly.
 *
 * The ground is whatever child scenes draw, beneath the entities: for pre-drawn isometric art, a
 * {@link TiledScene} of flat tiles (as many 16-bit games drew their worlds), or a {@link BackgroundScene}.
 *
 * Pre-drawn art has walls, railings and arches that characters pass behind, but the art is one flat picture.
 * **Occluders** handle this, as games such as Wreckers (Amiga, 1991) did: an occluder is the foreground part of
 * the art at a place (an image, transparent elsewhere, at a screen position), with a test of which entities are
 * behind it. After drawing an entity, the scene draws over it, clipped to the entity's own box, every occluder
 * that hides it; nearer entities, drawn later, are not affected. Scenery that should be sorted with the
 * characters instead can simply be entities.
 *
 * Game logic belongs in an {@link IsometricWorld}, which knows where things can go; the scene only shows it.
 *
 * @extends Scene
 * @example
const projection = new IsometricProjection({ xAxis: [-2, -1], yAxis: [2, -1], origin: [2048, 3072] })
const view = new IsometricScene({ projection, clip: frameOutline })
view.addScene('ground', new TiledScene({ sheet: stationTiles, layers: [stationMap] }))
view.place('officer', officer, 1020, 356, 896)
// Each step, after moving: keep the officer in the middle of a 256 by 144 view
view.centerOn(officer.world, 128, 96, [8, 1])
 */
class IsometricScene extends Scene {
  declare projection: IsometricProjection
  declare snap: number
  declare occluders: Occluder[]
  declare camera: { x: number, y: number }

  /**
   * @param options Scene options, and:
   * @param options.projection (optional, default classic 2:1 isometric)
   */
  constructor (options: IsometricSceneOptions = {}) {
    super(Object.assign({ perspectiveMode: Scene.PERSPECTIVE_DEPTH }, options))
    this.projection = options.projection || new IsometricProjection()
    // Entities are drawn on a grid of this many pixels (0 for none): give the camera's snap, so a character the
    // camera follows stays still on the screen instead of shivering a pixel as both are rounded apart
    this.snap = options.snap || 0
    this.occluders = []
    // The scene's own offset, so the camera can move the whole view
    this.camera = { x: 0, y: 0 }
  }

  /**
   * Add an entity at a world position.
   * @param name
   * @param entity
   * @param x
   * @param y
   * @param z (optional, default 0)
   */
  place<E extends IsometricEntity> (name: string, entity: E, x: number, y: number, z = 0): E {
    entity.world = { x, y, z }
    this.addEntity(name, entity)
    this.projectEntity(entity)
    return entity
  }

  /**
   * Set an entity's screen position from its world position. The scene does this for every entity before
   * drawing; call it to know where an entity is on the screen in between.
   * @param entity
   */
  projectEntity (entity: IsometricEntity): void {
    var w = entity.world
    if (!w) return
    var p = this.projection.project(w.x, w.y, w.z || 0)
    entity.x = p.x
    entity.y = p.y
    entity.elevation = p.elevation
    if (this.snap) {
      // Snap where it is drawn, (x, y - elevation), keeping the elevation for depth
      entity.x = IsometricScene.snapDown(p.x, this.snap)
      entity.y = IsometricScene.snapDown(p.y - p.elevation, this.snap) + p.elevation
    }
  }

  /**
   * Move the view so that a world position appears at a point of the scene's area, such as the middle of the
   * view. Rounded to whole pixels, or to steps of `snap` pixels, as old games scrolled in steps: one number
   * for both axes, or [x, y], such as [8, 1] for 8-pixel steps across and smooth scrolling up and down.
   * @param position A world position, such as an entity's `world`
   * @param sx Where it should appear, in the scene's area
   * @param sy
   * @param snap Round the scroll to this many pixels (optional, default 1)
   */
  centerOn (position: WorldPosition, sx: number, sy: number, snap: number | number[] = 1): void {
    var [snapX, snapY] = Array.isArray(snap) ? snap : [snap, snap]
    var p = this.projection.toScreen(position.x, position.y, position.z || 0)
    this.camera.x = IsometricScene.snapDown(p.x - sx, snapX)
    this.camera.y = IsometricScene.snapDown(p.y - sy, snapY)
  }

  /**
   * The camera between two scrolls: `a` of the way (0 to 1) from `from` to `to`, rounded to a grid of `snap`
   * pixels. For a camera the game moves in logic ticks (a dead zone, then a slide; a camera on a followed unit),
   * shown sliding between its ticks: on the grid of one device pixel (`1 / scale`) it moves without a hitch,
   * and on the same grid as the entities (the scene's `snap`) they do not shiver against it.
   * @param from The scroll at the last tick
   * @param to The scroll at this tick
   * @param a How far between them, 0 to 1
   * @param snap Round the scroll to this many pixels (optional, default 1)
   */
  glide (from: { x: number, y: number }, to: { x: number, y: number }, a: number, snap: number | number[] = 1): void {
    var [snapX, snapY] = Array.isArray(snap) ? snap : [snap, snap]
    this.camera.x = Math.round((from.x + (to.x - from.x) * a) / snapX) * snapX
    this.camera.y = Math.round((from.y + (to.y - from.y) * a) / snapY) * snapY
  }

  /**
   * `v` down to a whole number of `step`s, with a tolerance of a millionth of a step: a position worked out between
   * two whole ones (x and y slid in step, their sum a whole number) can come out a hair under it in floating point,
   * which a plain floor would drop by a whole step, a jitter of a pixel from frame to frame.
   * @param v
   * @param step
   */
  static snapDown (v: number, step: number): number {
    return Math.floor(v / step + 1e-6) * step
  }

  /**
   * The world position under a point of the scene's area, on the plane at height z: what the mouse points at.
   * @param sx
   * @param sy
   * @param z (optional, default 0)
   */
  worldAt (sx: number, sy: number, z = 0): { x: number, y: number } {
    return this.projection.toWorld(sx + this.camera.x, sy + this.camera.y, z)
  }

  /**
   * Add an occluder: foreground art that hides the entities behind it.
   * @param occluder
   * @param occluder.image The foreground, transparent elsewhere (or an
   * atlas, with `sx`, `sy`, `width` and `height` giving the part to use)
   * @param occluder.x Where its top left goes, in the ground's coordinates
   * @param occluder.y
   * @param occluder.hides `hides(entity)`: whether the entity is behind it (optional, default all)
   * @param occluder.source Take the art live from this scene (the ground, say) where `image` is opaque:
   *   `image` is then only a mask, and the art follows changes to the scene once
   *   {@link IsometricScene#invalidateOccluders} is told of them (optional)
   * @returns The occluder
   */
  addOccluder (occluder: OccluderOptions): Occluder {
    var o: OccluderOptions & { sx: number, sy: number } = Object.assign({ sx: 0, sy: 0 }, occluder)
    if (o.width === undefined) o.width = o.image.width
    if (o.height === undefined) o.height = o.image.height
    if (o.source) o.dirty = true
    this.occluders.push(o as Occluder)
    return o as Occluder
  }

  /**
   * Mark the live occluders (those with a `source`) over a rectangle of the ground as needing their art taken
   * again, after the scene changed there (a tile replaced, say).
   */
  invalidateOccluders (x: number, y: number, width: number, height: number): void {
    for (var o of this.occluders) {
      if (o.source && o.x < x + width && o.x + o.width > x && o.y < y + height && o.y + o.height > y) o.dirty = true
    }
  }

  /** The image and source rectangle to draw an occluder with: for a live one, its art taken again if needed. */
  occluderArt (o: Occluder): { image: Picture, sx: number, sy: number } {
    if (!o.source) return { image: o.image, sx: o.sx, sy: o.sy }
    if (o.dirty || !o.art) {
      o.dirty = false
      var canvas = o.art || (typeof document !== 'undefined' && document.createElement ? document.createElement('canvas') : null)
      var context = canvas && canvas.getContext ? canvas.getContext('2d') : null
      if (!context || !canvas) return { image: o.image, sx: o.sx, sy: o.sy }
      canvas.width = o.width
      canvas.height = o.height
      context.clearRect(0, 0, o.width, o.height)
      context.save()
      context.translate(-o.x, -o.y)
      o.source.drawContent(context)
      context.restore()
      context.globalCompositeOperation = 'destination-in'
      context.drawImage(o.image, o.sx, o.sy, o.width, o.height, 0, 0, o.width, o.height)
      context.globalCompositeOperation = 'source-over'
      o.art = canvas
    }
    return { image: o.art, sx: 0, sy: 0 }
  }

  /** Remove every occluder. */
  clearOccluders (): void {
    this.occluders = []
  }

  /**
   * The occluders that hide an entity: those whose box overlaps the entity's and whose test says it is behind.
   * @param entity
   */
  occludersOf (entity: IsometricEntity): Occluder[] {
    const box = IsometricScene.entityBox(entity)
    if (!box) return []
    return this.occluders.filter((o) => o.x < box[2] && o.x + o.width > box[0] && o.y < box[3] && o.y + o.height > box[1] &&
      (!o.hides || o.hides(entity)))
  }

  /**
   * Draw the ground, then the entities in depth order, each followed by the occluders that hide it. An entity with
   * `seeThrough` (an alpha, 0 to 1) is drawn again over its occluders at that alpha, a silhouette that walls never
   * hide (a player's character, say).
   */
  drawContent (context: CanvasRenderingContext2D): void {
    for (var entity of Object.values<IsometricEntity>(this._entities)) this.projectEntity(entity)
    context.save()
    context.translate(-this.camera.x, -this.camera.y)
    this.drawScenes(context)
    for (entity of this.sortedEntities()) {
      entity.draw(context)
      if (!this.occluders.length || !entity.visible) continue
      var covering = this.occludersOf(entity)
      if (!covering.length) continue
      var box = IsometricScene.entityBox(entity)
      if (!box) continue
      context.save()
      context.beginPath()
      context.rect(box[0], box[1], box[2] - box[0], box[3] - box[1])
      context.clip()
      for (var o of covering) {
        var art = this.occluderArt(o)
        context.drawImage(art.image, art.sx, art.sy, o.width, o.height, o.x, o.y, o.width, o.height)
      }
      if (entity.seeThrough) {
        context.globalAlpha *= entity.seeThrough
        entity.draw(context)
      }
      context.restore()
    }
    context.restore()
  }

  /**
   * The entity on top at a point of the scene's area, where they were last drawn. One behind an occluder is found too;
   * refuse it with `accept` and [occludersOf()]{@link IsometricScene#occludersOf} if it should not be.
   */
  entityAt (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    if (!this._inView(x, y)) return null
    const left = x + this.camera.x
    const top = y + this.camera.y
    return this._amongEntities(left, top, accept) || this._amongScenes(left, top, accept)
  }

  /**
   * The screen box an entity's tile covers, [left, top, right, bottom], or null if it has no size.
   * @param entity
   */
  static entityBox (entity: Entity): Rectangle | null {
    var w = entity.width
    var h = entity.height
    if (!w || !h) return null
    var [ax, ay] = entity.origin || [0, 0]
    var left = entity.x - ax
    var top = entity.y - (entity.elevation || 0) - ay
    return [left, top, left + w, top + h]
  }
}

/** A world position, `{ x, y, z }`; `z` is 0 if not given. */
export interface WorldPosition {
  x: number
  y: number
  z?: number
}

/**
 * An entity in an {@link IsometricScene}: placed by its `world` position if it has one, and drawn over its
 * occluders at the alpha `seeThrough` if it has that.
 */
export type IsometricEntity = Entity & {
  world?: WorldPosition | null
  seeThrough?: number
}

/** An occluder as given to {@link IsometricScene#addOccluder}. */
export interface OccluderOptions {
  /** The foreground, transparent elsewhere (or an atlas, with `sx`, `sy`, `width` and `height`). */
  image: Picture
  x: number
  y: number
  sx?: number
  sy?: number
  width?: number
  height?: number
  /** Whether the entity is behind it (default all). */
  hides?: (entity: IsometricEntity) => boolean
  /** The scene to take the art from live, `image` then only a mask. */
  source?: Scene
  /** Whether a live occluder's art must be taken again. */
  dirty?: boolean
  /** A live occluder's art, taken from its source. */
  art?: HTMLCanvasElement | null
}

/** Foreground art that hides the entities behind it (see {@link IsometricScene#addOccluder}). */
export interface Occluder extends OccluderOptions {
  sx: number
  sy: number
  width: number
  height: number
}

/** The options of an {@link IsometricScene}. */
export interface IsometricSceneOptions extends SceneOptions {
  projection?: IsometricProjection
  snap?: number
}

export default IsometricScene
