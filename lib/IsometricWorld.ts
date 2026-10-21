/**
 * An IsometricWorld is the game's model of a 3D space, kept apart from how it is drawn: where things can
 * stand and move, what is in the way, and which part of the world a point is in. Positions are world
 * coordinates (x, y, and z for height), as an {@link IsometricProjection} uses; an {@link IsometricScene}
 * shows the world, but game logic only needs this.
 *
 * It holds three kinds of thing:
 *
 * - **Regions**: named boxes, such as the rooms and corridors of a station or the decks of a ship. A point is
 *   in the first region whose box contains it. Regions also scope colliders, so a large world stays fast.
 * - **Colliders**: boxes with a `type`, such as walls, doors, lifts or consoles. A move into one is decided by
 *   the handler for its type (see [on()]{@link IsometricWorld#on}); without a handler, it blocks.
 * - **Bodies**: things that move, each with a size, that block one another.
 *
 * Boxes include their low edges and exclude their high ones: x from `x0` up to but not including `x1`. A box
 * without `z0` and `z1` spans every height.
 *
 * @example
const world = new IsometricWorld()
world.addRegion({ name: 'bridge', x0: 0, x1: 200, y0: 0, y1: 120, z0: 0, z1: 100 })
world.addCollider({ region: 'bridge', x0: 0, x1: 200, y0: 0, y1: 8, type: 'wall' })
world.addCollider({ region: 'bridge', x0: 90, x1: 110, y0: 110, y1: 120, type: 'door', to: 'corridor' })
world.on('door', (body, door) => door.open)          // passable only when open

const officer = world.addBody({ x: 100, y: 60, z: 0, size: [8, 8, 32] })
const result = world.move(officer, 0, -4, 0)          // { moved: true } or { moved: false, collider, body }
 */
class IsometricWorld {
  declare firstCollider: boolean
  declare regions: Region[]
  declare bodies: Body[]
  declare _colliders: Map<string | null, Collider[]>
  declare _handlers: Record<string, MoveRule>

  /**
   * @param options
   * @param options.firstCollider Only the first collider (in the order added) at a point decides a
   *   move, as in games that look rectangles up in a list and stop at the first that holds the point; by
   *   default every collider there must allow it (optional, default false)
   */
  constructor (options: IsometricWorldOptions = {}) {
    this.firstCollider = !!options.firstCollider
    this.regions = []
    this.bodies = []
    this._colliders = new Map() // region name (or null, for colliders in no region) -> list
    this._handlers = {}
  }

  // Regions

  /**
   * Add a region.
   * @param region `{ name, x0, x1, y0, y1, z0, z1 }` and anything else the game wants to keep
   * @returns The region
   */
  addRegion<R extends Region> (region: R): R {
    this.regions.push(region)
    return region
  }

  /**
   * The region containing a point: the first added that does.
   * @param x
   * @param y
   * @param z (optional; without it, height is ignored)
   */
  regionAt (x: number, y: number, z?: number): Region | null {
    for (var r of this.regions) if (IsometricWorld.contains(r, x, y, z)) return r
    return null
  }

  // Colliders

  /**
   * Add a collider.
   * @param collider `{ x0, x1, y0, y1, z0, z1, type, region }` and anything else the game wants to
   * keep. `region` is the name of the region it belongs to: only bodies in that region meet it. Leave it out
   * for colliders that apply everywhere.
   * @returns The collider
   */
  addCollider<C extends Collider> (collider: C): C {
    var key = collider.region === undefined ? null : collider.region
    if (!this._colliders.has(key)) this._colliders.set(key, [])
    this._colliders.get(key)!.push(collider)
    return collider
  }

  /** Every collider, in the order added within each region. */
  get colliders (): Collider[] {
    return ([] as Collider[]).concat(...this._colliders.values())
  }

  /**
   * The colliders belonging to a region (given as a region or its name), in the order added; with `true` as
   * the second argument, followed by those in no region. For tests other than a point, such as a shot's path.
   * @param region
   * @param withUnscoped Include colliders in no region (optional, default false)
   */
  collidersIn (region: Region | string | null | undefined, withUnscoped = false): Collider[] {
    var name = region && typeof region === 'object' ? region.name : region
    var own = this._colliders.get(name === undefined ? null : name) || []
    return withUnscoped && name !== null && name !== undefined ? own.concat(this._colliders.get(null) || []) : own.slice()
  }

  /**
   * The colliders containing a point, in the order they were added: those of the region the point is in
   * (or of `region`, if given), then those in no region.
   * @param x
   * @param y
   * @param z (optional)
   * @param region The region to look in, or its name (optional, default the point's)
   */
  collidersAt (x: number, y: number, z?: number, region?: Region | string | null): Collider[] {
    if (region === undefined) region = this.regionAt(x, y, z)
    var name = region && typeof region === 'object' ? region.name : region
    var out: Collider[] = []
    for (var key of name !== null && name !== undefined ? [name, null] : [null]) {
      for (var c of this._colliders.get(key) || []) if (IsometricWorld.contains(c, x, y, z)) out.push(c)
    }
    return out
  }

  /**
   * Decide what happens when something moves into a collider of a type: `fn(body, collider, world, to)`
   * returns true to let the move happen, false to stop it. It may also change the body or the world: open a
   * door, start a lift, move the body somewhere else. `to` is the position being moved to, `{ x, y, z }`.
   * Without a handler, a collider blocks.
   * @param type
   * @param fn
   */
  on (type: string, fn: MoveRule): void {
    this._handlers[type] = fn
  }

  // Bodies

  /**
   * Add a moving body.
   * @param body `{ x, y, z, size: [sx, sy, sz] }` and anything else the game wants to keep, such as
   * the entity that shows it. The body's box is centred on x and y and stands on z.
   * @returns The body
   */
  addBody<B extends BodyOptions> (body: B): B & Body {
    if (body.z === undefined) body.z = 0
    if (!body.size) body.size = [0, 0, 0]
    if (body.solid === undefined) body.solid = true
    this.bodies.push(body as B & Body)
    return body as B & Body
  }

  /** Remove a body. */
  removeBody (body: Body): void {
    var i = this.bodies.indexOf(body)
    if (i >= 0) this.bodies.splice(i, 1)
  }

  /**
   * The solid bodies, other than `body`, whose boxes would overlap `body`'s at a position.
   * @param body
   * @param x
   * @param y
   * @param z
   */
  bodiesAt (body: Body, x: number, y: number, z: number): Body[] {
    var out: Body[] = []
    var [sx, sy, sz] = body.size
    for (var o of this.bodies) {
      if (o === body || !o.solid) continue
      var [ox, oy, oz] = o.size
      if (Math.abs(o.x - x) * 2 < sx + ox && Math.abs(o.y - y) * 2 < sy + oy && z < o.z + oz && o.z < z + sz) out.push(o)
    }
    return out
  }

  /**
   * Move a body by (dx, dy, dz) if it may go there. The colliders at the new position (in the region of the
   * new position) are asked in turn, through their types' handlers; then other bodies. The move happens only
   * if nothing stops it. A body this one overlaps already stops it only from coming closer, so the two can part.
   * @param body
   * @param dx
   * @param dy
   * @param dz (optional, default 0)
   * What happened: when stopped, the collider or body that stopped it. `region` is the body's region after.
   */
  move (body: Body, dx: number, dy: number, dz = 0): MoveResult {
    var to = { x: body.x + dx, y: body.y + dy, z: body.z + dz }
    var region = this.regionAt(to.x, to.y, to.z)
    for (var c of this.collidersAt(to.x, to.y, to.z, region)) {
      var fn = this._handlers[String(c.type)]
      if (!fn || !fn(body, c, this, to)) return { moved: false, collider: c, region: this.regionAt(body.x, body.y, body.z) }
      if (this.firstCollider) break
    }
    if (body.solid) {
      // A body this one overlaps already (put down on top of it, say) stops it only from coming closer, so the
      // two can part
      var here = this.bodiesAt(body, body.x, body.y, body.z)
      var near = (o: Body, p: { x: number, y: number, z: number }): number => Math.abs(o.x - p.x) + Math.abs(o.y - p.y) + Math.abs(o.z - p.z)
      var others = this.bodiesAt(body, to.x, to.y, to.z).filter((o) => here.indexOf(o) < 0 || near(o, to) < near(o, body))
      if (others.length) return { moved: false, blocker: others[0], region: this.regionAt(body.x, body.y, body.z) }
    }
    body.x = to.x
    body.y = to.y
    body.z = to.z
    return { moved: true, region }
  }

  /**
   * Whether a box contains a point. Low edges are inside, high edges outside; a box without `z0` and `z1`
   * spans every height, and a point without z matches any box's height.
   * @param box `{ x0, x1, y0, y1, z0, z1 }`
   * @param x
   * @param y
   * @param z (optional)
   */
  static contains (box: WorldBox, x: number, y: number, z?: number): boolean {
    if (x < box.x0 || x >= box.x1 || y < box.y0 || y >= box.y1) return false
    if (z === undefined || box.z0 === undefined) return true
    return z >= box.z0 && z < box.z1!
  }
}

/** A box of the world. Low edges are inside, high edges outside; without `z0` and `z1` it spans every height. */
export interface WorldBox {
  x0: number
  x1: number
  y0: number
  y1: number
  z0?: number
  z1?: number
}

/** A named box of the world, such as a room; anything else on it is the game's own. */
export interface Region extends WorldBox {
  name: string
  [property: string]: unknown
}

/**
 * A box that a move into is decided by the rule for its `type` (see {@link IsometricWorld#on}), met only by bodies
 * in its `region` if it has one; anything else on it is the game's own.
 */
export interface Collider extends WorldBox {
  type?: string
  region?: string
  [property: string]: unknown
}

/** A body as given to {@link IsometricWorld#addBody}: its box centred on x and y, standing on z. */
export interface BodyOptions {
  x: number
  y: number
  z?: number
  /** `[sx, sy, sz]` (default all 0). */
  size?: [number, number, number]
  /** Whether it blocks other bodies (default true). */
  solid?: boolean
  [property: string]: unknown
}

/** A thing that moves in an {@link IsometricWorld}. */
export interface Body extends BodyOptions {
  z: number
  size: [number, number, number]
  solid: boolean
}

/**
 * The rule for moving into a collider of a type: true lets the move happen, false stops it. It may also change the
 * body or the world, or `to`, the position being moved to.
 */
export type MoveRule = (body: Body, collider: Collider, world: IsometricWorld, to: { x: number, y: number, z: number }) => boolean

/** What {@link IsometricWorld#move} did: when stopped, the collider or body that stopped it, and the region after. */
export interface MoveResult {
  moved: boolean
  collider?: Collider
  blocker?: Body
  region: Region | null
}

/** The options of an {@link IsometricWorld}. */
export interface IsometricWorldOptions {
  firstCollider?: boolean
}

export default IsometricWorld
