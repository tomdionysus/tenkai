import { describe, it, expect } from 'vitest'
import { RobotClass } from '../common/RobotClass.ts'
import type { RobotClassValues } from '../common/types.ts'

describe('RobotClass', () => {
  it('should take its fields and its offset', () => {
    // A class's values here are the spec's stand-ins
    const c = new RobotClass({ speed: 3, energy: 100 } as unknown as RobotClassValues, 0x40) as RobotClass & { speed: number }
    expect(c.speed).toBe(3)
    expect(c.energy).toBe(100)
    expect(c.offset).toBe(0x40)
  })

  it('should name the fields read as bytes and as longs', () => {
    expect(RobotClass.EIGHT_BIT).toEqual(['frameAdd', 'frameShift', 'aimOffset', 'drain'])
    expect(RobotClass.THIRTY_TWO_BIT).toEqual(['body', 'shotPlaces'])
  })

  it('should turn a heading by its offset and shift it down to a frame', () => {
    const c = new RobotClass({ frameAdd: 0x10, frameShift: 4 } as RobotClassValues, 0)
    expect(c.frameFor(0x1234)).toBe(0x124)
  })

  it('should turn only the heading\'s low byte, with no carry', () => {
    const c = new RobotClass({ frameAdd: 0x10, frameShift: 0 } as RobotClassValues, 0)
    expect(c.frameFor(0x00f8)).toBe(0x0008)
    expect(c.frameFor(0x01f8)).toBe(0x0108)
  })

  it('should shift by the low six bits of its shift', () => {
    const c = new RobotClass({ frameAdd: 0, frameShift: 0x44 } as RobotClassValues, 0)
    expect(c.frameFor(0x0080)).toBe(0x08)
  })
})
