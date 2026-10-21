// What the page loads before the game is built: the pictures (through the engine, which loads them before init)
// and the data tables and the front end's pictures (through the page), with the large font and the end texts'
// and dossier's glyphs cleaned (Tenkai's FontCleaner).

import FontCleaner from '../../../tools/amiga/js/FontCleaner.ts'
import { Pictures } from './Pictures.js'
import { Tables } from './Tables.js'
import { Fonts } from './Fonts.js'
import { FrontendAssets } from './FrontendAssets.js'

export class AssetLoader {
  /**
   * @param {Page} page
   * @param {string} base The data directory (default 'data/')
   */
  constructor (page, base = 'data/') {
    this.page = page
    this.base = base
  }

  /** The pictures the engine is to load. */
  register (engine) {
    const files = Pictures.FILES
    for (const name of Object.keys(files)) engine.addAsset(name, this.base + files[name] + '.png')
  }

  /**
   * Everything loaded and cleaned, once the engine has its pictures.
   * @param {function} asset `asset(name)`: the engine's Asset by name
   * @returns {Promise<{pictures: Pictures, tables: Tables, fonts: Fonts, frontend: object}>}
   */
  async load (asset) {
    const pictures = new Pictures(asset)
    const [tables, frontend] = await Promise.all([Tables.load(this.page, this.base), FrontendAssets.load(this.page, this.base)])
    // The large font cleaned: its picture, which the HUD, the screens and the archive draw from, and its rows of
    // bits, which the dossier, the commander screen's labels and the end texts draw from
    pictures.replace('font', FontCleaner.image(pictures.element('font')))
    tables.get('dossier').glyphs = FontCleaner.glyphs(tables.get('dossier').glyphs)
    frontend.data.font.glyphs = FontCleaner.glyphs(frontend.data.font.glyphs)
    return { pictures, tables, fonts: new Fonts(pictures, tables.get('dossier').glyphs), frontend }
  }
}
