// An asteroid of the belt: where it is and how it drifts, its name, its ore deposits, who holds it, and its
// surface. A colony on it (the player's or an alien's) is its Colony.

import { Surface } from './Surface.ts'
import type { SurfaceSave } from './Surface.ts'
import { Colony } from './Colony.ts'
import type { ColonySave } from './Colony.ts'
import type { Catalogue } from '../../common/Catalogue.ts'
import type { AsteroidOwner, Cell, TileKinds } from '../../common/types.ts'

/** The options of an {@link Asteroid}. */
export interface AsteroidOptions {
  slot: number
  number: number
  name: string
  x: number
  y: number
  direction: number
  velocity: number[]
  speed: number
  radiusSquared: number
  deposits: number[]
  surface: Surface
}

/**
 * An asteroid as saved: its fields, its surface and colony saved. A game saved before the seats has `known` and
 * `surveyed` (the one player's) in place of the seats that know and surveyed it.
 */
export type AsteroidSave = Omit<{ [K in keyof Asteroid as Asteroid[K] extends Function ? never : K]: Asteroid[K] }, 'surface' | 'colony' | 'stationary' | 'drifting'> & {
  surface: SurfaceSave
  colony: ColonySave | null
  known?: boolean
  surveyed?: boolean
}

/** An asteroid with a colony on it. */
export type ColonyAsteroid = Asteroid & { colony: Colony }

export class Asteroid {
  declare slot: number
  declare number: number
  declare name: string
  declare x: number
  declare y: number
  /** The fractions of a pixel moved, in 256ths. */
  declare fx: number
  declare fy: number
  declare direction: number
  declare velocity: number[]
  declare speed: number
  declare radiusSquared: number
  declare deposits: number[]
  declare surface: Surface
  /** 'none', 'player' (a corporation's) or 'alien'. */
  declare owner: AsteroidOwner
  /** The corporation's seat when it is a player's, else 0. */
  declare corporation: number
  /** The seats of the corporations that know it (shown in their sector), that surveyed it, that spy on it. */
  declare knownTo: number[]
  declare surveyedBy: number[]
  declare spiedBy: number[]
  /** Its gravity nullifier is on: it holds itself and its neighbours. */
  declare nullifier: boolean
  /** Held still by a nullifier (worked out each round). */
  declare held: boolean
  /** Steered by its own engines (an alien's), never held. */
  declare engines: boolean
  /** Frozen by a stasis missile. */
  declare stasis: boolean
  /** A cloak generator in orbit (the Swixarans' outposts): while one stands their home stays hidden. */
  declare cloakGenerator: boolean
  /** Warned of a collision this round. */
  declare warned: boolean
  declare radiation: number
  /** A virus outbreak. */
  declare virus: boolean
  /** The colony on it, or null. */
  declare colony: Colony | null
  /** Spy satellites over it. */
  declare spySatellites?: number
  /** Intelligence reports asked on it. */
  declare attention?: number
  /** A space dock in orbit. */
  declare spaceDock?: boolean
  /** Known to the aliens. */
  declare knownToAliens?: boolean
  /** The ore virus: its cells, whether it is neutralised. */
  declare oreVirus?: boolean
  declare virusCells?: Cell[]
  declare neutralised?: boolean
  /** The Rigellians invade it. */
  declare invading?: boolean
  /** The aliens' large ship came to it. */
  declare specialShip?: boolean
  /** A corporation's first asteroid. */
  declare home?: boolean
  /** The aliens' main asteroid (an outpost's is not). */
  declare main?: boolean
  /** The Tylarans' moving base. */
  declare movingBase?: boolean

  /**
   * @param options
   * @param options.slot Its place among the belt's 24 (which fixes its surface)
   * @param options.number Its number 0-23 (its size and picture), unique in the belt
   * @param options.name
   * @param options.x
   * @param options.y
   * @param options.direction One of the 24 directions
   * @param options.velocity The direction's step, in 256ths of a pixel
   * @param options.speed Steps a move less one; -1 stationary
   * @param options.radiusSquared
   * @param options.deposits Each ore's deposit
   * @param options.surface
   */
  constructor ({ slot, number, name, x, y, direction, velocity, speed, radiusSquared, deposits, surface }: AsteroidOptions) {
    this.slot = slot
    this.number = number
    this.name = name
    this.x = x
    this.y = y
    this.fx = 0
    this.fy = 0
    this.direction = direction
    this.velocity = velocity.slice()
    this.speed = speed
    this.radiusSquared = radiusSquared
    this.deposits = deposits.slice()
    this.surface = surface
    this.owner = 'none'
    this.corporation = 0
    this.knownTo = []
    this.surveyedBy = []
    this.spiedBy = []
    this.nullifier = false
    this.held = false
    this.engines = false
    this.stasis = false
    this.cloakGenerator = false
    this.warned = false
    this.radiation = 0
    this.virus = false
    this.colony = null
  }

  /** Whether a corporation (its seat) knows it. */
  knownBy (seat: number): boolean {
    return this.knownTo.includes(seat)
  }

  /** A corporation comes to know it. */
  learn (seat: number): void {
    if (seat && !this.knownTo.includes(seat)) this.knownTo.push(seat)
  }

  /** Whether a corporation has its survey (its own asteroids it always has). */
  surveyedFor (seat: number): boolean {
    return this.surveyedBy.includes(seat) || (this.owner === 'player' && this.corporation === seat)
  }

  /** Whether it is another corporation's than this seat's. */
  rivalOf (seat: number): boolean {
    return this.owner === 'player' && this.corporation !== seat
  }

  get stationary (): boolean {
    return this.speed < 0
  }

  /** Whether it moves this round: not stationary, frozen nor held. */
  get drifting (): boolean {
    return !this.stationary && !this.stasis && !this.held
  }

  /** A new course: a direction and its step, and a speed. */
  steer (direction: number, velocity: number[], speed: number): void {
    this.direction = direction
    this.velocity = velocity.slice()
    this.speed = speed
  }

  /** One step along its course, the fractions carrying into whole pixels. */
  step (): void {
    this.fx += this.velocity[0]
    if (this.fx < 0) {
      this.fx += 256
      this.x--
    } else if (this.fx >= 256) {
      this.fx -= 256
      this.x++
    }
    this.fy += this.velocity[1]
    if (this.fy < 0) {
      this.fy += 256
      this.y--
    } else if (this.fy >= 256) {
      this.fy -= 256
      this.y++
    }
  }

  save (): AsteroidSave {
    return Object.assign({}, this, { surface: this.surface.save(), colony: this.colony ? this.colony.save() : null })
  }

  /** A saved asteroid, its surface's tile kinds and the catalogue its colony uses. */
  static load (saved: AsteroidSave, kinds: TileKinds, catalogue: Catalogue): Asteroid {
    const surface = Surface.load(saved.surface, kinds)
    const a = new Asteroid(Object.assign({}, saved, { surface }))
    const loaded = Object.assign(a, saved)
    // Saved before the seats: what the one player knew, surveyed and spied on is the first seat's
    if ('known' in saved) {
      delete loaded.known
      delete loaded.surveyed
      a.knownTo = saved.known ? [1] : []
      a.surveyedBy = saved.surveyed ? [1] : []
      a.spiedBy = saved.spySatellites ? [1] : []
      if (a.owner === 'player') a.corporation = 1
    }
    a.surface = surface
    a.colony = saved.colony ? Colony.load(saved.colony, catalogue) : null
    return a
  }
}
