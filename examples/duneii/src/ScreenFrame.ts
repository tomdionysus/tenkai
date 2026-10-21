// The house's frame around the map: SCREEN?.ENG, the original's 320 x 200 play screen (the buttons and message
// bar across the top, the pole and panels down the right). In a larger window its parts keep their size: the bar's
// two ends go to the window's corners with the plain stretch after OPTIONS repeated between, and the sidebar breaks
// in two (Layout): its top (lines 40-135, the selected thing's panel, ending in a knob and a twisted bar) at the
// window's top right and its bottom (lines 123-199: that knob and bar again over the pole's foot and the radar) at
// the bottom right, the map showing between them. The pole's knobs are rounded over the map: the black round each
// (in its square, from the edge in) is cut away, the black between its highlights kept (IndexedSurface.clearEdges).

import type { IndexedSurface } from '../../../index.ts'
import type { Layout } from './Layout.ts'

/** The options of {@link ScreenFrame}. */
export interface ScreenFrameOptions {
  layout: Layout
  pictures: Record<string, IndexedSurface>
}

export class ScreenFrame {
  declare layout: Layout
  declare pictures: Record<string, IndexedSurface>

  /**
   * @param options
   * @param options.layout
   * @param options.pictures The frames by house letter (A, H, O)
   */
  constructor ({ layout, pictures }: ScreenFrameOptions) {
    this.layout = layout
    this.pictures = pictures
    for (const p of Object.values(pictures)) {
      const black = p.get(ScreenFrame.KNOB.x, ScreenFrame.KNOB.tops[0] - 1)
      for (const top of ScreenFrame.KNOB.tops) p.clearEdges({ x: ScreenFrame.KNOB.x, y: top - 1, width: ScreenFrame.KNOB.size, height: ScreenFrame.KNOB.size }, black)
    }
  }

  // The pole's knobs: the square round each (from the black column left of the pole and the black line above it),
  // and each knob's first line
  static get KNOB () { return { x: 240, size: 13, tops: [40, 124, 188] } }

  // The line after the sidebar's top part, and the first of its bottom part (the knob and bar the top ends in)
  static get UPPER_END () { return 136 }
  static get LOWER () { return 123 }

  // Each house's frame: Harkonnen 0, Atreides 1, Ordos 2 (the others use Atreides')
  static letterOf (house: number): string {
    return ['H', 'A', 'O'][house] || 'A'
  }

  draw (frame: IndexedSurface, house: number): void {
    const p = this.pictures[ScreenFrame.letterOf(house)]
    if (!p) return
    const W = this.layout.width
    const H = this.layout.height
    // The bar: up to the plain stretch between OPTIONS and Credits at the left, from it on at the right, the
    // stretch (x 186-200, texture over the message bar's even rows) repeated between
    const gap = 186
    const step = 14
    frame.blit(p, { sx: 0, sy: 0, w: gap, h: 40, dx: 0, dy: 0 })
    frame.repeat(p, { sx: gap, sy: 0, w: step, h: 40, dx: gap, dy: 0, width: W - 320, height: 40 })
    frame.blit(p, { sx: gap, sy: 0, w: 320 - gap, h: 40, dx: W - (320 - gap), dy: 0 })
    const sx = 240
    const w = 320 - sx
    const dx = W - w
    frame.blit(p, { sx, sy: 40, w, h: ScreenFrame.UPPER_END - 40, dx, dy: 40 })
    frame.blit(p, { sx, sy: ScreenFrame.LOWER, w, h: 200 - ScreenFrame.LOWER, dx, dy: H - (200 - ScreenFrame.LOWER) })
  }
}
