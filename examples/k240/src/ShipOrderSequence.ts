// The orders typed into the ship orders window, as the original keeps them: up to three codes (1 PATROL ASTEROID, 2
// LAND ON SURFACE, 3 LAND IN HANGER, 4 JOIN FLEET, 5 GO TO, 6 GEOLOGICAL SURVEY, 7 SPY MISSION, 8 EXPLORE SPACE, 9
// START NEW COLONY, 10 RETURN TO, 11 GO TO SECTOR; each code's text is 173 + code), checked against the original's
// legal sequences after each icon. A survey, a spy mission or an exploration typed first gets its GO TO (or GO TO
// SECTOR) put before it and RETURN TO after it. JOIN FLEET pressed again steps the fleet's number. The sequence is
// made the server's 'ship' order, and read back from a ship's steps.

import type { ShipOrder, ShipOrdersView, ShipStep } from '../common/types.ts'

/** What an icon added asks for next: an asteroid, a sector, or nothing. */
export interface Added {
  pick: 'asteroid' | 'sector' | null
}

/** The server's 'ship' order for a sequence, without the ship. */
export type SequenceOrder = Pick<ShipOrder, 'then' | 'goTo' | 'returns' | 'sector' | 'fleet'>

export class ShipOrderSequence {
  declare codes: number[]
  declare fleet: number
  declare sector: number

  constructor () {
    this.clear()
  }

  /** The legal sequences (the original's table, in its order: a ship's script is its place in it). */
  static get LEGAL (): number[][] {
    return [[], [1], [2], [3], [4], [5], [5, 1], [5, 2], [5, 3], [5, 6, 10], [5, 7, 10], [11, 8, 10], [5, 9], [9]]
  }

  /** Each order icon's code. */
  static get ICONS (): Record<number, number> {
    return { 40: 1, 42: 2, 47: 3, 34: 4, 31: 5, 28: 6, 30: 7, 23: 8, 13: 9 }
  }

  static get TEXT (): number { return 173 }
  static get RETURN (): number { return 10 }
  static get SECTOR (): number { return 11 }

  clear (): void {
    this.codes = []
    this.fleet = 0
    this.sector = 0
  }

  static legal (codes: number[]): boolean {
    return ShipOrderSequence.LEGAL.some((l) => l.length === codes.length && l.every((c, i) => c === codes[i]))
  }

  /**
   * An order icon pressed: its code added if the sequence stays legal.
   * @returns null if refused (INVALID INSTRUCTION), else { pick: 'asteroid' | 'sector' | null }
   */
  add (icon: number): Added | null {
    const code = ShipOrderSequence.ICONS[icon]
    if (!code) return null
    if (code === 4) {
      if (this.codes.length && !(this.codes.length === 1 && this.codes[0] === 4)) return null
      this.fleet = this.codes.length ? (this.fleet % 8) + 1 : 1
      this.codes = [4]
      return { pick: null }
    }
    if (this.codes.length >= 3) return null
    const at = this.codes.length
    let next = this.codes.concat([code])
    if (code >= 6 && code <= 8) next.push(ShipOrderSequence.RETURN)
    if (next.length === 2 && next[1] === ShipOrderSequence.RETURN) next = [code === 8 ? ShipOrderSequence.SECTOR : 5].concat(next)
    if (!ShipOrderSequence.legal(next)) return null
    this.codes = next
    // The original looks at the code now where the icon's went: GO TO SECTOR asks for a sector, GO TO and the
    // missions after it for an asteroid
    const typed = next[at]
    if (typed === ShipOrderSequence.SECTOR) return { pick: 'sector' }
    if (typed >= 5 && typed <= 7) return { pick: 'asteroid' }
    return { pick: null }
  }

  /** The texts to show, one a row. */
  texts (): number[] {
    return this.codes.map((c) => ShipOrderSequence.TEXT + c)
  }

  /** Whether the destination asteroid is shown (after GO TO) and the return asteroid (after RETURN TO). */
  get goes (): boolean {
    return this.codes[0] === 5
  }

  get returns (): boolean {
    return this.codes[2] === ShipOrderSequence.RETURN
  }

  /** The server's order for the sequence ({ then, goTo, returns, sector, fleet } without the ship), or null. */
  order (destination: number | null): SequenceOrder | null {
    const c = this.codes
    const key = c.join(',')
    const goTo = c[0] === 5 ? destination : null
    switch (key) {
      case '1': return { then: 'patrol' }
      case '2': return { then: 'land' }
      case '3': return { then: 'hangar' }
      case '4': return { then: 'join', fleet: this.fleet || 1 }
      case '5': case '5,1': return { then: 'patrol', goTo }
      case '5,2': return { then: 'land', goTo }
      case '5,3': return { then: 'hangar', goTo }
      case '5,6,10': return { then: 'survey', goTo, returns: true }
      case '5,7,10': return { then: 'spy', goTo, returns: true }
      case '11,8,10': return { then: 'explore', sector: this.sector || 1, returns: true }
      case '5,9': return { then: 'colony', goTo }
      case '9': return { then: 'colony' }
    }
    return null
  }

  /** The sequence a ship's orders (its steps, as the server sends them) came from. */
  read (orders: ShipOrdersView | null | undefined, fleet = 0): this {
    this.clear()
    this.fleet = fleet
    if (!orders) return this
    const s = orders.steps
    const has = (x: ShipStep): boolean => s.includes(x)
    this.sector = orders.sector || 0
    if (has('explore')) this.codes = [11, 8, 10]
    else if (has('fly')) {
      if (has('survey')) this.codes = [5, 6, 10]
      else if (has('spy')) this.codes = [5, 7, 10]
      else if (has('colony')) this.codes = [5, 9]
      else if (s[s.indexOf('fly') + 1] === 'land') this.codes = [5, 2]
      else if (s[s.indexOf('fly') + 1] === 'hangar') this.codes = [5, 3]
      else this.codes = [5, 1]
    } else if (has('join')) this.codes = [4]
    else if (has('land')) this.codes = [2]
    else if (has('hangar')) this.codes = [3]
    else if (has('colony')) this.codes = [9]
    else if (has('patrol')) this.codes = [1]
    return this
  }
}
