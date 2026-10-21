// What the page draws and plays with, loaded once from data: the pictures by name (Pictures), the palettes,
// the two fonts (Tenkai IndexedFonts made from their sheets), the full-screen pictures (the Tetracorp and Sci-Tek
// screens, the hologram, the outros), the races' portraits and turning planets, the screens' layouts, the texts, the
// sounds' table and the tables the windows show. It reads through a port, `{ json(path), picture(path) }` (the
// picture an IndexedSurface of colour numbers), so the checks load the same assets in Node.

import { IndexedFont, IndexedSurface, Palette } from '../../../index.ts'
import type { GlyphRect, Page } from '../../../index.ts'
import { Pictures } from './Pictures.ts'
import { ViewRotation } from './ViewRotation.ts'
import type {
  BeltData, FontsData, FontTable, IlbmData, MilitaryData, PalettesData, PicturesData, RotationsData, RulesData,
  ScenarioData, ScenariosData, ScreensData, SoundsData, TextsData
} from '../common/types.ts'

/** Where the assets are read: a JSON file's parsed contents, a picture's colour numbers (at once, or promised). */
export interface AssetFiles {
  json (path: string): unknown | Promise<unknown>
  picture (path: string): IndexedSurface | Promise<IndexedSurface>
}

/** A full-screen picture with its own palette. */
export interface ScreenArt {
  surface: IndexedSurface
  palette: Palette
}

/** An alien race's scenario with its portrait and turning planet. */
export interface RaceArt {
  key: string
  scenario: ScenarioData
  portrait: IndexedSurface
  planet: IndexedSurface
}

/** The page's assets, loaded. */
export interface Assets {
  pictures: Pictures
  /** By name (palettes.json's palettes: game, gameCycled, sector, window, windowSprites, black, scitek). */
  palettes: Record<string, Palette>
  /** 'game' and 'window'. */
  fonts: Record<string, IndexedFont>
  /** By name (AssetLoader.ILBM). */
  screens: Record<string, ScreenArt>
  /** By the scenario's number (1-6). */
  races: Record<number, RaceArt>
  layout: ScreensData
  texts: TextsData
  sounds: SoundsData
  rules: RulesData
  military: MilitaryData
  belt: BeltData
  rotations: ViewRotation
}

/** The options of an {@link AssetLoader}. */
export interface AssetLoaderOptions {
  files: AssetFiles
}

export class AssetLoader {
  declare files: AssetFiles

  /**
   * @param options
   * @param options.files { json(path), picture(path) }
   */
  constructor ({ files }: AssetLoaderOptions) {
    this.files = files
  }

  static get ILBM (): string[] { return ['tetracorp', 'hologram', 'languages', 'scitek', 'satellite', 'outro1', 'outro2', 'outro3'] }

  // Each table below is the game's own export (tools/export), read as its interface says
  async load (): Promise<Assets> {
    const f = this.files
    const table = await f.json('data/pictures.json') as PicturesData
    const sheets: Record<string, IndexedSurface> = {}
    for (const [name, file] of Object.entries(table.sheets)) sheets[name] = await f.picture('data/' + file)
    const pictures = new Pictures({ table, sheets })
    const palettes: Record<string, Palette> = {}
    for (const [name, p] of Object.entries(await f.json('data/palettes.json') as PalettesData)) if ('colours' in p && p.colours) palettes[name] = Palette.fromCSS(p.colours)
    const fontTable = await f.json('data/fonts.json') as FontsData
    const fonts: Record<string, IndexedFont> = {}
    for (const name of ['game', 'window'] as const) fonts[name] = AssetLoader.font(fontTable[name], await f.picture('data/' + fontTable[name].sheet))
    const ilbmTable = await f.json('data/ilbm.json') as IlbmData
    const screens: Record<string, ScreenArt> = {}
    for (const name of AssetLoader.ILBM) screens[name] = { surface: await f.picture('data/ilbm/' + name + '.png'), palette: Palette.fromCSS(ilbmTable[name].colours) }
    const scenarios = await f.json('data/scenarios.json') as ScenariosData
    const races: Record<number, RaceArt> = {}
    for (const [key, s] of Object.entries(scenarios)) {
      races[s.scenario] = {
        key,
        scenario: s,
        portrait: await f.picture('data/races/' + key + '-portrait.png'),
        planet: await f.picture('data/races/' + key + '-planet.png')
      }
    }
    return {
      pictures,
      palettes,
      fonts,
      screens,
      races,
      layout: await f.json('data/screens.json') as ScreensData,
      texts: await f.json('data/texts.json') as TextsData,
      sounds: await f.json('data/sounds.json') as SoundsData,
      rules: await f.json('data/rules.json') as RulesData,
      military: await f.json('data/military.json') as MilitaryData,
      belt: await f.json('data/belt.json') as BeltData,
      rotations: new ViewRotation({ table: await f.json('data/rotations.json') as RotationsData })
    }
  }

  /**
   * A font's sheet made a Tenkai IndexedFont (read from the sheet): each character's glyph a rectangle 8 wide and
   * glyphHeight high, its ink the pixels above 0, its advance its width.
   */
  static font (table: FontTable, sheet: IndexedSurface): IndexedFont {
    const glyphs: Record<string, GlyphRect> = {}
    for (const [code, g] of Object.entries(table.chars)) {
      const ch = g.char !== null && g.char !== undefined ? g.char : String.fromCharCode(Number(code))
      glyphs[ch] = { x: g.x, y: g.y, width: g.w }
    }
    const font: IndexedFont & { lineHeight?: number } = IndexedFont.fromSheet(sheet, glyphs, { height: table.glyphHeight })
    font.lineHeight = table.lineHeight
    return font
  }

  /** The page's port: the browser's files, pictures read as colour numbers. */
  static browserFiles (browser: Page): AssetFiles {
    return {
      json: (path) => browser.json(path),
      picture: async (path) => IndexedSurface.fromNumbers(await browser.image(path))
    }
  }
}
