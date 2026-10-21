// A deck's waypoints, the places robots walk between, down the deck: each its row and its column (the column's top
// two bits flags), how many waypoints it links to and its five links (each another's place in the list over eight),
// the list ended by a place of 0. A robot names a waypoint by its place in the list (eight a waypoint). A link read
// past a waypoint's five reads on into the next waypoint, as the original's does; the end and one more are kept for it.

const SIZE = 8
const LINKS = 5
const COLUMN_BITS = 0x3f
// A link is a waypoint's place over eight
const LINK_SHIFT = 3
// A waypoint's fields in the order the original keeps them, for a link read past its own
const FIELDS = ['row', 'column', 'count']

export class Waypoints {
  /**
   * @param {object} values
   * @param {number} values.count how many waypoints
   * @param {object[]} values.waypoints { row, column, count, links } each, the end and one more after them
   */
  constructor ({ count, waypoints }) {
    this.count = count
    this.waypoints = waypoints
  }

  static get SIZE () { return SIZE }

  at (place) {
    const w = this.waypoints[place / SIZE]
    if (!w) throw new Error('no waypoint at ' + place)
    return w
  }

  /** A waypoint's place as a 16-bit number: its row (in cells) high, its column low. */
  place (offset) { const w = this.at(offset); return (w.row << 8) | w.column }

  /** A waypoint's place on the deck, in pixels. */
  y (offset) { return this.at(offset).row << 3 }
  x (offset) { return (this.at(offset).column & COLUMN_BITS) << 3 }
  /** Its column as the robots read it (its flags too). */
  rawX (offset) { return this.at(offset).column << 3 }

  /** How many waypoints it links to (signed). */
  links (offset) { return this.at(offset).count }

  /** Its k-th link, as the place of the waypoint it names (past its five, the next waypoint's fields as links). */
  link (offset, k) {
    let w = this.at(offset)
    let i = k
    while (i >= LINKS) {
      i -= LINKS
      offset += SIZE
      w = this.at(offset)
      if (i < FIELDS.length) return Waypoints.signed(w[FIELDS[i]]) << LINK_SHIFT
      i -= FIELDS.length
    }
    return w.links[i] << LINK_SHIFT
  }

  static signed (v) { return (v << 24) >> 24 }
}
