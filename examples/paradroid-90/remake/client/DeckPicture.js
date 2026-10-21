// A deck as one picture in palette numbers, 320 x 1536: its tiles (an IndexedSheet) laid by an IndexedTileMap from the
// deck's map, and the cells with furniture laid on them (as the server sends them: their tile and overlays) composed
// over them (CellPainter). Rebuilt when the deck changes; a cell redrawn when it changes.

import { IndexedSurface, IndexedTileMap } from '../../../../index.js'

const TILE = 8
const COLUMNS = 40

export class DeckPicture {
  /**
   * @param {object} options
   * @param {IndexedSheet} options.tiles the deck tiles (see PictureSheets)
   * @param {number[][][]} options.decks each deck's rows of tile numbers
   * @param {CellPainter} options.cells composes a cell with furniture laid on it
   */
  constructor ({ tiles, decks, cells }) {
    this.sheet = tiles
    this.painter = cells
    this.decks = decks
    this.deck = null
    this.cells = {}
    this.surface = null
  }

  /** The picture for a deck and its cells with furniture (from the server's view). */
  update (deck, cells) {
    if (deck !== this.deck) {
      this.deck = deck
      this.cells = {}
      this.build()
    }
    for (const [k, v] of Object.entries(cells || {})) {
      const key = JSON.stringify(v)
      if (this.cells[k] !== key) this.cell(Number(k), v, key)
    }
    for (const k of Object.keys(this.cells)) {
      if (!(cells && k in cells)) this.cell(Number(k), null)
    }
  }

  build () {
    const rows = this.decks[this.deck] || []
    this.surface = new IndexedSurface({ width: COLUMNS * TILE, height: rows.length * TILE })
    const map = new IndexedTileMap({ sheet: this.sheet, columns: COLUMNS, rows: rows.length, tileWidth: TILE, tileHeight: TILE, window: { x: 0, y: 0, width: this.surface.width, height: this.surface.height } })
    map.draw(this.surface, rows.flat())
  }

  // A cell composed from its tile and overlays, or back to its tile when its furniture is gone
  cell (index, held, key) {
    const r = (index / COLUMNS) | 0
    const c = index % COLUMNS
    if (held === null) {
      delete this.cells[index]
      this.sheet.draw(this.surface, (this.decks[this.deck][r] || [])[c], c * TILE, r * TILE)
      return
    }
    this.cells[index] = key
    this.surface.blit(this.painter.compose(held), { dx: c * TILE, dy: r * TILE })
  }
}
