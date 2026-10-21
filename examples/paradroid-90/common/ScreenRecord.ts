// What stays on the original's screen, in the order it was drawn: letters printed or drawn by objects and pictures
// drawn straight onto the screen or copied into the backdrop. The original never restores these, so they stay until
// drawn over, until a sprite's restore from the backdrop rubs letters out where it passed, or until the screen
// changes. The clients redraw the record each frame, under the moving objects.

import type { LetterEntry, Picture, PixelBlock, RecordEntry } from './types.ts'

/** A sprite's rectangle: [x, y, width, height]. */
export type Rect = [number, number, number, number]

/** What stays: a letter (with its font's height, 16 when not given), a picture, a block of pixels. */
export type Stamp = ['l', LetterEntry, number | undefined] | ['b', Picture] | ['p', PixelBlock]

export class ScreenRecord {
  declare stamps: Map<string, Stamp>
  declare restoring: Rect[]

  constructor () {
    this.reset()
  }

  /** A new screen: nothing on it. */
  reset (): void {
    this.stamps = new Map()
    this.restoring = []
  }

  /** A letter, [code, x, y, font, ink, waves]: a letter drawn where another was replaces it (moved to the top). */
  letter (l: LetterEntry, height?: number): void {
    const key = 'l:' + l[1] + ',' + l[2]
    this.stamps.delete(key)
    this.stamps.set(key, ['l', l, height])
  }

  /** A picture as the clients draw an object; drawn again, it moves to the top. */
  picture (entry: Picture): void {
    const place = entry[2] + ',' + entry[3]
    const key = 'b:' + place + ',' + entry[1]
    this.stamps.delete(key)
    // A frame-table picture drawn where another was drawn covers it
    if (entry[0] === 4) {
      for (const [k, s] of this.stamps) if (s[0] === 'b' && s[1][0] === 4 && s[1][2] + ',' + s[1][3] === place) this.stamps.delete(k)
    }
    this.stamps.set(key, ['b', entry])
  }

  /** A block of pixels, { x, y, width, height, hex } (a colour a digit). */
  pixels (block: PixelBlock): void {
    this.stamps.set('p:' + block.x + ',' + block.y, ['p', block])
  }

  /** A sprite's rectangle, restored from the backdrop as the next pass is drawn. */
  covered (rect: Rect): void {
    this.restoring.push(rect)
  }

  /** The letters under the last pass's sprites rubbed out. */
  restore (): void {
    const rects = this.restoring
    this.restoring = []
    if (!rects.length) return
    for (const [key, s] of this.stamps) {
      if (s[0] !== 'l') continue
      const [, x, y] = s[1]
      const h = s[2] || 16
      if (rects.some(([rx, ry, rw, rh]) => x < rx + rw && x + 16 > rx && y < ry + rh && y + h > ry)) this.stamps.delete(key)
    }
  }

  /** The record for the clients: ['l', letter] and ['b', picture] in drawing order. */
  list (): RecordEntry[] {
    return [...this.stamps.values()].map(([kind, what]) => [kind, what] as RecordEntry)
  }
}
