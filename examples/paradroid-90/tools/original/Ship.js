// The ship being played: its record (the original's data, where its decks, lifts and texts are), its palette, the
// tables found from the record (the start points and lifts, its texts), the header of its deck streams (the band
// pairs go in, which bands pair down, each band's last code, each deck's stream and height), each deck's name, note
// and robots still on it, the robots left on the ship and the raiders' clock; and the deck in play's own lists (its
// record, waypoints and their count, the furniture list as far as the view has made it, the robots' lists), its hum
// and its raiders. The deck shown and the other deck are the lift screen's. The numbers are 16 bits and wrap, as
// the original keeps them; places in the ship's data are 32 bits.

const SIXTEEN_BIT = ['palette', 'band', 'vertical', 'robotsLeft', 'raiderClock', 'shownDeck', 'otherDeck', 'hum', 'raiders', 'waypointCount']
const THIRTY_TWO_BIT = ['record', 'deckRecord', 'waypoints', 'furniture']
const LISTS = { tables: 6, limits: 8, streams: 18, heights: 16, names: 16, notes: 16, robots: 16, lists: 3 }

export class Ship {
  /** @param {object} values the fields to start with (see `values`) */
  constructor (values = {}) {
    for (const k of SIXTEEN_BIT.concat(THIRTY_TWO_BIT)) this['_' + k] = 0
    for (const [k, n] of Object.entries(LISTS)) this[k] = new Array(n).fill(0)
    for (const [k, v] of Object.entries(values)) this[k] = Array.isArray(v) ? v.slice() : v
  }

  static get SIXTEEN_BIT () { return SIXTEEN_BIT }
  static get THIRTY_TWO_BIT () { return THIRTY_TWO_BIT }
  static get LISTS () { return LISTS }

  /** The start points and lifts list (a deck number, then a row and a column, an entry). */
  get starts () { return this.tables[0] }

  /** The raiders on the deck in play, signed. */
  get raidersSigned () { return (this.raiders << 16) >> 16 }

  /** The raiders' clock, signed. */
  get raiderClockSigned () { return (this.raiderClock << 16) >> 16 }

  /** A robot on deck `d` ended: its count and the ship's fall. */
  robotEnded (d) {
    this.robots[d] = (this.robots[d] - 1) & 0xffff
    this.robotsLeft = this.robotsLeft - 1
  }

  /** Every field, as the census compares them. */
  values () {
    const out = {}
    for (const k of SIXTEEN_BIT.concat(THIRTY_TWO_BIT)) out[k] = this[k]
    for (const k of Object.keys(LISTS)) out[k] = this[k].slice()
    return out
  }

  // The numbers wrap at 16 bits, places at 32
  static {
    const define = (k, wrap) => Object.defineProperty(Ship.prototype, k, {
      get () { return this['_' + k] },
      set (v) { this['_' + k] = wrap(v) }
    })
    for (const k of SIXTEEN_BIT) define(k, (v) => v & 0xffff)
    for (const k of THIRTY_TWO_BIT) define(k, (v) => v >>> 0)
  }
}
