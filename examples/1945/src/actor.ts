import { Entity } from '../../../index.ts'
import type Scene from '../../../lib/Scene.ts'
import type Sheet from '../../../lib/Sheet.ts'
import type { Tile } from '../../../lib/types.ts'
import type { Game1945 } from './main.ts'
import type { PickupType } from './types.ts'

/**
 * An Actor is a game object: a Tenkai Entity plus the state the game needs to move it and collide it.
 * Its sheet is anchored at the centre, so the actor's position is the middle of the sprite and it rotates
 * about it.
 */
class Actor {
  declare game: Game1945
  declare layer: Scene
  declare scale: number
  declare width: number
  declare height: number
  declare vx: number
  declare vy: number
  declare hw: number
  declare hh: number
  declare hp: number
  declare points: number
  declare targetable: boolean
  declare age: number
  declare dead: boolean
  declare cullTop: number
  declare think: ((actor: Actor, dt: number) => void) | null
  declare entity: Entity
  /** What a pick-up gives, or what an enemy drops when killed */
  declare type?: PickupType
  declare drop?: PickupType
  /** An enemy's hit-flash silhouette */
  declare flash?: Entity
  /** Behaviour state of the enemies' think functions */
  declare turned?: boolean
  declare fireIn?: number
  declare forward?: boolean

  constructor (game: Game1945, layer: Scene, sheet: Sheet, options: ActorOptions = {}) {
    this.game = game
    this.layer = layer

    // Drawn size in pixels
    this.scale = options.scale || 1
    this.width = sheet.tileWidth * this.scale
    this.height = sheet.tileHeight * this.scale

    // Velocity in pixels per second; angle in radians, 0 facing up the screen
    this.vx = options.vx || 0
    this.vy = options.vy || 0

    // Hitbox half extents. Smaller than the sprite by default so near misses feel fair.
    this.hw = (options.hitWidth || this.width * 0.6) / 2
    this.hh = (options.hitHeight || this.height * 0.6) / 2

    this.hp = options.hp || 1
    this.points = options.points || 0
    this.targetable = true
    this.age = 0
    this.dead = false

    // How far above the top of the screen the actor may be before it is removed. Enemies enter from above.
    this.cullTop = options.cullTop === undefined ? 400 : options.cullTop

    // Optional per-step behaviour: think(actor, dt)
    this.think = options.think || null

    this.entity = layer.addEntity('actor' + (game.nextId++), new Entity({
      sheet,
      tile: options.tile || [0, 0],
      x: options.x || 0,
      y: options.y || 0,
      z: options.z || 0,
      scale: this.scale,
      rotate: options.angle || 0
    }))
  }

  // Position and angle live on the entity
  get x (): number { return this.entity.x }
  set x (v: number) { this.entity.x = v }
  get y (): number { return this.entity.y }
  set y (v: number) { this.entity.y = v }
  get angle (): number { return this.entity.rotate }
  set angle (v: number) { this.entity.rotate = v }

  /**
   * Play one of the sheet's clips. onComplete is called once a clip that does not loop has finished, unless
   * the actor has gone.
   */
  play (clip: string, onComplete?: () => void): void {
    this.entity.play(clip, { onComplete: () => { if (!this.dead && onComplete) onComplete() } })
  }

  /** Point the actor along its velocity. */
  faceVelocity (): void {
    if (this.vx || this.vy) this.angle = Math.atan2(this.vx, -this.vy)
  }

  overlaps (other: Actor): boolean {
    return Math.abs(this.x - other.x) < this.hw + other.hw && Math.abs(this.y - other.y) < this.hh + other.hh
  }

  remove (): void {
    if (this.dead) return
    this.dead = true
    if (this.entity.name !== undefined) this.layer.removeEntity(this.entity.name)
  }
}

/** The options of an {@link Actor}. */
export interface ActorOptions {
  /** Drawn size as a multiple of the tile (optional, default 1) */
  scale?: number
  /** Velocity in pixels per second (optional, default 0) */
  vx?: number
  vy?: number
  /** Hitbox size in pixels (optional, default 0.6 of the drawn size) */
  hitWidth?: number
  hitHeight?: number
  hp?: number
  points?: number
  /** How far above the screen it may go before it is removed (optional, default 400) */
  cullTop?: number
  /** Per-step behaviour, as `think(actor, dt)` (optional) */
  think?: ((actor: Actor, dt: number) => void) | null
  tile?: Tile
  x?: number
  y?: number
  z?: number
  /** Radians, 0 facing up the screen (optional, default 0) */
  angle?: number
  /** What an enemy drops when killed (optional) */
  drop?: PickupType
}

export default Actor
