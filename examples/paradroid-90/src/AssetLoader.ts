// What the page draws and plays with, loaded once: the pictures' sheets (PNG, palette numbers as grey, read with
// Tenkai's IndexedSurface.fromNumbers) and their layouts (the object frames', the fonts' glyphs', the panel's, the
// overlay pictures' order), the decks' maps, the ship's six deck palettes and the sprites' colours, the fonts' inks,
// the stars, the sounds' index; all exported from the original (tools/export).

import { IndexedSurface } from '../../../index.ts'
import { PictureSheets } from './PictureSheets.ts'
import type { Page } from '../../../index.ts'
import type { FontsData, FrameData, PanelData, ScreenColours, SoundsData, Star } from '../common/types.ts'

/** What the page draws and plays with. */
export interface Assets {
  pictures: PictureSheets
  decks: number[][][]
  deckPalettes: string[][]
  spriteColours: string[]
  fonts: FontsData
  stars: Star[]
  sounds: SoundsData
  panel: PanelData
}

export class AssetLoader {
  declare browser: Page
  declare sheet: (image: HTMLImageElement) => IndexedSurface

  /**
   * @param options
   * @param options.browser loads JSON and images by path
   * @param options.sheet `(image) => IndexedSurface` a sheet's palette numbers (default fromNumbers)
   */
  constructor ({ browser, sheet = (image) => IndexedSurface.fromNumbers(image) }: { browser: Page, sheet?: (image: HTMLImageElement) => IndexedSurface }) {
    this.browser = browser
    this.sheet = sheet
  }

  async load (): Promise<Assets> {
    // The data files, as the exporters wrote them
    const json = <T>(name: string): Promise<T> => this.browser.json('data/' + name) as Promise<T>
    const [frames, decks, deckPalettes, screen, fonts, stars, sounds, panel] = await Promise.all([
      json<FrameData[]>('frames.json'), json<number[][][]>('decks.json'), json<string[][]>('deck-palettes.json'), json<ScreenColours>('screen-colours.json'), json<FontsData>('fonts.json'), json<Star[]>('stars.json'), json<SoundsData>('sounds.json'), json<PanelData>('panel.json')
    ])
    const names = PictureSheets.names(fonts)
    const images = await Promise.all(names.map((n) => this.browser.image('data/pictures/' + n + '.index.png')))
    const surfaces = Object.fromEntries(names.map((n, i) => [n, this.sheet(images[i])]))
    const pictures = new PictureSheets({ surfaces, frames, fonts, panel })
    return { pictures, decks, deckPalettes, spriteColours: screen.sprites, fonts, stars, sounds, panel }
  }
}
