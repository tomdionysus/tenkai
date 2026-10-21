// The pieces windows are drawn from: frames laid in 16 x 8 tiles from the screens' tile maps (corners, edges and the
// black inside), the icon buttons (32 x 15, and the fleets' 64 x 30), drawn green while pressed, and the bar gauges
// (steps of 4 x 7 pixels).

import { IndexedSurface } from '../../../index.ts'
import type { ScreensData } from '../common/types.ts'
import type { Pictures } from './Pictures.ts'

/** A part of a descriptor placed with its frame. */
export interface PlacedFrame {
  frame?: string
  frameX: number
  frameY: number
}

/** The options of a {@link WindowArt}. */
export interface WindowArtOptions {
  pictures: Pictures
  layout: ScreensData
}

/** How a button is drawn: pressed (green), in a window's colours. */
export interface ButtonOptions {
  pressed?: boolean
  window?: boolean
}

export class WindowArt {
  declare pictures: Pictures
  declare layout: ScreensData
  /** A pressed button's colours: every colour of the picture made one of the greens. */
  declare pressed: number[]
  declare up: number[]
  declare upWindow: number[]
  declare pressedWindow: number[]
  declare dark: number[]

  /**
   * @param options
   * @param options.pictures
   * @param options.layout screens.json
   */
  constructor ({ pictures, layout }: WindowArtOptions) {
    this.pictures = pictures
    this.layout = layout
    // A pressed button's colours: every colour of the picture made one of the greens
    this.pressed = IndexedSurface.table([1, 2, 3, 12, 13, 4, 5, 6, 7, 8, 9, 14, 15], [11, 10, 10, 11, 11, 10, 10, 11, 11, 10, 10, 11, 11])
    this.up = IndexedSurface.table([], [], 256)
    this.upWindow = new Array<number>(256).fill(0).map((_, n) => (n < 16 ? n + 16 : n))
    this.pressedWindow = Array.from(this.pressed, (n, i) => (i < 16 ? n + 16 : n))
    this.dark = new Array<number>(256).fill(0).map((_, n) => WindowArt.DARK + (n & 15))
  }

  // The inside tile: the view shows through it, darkened
  static get INSIDE (): number { return 25 }
  // Where the darkened colours start in a window's palette
  static get DARK (): number { return 32 }

  /**
   * A frame by its name (a map of tile numbers) with its top left at (x, y); 0 tiles left alone. With `behind` (the
   * view's frame), the inside tiles show the view darkened, as the original's window (its fifth plane) does.
   */
  frame (surface: IndexedSurface, name: string, x: number, y: number, behind: IndexedSurface | null = null): void {
    const rows = this.layout.frames[name]
    if (!rows) return
    rows.forEach((row, r) => row.forEach((tile, c) => {
      if (!tile) return
      const tx = x + c * 16
      const ty = y + r * 8
      if (tile === WindowArt.INSIDE && behind) surface.blit(behind, { sx: tx, sy: ty, w: 16, h: 8, dx: tx, dy: ty, map: this.dark })
      else this.pictures.draw(surface, 'window.tile' + tile, tx, ty)
    }))
  }

  /** A placed frame from a descriptor ({ frame, frameX, frameY }). */
  place (surface: IndexedSurface, part: PlacedFrame | null | undefined, behind: IndexedSurface | null = null): void {
    if (part && part.frame) this.frame(surface, part.frame, part.frameX, part.frameY, behind)
  }

  /** An icon button, drawn green while pressed; in a window its colours are the window's. */
  button (surface: IndexedSurface, icon: number, x: number, y: number, { pressed = false, window = true }: ButtonOptions = {}): void {
    if (!icon) return
    const map = window ? (pressed ? this.pressedWindow : this.upWindow) : (pressed ? this.pressed : null)
    this.pictures.draw(surface, 'button.' + icon, x, y, map ? { map } : {})
  }

  /** A bar of `steps` steps (at most 20) from (x, y): green, or another colour. */
  bar (surface: IndexedSurface, x: number, y: number, steps: number, colour = 11, window = true): void {
    const n = Math.max(0, Math.min(20, steps))
    for (let i = 0; i < n; i++) surface.fill(x + i * 4, y, 3, 7, window ? colour + 16 : colour)
  }
}
