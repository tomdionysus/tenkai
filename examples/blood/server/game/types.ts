// The server's own shapes: the map's records as a level keeps them live (Blood's type and flags beside Build's
// fields, and what the game marks on them).
import type { Sector, Sprite, Wall } from '../../formats/map.ts'
import type { ThingState } from './things.ts'

/** A sector in play: Blood's type is its lotag */
export interface LevelSector extends Sector {
  type: number
}

/** A wall in play: Blood's type is its lotag */
export interface LevelWall extends Wall {
  type: number
}

/** A sprite in play: its index, Blood's type (the lotag) and flags (the hitag), and what the game marks on it */
export interface LevelSprite extends Sprite {
  index: number
  type: number
  flags: number
  /** Where its getzrange last found its floor (16384 + sector, 49152 + sprite) */
  florhit?: number
  /** A count of the status changes posted for it (an effect's, so a stale one is passed over) */
  posted?: number
  /** A pickup a player dropped on dying (it does not come back) */
  dropped?: boolean
  /** Sent to the clients even while it is invisible */
  always?: boolean
  /** A dead dude's gib object, waiting for its body (Things.bodyToGib, taken up by Things.body) */
  deathGib?: ThingState
  /** It has made its splash, falling into water */
  splashed?: boolean
}

/** A thing that moveDude moves (a player or a monster): its sprite, and what the move found and does */
export interface Mover {
  sprite: LevelSprite
  /** A player's floor test reaches further */
  player?: boolean
  /** Its air drag taken already this tick */
  dragged?: boolean
  /** Whether gravity pulls it (default: its sprite's flags say) */
  gravity?: boolean
  /** The sectors it left and entered by its move */
  changedSector?: { from: number, to: number } | null
  wallHit?: number
  floorHit?: number
  ceilHit?: number
  /** The landing's force, or 0 */
  landed?: number
  falling?: boolean
  /** How far above its floor its bottom is (>> 8: Blood's xsprite height) */
  height?: number
  floorZ?: number
  ceilZ?: number
  hitWall?: (nWall: number) => void
  hitSprite?: (nSprite: number) => void
  linked? (type: number): void
  onLand? (force: number, falling: boolean): void
}

/** An aim: a direction (x and y 14 bits, z per 16384 of them) */
export interface AimVector {
  dx: number
  dy: number
  dz: number
}

/** Something a sound comes from: a sprite, or a place */
export interface SoundSource {
  x: number
  y: number
  z: number
  index?: number
  sectnum?: number
}
