// The pictures the page draws with (03j's assets by role): every sprite in the original's numbering, the map
// tiles, the two fonts, the house frames, the radar's static, the game palette and the play screen's palette bands.
// All in palette numbers (IndexedSheet, IndexedSurface, IndexedFont); loaded once by AssetLoader.

import type { IndexedFont, IndexedSheet, IndexedSurface, Palette, PaletteRegion } from '../../../index.ts'

/** The fields of {@link Pictures}. */
export interface PicturesFields {
  sprites: IndexedSheet
  tiles: IndexedSheet
  font: IndexedFont
  messageFont: IndexedFont
  frames: Record<string, IndexedSurface>
  radarStatic: IndexedSheet
  palette: Palette
  screenPalettes: PaletteRegion[]
}

export class Pictures {
  declare sprites: IndexedSheet
  declare tiles: IndexedSheet
  declare font: IndexedFont
  declare messageFont: IndexedFont
  declare frames: Record<string, IndexedSurface>
  declare radarStatic: IndexedSheet
  declare palette: Palette
  declare screenPalettes: PaletteRegion[]

  /**
   * @param fields
   * @param fields.sprites Every sprite (MOUSE, BTTN, SHAPES, UNITS2, UNITS1, UNITS in turn)
   * @param fields.tiles The map tiles (ICON.ICN)
   * @param fields.font NEW6P (the panel's)
   * @param fields.messageFont NEW8P (the message line's, the windows')
   * @param fields.frames The house frames by letter (A, H, O)
   * @param fields.radarStatic STATIC.WSA's frames
   * @param fields.palette The game palette
   * @param fields.screenPalettes The play screen's bands, `{ from, palette }` each
   */
  constructor ({ sprites, tiles, font, messageFont, frames, radarStatic, palette, screenPalettes }: PicturesFields) {
    this.sprites = sprites
    this.tiles = tiles
    this.font = font
    this.messageFont = messageFont
    this.frames = frames
    this.radarStatic = radarStatic
    this.palette = palette
    this.screenPalettes = screenPalettes
  }
}
