// The factory window's art, baked from the original's screen (tools/bake-factory.mjs): its layout (the caption,
// the picture, the strip, the buttons' places and palettes), its background, and each button pressed. Loaded once
// by AssetLoader.

export class FactoryArt {
  /**
   * @param {object} fields
   * @param {object} fields.layout factory.json
   * @param {IndexedSurface} fields.background The window's picture
   * @param {object} fields.down Each button's picture while pressed, by name
   */
  constructor ({ layout, background, down }) {
    this.layout = layout
    this.background = background
    this.down = down
  }
}
