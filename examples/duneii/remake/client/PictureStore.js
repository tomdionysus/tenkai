// The structures' and units' pictures for the factory window and the Mentats (each a WSA, a CPS picture on the
// Amiga, frame 0 in the top left of 320 x 200) as palette numbers with their own palette (palette.json, by file
// name), loaded by name when first wanted and kept.

import { IndexedSurface } from '../../../../index.js'

export class PictureStore {
  /**
   * @param {object} options
   * @param {Page} options.browser Loads the images
   * @param {object} options.palettes palette.json: each picture's colours by its file name
   */
  constructor ({ browser, palettes }) {
    this.browser = browser
    this.palettes = palettes
    this.pictures = {}
  }

  /** A picture by its WSA name: `{ surface, colours }`, or null for none. */
  async picture (wsa) {
    if (!wsa) return null
    const name = wsa.toUpperCase()
    if (!this.pictures[name]) {
      const image = await this.browser.image('data/pictures/' + name.replace('.', '_') + '.index.png')
      this.pictures[name] = { surface: IndexedSurface.fromNumbers(image), colours: this.palettes[name] || null }
    }
    return this.pictures[name]
  }
}
