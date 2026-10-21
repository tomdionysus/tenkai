// A deck's record as the original's data holds it: longs measured from the record (the things listed from their own).

import { DeckRecord } from '../../common/DeckRecord.ts'
import type { Memory } from './Memory.ts'

const WAYPOINTS = 0
const LISTED = 4
const LISTS = 8
const NAME = 0x0c
const NOTE = 0x14
const HUM = 0x18 // a word

export class DeckRecordReader {
  /**
   * @param data the original's memory
   * @param at the place
   */
  static read (data: Memory, at: number): DeckRecord {
    return new DeckRecord({
      at,
      waypoints: (data.long(at + WAYPOINTS) + at) >>> 0,
      listed: (data.long(at + LISTED) + at + LISTED) >>> 0,
      lists: [0, 1, 2].map((i) => (data.long(at + LISTS + i * 4) + at) >>> 0),
      name: (data.long(at + NAME) + at) >>> 0,
      note: (data.long(at + NOTE) + at) >>> 0,
      hum: data.word(at + HUM)
    })
  }
}
