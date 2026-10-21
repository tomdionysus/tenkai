// One of the original's fonts: its name (four letters; the texts name it as a 32-bit number of their codes), the first
// and last codes it has, its height, its fixed width (for fixed-width printing), and each letter's offset across and
// width. A font is known by its name (the letters the clients draw name it so). Read from the fonts' export
// (remake/data/fonts.json, tools/export/fonts.mjs).

export class Font {
  /**
   * @param {object} fields
   * @param {string} fields.name
   * @param {number} fields.first the first code
   * @param {number} fields.last the last code
   * @param {number} fields.height
   * @param {number} fields.width the fixed width
   * @param {object[]} fields.glyphs { x, width } for each code from the first
   */
  constructor ({ name, first, last, height, width, glyphs }) {
    this.name = name
    this.first = first
    this.last = last
    this.height = height
    this.width = width
    this.glyphs = glyphs
  }

  /** A font as the export gives it (a letter's width its advance). */
  static exported ({ name, first, last, height, fixed, glyphs }) {
    const letters = []
    for (let c = first; c <= last; c++) letters.push({ x: glyphs[c].x, width: glyphs[c].advance })
    return new Font({ name, first, last, height, width: fixed, glyphs: letters })
  }

  /** A font's name from the 32-bit number of its four codes, as the texts give it. */
  static nameOf (number) {
    return String.fromCharCode((number >>> 24) & 0xff, (number >>> 16) & 0xff, (number >>> 8) & 0xff, number & 0xff)
  }

  /** A code's letter ({ x, width }), or null when the font has none. */
  glyph (code) {
    if (code > this.last || code < this.first) return null
    return this.glyphs[code - this.first]
  }
}
