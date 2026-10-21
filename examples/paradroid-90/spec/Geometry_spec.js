import { describe, it, expect } from 'vitest'
import { Geometry } from '../common/Geometry.js'

describe('Geometry', () => {
  // A sine table as the original's: 256 words, 1 being $4000
  const sines = () => Array.from({ length: 256 }, (_, i) => Math.round(0x4000 * Math.sin(i * Math.PI / 128)))
  const geometry = () => new Geometry({ sines: sines() })

  describe('sinCos', () => {
    it('should give the sine and cosine as the table\'s words', () => {
      const g = geometry()
      expect(g.sinCos(0)).toEqual([0, 0x4000])
      expect(g.sinCos(64)).toEqual([0x4000, 0])
      expect(g.sinCos(128)).toEqual([0, -0x4000])
      expect(g.sinCos(192)).toEqual([-0x4000, 0])
    })

    it('should take only the angle\'s low byte', () => {
      const g = geometry()
      expect(g.sinCos(0x140)).toEqual(g.sinCos(0x40))
      expect(g.sinCos(-64)).toEqual(g.sinCos(192))
    })

    it('should keep the first 256 sines of a longer table, the cosines running on past them', () => {
      const g = new Geometry({ sines: sines().concat(sines().slice(0, 64)) })
      expect(g.sines.length).toBe(256)
      expect(g.sinCos(192)).toEqual([-0x4000, 0])
    })
  })

  describe('velocity', () => {
    it('should give a speed along the heading as 16.16', () => {
      const g = geometry()
      expect(g.velocity(0x100, 0)).toEqual([0x4000, 0])
      expect(g.velocity(0x100, 64)).toEqual([0, 0x4000])
    })

    it('should take the speed as a signed word', () => {
      expect(geometry().velocity(0xff00, 0)).toEqual([-0x4000, 0])
    })
  })

  describe('divide, divideSigned and signed16', () => {
    it('should divide unsigned with a remainder', () => {
      expect(Geometry.divide(10001, 100)).toEqual({ q: 100, r: 1 })
    })

    it('should give null when the unsigned quotient does not fit 16 bits', () => {
      expect(Geometry.divide(0x10000, 1)).toBeNull()
    })

    it('should divide signed, rounding toward 0', () => {
      expect(Geometry.divideSigned(-7, 2)).toEqual({ q: -3, r: -1 })
      expect(Geometry.divideSigned(7, 0xfffe)).toEqual({ q: -3, r: 1 })
    })

    it('should give null when the signed quotient does not fit 16 bits', () => {
      expect(Geometry.divideSigned(0x8000, 1)).toBeNull()
    })

    it('should make a signed 16-bit number', () => {
      expect(Geometry.signed16(0xffff)).toBe(-1)
      expect(Geometry.signed16(0x18000)).toBe(-0x8000)
      expect(Geometry.signed16(0x7fff)).toBe(0x7fff)
    })
  })

  describe('angleTo', () => {
    it('should give 0 along +x', () => {
      expect(geometry().angleTo(100, 0)).toBe(0)
    })

    it('should give 192 up the screen', () => {
      expect(geometry().angleTo(0, -100)).toBe(192)
    })

    // The six halving steps from an eighth of the circle reach 63 at most, so straight down is 63, not 64
    it('should give 63 down the screen', () => {
      expect(geometry().angleTo(0, 100)).toBe(63)
    })

    // ...and along -x the search from the left reaches 127, not 128
    it('should give 127 along -x', () => {
      expect(geometry().angleTo(-100, 0)).toBe(127)
    })

    it('should give an eighth of the circle on a diagonal', () => {
      expect(geometry().angleTo(100, 100)).toBe(32)
    })

    it('should give the range it found on the way', () => {
      expect(geometry().angleAndRange(100, 0).range).toBe(100)
      expect(geometry().angleAndRange(30, 40).range).toBe(50)
    })

    it('should give the point itself when it is next to the origin', () => {
      expect(geometry().angleAndRange(1, 0)).toEqual({ angle: 1, range: 0 })
      expect(geometry().angleAndRange(0, 0)).toEqual({ angle: 0, range: 0 })
    })
  })

  describe('turnTo', () => {
    it('should not turn toward a point ahead', () => {
      expect(geometry().turnTo(0, 32, 100, 0)).toBe(0)
    })

    it('should turn the most toward a point to the side', () => {
      expect(geometry().turnTo(0, 64, 0, 100)).toBe(32)
    })

    it('should turn the other way toward a point on the other side', () => {
      expect(geometry().turnTo(0, 64, 0, -100)).toBe(-32)
    })

    it('should turn no more than the most given', () => {
      expect(geometry().turnTo(0, 10, 0, 100)).toBe(10)
      expect(geometry().turnTo(0, 10, 0, -100)).toBe(-10)
    })

    it('should turn a little toward a point a little off ahead', () => {
      expect(geometry().turnTo(0, 64, 100, 10)).toBe(2)
    })

    it('should turn from its heading', () => {
      expect(geometry().turnTo(64, 64, 0, 100)).toBe(0)
      expect(geometry().turnTo(64, 64, 100, 0)).toBe(-32)
    })
  })

  describe('stepToward', () => {
    it('should move the step toward a target further away', () => {
      const g = geometry()
      expect(g.stepToward(10, 0, 4)).toBe(4)
      expect(g.stepToward(0, 10, 4)).toBe(6)
    })

    it('should give the target when it is within the step', () => {
      const g = geometry()
      expect(g.stepToward(2, 0, 4)).toBe(2)
      expect(g.stepToward(0, 2, 4)).toBe(0)
    })

    it('should give the current angle when it is the target', () => {
      expect(geometry().stepToward(5, 0x305, 3)).toBe(0x305)
    })

    it('should turn the short way round through 0', () => {
      const g = geometry()
      expect(g.stepToward(2, 0xfe, 8)).toBe(2)
      expect(g.stepToward(0x10, 0xf0, 4)).toBe(0xf4)
      expect(g.stepToward(0xf0, 0x10, 4)).toBe(0x0c)
    })

    it('should turn down from a target half the circle away', () => {
      expect(geometry().stepToward(0x80, 0, 4)).toBe(0xfc)
    })

    it('should keep the other bits of the current angle', () => {
      expect(geometry().stepToward(10, 0x1200, 4)).toBe(0x1204)
      expect(geometry().stepToward(2, 0x12fe, 8)).toBe(0x1202)
    })
  })
})
