// A furniture group: a door, a console, a lift's lights. Its kind (which object may claim it), a mark the claim
// clears, a number the game keeps with it, its first overlay (an offset in the overlay table) and how many more it
// has, where its overlays' places are (a place in the original's data: a signed 8-bit number across and one down
// each, from its owner), and the mob that has claimed it.

export class FurnitureGroup {
  /**
   * @param {number} index the group's number among the deck's (its record's)
   * @param {object} values { kind, mark, kept, first, count, places }
   */
  constructor (index, { kind = 0, mark = 0, kept = 0, first = 0, count = 0, places = 0 } = {}) {
    this.index = index
    this.kind = kind
    this.mark = mark
    this.kept = kept
    this.first = first
    this.count = count
    this.places = places
    this.owner = null
  }

  values () {
    return { kind: this.kind, mark: this.mark, kept: this.kept, first: this.first, count: this.count, places: this.places }
  }
}
