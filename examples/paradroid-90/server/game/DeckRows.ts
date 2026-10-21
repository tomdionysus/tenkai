// The deck's rows around the view: 256 lines of the deck are kept ready about the screen, and as the view moves the
// rows coming in at the edge bring in the furniture listed for them (a door is made when its row comes within reach,
// and packs itself up when it is left far behind). Entering a deck readies 64 rows at once, toward the view.

import type { DeckListings } from '../../common/DeckListings.ts'

const RING_ROWS = 0x40 // the rows kept ready
const ROW_LINES = 8
const RING_LINES = 0x100
const DECK_LINES = 0x600
const ROW_START = 0xfff8 // a line rounded down to its row's first
const LOW_VIEW = 0x520 // a view lower than this is readied down from above it, else up from below
const START_ABOVE = 0x220
const START_BELOW = 0x1e0
const ROW_LIMIT = 0xff // rows from this on list nothing
const ENTRY_SIZE = 4 // the listings' entries, by place

export class DeckRows {
  declare listings: DeckListings
  declare first: number
  declare make: (entry: number) => void
  declare cursor: number
  declare rowTop: number
  declare rowBottom: number
  declare waiting: number

  /**
   * @param options
   * @param options.listings the decks' listings
   * @param options.first the deck's first listed entry
   * @param options.make `(entry)`: a listed thing made, once a visit
   */
  constructor ({ listings, first, make }: { listings: DeckListings, first: number, make: (entry: number) => void }) {
    this.listings = listings
    this.first = first
    this.make = make
    // The listing's cursor: where the next row coming in looks from
    this.cursor = first
    this.rowTop = 0
    this.rowBottom = 0
    /** Rows waiting to come in: below the view when positive, above when negative. */
    this.waiting = 0
  }

  /** The rows readied about a view at line `y`: everything they list made (`robots` first). */
  ready (y: number, robots: () => void): void {
    const top = (y & ROW_START) + (y > LOW_VIEW ? -START_ABOVE : START_BELOW)
    this.rowTop = top
    this.rowBottom = top + RING_LINES
    robots()
    if (y > LOW_VIEW) {
      this.waiting = RING_ROWS
      this.cursor = this.first + (this.listings.entries(this.first).length - 1) * ENTRY_SIZE
    } else this.waiting = -RING_ROWS
    this.run()
  }

  /** The view moved from line `from` to `to`: the rows it crossed wait to come in. */
  moved (from: number, to: number): void {
    this.waiting += (to >> 3) - (from >> 3)
  }

  /** Every waiting row brought in. */
  run (): void {
    while (this.waiting !== 0) this.row()
  }

  row (): void {
    if (this.waiting > 0) {
      const old = this.rowBottom
      this.rowTop += ROW_LINES
      this.rowBottom += ROW_LINES
      if (old < DECK_LINES) this.below()
      this.waiting--
    } else {
      this.rowTop -= ROW_LINES
      this.rowBottom -= ROW_LINES
      if (this.rowTop >= 0 && this.rowTop < DECK_LINES) this.above()
      this.waiting++
    }
  }

  // The things listed for the row coming in below
  below (): void {
    const row = (this.rowBottom + ROW_LINES) >> 3
    if (row === 0 || (row & 0xffff) >= ROW_LIMIT) return
    for (let at = this.cursor; ; at -= ENTRY_SIZE) {
      const r = this.listings.row(at)
      if (row < r) return
      if (row === r) this.make(at)
      this.cursor = at
    }
  }

  // The things listed for the row coming in above
  above (): void {
    const row = (this.rowTop - ROW_LINES) >> 3
    if (row === 0 || (row & 0xffff) >= ROW_LIMIT) return
    for (let at = this.cursor; ; at += ENTRY_SIZE) {
      const r = this.listings.row(at)
      if (row > r) return
      if (row === r) this.make(at)
      this.cursor = at
    }
  }
}
