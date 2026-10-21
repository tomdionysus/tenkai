import { Instruction } from './Instruction.ts'
import { InitListReader } from './InitListReader.ts'
import type { InitList } from './InitList.ts'
import type { Memory } from './Memory.ts'

// The object scripts as the original's data holds them, decoded as they are reached: an instruction a word and three
// operand words from its place, and the init lists (see InitListReader). The scripts' export walks them
// (tools/export/scripts.ts); the game runs from what it exported (see ScriptBook).

export class ScriptReader {
  declare data: Memory
  declare size: number
  declare read: Map<number, Instruction>
  declare lists: Map<number, InitList>

  /**
   * @param options
   * @param options.data the original's memory
   * @param options.size a mob record's size, which ends an init list
   */
  constructor ({ data, size }: { data: Memory, size: number }) {
    this.data = data
    this.size = size
    this.read = new Map()
    this.lists = new Map()
  }

  /** The init list at a place. */
  list (place: number): InitList {
    let l = this.lists.get(place)
    if (!l) {
      l = InitListReader.read(this.data, place, this.size)
      this.lists.set(place, l)
    }
    return l
  }

  /** The instruction at a place. */
  at (place: number): Instruction {
    let i = this.read.get(place)
    if (!i) {
      const m = this.data
      i = new Instruction(place, m.word(place), [m.sword(place + 2), m.sword(place + 4), m.sword(place + 6)])
      this.read.set(place, i)
    }
    return i
  }

  /** The place after the first instruction from `place` on that the test accepts. */
  after (place: number, accept: (i: Instruction) => boolean): number {
    let i = this.at(place)
    while (!accept(i)) i = this.at(i.next)
    return i.next
  }
}
