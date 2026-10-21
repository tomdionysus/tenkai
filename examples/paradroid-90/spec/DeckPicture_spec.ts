import { describe, it, expect, vi } from 'vitest'
import { IndexedSurface, IndexedSheet } from '../../../index.ts'
import { DeckPicture } from '../src/DeckPicture.ts'
import type { CellPainter } from '../src/CellPainter.ts'
import type { FurnishedCell } from '../common/types.ts'

// Tile n is eight rows of eight pixels of colour n
const fill = (top: number, bottom: number) => new IndexedSurface({ width: 8, height: 8, pixels: Int16Array.from({ length: 64 }, (_, k) => (k < 32 ? top : bottom)) })
const TILES = new IndexedSheet(Array.from({ length: 4 }, (_, n) => fill(n, n)))
// A cell painter that makes a cell [top, bottom]: its top half one colour, its bottom half another
const CELLS = { compose: ([top, bottom]: [number, number]) => fill(top, bottom) } as unknown as CellPainter
// Cells as this painter takes them
const cells = (c: Record<string, [number, number]>) => c as unknown as Record<string, FurnishedCell>
// Deck 0: two rows, the first of tile 1, the second of tile 2 but its first column tile 3; deck 1: three rows of tile 0
const DECKS = [
  [new Array(40).fill(1), [3].concat(new Array(39).fill(2))],
  [new Array(40).fill(0), new Array(40).fill(0), new Array(40).fill(0)]
]

function picture () {
  return new DeckPicture({ tiles: TILES, decks: DECKS, cells: CELLS })
}

describe('DeckPicture', () => {
  it('should build a deck\'s picture from its tiles, forty across', () => {
    const p = picture()
    p.update(0, cells({}))
    expect(p.surface!.width).toEqual(320)
    expect(p.surface!.height).toEqual(16)
    expect(p.surface!.get(0, 0)).toEqual(1)
    expect(p.surface!.get(319, 7)).toEqual(1)
    expect(p.surface!.get(7, 8)).toEqual(3)
    expect(p.surface!.get(8, 8)).toEqual(2)
    expect(p.surface!.get(319, 15)).toEqual(2)
  })

  it('should lay a composed cell over its tile', () => {
    const p = picture()
    p.update(0, cells({ 41: [10, 11] }))
    expect(p.surface!.get(8, 8)).toEqual(10)
    expect(p.surface!.get(15, 11)).toEqual(10)
    expect(p.surface!.get(8, 12)).toEqual(11)
    expect(p.surface!.get(16, 8)).toEqual(2)
    expect(p.cells[41]).toEqual('[10,11]')
  })

  it('should not redraw a cell that has not changed', () => {
    const p = picture()
    p.update(0, cells({ 1: [12, 12] }))
    vi.spyOn(p, 'cell')
    p.update(0, cells({ 1: [12, 12] }))
    expect(p.cell).not.toHaveBeenCalled()
    p.update(0, cells({ 1: [13, 13] }))
    expect(p.cell).toHaveBeenCalledWith(1, [13, 13], '[13,13]')
    expect(p.surface!.get(8, 0)).toEqual(13)
  })

  it('should put a cell back to its tile when its furniture is gone', () => {
    const p = picture()
    p.update(0, cells({ 40: [15, 15], 41: [14, 14] }))
    p.update(0, cells({ 41: [14, 14] }))
    expect(p.surface!.get(0, 8)).toEqual(3)
    expect(p.surface!.get(8, 8)).toEqual(14)
    expect(Object.keys(p.cells)).toEqual(['41'])
  })

  it('should put every cell back when no cells are sent', () => {
    const p = picture()
    p.update(0, cells({ 0: [15, 15] }))
    p.update(0, undefined)
    expect(p.surface!.get(0, 0)).toEqual(1)
    expect(p.cells).toEqual({})
  })

  it('should rebuild the picture when the deck changes, its cells forgotten', () => {
    const p = picture()
    p.update(0, cells({ 0: [15, 15] }))
    const first = p.surface
    p.update(1, cells({}))
    expect(p.surface).not.toBe(first)
    expect(p.surface!.height).toEqual(24)
    expect(p.surface!.get(0, 0)).toEqual(0)
    expect(p.cells).toEqual({})
  })

  it('should not rebuild the picture for the same deck', () => {
    const p = picture()
    p.update(0, cells({}))
    const first = p.surface
    p.update(0, cells({}))
    expect(p.surface).toBe(first)
  })

  it('should build an empty picture for a deck it has no map for', () => {
    const p = picture()
    p.update(7, cells({}))
    expect(p.surface!.width).toEqual(320)
    expect(p.surface!.height).toEqual(0)
  })
})
