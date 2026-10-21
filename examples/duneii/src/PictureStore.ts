// The structures' and units' pictures for the factory window and the Mentats (each a WSA, a CPS picture on the
// Amiga, frame 0 in the top left of 320 x 200) as palette numbers with their own palette (palette.json, by file
// name), loaded by name when first wanted and kept.

import { IndexedSurface } from '../../../index.ts'
import type { Page } from '../../../index.ts'
import type { PaletteFile } from '../common/types.ts'

/** A picture of the store: its palette numbers and its own colours (null for none). */
export interface StoredPicture {
  surface: IndexedSurface
  colours: string[] | null
}

/** The options of a {@link PictureStore}. */
export interface PictureStoreOptions {
  browser: Page
  palettes: PaletteFile
}

export class PictureStore {
  declare browser: Page
  declare palettes: PaletteFile
  declare pictures: Record<string, StoredPicture>

  /**
   * @param options
   * @param options.browser Loads the images
   * @param options.palettes palette.json: each picture's colours by its file name
   */
  constructor ({ browser, palettes }: PictureStoreOptions) {
    this.browser = browser
    this.palettes = palettes
    this.pictures = {}
  }

  /** A picture by its WSA name: `{ surface, colours }`, or null for none. */
  async picture (wsa: string | null | undefined): Promise<StoredPicture | null> {
    if (!wsa) return null
    const name = wsa.toUpperCase()
    if (!this.pictures[name]) {
      const image = await this.browser.image('data/pictures/' + name.replace('.', '_') + '.index.png')
      this.pictures[name] = { surface: IndexedSurface.fromNumbers(image), colours: this.palettes[name] || null }
    }
    return this.pictures[name]
  }
}
