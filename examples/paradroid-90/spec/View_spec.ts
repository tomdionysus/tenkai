import { describe, it, expect } from 'vitest'
import { View } from '../tools/original/View.ts'

describe('View', () => {
  it('should start with every field nought', () => {
    for (const v of Object.values(new View().values())) expect(v).toBe(0)
  })

  it('should give the lowest the view goes', () => {
    expect(View.BOTTOM).toBe(0x540)
  })

  it('should wrap its words at 16 bits', () => {
    const v = new View({ y: 0x10010 })
    expect(v.y).toBe(0x10)
    v.step = -4
    expect(v.step).toBe(0xfffc)
  })

  it('should give its words signed', () => {
    const v = new View({ y: 0xffff, step: 0xfffc, topLimit: 0x8000, ringTop: 0x7fff, rowsToDraw: 0xfff0, rowBottom: 0xffff })
    expect(v.signedY).toBe(-1)
    expect(v.signedStep).toBe(-4)
    expect(v.signedTopLimit).toBe(-0x8000)
    expect(v.signedRingTop).toBe(0x7fff)
    expect(v.signedRowsToDraw).toBe(-16)
    expect(v.signedRowBottom).toBe(-1)
    expect(View.signed(0x8001)).toBe(-0x7fff)
  })

  it('should keep the ring\'s line in the low byte of its top', () => {
    const v = new View({ ringTop: 0x1234 })
    expect(v.ringLine).toBe(0x34)
    v.ringLine = 0x1ff
    expect(v.ringTop).toBe(0x12ff)
  })

  it('should keep the ring\'s row line in the low byte of its row top', () => {
    const v = new View({ ringRowTop: 0xab00 })
    expect(v.ringRowLine).toBe(0)
    v.ringRowLine = 0x42
    expect(v.ringRowTop).toBe(0xab42)
  })

  it('should give back the same values when made from its values', () => {
    const v = new View({ x: 8, y: 0x400, step: 0xfffe, topLimit: 0x500, ringTop: 0x120, rowsToDraw: 3, rowTop: 0x10, rowBottom: 0x110, ringRowTop: 0x80, ringRow: 7 })
    expect(new View(v.values()).values()).toEqual(v.values())
  })
})
