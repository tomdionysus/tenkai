import type { Palette } from '../../../index.ts'
import type { PaletteRegion } from '../../../lib/IndexedSurface.ts'
import { Colours } from './Colours.ts'
import type { ScreenData } from './types.ts'

/**
 * The colours the Amiga's copper gives the screen row by row: the sky's colour changing down the screen, and the
 * foreground's colours changing at a line of the world, so at a row that follows the camera. As palette regions for
 * the display, each from its row down.
 */
export class Copper {
  /** The playfields' rows; the text strip is below them */
  static readonly PLAY_ROWS = 192

  declare data: ScreenData
  /** The palette for each sky band, above the foreground's split and below it */
  declare above: Palette[]
  declare below: Palette[]

  constructor (data: ScreenData) {
    this.data = data
    const band = (sky: number, set: number[]): Palette => {
      const colours = data.colours.slice()
      colours[data.sky.colour] = sky
      colours.splice(1, set.length, ...set)
      return Colours.palette(colours)
    }
    this.above = data.sky.rows.map(([, c]) => band(c, data.foreground.above))
    this.below = data.sky.rows.map(([, c]) => band(c, data.foreground.below))
  }

  /** The screen's palettes by row for the camera's y, from row 0 down. */
  regions (cameraY: number): PaletteRegion[] {
    const sky = this.data.sky.rows
    const split = Math.max(0, Math.min(Copper.PLAY_ROWS, this.data.foreground.split - cameraY))
    const out: PaletteRegion[] = []
    for (let i = 0; i < sky.length; i++) {
      const from = sky[i][0]
      const to = i + 1 < sky.length ? sky[i + 1][0] : Infinity
      if (split > from && split < to) {
        out.push({ from, palette: this.above[i] }, { from: split, palette: this.below[i] })
      } else {
        out.push({ from, palette: split <= from ? this.below[i] : this.above[i] })
      }
    }
    return out
  }
}
