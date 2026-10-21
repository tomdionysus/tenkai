// The asteroid view's four rotations (data/rotations.json). The view has 561 places, 17 a row and 33 rows, a
// place (row, column) standing at x = 16 column (8 more on odd rows), y = 50 + 4 row; the places are drawn in their
// own order, and each rotation says which surface cell is drawn at each place (or none). The pointer picks a place,
// then the cell drawn there. A rotation also turns the facings things are drawn with.

import type { RotationsData } from '../common/types.ts'

/** A place of the view: its strip's bottom-left pixel. */
export interface ViewPlace {
  x: number
  y: number
}

/** A surface cell. */
export interface CellAt {
  row: number
  column: number
}

/** The options of a {@link ViewRotation}. */
export interface ViewRotationOptions {
  table: RotationsData
}

export class ViewRotation {
  declare table: RotationsData
  declare columns: number
  declare rows: number
  declare cell: number
  declare top: number
  declare row: number
  /** Each rotation's inverse: the place a cell is drawn at, by row * columns + column (-1 for none). */
  declare placeOf: number[][]

  /**
   * @param options
   * @param options.table rotations.json: { places, order: [rotation][place] -> [row, column] | null, facings }
   */
  constructor ({ table }: ViewRotationOptions) {
    this.table = table
    const p = table.places
    this.columns = p.columns
    this.rows = p.rows
    this.cell = p.cell
    this.top = p.top
    this.row = p.row
    // Each rotation's inverse: the place a cell is drawn at, by row * columns + column
    this.placeOf = table.order.map((order) => {
      const out: number[] = new Array(this.rows * this.columns).fill(-1)
      order.forEach((c, place) => { if (c) out[c[0] * this.columns + c[1]] = place })
      return out
    })
  }

  /** The place in the view where a place index stands: its strip's bottom-left pixel. */
  at (place: number): ViewPlace {
    const row = Math.floor(place / this.columns)
    const column = place % this.columns
    return { x: this.cell * column + (row % 2 ? this.cell / 2 : 0), y: this.top + this.row * row }
  }

  /** The cell drawn at a place in a rotation, { row, column }, or null. */
  cellAt (rotation: number, place: number): CellAt | null {
    const c = this.table.order[rotation & 3][place]
    return c ? { row: c[0], column: c[1] } : null
  }

  /** Where a cell stands in the view in a rotation, or null when the rotation does not draw it. */
  placeOfCell (rotation: number, row: number, column: number): ViewPlace | null {
    const place = this.placeOf[rotation & 3][row * this.columns + column]
    return place < 0 ? null : this.at(place)
  }

  /** Each place in drawing order with its cell: fn(place, row, column) for the places that draw one. */
  each (rotation: number, fn: (place: number, row: number, column: number) => void): void {
    this.table.order[rotation & 3].forEach((c, place) => { if (c) fn(place, c[0], c[1]) })
  }

  /** The facing (0-7) a thing facing `facing` is drawn with in a rotation. */
  facing (rotation: number, facing: number): number {
    return this.table.facings[rotation & 3][facing & 7]
  }
}
