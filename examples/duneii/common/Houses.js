// The houses in the battle, by number: an agent, so their credits and power are sent with the state.

import { House } from './House.js'

export class Houses {
  constructor (houses = []) {
    this.byNumber = new Map()
    for (const h of houses) this.add(h)
  }

  add (house) {
    this.byNumber.set(house.number, house)
    return house
  }

  get (number) {
    return this.byNumber.get(number)
  }

  all () {
    return [...this.byNumber.values()]
  }

  static get ATREIDES () { return 1 }
  static get FREMEN () { return 3 }

  /** Whether two houses are allies: the same house, or houses on one team. */
  allied (a, b) {
    if (a === b) return true
    const ha = this.get(a)
    const hb = this.get(b)
    return !!ha && !!hb && ha.team === hb.team
  }

  /**
   * The original's sides for a single player's battle (OpenDUNE's House_AreAllied): the player's house on one
   * team, the houses under the computer rules on the other, and the Fremen with the Atreides.
   */
  campaignTeams () {
    for (const h of this.all()) h.team = h.computerRules ? 2 : 1
    const fremen = this.get(Houses.FREMEN)
    const atreides = this.get(Houses.ATREIDES)
    if (fremen && atreides) fremen.team = atreides.team
  }

  /** Whether a house is played under the original's computer rules (whoever plays it). */
  computerRules (number) {
    const h = this.get(number)
    return !h || h.computerRules
  }

  /** The house a player plays, or undefined. */
  ofPlayer (player) {
    return this.all().find((h) => h.player === player)
  }

  tick () {}

  snapshot () {
    const out = {}
    for (const h of this.all()) out[h.number] = h.snapshot()
    return out
  }

  restore (s) {
    this.byNumber.clear()
    for (const k of Object.keys(s)) {
      const h = new House(s[k])
      h.restore(s[k])
      this.add(h)
    }
  }
}
