import { describe, it, expect } from 'vitest'
import { Ink } from '../common/Ink.ts'

describe('Ink', () => {
  const tables = (rows: number) => Array.from({ length: rows }, (_, r) => Array.from({ length: 16 }, (_, i) => ((r * 16 + i) & 0xff).toString(16).padStart(2, '0')).join(''))
  const exported = (perRow: boolean) => ({ place: '6000', name: '1234', perRow, tables: tables(perRow ? 32 : 1) })

  it('should read its name from the export', () => {
    expect(Ink.exported(exported(false)).name).toBe(0x1234)
  })

  it('should give sixteen colours a row', () => {
    expect(Ink.ROW).toBe(16)
  })

  it('should keep one row, every row the same, when not dyed', () => {
    const ink = Ink.exported(exported(false))
    expect(ink.dyed).toBe(false)
    expect(ink.colours.length).toBe(16)
    expect(Array.from(ink.row(0))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
    expect(Array.from(ink.row(5))).toEqual(Array.from(ink.row(0)))
  })

  it('should keep twenty-six rows, each its own, when dyed', () => {
    const ink = Ink.exported(exported(true))
    expect(ink.dyed).toBe(true)
    expect(ink.colours.length).toBe(26 * 16)
    expect(ink.row(1)[0]).toBe(16)
    expect(ink.row(1)[15]).toBe(31)
    expect(ink.row(25)[0]).toBe((25 * 16) & 0xff)
  })
})
