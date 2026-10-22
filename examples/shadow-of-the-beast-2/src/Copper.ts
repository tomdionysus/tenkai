import type { Palette } from '../../../index.ts'
import type { PaletteRegion } from '../../../lib/IndexedSurface.ts'
import { Colours } from './Colours.ts'
import type { ScreenData } from './types.ts'

/**
 * The colours the Amiga's copper gives the screen row by row: the place's colours by screen row (the sky's gradient,
 * the sprites' colours), the foreground's colours changing at a line of the world (so at a row that follows the
 * camera), and the text strip's colour changing every line of its glyphs. As palette regions for the display, each
 * from its row down; each different set of colours is made into a palette once.
 */
export class Copper {
  /** The playfields' rows; the text strip is below them */
  static readonly PLAY_ROWS = 192
  /** The screen's rows */
  static readonly ROWS = 208
  /** The text strip's colour */
  static readonly TEXT = 1
  /** The hero's first colour */
  static readonly HERO = 17
  /** The first of the creatures' colours a group gives */
  static readonly CREATURES = 10
  /** The colours the sprite object's definition gives, in its order */
  static readonly OBJECT = [29, 30, 31, 20, 24, 28]
  /** The weapon's colours (sprites 2 to 5: 21 to 23, 25 to 27), from the row below the item slots */
  static readonly WEAPON = [21, 25]
  static readonly WEAPON_FROM = 21

  declare data: ScreenData
  /** The screen rows the text strip's lines start at, and its lines' height */
  declare textRows: number[]
  declare textHeight: number
  declare palettes: Map<string, Palette>
  /** How far the foreground's split has been moved from the place's (the plains wrapping round move it with the
   * camera) */
  declare shift: number

  constructor ({ screen, textRows, textHeight }: { screen: ScreenData, textRows: number[], textHeight: number }) {
    this.data = screen
    this.textRows = textRows
    this.textHeight = textHeight
    this.palettes = new Map()
    this.shift = 0
  }

  /** The screen's palettes by row for the camera's y, the text strip's lines in `text` (one colour a line of its
   * glyphs), the hero's colours (17 to 19) in his rows when not his own, playfield 2's colours 10 to 15 for the
   * creatures when a group has given them, and the sprite object's when it has some. */
  regions (cameraY: number, text: number[], hero: number[] | null = null, creatures: number[] | null = null, object: number[] | null = null, weapon: number[] | null = null): PaletteRegion[] {
    const rows = this.data.rows
    const fg = this.data.foreground
    const split = Math.max(0, Math.min(Copper.PLAY_ROWS, fg.split + this.shift - cameraY))
    const starts = new Set<number>(rows.map(([r]) => r))
    starts.add(split)
    for (const top of this.textRows) {
      for (let k = 0; k <= this.textHeight; k++) starts.add(top + k)
    }
    const [heroFrom, heroTo] = this.data.heroRows
    if (hero) {
      starts.add(heroFrom)
      starts.add(heroTo)
    }
    const out: PaletteRegion[] = []
    let band = 0
    for (const from of [...starts].filter((r) => r < Copper.ROWS).sort((a, b) => a - b)) {
      while (band + 1 < rows.length && rows[band + 1][0] <= from) band++
      const colours = rows[band][1].slice()
      if (from < Copper.PLAY_ROWS) {
        colours.splice(1, fg.above.length, ...(from < split ? fg.above : fg.below))
        if (hero && from >= heroFrom && from < heroTo) colours.splice(Copper.HERO, hero.length, ...hero)
        if (creatures) colours.splice(Copper.CREATURES, creatures.length, ...creatures)
        if (object) Copper.OBJECT.forEach((n, i) => { colours[n] = object[i] })
        if (weapon && from >= Copper.WEAPON_FROM) {
          colours.splice(Copper.WEAPON[0], 3, ...weapon)
          colours.splice(Copper.WEAPON[1], 3, ...weapon)
        }
      } else {
        const top = this.textRows.find((t) => from >= t && from < t + this.textHeight)
        if (top !== undefined) colours[Copper.TEXT] = text[from - top]
      }
      out.push({ from, palette: this.palette(colours) })
    }
    return out
  }

  palette (colours: number[]): Palette {
    const key = colours.join()
    let p = this.palettes.get(key)
    if (!p) {
      p = Colours.palette(colours)
      this.palettes.set(key, p)
    }
    return p
  }
}
