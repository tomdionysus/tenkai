// What every reader of one concept off the original's memory shares (see OriginalState): the memory image and the
// names of its places.

import type { Memory } from './Memory.ts'
import type { Names } from '../../common/Names.ts'

/** What every reader of the original is made with. */
export interface OriginalPartOptions {
  memory: Memory
  names: Names
}

export class OriginalPart {
  declare memory: Memory
  declare names: Names

  /**
   * @param options
   * @param options.memory a memory image of the original
   * @param options.names
   */
  constructor ({ memory, names }: OriginalPartOptions) {
    this.memory = memory
    this.names = names
  }

  at (name: string): number { return this.names.at(name) }

  words (from: number, count: number): number[] {
    const out: number[] = []
    for (let i = 0; i < count; i++) out.push(this.memory.word(from + i * 2))
    return out
  }
}
