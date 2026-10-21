// The corporations in the belt, one a seat (1 the first player's, the next for each player who joined after): whose
// an asteroid, a ship, a fleet or a missile is (its `corporation`, a seat), which are still in, and the messages for
// one or for all. With one seat the belt is the original's single-player game.

import { Corporation } from './Corporation.ts'
import type { CorporationSave } from './Corporation.ts'

export class Corporations {
  /** By seat: the first is seat 1. */
  declare list: Corporation[]

  constructor () {
    /** By seat: the first is seat 1. */
    this.list = []
  }

  /** A new corporation in the next seat. */
  add (corporation: Corporation = new Corporation()): Corporation {
    corporation.seat = this.list.length + 1
    this.list.push(corporation)
    return corporation
  }

  get first (): Corporation | null {
    return this.list[0] || null
  }

  get count (): number {
    return this.list.length
  }

  /** Whether the belt has several seats (time is then never held). */
  get several (): boolean {
    return this.list.length > 1
  }

  /** The corporation in a seat, or null. */
  seat (seat: number): Corporation | null {
    return this.list[seat - 1] || null
  }

  /** Whose a thing of the corporations is (an asteroid, a ship, a fleet, a missile), or null. */
  of (thing: { corporation?: number | null } | null | undefined): Corporation | null {
    return thing && thing.corporation ? this.seat(thing.corporation) : null
  }

  /** The corporations still in the belt (not out), in seat order. */
  get in (): Corporation[] {
    return this.list.filter((c) => !c.out)
  }

  save (): CorporationSave[] {
    return this.list.map((c) => c.save())
  }

  load (saved: CorporationSave[]): void {
    this.list = saved.map((c, i) => Object.assign(Corporation.load(c), { seat: i + 1 }))
  }
}
