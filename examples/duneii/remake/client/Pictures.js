// The pictures the page draws with (03j's assets by role): every sprite in the original's numbering, the map
// tiles, the two fonts, the house frames, the radar's static, the game palette and the play screen's palette bands.
// All in palette numbers (IndexedSheet, IndexedSurface, IndexedFont); loaded once by AssetLoader.

export class Pictures {
  /**
   * @param {object} fields
   * @param {IndexedSheet} fields.sprites Every sprite (MOUSE, BTTN, SHAPES, UNITS2, UNITS1, UNITS in turn)
   * @param {IndexedSheet} fields.tiles The map tiles (ICON.ICN)
   * @param {IndexedFont} fields.font NEW6P (the panel's)
   * @param {IndexedFont} fields.messageFont NEW8P (the message line's, the windows')
   * @param {object} fields.frames The house frames by letter (A, H, O)
   * @param {IndexedSheet} fields.radarStatic STATIC.WSA's frames
   * @param {Palette} fields.palette The game palette
   * @param {object[]} fields.screenPalettes The play screen's bands, `{ from, palette }` each
   */
  constructor ({ sprites, tiles, font, messageFont, frames, radarStatic, palette, screenPalettes }) {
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
