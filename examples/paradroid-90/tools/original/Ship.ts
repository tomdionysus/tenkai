// The ship being played: its record (the original's data, where its decks, lifts and texts are), its palette, the
// tables found from the record (the start points and lifts, its texts), the header of its deck streams (the band
// pairs go in, which bands pair down, each band's last code, each deck's stream and height), each deck's name, note
// and robots still on it, the robots left on the ship and the raiders' clock; and the deck in play's own lists (its
// record, waypoints and their count, the furniture list as far as the view has made it, the robots' lists), its hum
// and its raiders. The deck shown and the other deck are the lift screen's. The numbers are 16 bits and wrap, as
// the original keeps them; places in the ship's data are 32 bits.

import type { ShipList, ShipSixteenBit, ShipState, ShipThirtyTwoBit } from '../../common/types.ts'

type Wrapped = ShipSixteenBit | ShipThirtyTwoBit

const SIXTEEN_BIT: readonly Wrapped[] = ['palette', 'band', 'vertical', 'robotsLeft', 'raiderClock', 'shownDeck', 'otherDeck', 'hum', 'raiders', 'waypointCount'] satisfies ShipSixteenBit[]
const THIRTY_TWO_BIT: readonly Wrapped[] = ['record', 'deckRecord', 'waypoints', 'furniture'] satisfies ShipThirtyTwoBit[]
const LISTS: Record<ShipList, number> = { tables: 6, limits: 8, streams: 18, heights: 16, names: 16, notes: 16, robots: 16, lists: 3 }

/** The numbers (each kept in its `_` field) and the lists. */
export interface Ship extends Record<Wrapped, number>, Record<`_${Wrapped}`, number>, Record<ShipList, number[]> {}

export class Ship {
  /** @param values the fields to start with (see `values`) */
  constructor (values: Partial<ShipState> = {}) {
    for (const k of SIXTEEN_BIT.concat(THIRTY_TWO_BIT)) this[`_${k}` as const] = 0
    for (const [k, n] of Object.entries(LISTS) as [ShipList, number][]) this[k] = new Array<number>(n).fill(0)
    // Any field may be given: a list's copied
    const fields = this as unknown as Record<string, unknown>
    for (const [k, v] of Object.entries(values)) fields[k] = Array.isArray(v) ? v.slice() : v
  }

  static get SIXTEEN_BIT (): readonly Wrapped[] { return SIXTEEN_BIT }
  static get THIRTY_TWO_BIT (): readonly Wrapped[] { return THIRTY_TWO_BIT }
  static get LISTS (): Record<ShipList, number> { return LISTS }

  /** The start points and lifts list (a deck number, then a row and a column, an entry). */
  get starts (): number { return this.tables[0] }

  /** The raiders on the deck in play, signed. */
  get raidersSigned (): number { return (this.raiders << 16) >> 16 }

  /** The raiders' clock, signed. */
  get raiderClockSigned (): number { return (this.raiderClock << 16) >> 16 }

  /** A robot on deck `d` ended: its count and the ship's fall. */
  robotEnded (d: number): void {
    this.robots[d] = (this.robots[d] - 1) & 0xffff
    this.robotsLeft = this.robotsLeft - 1
  }

  /** Every field, as the census compares them. */
  values (): ShipState {
    const out: Partial<ShipState> = {}
    for (const k of SIXTEEN_BIT.concat(THIRTY_TWO_BIT)) out[k] = this[k]
    for (const k of Object.keys(LISTS) as ShipList[]) out[k] = this[k].slice()
    return out as ShipState
  }

  // The numbers wrap at 16 bits, places at 32
  static {
    const define = (k: Wrapped, wrap: (v: number) => number): Ship => Object.defineProperty(Ship.prototype, k, {
      get (this: Ship): number { return this[`_${k}` as const] },
      set (this: Ship, v: number) { this[`_${k}` as const] = wrap(v) }
    })
    for (const k of SIXTEEN_BIT) define(k, (v) => v & 0xffff)
    for (const k of THIRTY_TWO_BIT) define(k, (v) => v >>> 0)
  }
}
