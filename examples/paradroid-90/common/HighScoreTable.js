// The high scores: five entries, lowest first, each a score, the ship it was reached on (counted from 1) and three
// letters (and the 8-bit number after them, kept as the original's records keep it). A score above the lowest takes the
// lowest's place in the table, put among the others in order.

const ENTRIES = 5

export class HighScoreTable {
  /** @param {object[]} entries { score, ship, letters: [3 letter codes], rest }, lowest first */
  constructor (entries = []) {
    this.entries = entries.map((e) => HighScoreTable.entry(e))
  }

  static get ENTRIES () { return ENTRIES }

  static entry ({ score = 0, ship = 0, letters = [0, 0, 0], rest = 0 }) {
    return { score, ship, letters: letters.slice(), rest }
  }

  get lowest () { return this.entries[0] }

  /** How many entries a score beats. */
  beats (score) {
    let n = 0
    while (n < ENTRIES && score > this.entries[n].score) n++
    return n
  }

  /** The lowest entry taken for a score that beats `n` entries: put in order, its score and ship set. */
  enter (score, ship, n) {
    const entry = this.entries.shift()
    entry.score = score
    entry.ship = ship
    this.entries.splice(n - 1, 0, entry)
    return entry
  }

  /** The entries, highest first. */
  highestFirst () { return this.entries.slice().reverse() }

  values () { return this.entries.map((e) => HighScoreTable.entry(e)) }
}
