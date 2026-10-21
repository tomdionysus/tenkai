// A deck's map: 40 cells across and 192 down, each a tile (the deck at the bottom, rows of blank tile above it), and
// the furniture's overlays laid on cells (a closed door, a console). It answers what the deck's things ask of it:
// which cell a point is in, whether a cell stops something moving or flying, whether a line of sight crosses it,
// and it moves a box by its velocity, stopping it at a wall's edge.

import type { DeckCells } from '../../common/types.ts'
import type { Overlay } from './FurnitureGroups.ts'
import type { Thing } from './Thing.ts'
import type { MoveBox } from './types.ts'

/** A thing that moves among the walls by its velocity (16.16). */
export interface Mover extends Thing {
  vx: number
  vy: number
}

const COLUMNS = 40
const ROWS = 0xc0
const CELL = 8
const CELL_EDGE = 0xfff8 // a deck point rounded down to its cell's edge
const BLANK = 0x20 // the blank tile's code, above the deck
const TILE_SHIFT = 5 // a tile's code is its number times 32

// A tile's bits: a wall, and a wall that stops even what flies (both: what sight cannot cross)
const WALL = 0x4000
const STOPS_FLYING = 0x2000
const SIGHT_WALL = WALL | STOPS_FLYING
// A box's bounds on the deck: left, right (not included), top, bottom (not included)
const DECK_LEFT = -0x20
const DECK_RIGHT = 0x160
const DECK_TOP = 8
const DECK_BOTTOM = 0x608

export class DeckMap {
  declare height: number
  declare tiles: Uint16Array
  declare overlays: Map<number, Overlay[]>

  /**
   * @param map the deck's cells as exported: { cells, height }
   */
  constructor ({ cells, height }: DeckCells) {
    this.height = height
    this.tiles = new Uint16Array(COLUMNS * ROWS)
    this.overlays = new Map()
    let cell = 0
    const pad = ROWS - height
    for (let r = 0; r <= pad; r++) for (let c = 0; c < COLUMNS; c++) this.tiles[cell++] = BLANK
    let from = COLUMNS
    for (let r = 0; r <= height - 2; r++) for (let c = 0; c < COLUMNS; c++) this.tiles[cell++] = (cells[from++] << TILE_SHIFT) & 0xffff
  }

  static get COLUMNS (): number { return COLUMNS }
  static get ROWS (): number { return ROWS }

  /** The view's highest top line: the deck's top row at the screen's top. */
  get viewTop (): number { return (ROWS + 1 - this.height) << 3 }

  /** The cell under a deck point, in pixels. */
  cellAt (x: number, y: number): number {
    return ((((y & CELL_EDGE) << 16) >> 16) >> 3) * COLUMNS + ((((x & CELL_EDGE) << 16) >> 16) >> 3)
  }

  /** The overlays laid on a cell: { solid, flying, hidden } each (see Fixture). */
  laid (cell: number): Overlay[] { return this.overlays.get(cell) || [] }

  /** An overlay laid on a cell: one kept on top first, any other before the first not kept on top. */
  lay (cell: number, overlay: Overlay): void {
    const list = this.overlays.get(cell) || []
    const at = overlay.onTop ? 0 : list.findIndex((o) => !o.onTop)
    list.splice(at < 0 ? list.length : at, 0, overlay)
    this.overlays.set(cell, list)
  }

  lift (cell: number, overlay: Overlay): void {
    const list = this.overlays.get(cell)
    if (!list) return
    const i = list.indexOf(overlay)
    if (i >= 0) list.splice(i, 1)
  }

  /** Whether a cell stops a thing walking: a wall, or a shown solid overlay. */
  stops (cell: number): boolean {
    if (this.tiles[cell] & WALL) return true
    return this.laid(cell).some((o) => !o.hidden && o.solid)
  }

  /** Whether a cell stops a line of sight: a wall that stops flying things, or a shown overlay that does. */
  blocksSight (cell: number): boolean {
    if ((this.tiles[cell] & SIGHT_WALL) === SIGHT_WALL) return true
    return this.laid(cell).some((o) => !o.hidden && o.solid && o.flying)
  }

  /**
   * A thing moved by its velocity (16.16), stopped by walls: tried across, then down, against the cells under its
   * box's leading edge. The box: `left` and `right` across, `top` and `bottom` down, from its place. A blocked move
   * puts the box against the cell's edge (a move down by the right edge's distance, as the original's does).
   */
  move (t: Mover, { left, right, top, bottom }: MoveBox): void {
    const vx = t.vx | 0
    if (vx) {
      const nx = (vx + t.x) | 0
      const edge = DeckMap.signed16((nx >> 16) + (vx > 0 ? right : left))
      const y = t.py
      const rows = (DeckMap.signed16(y + bottom) >> 3) - (DeckMap.signed16(y + top) >> 3)
      let cell = this.cellAt(edge, y + top)
      let blocked = false
      for (let r = 0; r <= rows; r++, cell += COLUMNS) {
        if (this.stops(cell)) { blocked = true; break }
      }
      if (!blocked) t.x = nx
      else if (vx > 0) t.px = ((t.px + right + CELL - 1) & CELL_EDGE) - right - 1
      else t.px = ((t.px + left) & CELL_EDGE) - left
    }
    const vy = t.vy | 0
    if (vy) {
      const ny = (vy + t.y) | 0
      const edge = DeckMap.signed16((ny >> 16) + (vy > 0 ? bottom : top))
      const x = t.px
      const cols = (DeckMap.signed16(x + right) >> 3) - (DeckMap.signed16(x + left) >> 3)
      let cell = this.cellAt(x + left, edge)
      let blocked = false
      for (let k = 0; k <= cols; k++, cell++) {
        if (this.stops(cell)) { blocked = true; break }
      }
      if (!blocked) t.y = ny
      else if (vy > 0) t.py = ((t.py + right + CELL - 1) & CELL_EDGE) - right - 1
      else t.py = ((t.py + top) & CELL_EDGE) - top
    }
  }

  /**
   * What is in a thing's box (across `left` to `right`, down `top` to `bottom` from its place): 'off' when it leaves
   * the deck, 'walled' when a wall that stops flying things (or such an overlay, shown) is in it, else null.
   */
  clear (t: Thing, { left, right, top, bottom }: MoveBox): 'off' | 'walled' | null {
    const l = DeckMap.signed16(left + t.px)
    if (l < DECK_LEFT) return 'off'
    const r = DeckMap.signed16(right + t.px)
    if (r >= DECK_RIGHT) return 'off'
    const cols = (r >> 3) - (l >> 3)
    const up = DeckMap.signed16(t.py + top)
    if (up < DECK_TOP) return 'off'
    const down = DeckMap.signed16(t.py + bottom)
    if (down >= DECK_BOTTOM) return 'off'
    const rows = (down >> 3) - (up >> 3)
    let row = this.cellAt(l, up)
    for (let i = 0; i <= rows; i++, row += COLUMNS) {
      for (let k = 0, cell = row; k <= cols; k++, cell++) {
        if ((this.tiles[cell] & SIGHT_WALL) === SIGHT_WALL) return 'walled'
        if (this.laid(cell).some((o) => !o.hidden && o.solid && o.flying)) return 'walled'
      }
    }
    return null
  }

  /**
   * Whether a line of sight from one cell to another is clear: traced cell by cell (a Bresenham walk, the
   * original's two loops), from (x0, y0) to (x1, y1) in cells.
   */
  clearSight (x0: number, y0: number, x1: number, y1: number): boolean {
    let across = DeckMap.signed16(x1 - x0)
    if (across < 0) {
      across = -across;
      [x0, x1] = [x1, x0];
      [y0, y1] = [y1, y0]
    }
    let down = DeckMap.signed16(y1 - y0)
    let rowStep = COLUMNS
    if (down < 0) { rowStep = -COLUMNS; down = -down }
    const diagonal = rowStep + 1
    let cell = y0 * COLUMNS + x0
    const steep = down >= across
    const long = steep ? down : across
    const short = steep ? across : down
    const straightStep = steep ? rowStep : 1
    let count = long
    let error = long - short * 2
    const straight = -short * 2
    const slant = long * 2 - short * 2
    for (;;) {
      if (this.blocksSight(cell)) return false
      if (error >= 0) { cell += straightStep; error += straight } else { cell += diagonal; error += slant }
      if (count-- === 0) return true
    }
  }

  static signed16 (v: number): number { return (v << 16) >> 16 }
}
