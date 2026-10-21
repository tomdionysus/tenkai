// The station's four bulbs and their consoles (notes/lifts.md section 3): each bulb drifts out of tune now and
// then; out of tune it heats, and at the top of its scale it explodes and the game is lost. At the console in its
// bulb room the player matches two Lissajous figures, the bulb's and his own, with two sliders.

import type { BulbScreensData } from '../common/types.ts'

/** A Lissajous figure: the phases and frequencies of its X and Y. */
export interface BulbFigure {
  px: number
  fx: number
  py: number
  fy: number
}

/** A bulb as its console shows it (common/Bulbs.ts). */
export interface BulbShown {
  n: number
  unstable: boolean
  level: number
  player: BulbFigure
  bulb: BulbFigure
}

/** The console's pictures. */
export interface BulbScreenImages {
  screens: CanvasImageSource
  knobs: CanvasImageSource
  critical: CanvasImageSource
}

// sin in the original's sine table (360 words of amplitude 16384), scaled by 128 and the high word kept
const SINE: number[] = []
for (let a = 0; a < 360; a++) SINE.push(Math.floor(Math.round(Math.sin(a * Math.PI / 180) * 0x4000) * 0x80 / 0x10000))

export class BulbScreen {
  declare images: BulbScreenImages
  declare layout: BulbScreensData

  /**
   * @param images { screens, knobs, critical } and `layout` (data/bulb-screens.json)
   */
  constructor (images: BulbScreenImages, layout: BulbScreensData) {
    this.images = images
    this.layout = layout
  }

  // The screen (the original's top 160 lines for this bulb and title: only the console's own part, the view's
  // rectangle at (32, 7), 256 by 128, without the copy of the HUD round it), the two figures of 360 dots in
  // colour 10, the knobs, the heat bar and the blinking label
  draw (context: CanvasRenderingContext2D, b: BulbShown, ticks: number): void {
    const h = this.layout.height
    context.drawImage(this.images.screens, 32, (b.n * 2 + (b.unstable ? 1 : 0)) * h + 7, 256, 128, 32, 7, 256, 128)
    context.fillStyle = '#00aa00'
    for (const [s, cx] of [[b.player, 0x60], [b.bulb, 0xe0]] as [BulbFigure, number][]) {
      let px = s.px
      let py = s.py
      for (let i = 0; i < 360; i++) {
        context.fillRect(cx + SINE[px], 60 + SINE[py], 1, 1)
        px = (px + s.fx) % 360
        py = (py + s.fy) % 360
      }
    }
    // Knobs at x 144 and 160, y = 110 - 16 f
    context.drawImage(this.images.knobs, 0, 0, 16, 10, 144, 110 - 16 * b.player.fx, 16, 10)
    context.drawImage(this.images.knobs, 16, 0, 16, 10, 160, 110 - 16 * b.player.fy, 16, 10)
    // The heat bar at x 280-281: up to 48 lines rising from line 107, then the rest from line 58 (the bar's line
    // list coordinates are from the view's corner, (32, 7))
    const low = Math.min(48, b.level)
    context.fillStyle = '#00aa00'
    context.fillRect(280, 107 - low, 1, low + 1)
    context.fillStyle = '#008800'
    context.fillRect(281, 107 - low, 1, low + 1)
    if (b.level > 48) {
      const high = b.level - 48
      context.fillStyle = '#cc4422'
      context.fillRect(280, 58 - high, 1, high + 1)
      context.fillStyle = '#882200'
      context.fillRect(281, 58 - high, 1, high + 1)
      // "CRITICAL" shows while bit 2 of the tick count is clear
      if (!(ticks & 4)) context.drawImage(this.images.critical, this.layout.critical.x, this.layout.critical.y)
    }
  }
}
