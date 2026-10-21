import { describe, it, expect } from 'vitest'
import { Transfer } from '../common/Transfer.js'
import { TransferBoard } from '../common/TransferBoard.js'
import { TransferSide } from '../common/TransferSide.js'

describe('Transfer', () => {
  it('should start with an empty board, two sides and every word nought', () => {
    const t = new Transfer()
    expect(t.board).toEqual(expect.any(TransferBoard))
    expect(t.now).toEqual(expect.any(TransferSide))
    expect(t.other).toEqual(expect.any(TransferSide))
    expect(t.evaluatedBoard).toBeNull()
    for (const k of Transfer.SIXTEEN_BIT) expect(t[k]).toBe(0)
  })

  it('should make its board and sides from the values given', () => {
    const t = new Transfer({ board: [1, 2], now: { id: 5 }, other: { id: 6 } })
    expect(t.board.cell(1)).toBe(2)
    expect(t.now.id).toBe(5)
    expect(t.other.id).toBe(6)
  })

  it('should wrap its words at 16 bits', () => {
    const t = new Transfer({ result: 0x1000e })
    expect(t.result).toBe(14)
    t.move = -1
    expect(t.move).toBe(0xffff)
  })

  it('should give the move signed', () => {
    expect(new Transfer({ move: 0xffff }).signedMove).toBe(-1)
    expect(new Transfer({ move: 1 }).signedMove).toBe(1)
  })

  it('should swap the side worked on with the other', () => {
    const t = new Transfer({ now: { id: 1 }, other: { id: 2 } })
    const [now, other] = [t.now, t.other]
    t.swap()
    expect(t.now).toBe(other)
    expect(t.other).toBe(now)
  })

  it('should give back the same values when made from its values', () => {
    const t = new Transfer({ board: [0, 1, 2, 3], now: { id: 1, board: 28 }, other: { id: 2 }, playerSide: 0x1c, result: 14, blink: 3 })
    t.evaluatedBoard = 84
    const copy = new Transfer(t.values())
    expect(copy.values()).toEqual(t.values())
    expect(copy.evaluatedBoard).toBe(84)
  })
})
