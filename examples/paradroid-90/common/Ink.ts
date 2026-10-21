// One of the original's inks: its name (16 bits, as the texts name it) and the colours a font's letter is drawn in,
// sixteen a row (one row for every row of the font, or each row its own when the ink is dyed). Read from the fonts'
// export (data/fonts.json).

import type { ExportedInk } from './types.ts'

const ROW = 16
const MOST_ROWS = 26
const HEX = 16

/** An ink's fields. */
export interface InkFields {
  name: number
  dyed: boolean
  colours: Uint8Array
}

export class Ink {
  declare name: number
  declare dyed: boolean
  declare colours: Uint8Array

  /**
   * @param fields
   * @param fields.name
   * @param fields.dyed
   * @param fields.colours sixteen a row: one row, or 26 when dyed
   */
  constructor ({ name, dyed, colours }: InkFields) {
    this.name = name
    this.dyed = dyed
    this.colours = colours
  }

  static get ROW (): number { return ROW }

  /** An ink as the export gives it (its name in hex, a colour table a row as hex). */
  static exported ({ name, perRow, tables }: ExportedInk): Ink {
    const rows = perRow ? MOST_ROWS : 1
    const colours = new Uint8Array(rows * ROW)
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < ROW; i++) colours[r * ROW + i] = parseInt(tables[r].slice(i * 2, i * 2 + 2), HEX)
    }
    return new Ink({ name: parseInt(name, HEX), dyed: perRow, colours })
  }

  /** A row's sixteen colours. */
  row (r: number): Uint8Array { return this.colours.subarray(this.dyed ? r * ROW : 0, (this.dyed ? r * ROW : 0) + ROW) }
}
