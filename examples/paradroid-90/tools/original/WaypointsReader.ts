// A deck's waypoints as the original's data holds them: eight bytes each (row, column, count, five links), ended by a
// place of 0; the end and one more kept.

import { Waypoints } from '../../common/Waypoints.ts'
import type { Memory } from './Memory.ts'

const SIZE = 8
const LINKS = 5

export class WaypointsReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): Waypoints {
    let n = 0
    while (data.word(at + n * SIZE)) n++
    const waypoints = Array.from({ length: n + 2 }, (_, k) => {
      const w = at + k * SIZE
      return { row: data.byte(w), column: data.byte(w + 1), count: data.sbyte(w + 2), links: Array.from({ length: LINKS }, (_, i) => data.sbyte(w + 3 + i)) }
    })
    return new Waypoints({ count: n, waypoints })
  }
}
