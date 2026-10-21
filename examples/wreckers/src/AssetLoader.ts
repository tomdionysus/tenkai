// What the page loads before the game is built: the pictures (through the engine, which loads them before init)
// and the data tables and the front end's pictures (through the page), with the large font and the end texts'
// and dossier's glyphs cleaned (Tenkai's FontCleaner).

import FontCleaner from '../../../tools/amiga/js/FontCleaner.ts'
import { Pictures } from './Pictures.ts'
import { Tables } from './Tables.ts'
import { Fonts } from './Fonts.ts'
import { FrontendAssets } from './FrontendAssets.ts'
import type { FrontendPictures } from './FrontendAssets.ts'
import type { Asset, Page } from '../../../index.ts'

/** What the loader loads: the pictures, the tables, the fonts and the front end's pictures and data. */
export interface Loaded {
  pictures: Pictures
  tables: Tables
  fonts: Fonts
  frontend: FrontendPictures
}

/** What the loader registers the pictures with: the engine's `addAsset`. */
export interface AssetRegistry {
  addAsset (name: string, src: string): void
}

export class AssetLoader {
  declare page: Page
  declare base: string

  /**
   * @param page
   * @param base The data directory (default 'data/')
   */
  constructor (page: Page, base = 'data/') {
    this.page = page
    this.base = base
  }

  /** The pictures the engine is to load. */
  register (engine: AssetRegistry): void {
    const files = Pictures.FILES
    for (const name of Object.keys(files)) engine.addAsset(name, this.base + files[name] + '.png')
  }

  /**
   * Everything loaded and cleaned, once the engine has its pictures.
   * @param asset `asset(name)`: the engine's Asset by name
   * @returns The pictures, tables, fonts and front end
   */
  async load (asset: (name: string) => Asset): Promise<Loaded> {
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
