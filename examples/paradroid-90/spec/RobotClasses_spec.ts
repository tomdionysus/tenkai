import { describe, it, expect } from 'vitest'
import { RobotClasses } from '../common/RobotClasses.ts'
import { RobotClass } from '../common/RobotClass.ts'
import type { RobotClassValues } from '../common/types.ts'

describe('RobotClasses', () => {
  // The classes' values here are the spec's stand-ins, a speed each
  const classes = () => new RobotClasses([
    { frameAdd: 0x11, speed: 0x0300, body: 0x00123456, drain: 0x22 },
    { frameAdd: 0x33, speed: 0x0500, body: 0x00abcdef, drain: 0x44 }
  ] as unknown as RobotClassValues[])
  const speed = (c: RobotClass) => (c as RobotClass & { speed: number }).speed

  it('should give a class\'s fields at its offset, 46 a class', () => {
    const c = classes().of(0x2e)
    expect(c).toEqual(expect.any(RobotClass))
    expect(c.frameAdd).toBe(0x33)
    expect(speed(c)).toBe(0x0500)
    expect(c.body).toBe(0x00abcdef)
    expect(c.drain).toBe(0x44)
    expect(c.offset).toBe(0x2e)
  })

  it('should give the same class each time', () => {
    const all = classes()
    expect(all.of(0x2e)).toBe(all.of(0x2e))
  })

  it('should take the offset as a signed word, refusing one before the table', () => {
    const all = classes()
    expect(all.of(0x1002e)).toBe(all.of(0x2e))
    expect(() => all.of(0xffd2)).toThrow('no robot class at -46')
  })

  it('should refuse an offset between classes or past the last', () => {
    const all = classes()
    expect(() => all.of(0x10)).toThrow('no robot class at 16')
    expect(() => all.of(0x5c)).toThrow('no robot class at 92')
  })

  it('should give the first class as the droid\'s', () => {
    const all = classes()
    expect(speed(all.droid)).toBe(0x0300)
    expect(all.droid).toBe(all.of(0))
  })
})
