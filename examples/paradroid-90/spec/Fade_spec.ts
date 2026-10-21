import { describe, it, expect } from 'vitest'
import { Fade } from '../tools/original/Fade.ts'

describe('Fade', () => {
  it('should start still, black, with no palette', () => {
    const f = new Fade()
    expect(f.values()).toEqual({ palette: 0, step: 0, level: 0, target: 0 })
    expect(f.moving).toBe(false)
  })

  it('should be moving while its step is not nought', () => {
    expect(new Fade({ step: 0xfff8 }).moving).toBe(true)
  })

  it('should wrap its words at 16 bits', () => {
    const f = new Fade({ level: 0x10100 })
    expect(f.level).toBe(0x100)
    f.step = -8
    expect(f.step).toBe(0xfff8)
  })

  it('should give its words signed', () => {
    const f = new Fade({ step: 0xfff8, level: 0x8000, target: 0xff })
    expect(f.signedStep).toBe(-8)
    expect(f.signedLevel).toBe(-0x8000)
    expect(f.signedTarget).toBe(0xff)
  })

  it('should give back the same values when made from its values', () => {
    const f = new Fade({ step: 8, level: 0x40, target: 0xff, palette: 0x31000 })
    expect(new Fade(f.values()).values()).toEqual(f.values())
  })
})
