// What the page draws and plays with, loaded once from remake/data: the pictures by name (Pictures), the palettes,
// the two fonts (Tenkai IndexedFonts made from their sheets), the full-screen pictures (the Tetracorp and Sci-Tek
// screens, the hologram, the outros), the races' portraits and turning planets, the screens' layouts, the texts, the
// sounds' table and the tables the windows show. It reads through a port, `{ json(path), picture(path) }` (the
// picture an IndexedSurface of colour numbers), so the checks load the same assets in Node.

import { IndexedFont, IndexedSurface, Palette } from '../../../../index.js'
import { Pictures } from './Pictures.js'
import { ViewRotation } from './ViewRotation.js'

export class AssetLoader {
  /**
   * @param {object} options
   * @param {object} options.files { json(path), picture(path) }
   */
  constructor ({ files }) {
    this.files = files
  }

  static get ILBM () { return ['tetracorp', 'hologram', 'languages', 'scitek', 'satellite', 'outro1', 'outro2', 'outro3'] }

  async load () {
    const f = this.files
    const table = await f.json('data/pictures.json')
    const sheets = {}
    for (const [name, file] of Object.entries(table.sheets)) sheets[name] = await f.picture('data/' + file)
    const pictures = new Pictures({ table, sheets })
    const palettes = {}
    for (const [name, p] of Object.entries(await f.json('data/palettes.json'))) if (p.colours) palettes[name] = Palette.fromCSS(p.colours)
    const fontTable = await f.json('data/fonts.json')
    const fonts = {}
    for (const name of ['game', 'window']) fonts[name] = AssetLoader.font(fontTable[name], await f.picture('data/' + fontTable[name].sheet))
    const ilbmTable = await f.json('data/ilbm.json')
    const screens = {}
    for (const name of AssetLoader.ILBM) screens[name] = { surface: await f.picture('data/ilbm/' + name + '.png'), palette: Palette.fromCSS(ilbmTable[name].colours), cycles: ilbmTable[name].cycles }
    const scenarios = await f.json('data/scenarios.json')
    const races = {}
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
      layout: await f.json('data/screens.json'),
      texts: await f.json('data/texts.json'),
      sounds: await f.json('data/sounds.json'),
      rules: await f.json('data/rules.json'),
      military: await f.json('data/military.json'),
      belt: await f.json('data/belt.json'),
      rotations: new ViewRotation({ table: await f.json('data/rotations.json') })
    }
  }

  /**
   * A font's sheet made a Tenkai IndexedFont (read from the sheet): each character's glyph a rectangle 8 wide and
   * glyphHeight high, its ink the pixels above 0, its advance its width.
   */
  static font (table, sheet) {
    const glyphs = {}
    for (const [code, g] of Object.entries(table.chars)) {
      const ch = g.char !== null && g.char !== undefined ? g.char : String.fromCharCode(Number(code))
      glyphs[ch] = { x: g.x, y: g.y, width: g.w }
    }
    const font = IndexedFont.fromSheet(sheet, glyphs, { height: table.glyphHeight })
    font.lineHeight = table.lineHeight
    return font
  }

  /** The page's port: the browser's files, pictures read as colour numbers. */
  static browserFiles (browser) {
    return {
      json: (path) => browser.json(path),
      picture: async (path) => IndexedSurface.fromNumbers(await browser.image(path))
    }
  }
}
