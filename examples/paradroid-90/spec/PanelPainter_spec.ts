import { describe, it, expect, beforeEach } from 'vitest'
import { IndexedSurface } from '../../../index.ts'
import { PanelPainter } from '../src/PanelPainter.ts'
import type { PanelLayout, PanelStep } from '../src/PanelLayout.ts'
import type { PictureSheets } from '../src/PictureSheets.ts'
import type { PanelValues } from '../common/types.ts'

// Glyphs of nine rows of eight: glyph n all pixel value (n % 3) + 1, glyph 3 only its first pixel set on its second
// plane (value 2), the rest clear; then the picture, one row of sixteen. The panel's sheet gives them in that order
const surface = (width: number, height: number, pixels: number[]) => new IndexedSurface({ width, height, pixels: Int16Array.from(pixels) })
const SHEET = [1, 2, 3].map((v) => surface(8, 9, new Array(72).fill(v)))
SHEET.push(surface(8, 9, Array.from({ length: 72 }, (_, k) => (k % 8 === 0 ? 2 : 0))))
SHEET.push(surface(16, 1, [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3]))
const PICTURES = { panel: { get: (n: number) => SHEET[n] } } as unknown as PictureSheets
const ART = {
  glyphs: [0, 1, 2, 3].map(() => ({ x: 0, y: 0, w: 8, h: 9 })),
  top: 9,
  columns: [14, 30, 46, 62, 238, 254, 270, 286],
  entries: [0, 1, 2, 3, 4, 5, 6, 7, 7],
  pictures: [{ sprite: 2, x: 100, y: 190, sheet: { x: 0, y: 0, w: 16, h: 1 } }],
  colours: { 9: ['abc'] }
}

// A target that keeps its pixels by place
class FakeTarget {
  declare pixels: Map<string, number>
  constructor () { this.pixels = new Map() }
  set (x: number, y: number, c: number): void { this.pixels.set(x + ',' + y, c) }
  get (x: number, y: number): number | undefined { return this.pixels.get(x + ',' + y) }
}
// The fake stands in for the screen's surface
const asSurface = (t: FakeTarget): IndexedSurface => t as unknown as IndexedSurface
// A layout of the steps given
const layoutOf = (layout: (score: number, energy: number, most: number) => PanelStep[]): PanelLayout => ({ layout }) as unknown as PanelLayout

describe('PanelPainter', () => {
  let steps: PanelStep[]
  let painter: PanelPainter
  let target: FakeTarget

  beforeEach(() => {
    steps = []
    painter = new PanelPainter({ art: ART, pictures: PICTURES, layout: layoutOf((score, energy, most) => steps) })
    target = new FakeTarget()
  })

  it('should give the rows\' sprite colours from the art', () => {
    expect(painter.colours).toBe(ART.colours)
  })

  it('should draw nothing without a panel', () => {
    painter.paint(asSurface(target), null)
    expect(target.pixels.size).toBe(0)
  })

  it('should draw the pictures in their sprite pair\'s colours, leaving nought clear', () => {
    painter.paint(asSurface(target), { score: '0', energy: 0, most: 0 })
    expect(target.get(100, 190)).toBe(16 + 4 + 1)
    expect(target.get(101, 190)).toBe(16 + 4 + 2)
    expect(target.get(102, 190)).toBeUndefined()
    expect(target.get(115, 190)).toBe(16 + 4 + 3)
  })

  it('should draw a step\'s glyph in its column, two columns a sprite, from the panel\'s top', () => {
    steps.push({ column: 1, glyph: 0, over: false }, { column: 8, glyph: 2, over: false })
    painter.paint(asSurface(target), { score: '0', energy: 0, most: 0 })
    expect(target.get(14 + 8, 9)).toBe(16 + 1)
    expect(target.get(14 + 15, 17)).toBe(16 + 1)
    expect(target.get(14, 9)).toBeUndefined()
    expect(target.get(238, 9)).toBe(16 + 8 + 3)
  })

  it('should give the layout the score as a number and the energies', () => {
    const asked: number[][] = []
    painter.layout = layoutOf((...a) => { asked.push(a); return [] })
    painter.paint(asSurface(target), { score: '00012345', energy: 40, most: 96 })
    expect(asked).toEqual([[12345, 40, 96]])
  })

  describe('columns', () => {
    it('should replace a column\'s pixels when a glyph is drawn', () => {
      steps.push({ column: 0, glyph: 2, over: false }, { column: 0, glyph: 0, over: false })
      expect(painter.columns(0, 0, 0)[0][0]).toEqual([1, 1, 1, 1, 1, 1, 1, 1])
    })

    it('should lay a glyph over a column: its second plane clearing both, its bits set', () => {
      steps.push({ column: 0, glyph: 0, over: false }, { column: 0, glyph: 3, over: true })
      expect(painter.columns(0, 0, 0)[0][0]).toEqual([2, 1, 1, 1, 1, 1, 1, 1])
      steps.push({ column: 0, glyph: 1, over: true })
      expect(painter.columns(0, 0, 0)[0][0]).toEqual([2, 2, 2, 2, 2, 2, 2, 2])
    })

    it('should take columns past the sixteenth through the table, onto sprite 7 again', () => {
      steps.push({ column: 16, glyph: 2, over: false }, { column: 17, glyph: 0, over: false })
      const columns = painter.columns(0, 0, 0)
      expect(columns[14][0][0]).toBe(3)
      expect(columns[15][0][0]).toBe(1)
    })

    it('should leave out a glyph out of the table', () => {
      steps.push({ column: 0, glyph: -11, over: false })
      expect(painter.columns(0, 0, 0)[0][0][0]).toBe(0)
    })

    it('should leave out columns the table names no shown sprite for', () => {
      steps.push({ column: 18, glyph: 2, over: false })
      expect(painter.columns(0, 0, 0).every((c: number[][]) => c[0][0] === 0)).toBe(true)
    })
  })
})
