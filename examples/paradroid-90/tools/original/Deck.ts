// The deck being played: a grid of 40 by 192 cells, each a tile code (the tile's number times 32, its low bits and
// bits 13-14 the wall flags: 14 a wall, 13 too a wall that stops even what flies) and the first of the furniture
// overlays laid on it; and the overlay table's entries (doors' panels, consoles' screens), each the next and previous
// overlay on its cell, its picture, the cell it lies on (-1 when not laid) and its flags (1 stops flyers, 2 solid, 3 kept
// on top, 4 laid, 5 hidden, 6 a shading, 7 masked). Overlays are named by their offset in the original's table (a
// multiple of 16, 0 for none), as the furniture groups name them.

export const COLUMNS = 40
export const ROWS = 192

import type { DeckState, OverlayEntry } from '../../common/types.ts'

const CELL_MASK = 0xfff8 // a deck point rounded down to its cell's edge (eight pixels a cell)
const MOST_CHAIN = 1000 // a guard against a chain that loops

export class Deck {
  declare tiles: Uint16Array
  declare heads: Uint16Array
  declare overlays: Map<number, OverlayEntry>

  /**
   * @param state
   * @param state.tiles a tile code a cell, row by row
   * @param state.heads the first overlay a cell
   * @param state.overlays { offset: { next, prev, picture, cell, flags, rest } }
   */
  constructor ({ tiles, heads, overlays }: DeckState) {
    this.tiles = Uint16Array.from(tiles)
    this.heads = Uint16Array.from(heads)
    this.overlays = new Map()
    for (const [e, o] of Object.entries(overlays)) this.overlays.set(Number(e), Object.assign({}, o))
  }

  static get COLUMNS (): number { return COLUMNS }

  /** The cell under a deck point (pixels). */
  cellAt (x: number, y: number): number {
    return ((((y & CELL_MASK) << 16) >> 16) >> 3) * COLUMNS + ((((x & CELL_MASK) << 16) >> 16) >> 3)
  }

  tile (cell: number): number { return this.tiles[cell] }
  setTile (cell: number, v: number): void { this.tiles[cell] = v }
  head (cell: number): number { return this.heads[cell] }
  setHead (cell: number, e: number): void { this.heads[cell] = e }

  /** An overlay entry by its offset. */
  overlay (e: number): OverlayEntry {
    let o = this.overlays.get(e)
    if (!o) {
      o = { next: 0, prev: 0, picture: 0, cell: -1, flags: 0, rest: [0, 0, 0] }
      this.overlays.set(e, o)
    }
    return o
  }

  /** The overlays laid on a cell, first to last. */
  chain (cell: number): number[] {
    const out: number[] = []
    let guard = 0
    for (let e = this.heads[cell]; e && guard++ < MOST_CHAIN; e = this.overlay(e).next) out.push(e)
    return out
  }

  /** Every cell's tile and overlays, as the census compares them. */
  census (): DeckState {
    const overlays: Record<string, OverlayEntry> = {}
    for (const [e, o] of [...this.overlays].sort((a, b) => a[0] - b[0])) overlays[e.toString(16)] = Object.assign({}, o)
    return { tiles: Array.from(this.tiles), heads: Array.from(this.heads), overlays }
  }
}
