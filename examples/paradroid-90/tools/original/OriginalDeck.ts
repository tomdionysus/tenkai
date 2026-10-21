// The deck in play where the original keeps it (see Deck): the map's cells (a tile word and a first overlay each, in
// the map the deck map pointer names) and the overlay table's entries (16 bytes from $56F8 up to the furniture
// groups).

import { OriginalPart } from './OriginalPart.ts'
import { OriginalFurniture } from './OriginalFurniture.ts'
import { COLUMNS, ROWS } from './Deck.ts'

// A map cell: a tile word, then its first overlay's word
import type { DeckState, OverlayEntry } from '../../common/types.ts'

const CELL_SIZE = 4
const CELL_OVERLAY = 2
// An overlay table entry: its next and previous entries, its picture, its cell, its flags and three bytes more
const OVERLAY_SIZE = 16
const OVERLAY = { next: 0, prev: 2, picture: 4, cell: 8, flags: 0x0c, rest: 0x0d }
const OVERLAY_REST = 3

export class OriginalDeck extends OriginalPart {
  /** The overlay table ends where the furniture groups begin. */
  static get OVERLAYS_END (): number { return OriginalFurniture.START }

  read (): DeckState {
    const m = this.memory
    const map = m.long(this.at('deckMap'))
    const tiles: number[] = []
    const heads: number[] = []
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      tiles.push(m.word(map + i * CELL_SIZE))
      heads.push(m.word(map + i * CELL_SIZE + CELL_OVERLAY))
    }
    const table = this.at('overlays')
    const overlays: Record<string, OverlayEntry> = {}
    for (let e = 0; table + e < OriginalDeck.OVERLAYS_END; e += OVERLAY_SIZE) {
      const at = table + e
      const cell = m.long(at + OVERLAY.cell)
      overlays[e] = {
        next: m.word(at + OVERLAY.next),
        prev: m.word(at + OVERLAY.prev),
        picture: m.long(at + OVERLAY.picture),
        cell: cell ? (cell - map) / CELL_SIZE : -1,
        flags: m.byte(at + OVERLAY.flags),
        rest: Array.from({ length: OVERLAY_REST }, (_, i) => m.byte(at + OVERLAY.rest + i))
      }
    }
    return { tiles, heads, overlays }
  }
}
