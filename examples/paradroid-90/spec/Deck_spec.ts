import { describe, it, expect } from 'vitest'
import { Deck, COLUMNS, ROWS } from '../tools/original/Deck.ts'
import type { OverlayEntry } from '../common/types.ts'

describe('Deck', () => {
  const cells = COLUMNS * ROWS
  const make = (overlays = {}) => new Deck({ tiles: new Array(cells).fill(0), heads: new Array(cells).fill(0), overlays })

  it('should be 40 cells across and 192 down', () => {
    expect([COLUMNS, ROWS, Deck.COLUMNS]).toEqual([40, 192, 40])
    const d = make()
    expect(d.tiles.length).toBe(cells)
    expect(d.heads.length).toBe(cells)
  })

  it('should find the cell under a deck point, eight pixels a cell', () => {
    const d = make()
    expect(d.cellAt(0, 0)).toBe(0)
    expect(d.cellAt(8, 16)).toBe(2 * 40 + 1)
    expect(d.cellAt(15, 15)).toBe(40 + 1)
    expect(d.cellAt(319, 1535)).toBe(191 * 40 + 39)
  })

  it('should take a deck point\'s words as signed', () => {
    const d = make()
    expect(d.cellAt(0xfff8, 0)).toBe(-1)
    expect(d.cellAt(0, 0xfff8)).toBe(-40)
  })

  it('should set and give a cell\'s tile and first overlay as words', () => {
    const d = make()
    d.setTile(5, 0x14020)
    d.setHead(5, 0x30)
    expect(d.tile(5)).toBe(0x4020)
    expect(d.head(5)).toBe(0x30)
  })

  it('should copy the overlays it is given', () => {
    const given = { 16: { next: 0, prev: 0, picture: 3, cell: 5, flags: 0, rest: [0, 0, 0] } }
    const d = make(given)
    d.overlay(16).picture = 9
    expect(given[16].picture).toBe(3)
  })

  it('should make an overlay not laid when asked for one it does not have', () => {
    const d = make()
    expect(d.overlay(0x40)).toEqual({ next: 0, prev: 0, picture: 0, cell: -1, flags: 0, rest: [0, 0, 0] })
    expect(d.overlay(0x40)).toBe(d.overlay(0x40))
  })

  it('should give the overlays laid on a cell, first to last', () => {
    const d = make({ 16: { next: 0x30 }, 0x30: { next: 0x20 }, 0x20: { next: 0 } })
    d.setHead(7, 16)
    expect(d.chain(7)).toEqual([16, 0x30, 0x20])
    expect(d.chain(8)).toEqual([])
  })

  it('should stop a chain that loops', () => {
    const d = make({ 16: { next: 0x20 }, 0x20: { next: 16 } })
    d.setHead(0, 16)
    expect(d.chain(0).length).toBe(1000)
  })

  it('should give its census with the overlays in order, named in hex', () => {
    const d = make({ 0x30: { next: 0 }, 16: { next: 0x30 } })
    d.setTile(1, 0x40)
    const c = d.census()
    expect(Object.keys(c.overlays)).toEqual(['10', '30'])
    expect(c.overlays['10']).toEqual({ next: 0x30 })
    expect(c.tiles[1]).toBe(0x40)
    expect(c.heads.length).toBe(cells)
  })

  it('should give copies in its census', () => {
    const d = make({ 16: { next: 0 } })
    d.census().overlays['10'].next = 5
    expect(d.overlay(16).next).toBe(0)
  })

  it('should make the same deck from its census', () => {
    const d = make({ 16: { next: 0x20, cell: 3 }, 0x20: { next: 0, cell: 3 } })
    d.setHead(3, 16)
    d.setTile(3, 0x6000)
    const c = d.census()
    const overlays: Record<number, OverlayEntry> = {}
    for (const [k, v] of Object.entries(c.overlays)) overlays[parseInt(k, 16)] = v
    expect(new Deck({ tiles: c.tiles, heads: c.heads, overlays }).census()).toEqual(c)
  })
})
