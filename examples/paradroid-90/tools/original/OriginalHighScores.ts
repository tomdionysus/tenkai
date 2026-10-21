// The high scores where the original keeps them (see HighScoreTable): a ring of records from its head, lowest first;
// a record its next and previous, the score (BCD), the ship, the letters and a byte more.

import { OriginalPart } from './OriginalPart.ts'
import { HighScoreTable } from '../../common/HighScoreTable.ts'
import { Bcd } from '../../common/Bcd.ts'

import type { HighScoreEntry } from '../../common/types.ts'

const ENTRY = { next: 0, prev: 4, score: 8, ship: 0x0c, letters: 0x0e, rest: 0x11 }
const LETTERS = 3

export class OriginalHighScores extends OriginalPart {
  // The ring's records, lowest first
  records (): number[] {
    const m = this.memory
    const head = this.at('hiScores')
    const out: number[] = []
    for (let a = m.long(head); a !== head && out.length < HighScoreTable.ENTRIES; a = m.long(a)) out.push(a)
    return out
  }

  read (): HighScoreEntry[] {
    const m = this.memory
    return this.records().map((a) => ({
      score: Bcd.value(m.long(a + ENTRY.score)),
      ship: m.word(a + ENTRY.ship),
      letters: Array.from({ length: LETTERS }, (_, i) => m.byte(a + ENTRY.letters + i)),
      rest: m.byte(a + ENTRY.rest)
    }))
  }

  /** The entries written into the ring's records in address order, relinked in the entries' order. */
  write (entries: HighScoreEntry[]): void {
    const m = this.memory
    const head = this.at('hiScores')
    const records = this.records().sort((a, b) => a - b)
    const ring = [head, ...records, head]
    entries.forEach((e, i) => {
      const a = records[i]
      m.setLong(a + ENTRY.next, ring[i + 2])
      m.setLong(a + ENTRY.prev, ring[i])
      m.setLong(a + ENTRY.score, Bcd.from(e.score))
      m.setWord(a + ENTRY.ship, e.ship)
      e.letters.forEach((l, k) => m.setByte(a + ENTRY.letters + k, l))
      m.setByte(a + ENTRY.rest, e.rest)
    })
    m.setLong(head + ENTRY.next, records[0])
    m.setLong(head + ENTRY.prev, records[records.length - 1])
  }
}
