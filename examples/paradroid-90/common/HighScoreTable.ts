// The high scores: five entries, lowest first, each a score, the ship it was reached on (counted from 1) and three
// letters (and the 8-bit number after them, kept as the original's records keep it). A score above the lowest takes the
// lowest's place in the table, put among the others in order.

import type { HighScoreEntry } from './types.ts'

const ENTRIES = 5

export class HighScoreTable {
  declare entries: HighScoreEntry[]

  /** @param entries { score, ship, letters: [3 letter codes], rest }, lowest first */
  constructor (entries: Partial<HighScoreEntry>[] = []) {
    this.entries = entries.map((e) => HighScoreTable.entry(e))
  }

  static get ENTRIES (): number { return ENTRIES }

  static entry ({ score = 0, ship = 0, letters = [0, 0, 0], rest = 0 }: Partial<HighScoreEntry>): HighScoreEntry {
    return { score, ship, letters: letters.slice(), rest }
  }

  get lowest (): HighScoreEntry { return this.entries[0] }

  /** How many entries a score beats. */
  beats (score: number): number {
    let n = 0
    while (n < ENTRIES && score > this.entries[n].score) n++
    return n
  }

  /** The lowest entry taken for a score that beats `n` entries: put in order, its score and ship set. */
  enter (score: number, ship: number, n: number): HighScoreEntry {
    // The table always holds its entries: the lowest is there to take
    const entry = this.entries.shift() as HighScoreEntry
    entry.score = score
    entry.ship = ship
    this.entries.splice(n - 1, 0, entry)
    return entry
  }

  /** The entries, highest first. */
  highestFirst (): HighScoreEntry[] { return this.entries.slice().reverse() }

  values (): HighScoreEntry[] { return this.entries.map((e) => HighScoreTable.entry(e)) }
}
