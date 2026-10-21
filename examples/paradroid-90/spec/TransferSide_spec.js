import { describe, it, expect } from 'vitest'
import { TransferSide } from '../common/TransferSide.js'

describe('TransferSide', () => {
  it('should start with every word nought and no circuit', () => {
    const s = new TransferSide()
    expect(s.board).toBeNull()
    for (const k of TransferSide.SIXTEEN_BIT) expect(s[k]).toBe(0)
  })

  it('should wrap its words at 16 bits', () => {
    const s = new TransferSide({ x: 0x10020 })
    expect(s.x).toBe(0x20)
    s.pulsers = -1
    expect(s.pulsers).toBe(0xffff)
  })

  it('should keep its circuit\'s place as given', () => {
    expect(new TransferSide({ board: 0xa8 }).board).toBe(0xa8)
  })

  it('should give back the same values when made from its values', () => {
    const s = new TransferSide({ frames: 0x100, framesOther: 0x200, id: 1, sound: 2, colour: 3, colourWord: 4, x: 5, step: 6, pulsers: 7, row: 8, aim: 9, board: 0x38 })
    expect(new TransferSide(s.values()).values()).toEqual(s.values())
  })
})
