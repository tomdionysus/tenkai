// An init list as the original's data holds it: field offsets and words, an offset with its top bit set (inverted)
// a long's, ended by the record's size.

import { InitList } from './InitList.js'

const LONG = 0x8000
const WORD_MASK = 0xffff

export class InitListReader {
  /**
   * @param {Memory} data the original's memory
   * @param {number} at the place
   * @param {number} stop the record's size, which ends the list
   */
  static read (data, at, stop) {
    const start = at
    const sets = []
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
