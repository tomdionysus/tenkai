import { describe, it, expect } from 'vitest'
import Minimap from '../lib/Minimap.ts'
import IndexedSurface from '../lib/IndexedSurface.ts'
import { stub } from './helpers/spies.ts'

describe('Minimap', () => {
  var rows = (s: IndexedSurface) => Array.from({ length: s.height }, (v, y) => Array.from(s.pixels.slice(y * s.width, (y + 1) * s.width)).join(''))

  it('should scale an area of the map to fill its rectangle, with dots and the view outlined', () => {
    var s = new IndexedSurface({ width: 5, height: 5 })
    var m = new Minimap({ rect: { x: 1, y: 1, width: 4, height: 4 }, background: 0, outline: 9 })
    var area = { x: 10, y: 10, width: 2, height: 2 }
    expect(m.scale(area)).toBe(2)
    m.draw(s, { area, colour: (x, y) => (x === 10 ? 1 : null), dots: [{ x: 11, y: 11, colour: 3 }, { x: 0, y: 0, colour: 4 }] })
    expect(rows(s)).toEqual(['00000', '01100', '01100', '01133', '01133'])
    m.draw(s, { area, view: { x: 11, y: 10, width: 1, height: 1 } })
    expect(rows(s)).toEqual(['00000', '00099', '00099', '00000', '00000'])
  })

  it('should find the cell under a point', () => {
    var m = new Minimap({ rect: { x: 1, y: 1, width: 4, height: 4 } })
    var area = { x: 10, y: 10, width: 2, height: 2 }
    expect(m.cellAt(3, 2, area)).toEqual({ x: 11, y: 10 })
    expect(m.cellAt(0, 0, area)).toBe(null)
  })

  it('should let the game draw a cell or a dot itself, given a function for its colour', () => {
    var m = new Minimap({ rect: { x: 0, y: 0, width: 4, height: 4 }, background: 0 })
    var drawn: unknown[] = []
    var surface = stub<IndexedSurface>({ fill: () => {}, set: () => {} })
    m.draw(surface, {
      area: { x: 0, y: 0, width: 2, height: 2 },
      colour: (x, y) => x === 1 && y === 0 ? (s, px, py, size) => drawn.push(['cell', px, py, size]) : 3,
      dots: [{ x: 0, y: 1, colour: (s, px, py, size) => drawn.push(['dot', px, py, size]) }]
    })
    expect(drawn).toEqual([['cell', 2, 0, 2], ['dot', 0, 2, 2]])
  })
})
