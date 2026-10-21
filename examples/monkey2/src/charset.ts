/**
 * Bitmap fonts. Colour 1 of a glyph is drawn in the text colour; colours 2 and 3 come from the charset's own
 * colour map, for outlines and shadows.
 *
 * A charset as data: { height, colorMap: [16 colours], glyphs: { code: { width, height, offsX, offsY, pixels } } },
 * pixels row by row as colour numbers. charsetModel reads one from a SCUMM v5 CHAR block.
 */
import IndexedSurface from '../../../lib/IndexedSurface.ts'
import { u16, u32 } from './resources.ts'
import type { ColourMap } from '../../../lib/IndexedSurface.ts'
import type { CharsetModel, Glyph } from './types.ts'

class Charset {
  declare id: number
  declare height: number
  declare colorMap: number[]
  declare glyphs: Record<number, Glyph>

  constructor (model: CharsetModel, id: number) {
    this.id = id
    this.height = model.height
    this.colorMap = model.colorMap
    this.glyphs = model.glyphs
  }

  /** The advance of a character: its width plus its x offset. */
  charWidth (chr: number): number {
    var g = this.glyphs[chr]
    return g ? g.width + g.offsX : 0
  }

  /** The glyph's size and offsets, or null if the charset has no such character. */
  metrics (chr: number): Glyph | null {
    return this.glyphs[chr] || null
  }

  /**
   * Draw a glyph with its top-left at (x, y) into an IndexedSurface, through a 16-entry colour map: colour 0 is
   * clear, the others drawn as the map says (Tenkai's blit with a key and a colour table).
   */
  drawGlyph (chr: number, buffer: IndexedSurface, x: number, y: number, cmap: ColourMap): void {
    var g = this.glyphs[chr]
    if (!g) return
    if (!g.surface) g.surface = new IndexedSurface({ width: g.width, height: g.height, pixels: g.pixels })
    buffer.blit(g.surface, { dx: x, dy: y, key: 0, map: cmap })
  }
}

/** Read a v5 CHAR block, from its tag: a colour map, then glyphs of 1 to 8 bits a pixel. */
function charsetModel (block: Uint8Array): CharsetModel {
  var font = 29
  var bpp = block[font]
  var model: CharsetModel = { height: block[font + 1], colorMap: [0], glyphs: {} }
  for (var i = 0; i < 15; i++) model.colorMap.push(block[i + 14])
  var numChars = u16(block, font + 2)
  for (var chr = 0; chr < numChars; chr++) {
    var offs = u32(block, font + chr * 4 + 4)
    if (!offs) continue
    var g = font + offs
    var width = block[g]
    var height = block[g + 1]
    var glyph = { width, height, offsX: (block[g + 2] << 24) >> 24, offsY: (block[g + 3] << 24) >> 24, pixels: new Uint8Array(width * height) }
    var at = g + 4
    var bits = block[at++]
    var numbits = 8
    for (var n = 0; n < width * height; n++) {
      glyph.pixels[n] = (bits >> (8 - bpp)) & 0xFF
      bits = (bits << bpp) & 0xFF
      numbits -= bpp
      if (numbits === 0) {
        bits = block[at++]
        numbits = 8
      }
    }
    model.glyphs[chr] = glyph
  }
  return model
}

export { Charset, charsetModel }
