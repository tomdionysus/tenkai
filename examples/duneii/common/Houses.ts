// The houses in the battle, by number: an agent, so their credits and power are sent with the state.

import { House } from './House.ts'
import type { HouseSnapshot } from './types.ts'

export class Houses {
  declare byNumber: Map<number, House>

  constructor (houses: House[] = []) {
    this.byNumber = new Map()
    for (const h of houses) this.add(h)
  }

  add (house: House): House {
    this.byNumber.set(house.number, house)
    return house
  }

  get (number: number): House | undefined {
    return this.byNumber.get(number)
  }

  all (): House[] {
    return [...this.byNumber.values()]
  }

  static get ATREIDES () { return 1 }
  static get FREMEN () { return 3 }

  /** Whether two houses are allies: the same house, or houses on one team. */
  allied (a: number, b: number): boolean {
    if (a === b) return true
    const ha = this.get(a)
    const hb = this.get(b)
    return !!ha && !!hb && ha.team === hb.team
  }

  /**
   * The original's sides for a single player's battle (OpenDUNE's House_AreAllied): the player's house on one
   * team, the houses under the computer rules on the other, and the Fremen with the Atreides.
   */
  campaignTeams (): void {
    for (const h of this.all()) h.team = h.computerRules ? 2 : 1
    const fremen = this.get(Houses.FREMEN)
    const atreides = this.get(Houses.ATREIDES)
    if (fremen && atreides) fremen.team = atreides.team
  }

  /** Whether a house is played under the original's computer rules (whoever plays it). */
  computerRules (number: number): boolean {
    const h = this.get(number)
    return !h || h.computerRules
  }

  /** The house a player plays, or undefined. */
  ofPlayer (player: number): House | undefined {
    return this.all().find((h) => h.player === player)
  }

  tick (): void {}

  snapshot (): Record<string, HouseSnapshot> {
    const out: Record<string, HouseSnapshot> = {}
    for (const h of this.all()) out[h.number] = h.snapshot()
    return out
  }

  restore (s: Record<string, HouseSnapshot>): void {

    this.byNumber.clear()
    for (const k of Object.keys(s)) {
      const h = new House(s[k])
      h.restore(s[k])
      this.add(h)
    }
  }
}
