// An asteroid of the belt: where it is and how it drifts, its name, its ore deposits, who holds it, and its
// surface. A colony on it (the player's or an alien's) is its Colony.

import { Surface } from './Surface.js'
import { Colony } from './Colony.js'

export class Asteroid {
  /**
   * @param {object} options
   * @param {number} options.slot Its place among the belt's 24 (which fixes its surface)
   * @param {number} options.number Its number 0-23 (its size and picture), unique in the belt
   * @param {string} options.name
   * @param {number} options.x
   * @param {number} options.y
   * @param {number} options.direction One of the 24 directions
   * @param {number[]} options.velocity The direction's step, in 256ths of a pixel
   * @param {number} options.speed Steps a move less one; -1 stationary
   * @param {number} options.radiusSquared
   * @param {number[]} options.deposits Each ore's deposit
   * @param {Surface} options.surface
   */
  constructor ({ slot, number, name, x, y, direction, velocity, speed, radiusSquared, deposits, surface }) {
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
    /** 'none', 'player' (a corporation's) or 'alien'. */
    this.owner = 'none'
    /** The corporation's seat when it is a player's, else 0. */
    this.corporation = 0
    /** The seats of the corporations that know it (shown in their sector), that surveyed it, that spy on it. */
    this.knownTo = []
    this.surveyedBy = []
    this.spiedBy = []
    /** Its gravity nullifier is on: it holds itself and its neighbours. */
    this.nullifier = false
    /** Held still by a nullifier (worked out each round). */
    this.held = false
    /** Steered by its own engines (an alien's), never held. */
    this.engines = false
    /** Frozen by a stasis missile. */
    this.stasis = false
    /** A cloak generator in orbit (the Swixarans' outposts): while one stands their home stays hidden. */
    this.cloakGenerator = false
    /** Warned of a collision this round. */
    this.warned = false
    this.radiation = 0
    /** A virus outbreak. */
    this.virus = false
    /** The colony on it, or null. */
    this.colony = null
  }

  /** Whether a corporation (its seat) knows it. */
  knownBy (seat) {
    return this.knownTo.includes(seat)
  }

  /** A corporation comes to know it. */
  learn (seat) {
    if (seat && !this.knownTo.includes(seat)) this.knownTo.push(seat)
  }

  /** Whether a corporation has its survey (its own asteroids it always has). */
  surveyedFor (seat) {
    return this.surveyedBy.includes(seat) || (this.owner === 'player' && this.corporation === seat)
  }

  /** Whether it is another corporation's than this seat's. */
  rivalOf (seat) {
    return this.owner === 'player' && this.corporation !== seat
  }

  get stationary () {
    return this.speed < 0
  }

  /** Whether it moves this round: not stationary, frozen nor held. */
  get drifting () {
    return !this.stationary && !this.stasis && !this.held
  }

  /** A new course: a direction and its step, and a speed. */
  steer (direction, velocity, speed) {
    this.direction = direction
    this.velocity = velocity.slice()
    this.speed = speed
  }

  /** One step along its course, the fractions carrying into whole pixels. */
  step () {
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

  save () {
    const out = Object.assign({}, this)
    out.surface = this.surface.save()
    out.colony = this.colony ? this.colony.save() : null
    return out
  }

  /** A saved asteroid, its surface's tile kinds and the catalogue its colony uses. */
  static load (saved, kinds, catalogue) {
    const a = new Asteroid(Object.assign({}, saved, { surface: null }))
    Object.assign(a, saved)
    // Saved before the seats: what the one player knew, surveyed and spied on is the first seat's
    if ('known' in saved) {
      delete a.known
      delete a.surveyed
      a.knownTo = saved.known ? [1] : []
      a.surveyedBy = saved.surveyed ? [1] : []
      a.spiedBy = saved.spySatellites ? [1] : []
      if (a.owner === 'player') a.corporation = 1
    }
    a.surface = Surface.load(saved.surface, kinds)
    a.colony = saved.colony ? Colony.load(saved.colony, catalogue) : null
    return a
  }
}
