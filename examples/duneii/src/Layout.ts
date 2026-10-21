// Where the play screen's parts go for a window of any size. The original is 320 x 200: a 40-line bar across the
// top (the buttons and the message line), an 80-pixel sidebar on the right (the selected thing's panel over the
// radar), and the map in the rest (240 x 160, 15 x 10 tiles). In a larger window the bar keeps its height and the
// sidebar breaks in two, each part keeping its size: its top (the selected thing's panel, 80 x 96) against the top
// right, its bottom (the pole's foot and the radar under the knob and twisted bar the top ends in, 80 x 77) against
// the bottom right, so each faces the map with the same striped border; the map fills everything
// below the bar, those two laid over it as insets, so more of Arrakis shows, between them too.

import { Hotspots } from '../../../index.ts'
import type { Rect } from '../../../index.ts'

/** The options of a {@link Layout}. */
export interface LayoutOptions {
  top?: number
  side?: number
  tile?: number
  radar?: number
}

export class Layout {
  declare top: number
  declare side: number
  declare tile: number
  declare radarSize: number
  declare width: number
  declare height: number
  /** The map window, the sidebar's two parts over it, the panel and the radar */
  declare map: Rect
  declare upper: Rect
  declare lower: Rect
  declare panel: Rect
  declare radar: Rect
  declare tilesAcross: number
  declare tilesDown: number

  /**
   * @param options
   * @param options.top The bar's height (40)
   * @param options.side The sidebar's width (80)
   * @param options.tile A tile's size in pixels (16)
   * @param options.radar The radar's size (64: the 64 x 64 map, a pixel a tile)
   */
  constructor ({ top = 40, side = 80, tile = 16, radar = 64 }: LayoutOptions = {}) {
    this.top = top
    this.side = side
    this.tile = tile
    this.radarSize = radar
    this.resize(320, 200)
  }

  /** Lays the parts out in a screen of width x height game pixels (at least 320 x 200). */
  resize (width: number, height: number): this {
    this.width = Math.max(320, Math.floor(width))
    this.height = Math.max(200, Math.floor(height))
    // The map window: the original's widget $2b, 240 x 160 at (0, 40) in a 320 x 200 screen
    this.map = { x: 0, y: this.top, width: this.width, height: this.height - this.top }
    // The sidebar's two parts over the map: its top (the original's lines 40-135) and bottom (lines 123-199: the
    // knob and bar the top ends in, then the pole's foot and the radar)
    this.upper = { x: this.width - this.side, y: this.top, width: this.side, height: Layout.UPPER }
    const lower = this.radarSize + Layout.BAR
    this.lower = { x: this.width - this.side, y: this.height - lower, width: this.side, height: lower }
    this.panel = { x: this.width - this.radarSize, y: this.top, width: this.radarSize, height: 84 }
    this.radar = { x: this.width - this.radarSize, y: this.height - this.radarSize, width: this.radarSize, height: this.radarSize }
    this.tilesAcross = Math.ceil(this.map.width / this.tile)
    this.tilesDown = Math.ceil(this.map.height / this.tile)
    return this
  }

  // The sidebar's top part's height (the original's lines 40-135)
  static get UPPER () { return 96 }
  // The knob and twisted bar between the original sidebar's parts (lines 123-135), the bottom part's top border
  static get BAR () { return 13 }

  /** Whether a point is on the sidebar's parts laid over the map. */
  overInset (x: number, y: number): boolean {
    return Hotspots.inside(this.upper, x, y) || Hotspots.inside(this.lower, x, y)
  }
}
