// A ship's start points and lift stops as the original's data holds them: four bytes each, ended by a lift with its
// top bit set; the stop before the list and the end kept.

import { LiftStops } from '../../common/LiftStops.ts'
import type { Memory } from './Memory.ts'

const SIZE = 4
const END = 0x80

export class LiftStopsReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): LiftStops {
    let n = 0
    while (!(data.byte(at + n * SIZE) & END)) n++
    const stops = Array.from({ length: n + 2 }, (_, k) => {
      const p = at + (k - 1) * SIZE
      return { lift: data.byte(p), deck: data.byte(p + 1), row: data.byte(p + 2), column: data.byte(p + 3) }
    })
    return new LiftStops({ at, count: n, stops })
  }
}
