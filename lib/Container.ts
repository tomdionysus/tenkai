import Util from './Util.ts'
import type Scene from './Scene.ts'
import type Entity from './Entity.ts'

/**
 * Container is the base of {@link GameEngine}, {@link Scene} and {@link Entity}: a node of the game's tree with a
 * position, a scale, a rotation and visibility, holding named child scenes and entities, and an `EventTarget`
 * whose events are `CustomEvent`s.
 *
 * Children are kept by name: adding one under a name it already has elsewhere moves it. Scenes draw in `z` order;
 * entities in `z` order, or in depth order when `perspectiveMode` is `Container.PERSPECTIVE_DEPTH`.
 *
 * Events are listened to with `addEventListener(type, (event) => ...)`. What an event carries is in
 * `event.detail`, and the container that sent it is `event.target`. [emit()]{@link Container#emit} dispatches
 * on the next turn of the event loop, so a listener runs after the code that caused the event has finished.
 *
 * @example
game.addEventListener('mousedown', (event) => console.log('clicked at', game.mouseX, game.mouseY, event.detail.button))
 */
class Container extends EventTarget {
  /** Entities drawn in `z` order. */
  static readonly PERSPECTIVE_OVERHEAD = 1
  /**
   * Entities drawn in depth order: by where they stand (`y`), then by `elevation`, so things nearer the bottom of the
   * screen are in front. In a {@link TiledScene}, upright tiles are sorted in with them.
   */
  static readonly PERSPECTIVE_DEPTH = 2

  declare x: number
  declare y: number
  declare z: number
  declare scale: number
  declare rotate: number
  declare parent: Container | null
  /** Its name in its parent, set by addScene and addEntity. */
  declare name?: string
  /** How the entities are ordered (see {@link Container#sortedEntities}); a {@link Scene} sets it. */
  declare perspectiveMode?: number
  declare _scenes: Record<string, Scene>
  declare _sceneOrder: Scene[] | null
  declare _sceneOrderMap: Record<number, Scene[]> | null
  declare _entities: Record<string, Entity>
  declare _listeners: Record<string, Set<EventListenerOrEventListenerObject>>

  /**
   * @param options
   * @param options.x The x-coordinate relative to the parent (optional, default 0)
   * @param options.y The y-coordinate relative to the parent (optional, default 0)
   * @param options.z Drawing order among the parent's children (optional, default 0)
   * @param options.scale Scale for it and everything in it (optional, default 1)
   * @param options.rotate Rotation in radians for it and everything in it (optional, default 0)
   * @param options.visible Whether it and its children are drawn (optional, default true)
   * @param options.parent The container it is in (optional, default none)
   */
  constructor (options: ContainerOptions = {}) {
    super()
    this.x = options.x || 0
    this.y = options.y || 0
    this.z = options.z || 0
    this.scale = options.scale === undefined ? 1 : options.scale
    this.rotate = options.rotate || 0
    this.visible = options.visible === undefined ? true : !!options.visible
    this.parent = options.parent || null

    this._scenes = {}
    this._sceneOrder = null
    this._sceneOrderMap = null
    this._entities = {}
    this._listeners = {}
  }

  /**
   * Listen for an event, as `EventTarget`'s; the container also counts its listeners
   * (see [hasListeners()]{@link Container#hasListeners}).
   * @param type The event's name
   * @param listener Called with the `CustomEvent`
   * @param options As `EventTarget`'s (optional)
   */
  addEventListener (type: string, listener: EventListenerOrEventListenerObject | null, options?: AddEventListenerOptions | boolean): void {
    super.addEventListener(type, listener, options)
    if (listener) (this._listeners[type] = this._listeners[type] || new Set()).add(listener)
  }

  /**
   * Stop listening for an event, as `EventTarget`'s.
   * @param type The event's name
   * @param listener The listener given to addEventListener
   * @param options As `EventTarget`'s (optional)
   */
  removeEventListener (type: string, listener: EventListenerOrEventListenerObject | null, options?: EventListenerOptions | boolean): void {
    super.removeEventListener(type, listener, options)
    if (listener && this._listeners[type]) this._listeners[type].delete(listener)
  }

  /**
   * Whether anything listens for the event.
   * @param type The event's name
   * @returns
   */
  hasListeners (type: string): boolean {
    return !!(this._listeners[type] && this._listeners[type].size)
  }

  /**
   * Send an event: a `CustomEvent` of the type with `detail`, dispatched on the next turn of the event loop.
   * @param type The event's name
   * @param detail What the event carries (optional)
   */
  emit (type: string, detail?: unknown): void {
    setTimeout(() => this.dispatchEvent(new CustomEvent(type, { detail })), 0)
  }

  /**
   * Add a scene with the given name, taking it from the container it was in.
   * @param name The name to give the scene
   * @param scene The scene
   * @returns The scene
   */
  addScene<S extends Scene> (name: string, scene: S): S {
    if (scene.parent && scene.name !== undefined) scene.parent.removeScene(scene.name)
    this._scenes[name] = scene
    scene.name = name
    scene.parent = this
    this._sceneOrder = this._sceneOrderMap = null
    return scene
  }

  /**
   * Remove the scene with the given name.
   * @param name The scene's name
   */
  removeScene (name: string): void {
    delete this._scenes[name]
    this._sceneOrder = this._sceneOrderMap = null
  }

  /**
   * The scene with the given name.
   * @param name The scene's name
   * @returns
   * @throws 'Scene not found: <name>' if there is none
   */
  getScene (name: string): Scene {
    if (!this._scenes[name]) throw new Error('Scene not found: ' + name)
    return this._scenes[name]
  }

  /**
   * Draw the scenes in `z` order.
   * @param context The context in which to draw
   * @param z If given, only the scenes at this `z` (optional)
   */
  drawScenes (context: CanvasRenderingContext2D, z: number | null = null): void {
    if (!this._sceneOrder) this.sortScenesZ()
    if (z === null) {
      for (const scene of this._sceneOrder ?? []) scene.draw(context)
    } else {
      for (const scene of this._sceneOrderMap?.[z] ?? []) scene.draw(context)
    }
  }

  /**
   * The scenes at a `z`.
   * @param z The layer
   * @returns
   */
  getScenesAtLayer (z: number): Scene[] {
    if (!this._sceneOrder) this.sortScenesZ()
    return this._sceneOrderMap?.[z] ?? []
  }

  /**
   * Work out the drawing order of the scenes by their `z`, for [drawScenes()]{@link Container#drawScenes} and
   * [getScenesAtLayer()]{@link Container#getScenesAtLayer}. It is worked out again when a scene is added or
   * removed; call it after changing a scene's `z`.
   */
  sortScenesZ (): void {
    const order = Util.sortBy(Object.values(this._scenes), 'z')
    const map: Record<number, Scene[]> = {}
    for (const scene of order) {
      map[scene.z] = map[scene.z] || []
      map[scene.z].push(scene)
    }
    this._sceneOrder = order
    this._sceneOrderMap = map
  }

  /**
   * Advance the animations of every scene by the given game time, by calling its `animate`.
   * @param ms Milliseconds of game time
   */
  animateScenes (ms: number): void {
    for (const scene of Object.values(this._scenes)) {
      if (scene.animate) scene.animate(ms)
    }
  }

  /**
   * Add an entity with the given name, taking it from the container it was in.
   * @param name The name to give the entity
   * @param entity The entity
   * @returns The entity
   */
  addEntity<E extends Entity> (name: string, entity: E): E {
    if (entity.parent && entity.name !== undefined) entity.parent.removeEntity(entity.name)
    this._entities[name] = entity
    entity.name = name
    entity.parent = this
    return entity
  }

  /**
   * Remove the entity with the given name.
   * @param name The entity's name
   */
  removeEntity (name: string): void {
    delete this._entities[name]
  }

  /**
   * The entity with the given name.
   * @param name The entity's name
   * @returns
   * @throws 'Entity not found: <name>' if there is none
   */
  getEntity (name: string): Entity {
    if (!this._entities[name]) throw new Error('Entity not found: ' + name)
    return this._entities[name]
  }

  /**
   * The entities in drawing order: by `z`, or in depth order when `perspectiveMode` is `PERSPECTIVE_DEPTH` (by
   * `y`, which is where an entity stands, plus its `sortOffset` if it has one, then by `elevation`). Entities that
   * tie keep the order they were added in; a small negative `sortOffset` puts an entity behind others at its
   * depth, as a lift car behind its rider.
   * @returns
   */
  sortedEntities (): Entity[] {
    const entities = Object.values(this._entities)
    if (this.perspectiveMode === Container.PERSPECTIVE_DEPTH) {
      return entities.sort((a, b) => ((a.y + (a.sortOffset || 0)) - (b.y + (b.sortOffset || 0))) || ((a.elevation || 0) - (b.elevation || 0)))
    }
    return entities.sort((a, b) => a.z - b.z)
  }

  /**
   * Draw the entities in order (see [sortedEntities()]{@link Container#sortedEntities}).
   * @param context The context in which to draw
   */
  drawEntities (context: CanvasRenderingContext2D): void {
    for (const entity of this.sortedEntities()) entity.draw(context)
  }

  /**
   * A point of the parent's coordinates in this container's own: its position, scale and rotation undone.
   * @param x
   * @param y
   * @returns [x, y]
   */
  toLocal (x: number, y: number): [number, number] {
    const dx = (x - this.x) / this.scale
    const dy = (y - this.y) / this.scale
    if (!this.rotate) return [dx, dy]
    const cos = Math.cos(this.rotate)
    const sin = Math.sin(this.rotate)
    return [cos * dx + sin * dy, cos * dy - sin * dx]
  }

  /**
   * The entity on top at a point, as it was drawn: among the entities, their children and those of the scenes, what is
   * drawn last is found first. What is not drawn (not `visible`, or at an `alpha` of 0) is not found. Whether the point
   * is on an entity is for its [contains()]{@link Entity#contains} to say.
   * @param x The point in this container's coordinates; for the engine, `mouseX`
   * @param y
   * @param accept Says whether an entity counts; where one does not, what is under it is looked at (optional)
   * @returns The entity, or null
   */
  entityAt (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    return this._amongEntities(x, y, accept) || this._amongScenes(x, y, accept)
  }

  _amongEntities (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    for (const entity of this.sortedEntities().reverse()) {
      const found = entity.entityAt(...entity.toLocal(x, y), accept)
      if (found) return found
    }
    return null
  }

  _amongScenes (x: number, y: number, accept?: (entity: Entity) => boolean): Entity | null {
    if (!this._sceneOrder) this.sortScenesZ()
    for (const scene of [...this._sceneOrder ?? []].reverse()) {
      const found = scene.entityAt(...scene.toLocal(x, y), accept)
      if (found) return found
    }
    return null
  }

  /**
   * Advance the animations of every entity by the given game time, by calling its `animate`.
   * @param ms Milliseconds of game time
   */
  animateEntities (ms: number): void {
    for (const entity of Object.values(this._entities)) {
      if (entity.animate) entity.animate(ms)
    }
  }
}

interface Container {
  /** Whether it and its children are drawn (an interface member, so a subclass may make it an accessor). */
  visible: boolean
}

/** The options of a {@link Container}. */
export interface ContainerOptions {
  x?: number
  y?: number
  z?: number
  scale?: number
  rotate?: number
  visible?: boolean
  parent?: Container | null
}

export default Container
