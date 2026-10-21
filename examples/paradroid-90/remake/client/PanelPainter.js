// The panel as the original shows it in its sprites, over the play screen: the sixteen columns the original lays out
// (see PanelLayout) drawn with its glyphs, and the pictures the play screen's sprites hold besides (the logo at the
// foot); each in its sprite pair's colours, which the original changes line by line (`colours`, the rows'
// sprite colours for the screen's palettes). All exported from the original (tools/export/panel.mjs); the glyphs and
// pictures on the panel's sheet (see PictureSheets), the glyphs first.

const GLYPH_WIDTH = 8
const SPRITE_COLOURS = 16
const PAIR_COLOURS = 4

export class PanelPainter {
  /**
   * @param {object} options
   * @param {object} options.art the panel's layout (panel.json: glyphs, top, columns, entries, pictures, colours)
   * @param {PictureSheets} options.pictures the panel's sheet
   * @param {PanelLayout} options.layout
   */
  constructor ({ art, pictures, layout }) {
    this.art = art
    this.layout = layout
    // Each glyph's pixels as rows of numbers (its 2-bit colours), from the sheet
    const rows = (s) => Array.from({ length: s.height }, (_, r) => Array.from(s.pixels.subarray(r * s.width, (r + 1) * s.width)))
    this.glyphs = art.glyphs.map((_, i) => rows(pictures.panel.get(i)))
    this.pictures = art.pictures.map((p, i) => ({ ...p, rows: rows(pictures.panel.get(art.glyphs.length + i)) }))
    this.colours = art.colours
  }

  /** Draws the panel for its values ({ score, energy, most }) onto `target`. */
  paint (target, panel) {
    if (!panel) return
    for (const p of this.pictures) this.picture(target, p)
    const columns = this.columns(Number(panel.score) || 0, panel.energy || 0, panel.most || 0)
    columns.forEach((rows, c) => {
      const sprite = c >> 1
      const x = this.art.columns[sprite] + (c & 1) * GLYPH_WIDTH
      this.pixels(target, x, this.art.top, rows, sprite)
    })
  }

  /**
   * The sixteen columns' pixels (nine rows of eight, two bits each) after the layout's steps, each step's column
   * through the sprite table's entries (two columns an entry; past the eight sprites, the table names sprite 7 again,
   * then lists not shown).
   */
  columns (score, energy, most) {
    const height = this.glyphs[0].length
    const out = Array.from({ length: this.art.columns.length * 2 }, () => Array.from({ length: height }, () => new Array(GLYPH_WIDTH).fill(0)))
    for (const { column, glyph, over } of this.layout.layout(score, energy, most)) {
      const sprite = this.art.entries[column >> 1]
      // A glyph out of the table (an energy far over its most) is whatever follows the table in the original's data; left out here
      if (sprite === undefined || !this.glyphs[glyph]) continue
      const rows = out[sprite * 2 + (column & 1)]
      this.glyphs[glyph].forEach((row, r) => row.forEach((v, x) => {
        // Laid over: each plane cleared where the glyph's second plane is set, then the glyph's bits set
        rows[r][x] = over ? (rows[r][x] & ~((v & 2) ? 3 : 0)) | v : v
      }))
    }
    return out
  }

  picture (target, { sprite, x, y, rows }) {
    this.pixels(target, x, y, rows, sprite)
  }

  // Two-bit pixels in a sprite's colours (its pair's four, 0 clear)
  pixels (target, x, y, rows, sprite) {
    const base = SPRITE_COLOURS + (sprite >> 1) * PAIR_COLOURS
    rows.forEach((row, r) => row.forEach((v, c) => { if (v) target.set(x + c, y + r, base + v) }))
  }
}
