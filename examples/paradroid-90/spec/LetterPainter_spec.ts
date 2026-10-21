import { describe, it, expect } from 'vitest'
import { IndexedSurface } from '../../../index.ts'
import { LetterPainter } from '../src/LetterPainter.ts'
import type { PictureSheets } from '../src/PictureSheets.ts'
import type { LetterEntry } from '../common/types.ts'

// One font at $100 with the letter 65: two rows, colour 0 the screen showing through
const A = new IndexedSurface({ width: 4, height: 2, transparent: true, pixels: Int16Array.from([0, 1, 2, 0, 3, 0, 0, 3]) })
const PICTURES = { glyph: (font: number, code: number) => (font === 0x100 && code === 65 ? A : null) } as unknown as PictureSheets
// Letters as these pictures take them: the font a number
const letters = (...l: number[][]) => l as unknown as LetterEntry[]

// An ink's tables as hex: a row's 16 colours, a byte each
function ink (...rows: number[][]): string {
  return rows.map((row) => row.map((c) => c.toString(16).padStart(2, '0')).join('')).join('')
}

const COUNT = Array.from({ length: 16 }, (_, v) => v)
// Row 0 turns each colour v to 15 - v; row 1 keeps it
const PLAIN = ink(COUNT.map((v) => 15 - v), COUNT)
// A plane ink: its first byte, the rest left as they come
const plane = (first: number) => ink([first].concat(COUNT.slice(1)), COUNT)

function screen (colour = 0) {
  const s = new IndexedSurface({ width: 8, height: 4 })
  s.clear(colour)
  return s
}

const row = (s: IndexedSurface, y: number) => Array.from(s.pixels.slice(y * s.width, (y + 1) * s.width))

describe('LetterPainter', () => {
  it('should read an ink\'s table for a row, to colours 0-15', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    expect(p.table(PLAIN, 0)).toEqual(COUNT.map((v) => 15 - v))
    expect(p.table(PLAIN, 1)).toEqual(COUNT)
    expect(p.table('ff'.repeat(16), 0)[0]).toEqual(15)
  })

  it('should keep a table once made', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    expect(p.table(PLAIN, 0)).toBe(p.table(PLAIN, 0))
  })

  it('should draw a letter through its ink, row by row, leaving colour 0 to the screen', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(9)
    p.paint(s, letters([65, 2, 1, 0x100, 0, -1]), [PLAIN], [])
    expect(row(s, 0)).toEqual([9, 9, 9, 9, 9, 9, 9, 9])
    expect(row(s, 1)).toEqual([9, 9, 9, 14, 13, 9, 9, 9])
    expect(row(s, 2)).toEqual([9, 9, 3, 9, 9, 3, 9, 9])
  })

  it('should shift each row across by its wave', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen()
    p.paint(s, letters([65, 0, 0, 0x100, 0, 1]), [PLAIN], [[], [2, -0]])
    expect(row(s, 0)).toEqual([0, 0, 0, 14, 13, 0, 0, 0])
    expect(row(s, 1)).toEqual([3, 0, 0, 3, 0, 0, 0, 0])
  })

  it('should clear a plane under the letter\'s shape for an ink from $10', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(15)
    p.paint(s, letters([65, 0, 0, 0x100, 0, -1]), [plane(0x11)], [])
    expect(row(s, 0)).toEqual([15, 13, 13, 15, 15, 15, 15, 15])
    expect(row(s, 1)).toEqual([13, 15, 15, 13, 15, 15, 15, 15])
  })

  it('should set a plane under the letter\'s shape for an ink from $14', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(0)
    p.paint(s, letters([65, 0, 0, 0x100, 0, -1]), [plane(0x17)], [])
    expect(row(s, 0)).toEqual([0, 8, 8, 0, 0, 0, 0, 0])
    expect(row(s, 1)).toEqual([8, 0, 0, 8, 0, 0, 0, 0])
  })

  it('should draw nothing for an ink from $18', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(5)
    p.paint(s, letters([65, 0, 0, 0x100, 0, -1]), [plane(0x18)], [])
    expect(Array.from(s.pixels).every((c) => c === 5)).toBe(true)
  })

  it('should skip letters it has no rows for', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(5)
    p.paint(s, letters([66, 0, 0, 0x100, 0, -1], [65, 0, 0, 0x300, 0, -1]), [PLAIN], [])
    expect(Array.from(s.pixels).every((c) => c === 5)).toBe(true)
  })

  it('should draw a letter whose ink is missing in colour 0', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen(5)
    p.paint(s, letters([65, 0, 0, 0x100, 3, -1]), [PLAIN], [])
    expect(row(s, 0)).toEqual([5, 0, 0, 5, 5, 5, 5, 5])
  })

  it('should clip a letter to the screen', () => {
    const p = new LetterPainter({ pictures: PICTURES })
    const s = screen()
    expect(() => p.paint(s, letters([65, 6, 3, 0x100, 0, -1], [65, -2, -1, 0x100, 0, -1]), [PLAIN], [])).not.toThrow()
    expect(row(s, 3)).toEqual([0, 0, 0, 0, 0, 0, 0, 14])
    expect(row(s, 0)).toEqual([0, 3, 0, 0, 0, 0, 0, 0])
  })
})
