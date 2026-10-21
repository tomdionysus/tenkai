// A ship's start points and lift stops: each the lift (0 for a start point, which come first), the deck, and the row
// and column on it, four places apart; ended by a stop whose lift has its top bit set. A stop is known by its place (the player's
// lift names one so); the stops either side of the list are kept too, as the lift's step reads past its ends.

const SIZE = 4
// A stop's deck, row and column, as standing on a lift is matched
const PLACE = 0xffffff

export class LiftStops {
  /**
   * @param {object} values
   * @param {number} values.at the list's place
   * @param {number} values.count how many stops
   * @param {object[]} values.stops { lift, deck, row, column } each: the stop before the list, the stops and the end
   */
  constructor ({ at, count, stops }) {
    this.at = at
    this.count = count
    this.from = at - SIZE
    this.stops = stops
  }

  static get SIZE () { return SIZE }

  stop (at) {
    const s = this.stops[(at - this.from) / SIZE]
    if (!s) throw new Error('no lift stop at ' + at.toString(16))
    return s
  }

  /** A stop's lift (0 a start point), deck, row and column. */
  lift (at) { return this.stop(at).lift }
  deck (at) { return this.stop(at).deck }
  row (at) { return this.stop(at).row }
  column (at) { return this.stop(at).column }

  /** The start points' length in places (they come first, with lift 0). */
  get startsLength () {
    let n = 0
    while (this.lift(this.at + n) === 0) n += SIZE
    return n
  }

  /** The stop whose deck, row and column are `place` ((deck << 16) | (row << 8) | column), or 0. */
  find (place) {
    for (let k = 0; k < this.count; k++) {
      const at = this.at + k * SIZE
      if (((this.deck(at) << 16) | (this.row(at) << 8) | this.column(at)) === (place & PLACE)) return at
    }
    return 0
  }
}
