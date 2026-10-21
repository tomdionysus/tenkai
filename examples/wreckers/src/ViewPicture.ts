// The picture of a full screen drawn in the original's view (256 by 128 at (32, 7)) in palette numbers, as the
// original draws into its back buffer: icons, masked pieces, lines and the two fonts' text, on a Tenkai
// IndexedSurface shown through an IndexedScene in palette A. Used by the game control menu (src/GameMenu.ts) and the
// long range scanner (src/Scanner.ts).

import { IndexedSurface, IndexedScene, Palette, BitmapFont } from '../../../index.ts'
import { ScreenText } from '../common/ScreenText.ts'
import { BackBuffer } from './BackBuffer.ts'
import type { ColourMap, ColourTable, Rect } from '../../../index.ts'

/** A picture to read as palette numbers. */
type Image = HTMLImageElement | HTMLCanvasElement

/** The pictures a {@link ViewPicture} reads: the icons and the two fonts. */
export interface ViewPictureImages {
  icons: Image
  small: Image
  large: Image
}

/** A line of a line list: `length` pixels from (x, y), across or down. */
export interface ViewLine {
  x: number
  y: number
  length: number
  colour: number
  vertical: boolean
}

export const VIEW = { x: 32, y: 7, width: 256, height: 128 }

/**
 * The view of the back buffer (x 32-287, y 7-134) as palette numbers, with the original's drawing routines, and
 * the picture shown (palette A). The menu and the scanner share it.
 */
export class ViewPicture {
  declare palette: Palette
  declare icons: IndexedSurface
  declare small: number[][]
  declare large: number[][]
  declare surface: IndexedSurface
  declare scene: IndexedScene

  /**
   * @param images { icons (screens-icons.png), small, large (font-small.png, font-large.png) }
   * @param palette palette A as '#rrggbb'
   */
  constructor (images: ViewPictureImages, palette: string[]) {
    this.palette = Palette.fromCSS(palette)
    this.icons = IndexedSurface.fromImage(images.icons, this.palette)
    this.small = BitmapFont.readBits(images.small, 4, 6, 48, { columns: 16 })
    this.large = BitmapFont.readBits(images.large, 8, 8, 48, { columns: 16 })
    // The view of the back buffer, transparent where nothing is drawn, shown where it is
    this.surface = new IndexedSurface({ width: VIEW.width, height: VIEW.height, transparent: true })
    this.scene = new IndexedScene({ surface: this.surface, palette: this.palette, x: VIEW.x, y: VIEW.y })
  }

  /** A picture (an image or canvas in palette A) as palette numbers, for `masked`. */
  indexed (image: Image): IndexedSurface {
    return IndexedSurface.fromImage(image, this.palette)
  }

  get (x: number, y: number): number {
    const c = this.surface.get(x - VIEW.x, y - VIEW.y)
    return c === undefined || c < 0 ? 0 : c
  }

  set (x: number, y: number, c: number): void {
    this.surface.set(x - VIEW.x, y - VIEW.y, c)
  }

  // The view cleared
  clear (): void {
    this.surface.clear(0)
  }

  // A rectangle filled, in the screen's coordinates
  fill (x: number, y: number, width: number, height: number, c: number): void {
    this.surface.fill(x - VIEW.x, y - VIEW.y, width, height, c)
  }

  // Every drawn pixel in a rectangle of the screen mapped through a function of its colour
  remap (fn: ColourTable, rect: Rect): void {
    this.surface.remap(fn, { x: rect.x - VIEW.x, y: rect.y - VIEW.y, width: rect.width, height: rect.height })
  }

  // Icon n of the icon table, 16 by 16, opaque
  icon (n: number, x0: number, y0: number): void {
    this.surface.fill(x0 - VIEW.x, y0 - VIEW.y, 16, 16, 0)
    this.surface.blit(this.icons, { sx: n * 16, sy: 0, w: 16, h: 16, dx: x0 - VIEW.x, dy: y0 - VIEW.y })
  }

  // A picture (indexed()) drawn where it is not transparent (as the masked icons and the monitor rows: colour 0
  // is transparent, and their pictures carry it as such; an opaque black is colour 1, drawn)
  // is transparent, and their pictures carry it as such; an opaque black is colour 1, drawn), its colours through
  // `map` (a colour table) when one is given
  masked (image: IndexedSurface, sx: number, sy: number, width: number, height: number, x0: number, y0: number, map?: ColourMap | null): void {
    this.surface.blit(image, { sx, sy, w: width, h: height, dx: x0 - VIEW.x, dy: y0 - VIEW.y, map })
  }

  // x_line / y_line (the line lists): a line of `length` pixels from (x, y), across or down
  line (l: ViewLine): void {
    this.surface.line(l.x - VIEW.x, l.y - VIEW.y, l.length, l.colour, l.vertical)
  }

  // The small font, 4 pixels apart, each 4 by 6 cell opaque (ink colour 15, the rest 0), from the byte
  // after `offset`'s; count + 1 characters, a line break 7 lines down; the cursor block where the count runs out,
  // or after the end while bit 2 of the tick is set
  drawSmall (glyphs: Readonly<Record<number, number>>, count: number, offset: number, cursor = false, tick = 0): void {
    let a6 = offset
    let a2 = offset
    let d7 = 7
    let flag = 1
    let n = count
    const glyph = (g: number): void => {
      const old = flag
      flag ^= 1
      if (old) {
        a2 += d7
        d7 ^= 6
      }
      const [x0, y0] = BackBuffer.xy(a2)
      const x = x0 + (old ? 0 : 4)
      // Each cell solid: the ink colour 15 on colour 0
      this.surface.bits(this.small[g] || this.small[0], x - VIEW.x, y0 - VIEW.y, 15, 4, 0)
    }
    for (let i = 0; ; i++) {
      const c = glyphs[i]
      if (c === ScreenText.END || c === undefined) {
        if (cursor && tick & 4) glyph(ScreenText.CURSOR)
        return
      }
      if (c === ScreenText.NEWLINE) {
        a6 += 0x460
        a2 = a6
        d7 = 7
        flag = 1
        continue
      }
      glyph(c)
      if (--n === -1) {
        if (cursor) glyph(ScreenText.CURSOR)
        return
      }
    }
  }

  // The large font, 8 pixels apart, only the ink drawn (in `colour`); a line break 10 lines down; any
  // byte of $80 or more ends
  drawLarge (glyphs: Readonly<Record<number, number>>, count: number, offset: number, colour: number, cursor = false, tick = 0): void {
    let a6 = offset
    let a2 = offset
    let d7 = a2 & 1 ? 7 : 1
    let n = count
    const glyph = (g: number): void => {
      const [x0, y0] = BackBuffer.xy(a2)
      this.surface.bits(this.large[g] || this.large[0], x0 - VIEW.x, y0 - VIEW.y, colour, 8)
    }
    for (let i = 0; ; i++) {
      const c = glyphs[i]
      if (c === undefined || c >= 0x80) {
        if (cursor && tick & 4) glyph(ScreenText.CURSOR)
        return
      }
      if (c === ScreenText.NEWLINE) {
        a6 += 0x640
        a2 = a6
        d7 = a2 & 1 ? 7 : 1
        continue
      }
      glyph(c)
      a2 += d7
      d7 ^= 6
      if (--n === -1) {
        if (cursor) glyph(ScreenText.CURSOR)
        return
      }
    }
  }

  /** The picture, where it is in the original's screen, through palette A (transparent where nothing is drawn). */
  draw (context: CanvasRenderingContext2D): void {
    this.scene.draw(context)
  }
}
