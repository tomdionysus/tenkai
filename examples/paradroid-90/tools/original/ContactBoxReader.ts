// A contact box as the original's data holds it: four words, across and its count, down and its count.

import { ContactBox } from '../../common/ContactBox.ts'
import type { Memory } from './Memory.ts'

const ACROSS = 0
const ACROSS_COUNT = 2
const DOWN = 4
const DOWN_COUNT = 6

export class ContactBoxReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): ContactBox {
    return new ContactBox({ across: data.word(at + ACROSS), acrossCount: data.word(at + ACROSS_COUNT), down: data.word(at + DOWN), downCount: data.word(at + DOWN_COUNT) })
  }
}
