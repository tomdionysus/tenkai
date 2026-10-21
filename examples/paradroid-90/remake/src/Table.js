// A table of the original's data, exported (remake/data/tables.json): numbers of one size (8, 16 or 32 bits: 1, 2 or 4 places each),
// asked for by index or by their place from the table's start (as the original indexes some by a mob's field).

// The entry kinds, by size in bits and whether signed
const SIZES = { u8: 1, s8: 1, u16: 2, s16: 2, u32: 4 }

export class Table {
  /**
   * @param {object} values
   * @param {string} values.kind 'u8', 's8', 'u16', 's16' or 'u32'
   * @param {number[]} values.entries
   */
  constructor ({ kind, entries }) {
    if (!SIZES[kind]) throw new Error('no table entry of kind ' + kind)
    this.kind = kind
    this.size = SIZES[kind]
    this.entries = entries
  }

  /** Entry i. */
  entry (i) {
    const v = this.entries[i]
    if (v === undefined) throw new Error(`no entry ${i} in the table`)
    return v
  }

  /** The entry at a place from the table's start. */
  offset (o) {
    if (o % this.size) throw new Error(`no entry at ${o} in a table of ${this.kind} entries`)
    return this.entry(o / this.size)
  }
}
