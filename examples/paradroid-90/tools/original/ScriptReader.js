import { Instruction } from './Instruction.js'
import { InitListReader } from './InitListReader.js'

// The object scripts as the original's data holds them, decoded as they are reached: an instruction a word and three
// operand words from its place, and the init lists (see InitListReader). The scripts' export walks them
// (tools/export/scripts.mjs); the game runs from what it exported (see ScriptBook).

export class ScriptReader {
  /**
   * @param {object} options
   * @param {Memory} options.data the original's memory
   * @param {number} options.size a mob record's size, which ends an init list
   */
  constructor ({ data, size }) {
    this.data = data
    this.size = size
    this.read = new Map()
    this.lists = new Map()
  }

  /** The init list at a place. */
  list (place) {
    let l = this.lists.get(place)
    if (!l) {
      l = InitListReader.read(this.data, place, this.size)
      this.lists.set(place, l)
    }
    return l
  }

  /** The instruction at a place. */
  at (place) {
    let i = this.read.get(place)
    if (!i) {
      const m = this.data
      i = new Instruction(place, m.word(place), [m.sword(place + 2), m.sword(place + 4), m.sword(place + 6)])
      this.read.set(place, i)
    }
    return i
  }

  /** The place after the first instruction from `place` on that the test accepts. */
  after (place, accept) {
    let i = this.at(place)
    while (!accept(i)) i = this.at(i.next)
    return i.next
  }
}
