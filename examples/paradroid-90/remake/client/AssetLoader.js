// What the page draws and plays with, loaded once: the pictures' sheets (PNG, palette numbers as grey, read with
// Tenkai's IndexedSurface.fromNumbers) and their layouts (the object frames', the fonts' glyphs', the panel's, the
// overlay pictures' order), the decks' maps, the ship's six deck palettes and the sprites' colours, the fonts' inks,
// the stars, the sounds' index; all exported from the original (tools/export).

import { IndexedSurface } from '../../../../index.js'
import { PictureSheets } from './PictureSheets.js'

export class AssetLoader {
  /**
   * @param {object} options
   * @param {Page} options.browser loads JSON and images by path
   * @param {function} options.sheet `(image) => IndexedSurface` a sheet's palette numbers (default fromNumbers)
   */
  constructor ({ browser, sheet = (image) => IndexedSurface.fromNumbers(image) }) {
    this.browser = browser
    this.sheet = sheet
  }

  async load () {
    const json = (name) => this.browser.json('data/' + name)
    const [frames, decks, deckPalettes, screen, fonts, stars, sounds, panel] = await Promise.all([
      json('frames.json'), json('decks.json'), json('deck-palettes.json'), json('screen-colours.json'), json('fonts.json'), json('stars.json'), json('sounds.json'), json('panel.json')
    ])
    const names = PictureSheets.names(fonts)
    const images = await Promise.all(names.map((n) => this.browser.image('data/pictures/' + n + '.index.png')))
    const surfaces = Object.fromEntries(names.map((n, i) => [n, this.sheet(images[i])]))
    const pictures = new PictureSheets({ surfaces, frames, fonts, panel })
    return { pictures, decks, deckPalettes, spriteColours: screen.sprites, fonts, stars, sounds, panel }
  }
}
