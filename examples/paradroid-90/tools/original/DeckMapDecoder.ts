import { BitReader } from './BitReader.ts'
import type { Memory } from './Memory.ts'
import type { DeckCells, ShipRecordValues } from '../../common/types.ts'

/** What a deck's decoding reads of its ship's record. */
export type ShipStreams = Pick<ShipRecordValues, 'band' | 'vertical' | 'limits' | 'streams' | 'heights'>

// Decodes a deck's cells from the ship's bit streams as the original does on entering it (notes/decks.md): the pair
// dictionary and the deck's cells read from the streams, then the codes from $400 expanded into their pairs. The
// export's (tools/export/ship.ts); the game builds its maps from what this decoded (see MapBuilder).

const PAIRED = 0x400
const COLUMNS = 40
const EMPTY = 1
const DICTIONARY = 16 // the pair dictionary's stream, after the sixteen decks'
const LAST_LIMIT = 7 // the bands' limits: eight

// The streams' fields: a code (a pair's halves too), a short code, a run of empty cells
const CODE_BITS = 12
const SHORT_CODE_BITS = 10
const RUN_BITS = 8

export class DeckMapDecoder {
  declare memory: Memory
  declare ship: ShipStreams
  declare pairs: [number, number][]
  declare cells: number[]

  /** @param memory the ship's streams (the original's data) */
  constructor (memory: Memory) {
    this.memory = memory
  }

  /**
   * Deck `deck` (0-15) of a ship ({ band, vertical, limits, streams, heights }, see ShipRecord): { cells, height },
   * the cells a tile number each, row by row; null when its stream ends early.
   */
  decode (ship: ShipStreams, deck: number): DeckCells | null {
    this.ship = ship
    const dictionary = new BitReader(this.memory, ship.streams[DICTIONARY])
    const pairs: [number, number][] = []
    const last = (ship.limits[ship.band] - PAIRED) & 0xffff
    for (let i = 0; i <= last; i++) pairs.push([dictionary.read(CODE_BITS), dictionary.read(CODE_BITS)])
    const stream = new BitReader(this.memory, ship.streams[deck])
    const height = ship.heights[deck]
    const total = (height * COLUMNS) & 0xffff
    const cells: number[] = []
    while (cells.length < total) {
      if (stream.read(1)) {
        cells.push(stream.read(1) ? stream.read(CODE_BITS) : stream.read(SHORT_CODE_BITS))
      } else {
        const n = stream.read(RUN_BITS)
        if (n === 0) return null
        for (let i = 0; i < n; i++) cells.push(EMPTY)
      }
    }
    this.pairs = pairs
    this.cells = cells
    for (let k = 0; k < total; k++) this.expand(k)
    return { cells, height }
  }

  // A code from $400 up replaced by its pair's first code, its second put in the next empty cell to the right, or
  // below for a band that pairs vertically; both expanded in turn
  expand (at: number): void {
    const cells = this.cells
    const code = cells[at]
    if (code < PAIRED) return
    const [first, second] = this.pairs[code - PAIRED]
    cells[at] = first
    let k = 0
    while (k < LAST_LIMIT && ((code << 16) >> 16) > ((this.ship.limits[k] << 16) >> 16)) k++
    const down = (this.ship.vertical >> k) & 1
    this.expand(at)
    let to = at
    do {
      to += down ? COLUMNS : 1
      if (to >= cells.length) throw new Error('no empty cell for a pair at ' + at)
    } while (cells[to] !== EMPTY)
    cells[to] = second
    this.expand(to)
  }
}
