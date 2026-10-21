import { describe, it, expect } from 'vitest'
import { TransferBoard, OWNERS, VALUES, LEFT, RIGHT, ROW } from '../common/TransferBoard.ts'

describe('TransferBoard', () => {
  it('should lay out the owners, the values and the two circuits as cells along one strip', () => {
    expect([OWNERS, VALUES, LEFT, RIGHT]).toEqual([0, 14, 28, 84])
    expect(ROW).toBe(4)
    expect(TransferBoard.CELLS).toBe(140)
    // 14 owners, 14 values, then two circuits of 14 rows of a row's cells
    expect(VALUES - OWNERS).toBe(14)
    expect(LEFT - VALUES).toBe(14)
    expect(RIGHT - LEFT).toBe(14 * ROW)
    expect(TransferBoard.CELLS - RIGHT).toBe(14 * ROW)
  })

  it('should start empty', () => {
    const b = new TransferBoard()
    expect(b.values()).toEqual(new Array(140).fill(0))
  })

  it('should start from the cells given, as far as the board goes, wrapped to 16 bits', () => {
    const b = new TransferBoard(new Array(200).fill(0x10003))
    expect(b.values().length).toBe(140)
    expect(b.cell(139)).toBe(3)
  })

  it('should start from fewer cells than the board has, the rest nought', () => {
    const b = new TransferBoard([1, 2])
    expect(b.cell(1)).toBe(2)
    expect(b.cell(2)).toBe(0)
  })

  it('should set and give cells, wrapped to 16 bits', () => {
    const b = new TransferBoard()
    b.setCell(RIGHT, 0x11234)
    expect(b.cell(RIGHT)).toBe(0x1234)
  })

  it('should give cells signed', () => {
    const b = new TransferBoard()
    b.setCell(0, -2)
    expect(b.cell(0)).toBe(0xfffe)
    expect(b.signedCell(0)).toBe(-2)
    b.setCell(1, 0x7fff)
    expect(b.signedCell(1)).toBe(0x7fff)
  })

  it('should give a cell\'s signal as its high half', () => {
    const b = new TransferBoard()
    b.setCell(LEFT, 0x0504)
    expect(b.signal(LEFT)).toBe(5)
    expect(b.cell(LEFT) & 0xff).toBe(4)
  })

  it('should set a cell\'s signal, wrapped to 8 bits, keeping its low half', () => {
    const b = new TransferBoard()
    b.setCell(LEFT, 0x0516)
    b.setSignal(LEFT, 0x1ab)
    expect(b.signal(LEFT)).toBe(0xab)
    expect(b.cell(LEFT)).toBe(0xab16)
    b.setSignal(LEFT, 0)
    expect(b.cell(LEFT)).toBe(0x16)
  })

  it('should throw for a place off the board', () => {
    const b = new TransferBoard()
    expect(() => b.cell(140)).toThrow(/off the transfer board at cell 140/)
    expect(() => b.cell(-1)).toThrow(/off the transfer board/)
    expect(() => b.signedCell(140)).toThrow(/off the transfer board/)
    expect(() => b.setCell(140, 0)).toThrow(/off the transfer board/)
    expect(() => b.signal(-1)).toThrow(/off the transfer board/)
    expect(() => b.setSignal(140, 0)).toThrow(/off the transfer board/)
    expect(() => b.cell(139)).not.toThrow()
  })

  it('should give its values as a copy', () => {
    const b = new TransferBoard()
    b.values()[0] = 7
    expect(b.cell(0)).toBe(0)
  })

  it('should give back the same values when made from its values', () => {
    const b = new TransferBoard()
    b.setCell(VALUES + 2, 0x0102)
    expect(new TransferBoard(b.values()).values()).toEqual(b.values())
  })
})
