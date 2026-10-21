// Draws the server's letters as the original's text drawing does: each letter's pixels (colour numbers 0-15 in the
// font) give way to the screen where they are 0; elsewhere the ink's table for that row gives the screen colour. An
// ink whose first colour is from 0x10 instead clears (0x10-0x13) or sets (0x14-0x17) one plane under the letter's shape;
// from 0x18 it draws nothing. Each row can be shifted across by the waves. A letter is its glyph from the font's
// sheet (see PictureSheets), drawn a row at a time through its row's colour table (an ink) or shading what is under
// it (a plane).
import type { IndexedSurface } from '../../../index.ts'
import type { LetterEntry } from '../common/types.ts'
import type { PictureSheets } from './PictureSheets.ts'

const PLANE_OPS = 0x10
const NOTHING = 0x18
const COLOURS = 16
const CLEAR = 0 // a glyph's colour that leaves the screen as it is
const MOST_TABLES = 4000 // the colour tables kept before they are made afresh

// A plane ink's first colour: the plane, and whether it sets the plane rather than clearing it
const PLANE = 3
const SETS = 4

export class LetterPainter {
  declare pictures: PictureSheets
  declare tables: Map<string, number[]>

  /**
   * @param options
   * @param options.pictures the fonts' glyphs
   */
  constructor ({ pictures }: { pictures: PictureSheets }) {
    this.pictures = pictures
    this.tables = new Map()
  }

  // An ink's colour table for a row (a letter's colour 0-15 to the screen's), made once
  table (ink: string, r: number): number[] {
    const key = ink + ':' + r
    let t = this.tables.get(key)
    if (!t) {
      t = Array.from({ length: COLOURS }, (_, v) => parseInt(ink.substr((r * COLOURS + v) * 2, 2), 16) & (COLOURS - 1))
      if (this.tables.size > MOST_TABLES) this.tables.clear()
      this.tables.set(key, t)
    }
    return t
  }

  /**
   * Draws letters onto `target`.
   * @param target
   * @param letters [code, x, y, font, ink, waves]
   * @param inks the inks' tables as hex
   * @param waves the waves' offsets a row
   */
  paint (target: IndexedSurface, letters: LetterEntry[], inks: string[], waves: number[][]): void {
    for (const [code, x, y, font, ink, wave] of letters) {
      const glyph = this.pictures.glyph(font, code)
      if (!glyph) continue
      this.letter(target, glyph, x, y, inks[ink] || '', wave >= 0 ? waves[wave] : null)
    }
  }

  // A glyph a row at a time (its colour 0 clear), each row shifted by its wave
  letter (target: IndexedSurface, glyph: IndexedSurface, x: number, y: number, ink: string, wave: number[] | null): void {
    const first = parseInt(ink.slice(0, 2), 16) || 0
    if (first >= NOTHING) return
    const plane = 1 << (first & PLANE)
    const planes = first & SETS ? (c: number): number => c | plane : (c: number): number => c & ~plane
    for (let r = 0; r < glyph.height; r++) {
      const dx = x + (wave ? wave[r] || 0 : 0)
      if (first >= PLANE_OPS) target.shade(glyph, { dx, dy: y, key: CLEAR, table: planes, clip: { x: 0, y: y + r, width: target.width, height: 1 } })
      else target.blit(glyph, { sy: r, h: 1, dx, dy: y + r, key: CLEAR, map: this.table(ink, r) })
    }
  }
}
