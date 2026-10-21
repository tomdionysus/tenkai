// An init list as the original's data holds it: field offsets and words, an offset with its top bit set (inverted)
// a long's, ended by the record's size.

import { InitList } from './InitList.ts'
import type { FieldSet } from './InitList.ts'
import type { Memory } from './Memory.ts'

const LONG = 0x8000
const WORD_MASK = 0xffff

export class InitListReader {
  /**
   * @param data the original's memory
   * @param at the place
   * @param stop the record's size, which ends the list
   */
  static read (data: Memory, at: number, stop: number): InitList {
    const start = at
    const sets: FieldSet[] = []
    // No list sets more fields than a record has
    while (sets.length <= stop) {
      let offset = data.word(at); at += 2
      while (offset & LONG) {
        sets.push([~offset & WORD_MASK, data.long(at), true]); at += 4
        offset = data.word(at); at += 2
      }
      if (offset === stop) return new InitList(start, sets, at)
      sets.push([offset, data.word(at), false]); at += 2
    }
    throw new Error('no init list at ' + start.toString(16))
  }
}
