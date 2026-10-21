// Reads a bit stream from the original's data, most significant bit first, a word at a time.

import type { Memory } from './Memory.ts'

export class BitReader {
  declare memory: Memory
  declare word: number
  declare next: number
  declare bit: number

  /**
   * @param memory the original's data
   * @param at where the stream starts
   */
  constructor (memory: Memory, at: number) {
    this.memory = memory
    this.word = memory.word(at)
    this.next = at + 2
    this.bit = 15
  }

  /** The next n bits as a number. */
  read (n: number): number {
    let v = 0
    for (let k = n - 1; k >= 0; k--) {
      if ((this.word >> this.bit) & 1) v |= 1 << k
      this.bit--
      if (this.bit < 0) {
        this.word = this.memory.word(this.next)
        this.next += 2
        this.bit = 15
      }
    }
    return v
  }
}
