// Pictures packed into one sheet: laid left to right in rows (a row as tall as its tallest), a new row when the
// next would pass the sheet's width. Gives each picture's place on the sheet and the sheet's pixels.

import type { NumberPicture } from './NumberPng.ts'

/** A picture's place on a sheet. */
export interface SheetPlace {
  x: number
  y: number
  width: number
  height: number
}

export class SheetPacker {
  /**
   * @param pictures { width, height, pixels } each (palette numbers, -1 clear, row by row)
   * @param width the sheet's width
   * @returns { width, height, pixels, places: [{ x, y, width, height }] }
   */
  static pack (pictures: NumberPicture[], width: number): { width: number, height: number, pixels: Int16Array, places: SheetPlace[] } {
    const places: SheetPlace[] = []
    let x = 0
    let y = 0
    let tallest = 0
    for (const p of pictures) {
      if (x + p.width > width) { x = 0; y += tallest; tallest = 0 }
      places.push({ x, y, width: p.width, height: p.height })
      x += p.width
      tallest = Math.max(tallest, p.height)
    }
    const height = Math.max(1, y + tallest)
    const pixels = new Int16Array(width * height).fill(-1)
    pictures.forEach((p, i) => {
      const at = places[i]
      for (let r = 0; r < p.height; r++) {
        for (let c = 0; c < p.width; c++) pixels[(at.y + r) * width + at.x + c] = p.pixels[r * p.width + c]
      }
    })
    return { width, height, pixels, places }
  }
}
