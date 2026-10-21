// The remake's pictures as Tenkai's IndexedSheets, cut from their PNG sheets (data/pictures/, palette numbers
// as grey, loaded as IndexedSurfaces: IndexedSurface.fromNumbers in the page, NumberPng in Node): the object frames
// and the panel's art as atlases (each picture's rectangle from frames.json and panel.json), the deck tiles and the
// cell overlays as grids of 8 x 8 (an overlay's four layers side by side: opaque, masked, shading, keep), each font's
// glyphs as an atlas (fonts.json gives a glyph's rectangle; a blank glyph has none).

import { IndexedSheet } from '../../../index.ts'
import type { IndexedSurface } from '../../../index.ts'
import type { ExportedFont, FontsData, FrameData, PanelData } from '../common/types.ts'

/** A font's glyphs: the font, its sheet, and each code's number on it. */
export interface FontSheet {
  font: ExportedFont
  sheet: IndexedSheet
  numbers: Map<number, number>
}

const TILE = 8

export class PictureSheets {
  declare frames: IndexedSheet
  declare frameOffsets: { dx: number, dy: number }[]
  declare tiles: IndexedSheet
  declare overlays: IndexedSheet
  declare panel: IndexedSheet
  declare fonts: Map<string | null, FontSheet>

  /** The sheets' files, by name: `<name>.index.png`. */
  static names (fonts: FontsData): string[] {
    return ['frames', 'tiles', 'overlays', 'panel', ...fonts.fonts.map((f) => 'font-' + f.name)]
  }

  /**
   * @param options
   * @param options.surfaces the sheets by name (see names)
   * @param options.frames frames.json: each frame's { x, y, w, h, dx, dy }
   * @param options.fonts fonts.json
   * @param options.panel panel.json
   */
  constructor ({ surfaces, frames, fonts, panel }: { surfaces: Record<string, IndexedSurface>, frames: FrameData[], fonts: FontsData, panel: PanelData }) {
    this.frames = IndexedSheet.atlas(surfaces.frames, frames)
    this.frameOffsets = frames.map(({ dx, dy }) => ({ dx, dy }))
    this.tiles = IndexedSheet.grid(surfaces.tiles, TILE, TILE)
    this.overlays = IndexedSheet.grid(surfaces.overlays, TILE, TILE)
    this.panel = IndexedSheet.atlas(surfaces.panel, [...panel.glyphs, ...panel.pictures.map((p) => p.sheet)])
    // Each font's glyphs: its sheet, and each code's number on it
    this.fonts = new Map(fonts.fonts.map((f): [string, FontSheet] => {
      const codes = Object.keys(f.glyphs).filter((c) => f.glyphs[c].sheet)
      // The codes kept have their rectangles
      const sheet = IndexedSheet.atlas(surfaces['font-' + f.name], codes.map((c) => f.glyphs[c].sheet!))
      return [f.name, { font: f, sheet, numbers: new Map(codes.map((c, i) => [Number(c), i])) }]
    }))
  }

  /** A font's glyph for a code (none for a blank one, or a font or code it has not). */
  glyph (font: string | null, code: number): IndexedSurface | null | undefined {
    const f = this.fonts.get(font)
    if (!f || !f.numbers.has(code)) return null
    return f.sheet.get(f.numbers.get(code) as number)
  }
}
