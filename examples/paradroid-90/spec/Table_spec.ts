import { describe, it, expect } from 'vitest'
import { Table } from '../common/Table.ts'
import type { TableKind } from '../common/types.ts'

describe('Table', () => {
  it('should give an entry by its index', () => {
    const t = new Table({ kind: 'u16', entries: [5, 6, 7] })
    expect(t.entry(0)).toBe(5)
    expect(t.entry(2)).toBe(7)
  })

  it('should give an entry by its place from the table\'s start, by the size of its kind', () => {
    expect(new Table({ kind: 'u8', entries: [1, 2, 3] }).offset(2)).toBe(3)
    expect(new Table({ kind: 's16', entries: [1, -2, 3] }).offset(2)).toBe(-2)
    expect(new Table({ kind: 'u32', entries: [1, 2, 3] }).offset(8)).toBe(3)
  })

  it('should refuse an entry it does not have', () => {
    expect(() => new Table({ kind: 'u8', entries: [1] }).entry(1)).toThrow('no entry 1 in the table')
  })

  it('should refuse a place between its entries', () => {
    expect(() => new Table({ kind: 'u32', entries: [1, 2] }).offset(2)).toThrow('no entry at 2 in a table of u32 entries')
  })

  it('should refuse a kind of entry it does not know', () => {
    expect(() => new Table({ kind: 'quad' as TableKind, entries: [] })).toThrow('no table entry of kind quad')
  })
})
