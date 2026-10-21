// The corporations in the belt, one a seat (1 the first player's, the next for each player who joined after): whose
// an asteroid, a ship, a fleet or a missile is (its `corporation`, a seat), which are still in, and the messages for
// one or for all. With one seat the belt is the original's single-player game.

import { Corporation } from './Corporation.js'

export class Corporations {
  constructor () {
    /** By seat: the first is seat 1. */
    this.list = []
  }

  /** A new corporation in the next seat. */
  add (corporation = new Corporation()) {
    corporation.seat = this.list.length + 1
    this.list.push(corporation)
    return corporation
  }

  get first () {
    return this.list[0] || null
  }

  get count () {
    return this.list.length
  }

  /** Whether the belt has several seats (time is then never held). */
  get several () {
    return this.list.length > 1
  }

  /** The corporation in a seat, or null. */
  seat (seat) {
    return this.list[seat - 1] || null
  }

  /** Whose a thing of the corporations is (an asteroid, a ship, a fleet, a missile), or null. */
  of (thing) {
    return thing && thing.corporation ? this.seat(thing.corporation) : null
  }

  /** The corporations still in the belt (not out), in seat order. */
  get in () {
    return this.list.filter((c) => !c.out)
  }

  save () {
    return this.list.map((c) => c.save())
  }

  load (saved) {
    this.list = saved.map((c, i) => Object.assign(Corporation.load(c), { seat: i + 1 }))
  }
}
