// Pictures of palette numbers as PNG files, as Tenkai's IndexedSurface.fromNumbers reads them: each number a grey
// level (the number times 8, so 0 to 31), clear pixels (-1) transparent.
import { Png } from './Png.ts'

/** A picture of palette numbers (-1 clear), row by row. */
export interface NumberPicture {
  width: number
  height: number
  pixels: ArrayLike<number>
}

const SCALE = 8

export class NumberPng {
  static get SCALE (): number { return SCALE }

  /** Writes `pixels` (palette numbers, -1 clear, row by row) as a `width` x `height` PNG. */
  static write (file: string, width: number, height: number, pixels: ArrayLike<number>): void {
    const rgba = new Uint8Array(width * height * 4)
    for (let i = 0; i < width * height; i++) {
      const n = pixels[i]
      if (n < 0) continue
      const g = n * SCALE
      rgba.set([g, g, g, 255], i * 4)
    }
    Png.write(file, width, height, rgba)
  }

  /** Reads one of `write`'s pictures: { width, height, pixels } (-1 where it is transparent). */
  static read (file: string): { width: number, height: number, pixels: Int16Array } {
    const png = Png.read(file)
    const pixels = new Int16Array(png.w * png.h)
    for (let y = 0; y < png.h; y++) {
      for (let x = 0; x < png.w; x++) {
        const [g, , , a] = png.rgba(x, y)
        pixels[y * png.w + x] = a < 128 ? -1 : Math.round(g / SCALE)
      }
    }
    return { width: png.w, height: png.h, pixels }
  }
}
