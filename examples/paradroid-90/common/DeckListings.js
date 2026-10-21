// The things the ship's decks list (furniture and robots, an entry each, by row down the deck, ended by a row of 0):
// its row; its column, with whether it is a robot and whether it comes in variants; its type (which init list makes
// it); and its bits, which change as the game goes (a visit bit for each ship bit, the variant a robot was given, a
// robot's heading). An entry is known by its place in the ship's data (four places apart); its bits are the data's
// until the game sets them.

const SIZE = 4
const BITS = 3
const ROBOT = 0x80
const VARIANTS = 0x40
const COLUMN_BITS = 0x3f

export class DeckListings {
  /**
   * @param {object} entries the entries by place, anything with `of(place)` giving { row, column, type, bits } (the
   *   column with its robot and variants bits; see ShipData)
   * @param {object} bits { place: bits } set so far
   */
  constructor (entries, bits = {}) {
    this.records = entries
    this.set = new Map(Object.entries(bits).map(([k, v]) => [Number(k), v]))
  }

  entry (at) { return this.records.of(at) }

  static get SIZE () { return SIZE }
  static get BITS () { return BITS }

  /** An entry's row on the deck (0 the list's end). */
  row (entry) { return this.entry(entry).row }
  /** Its column. */
  column (entry) { return this.entry(entry).column & COLUMN_BITS }
  /** Whether it is a robot. */
  robot (entry) { return (this.entry(entry).column & ROBOT) !== 0 }
  /** Whether it comes in variants (given one at random when a ship is begun). */
  variants (entry) { return (this.entry(entry).column & VARIANTS) !== 0 }
  /** Its type. */
  type (entry) { return this.entry(entry).type }

  /** The entries of a list from its first, in order. */
  entries (first) {
    const out = []
    for (let at = first; this.row(at); at += SIZE) out.push(at)
    return out
  }

  /** An entry's bits. */
  bits (entry) {
    const v = this.set.get(entry)
    return v === undefined ? this.entry(entry).bits : v
  }

  setBits (entry, v) { this.set.set(entry, v & 0xff) }

  /** Every listed entry's bits on a ship's decks, deck by deck, from each deck's first entry. */
  census (firsts) {
    return firsts.map((first) => this.entries(first).map((at) => this.bits(at)))
  }
}
