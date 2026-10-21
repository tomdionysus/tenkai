// The texts the game writes into, a span each of the original's memory: the database's line, the texts from the
// circuit's to the deck report's (less the high scores' records, which are the HighScoreTable's), and the ship
// report's numbers.

import { OriginalPart } from './OriginalPart.ts'

const SPANS: [number, number][] = [[0x31d50, 0x31d78], [0x326c0, 0x32ba2], [0x32c08, 0x32e40], [0x32e8b, 0x32f17]]

export class OriginalTexts extends OriginalPart {
  static get SPANS (): [number, number][] { return SPANS }

  read (): number[][] {
    return SPANS.map(([from, to]) => Array.from({ length: to - from }, (_, k) => this.memory.byte(from + k)))
  }

  write (spans: number[][]): void {
    SPANS.forEach(([from], i) => spans[i].forEach((b, k) => this.memory.setByte(from + k, b)))
  }
}
