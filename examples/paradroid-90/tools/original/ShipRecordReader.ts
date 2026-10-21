// A ship's record as the original's data holds it: its tables, the deck streams' header, the raiders' clock and its
// sixteen decks' records, places measured from its base.

import { ShipRecord } from '../../common/ShipRecord.ts'
import { DeckRecordReader } from './DeckRecordReader.ts'
import type { Memory } from './Memory.ts'

const DECKS = 16
const TABLES = 6
const LIMITS = 8
const STREAMS = 18
const BASE = 0x1c
const HEADER = 8
const TABLES_AT = 0x0c
const RAIDER_CLOCK = 0x24
const DECKS_AT = 0x26

export class ShipRecordReader {
  /**
   * @param data the original's memory
   * @param record the record's place
   */
  static read (data: Memory, record: number): ShipRecord {
    const base = record + BASE
    const header = (data.long(base + HEADER) + base) >>> 0
    let at = header
    const word = () => { const v = data.word(at); at += 2; return v }
    const band = word()
    const vertical = word()
    const limits = Array.from({ length: LIMITS }, word)
    const streams = Array.from({ length: STREAMS }, () => ((word() << 16 >> 16) + header) >>> 0)
    const heights = Array.from({ length: DECKS }, word)
    return new ShipRecord({
      at: record,
      tables: Array.from({ length: TABLES }, (_, i) => (data.long(base + TABLES_AT + i * 4) + base) >>> 0),
      band,
      vertical,
      limits,
      streams,
      heights,
      raiderClock: data.word(base + RAIDER_CLOCK),
      decks: Array.from({ length: DECKS }, (_, d) => DeckRecordReader.read(data, (data.long(base + DECKS_AT + d * 4) + base) >>> 0))
    })
  }
}
