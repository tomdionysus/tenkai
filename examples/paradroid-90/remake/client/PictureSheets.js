// The remake's pictures as Tenkai's IndexedSheets, cut from their PNG sheets (remake/data/pictures/, palette numbers
// as grey, loaded as IndexedSurfaces: IndexedSurface.fromNumbers in the page, NumberPng in Node): the object frames
// and the panel's art as atlases (each picture's rectangle from frames.json and panel.json), the deck tiles and the
// cell overlays as grids of 8 x 8 (an overlay's four layers side by side: opaque, masked, shading, keep), each font's
// glyphs as an atlas (fonts.json gives a glyph's rectangle; a blank glyph has none).

import { IndexedSheet } from '../../../../index.js'

const TILE = 8

export class PictureSheets {
  /** The sheets' files, by name: `<name>.index.png`. */
  static names (fonts) {
    return ['frames', 'tiles', 'overlays', 'panel', ...fonts.fonts.map((f) => 'font-' + f.name)]
  }

  /**
   * @param {object} options
   * @param {object} options.surfaces the sheets by name (see names)
   * @param {object[]} options.frames frames.json: each frame's { x, y, w, h, dx, dy }
   * @param {object} options.fonts fonts.json
   * @param {object} options.panel panel.json
   */
  constructor ({ surfaces, frames, fonts, panel }) {
    this.frames = IndexedSheet.atlas(surfaces.frames, frames)
    this.frameOffsets = frames.map(({ dx, dy }) => ({ dx, dy }))
    this.tiles = IndexedSheet.grid(surfaces.tiles, TILE, TILE)
    this.overlays = IndexedSheet.grid(surfaces.overlays, TILE, TILE)
    this.panel = IndexedSheet.atlas(surfaces.panel, [...panel.glyphs, ...panel.pictures.map((p) => p.sheet)])
    // Each font's glyphs: its sheet, and each code's number on it
    this.fonts = new Map(fonts.fonts.map((f) => {
      const codes = Object.keys(f.glyphs).filter((c) => f.glyphs[c].sheet)
      const sheet = IndexedSheet.atlas(surfaces['font-' + f.name], codes.map((c) => f.glyphs[c].sheet))
      return [f.name, { font: f, sheet, numbers: new Map(codes.map((c, i) => [Number(c), i])) }]
    }))
  }

  /** A font's glyph for a code (none for a blank one, or a font or code it has not). */
  glyph (font, code) {
    const f = this.fonts.get(font)
    if (!f || !f.numbers.has(code)) return null
    return f.sheet.get(f.numbers.get(code))
  }
}
