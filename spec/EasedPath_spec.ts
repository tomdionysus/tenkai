import { describe, it, expect } from 'vitest'
import EasedPath from '../lib/EasedPath.ts'

describe('EasedPath', () => {
  it('should go from one number to another, at rest at both ends', () => {
    const path = new EasedPath({ from: 2, to: 10, time: 4 })
    expect(path.at(0)).toBe(2)
    expect(path.at(2)).toBeCloseTo(6)
    expect(path.at(4)).toBe(10)
    expect(path.at(9)).toBe(10)
    expect(path.at(-1)).toBe(2)
    expect(path.speedAt(0)).toBe(0)
    expect(path.speedAt(3.9999)).toBeCloseTo(0)
    expect(path.speedAt(4)).toBe(0)
    expect(path.pushAt(4)).toBe(0)
  })

  it('should say its speed and how that changes', () => {
    const path = new EasedPath({ from: 1, to: -3, time: 2, speed: 3, push: -1 })
    const h = 1e-4
    for (const t of [0.3, 1, 1.7]) {
      expect(path.speedAt(t)).toBeCloseTo((path.at(t + h) - path.at(t - h)) / (2 * h), 4)
      expect(path.pushAt(t)).toBeCloseTo((path.speedAt(t + h) - path.speedAt(t - h)) / (2 * h), 4)
    }
    expect(path.speedAt(0)).toBeCloseTo(3)
    expect(path.pushAt(0)).toBeCloseTo(-1)
    expect(path.at(1.99999)).toBeCloseTo(-3)
  })
})
