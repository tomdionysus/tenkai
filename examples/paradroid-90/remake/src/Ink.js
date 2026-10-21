// One of the original's inks: its name (16 bits, as the texts name it) and the colours a font's letter is drawn in,
// sixteen a row (one row for every row of the font, or each row its own when the ink is dyed). Read from the fonts'
// export (remake/data/fonts.json).

const ROW = 16
const MOST_ROWS = 26
const HEX = 16

export class Ink {
  /**
   * @param {object} fields
   * @param {number} fields.name
   * @param {boolean} fields.dyed
   * @param {Uint8Array} fields.colours sixteen a row: one row, or 26 when dyed
   */
  constructor ({ name, dyed, colours }) {
    this.name = name
    this.dyed = dyed
    this.colours = colours
  }

  static get ROW () { return ROW }

  /** An ink as the export gives it (its name in hex, a colour table a row as hex). */
  static exported ({ name, perRow, tables }) {
    const rows = perRow ? MOST_ROWS : 1
    const colours = new Uint8Array(rows * ROW)
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < ROW; i++) colours[r * ROW + i] = parseInt(tables[r].slice(i * 2, i * 2 + 2), HEX)
    }
    return new Ink({ name: parseInt(name, HEX), dyed: perRow, colours })
  }

  /** A row's sixteen colours. */
  row (r) { return this.colours.subarray(this.dyed ? r * ROW : 0, (this.dyed ? r * ROW : 0) + ROW) }
}
