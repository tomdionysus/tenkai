import { describe, it, expect, vi } from 'vitest'
import { spyObject } from './helpers/spies.ts'
import Util from '../lib/Util.ts'
import type { Rectangle } from '../lib/types.ts'

describe('intersects', () => {
  it('should return true when rectangles intersect, case 1', () => {
    var r1: Rectangle = [1, 1, 4, 4]
    var r2: Rectangle = [3, 3, 7, 7]
    expect(Util.intersects(r1, r2)).toBeTruthy()
  })

  it('should return true when rectangles intersect, case 2', () => {
    var r1: Rectangle = [1, 3, 4, 7]
    var r2: Rectangle = [3, 1, 7, 4]
    expect(Util.intersects(r1, r2)).toBeTruthy()
  })

  it('should return false when rectangles do not intersect, case 2', () => {
    var r1: Rectangle = [1, 1, 4, 4]
    var r2: Rectangle = [5, 5, 9, 9]
    expect(Util.intersects(r1, r2)).toBeFalsy()
  })
})

describe('bounding', () => {
  it('should return bounding box for both rectangles case 1', () => {
    var r1: Rectangle = [1, 1, 4, 4]
    var r2: Rectangle = [3, 3, 7, 7]
    expect(Util.bounding(r1, r2)).toEqual([1, 1, 7, 7])
  })

  it('should return bounding box for both rectangles case 2', () => {
    var r1: Rectangle = [1, 3, 4, 7]
    var r2: Rectangle = [3, 1, 7, 4]
    expect(Util.bounding(r1, r2)).toEqual([1, 1, 7, 7])
  })
})

describe('along', () => {
  it('should interpolate along the points, holding the ends', () => {
    expect(Util.along([[0, 10], [100, 20]], 50)).toEqual(15)
    expect(Util.along([[0, 10], [100, 20]], -5)).toEqual(10)
    expect(Util.along([[0, 10], [100, 20]], 500)).toEqual(20)
    expect(Util.along([[0, 96], [440, 96], [560, 250]], 500)).toEqual(96 + 154 * 60 / 120)
  })
})

describe('sortBy', () => {
  it('should sort objects by property', () => {
    var r1 = { o: 5 }
    var r2 = { o: 1 }
    var r3 = { o: -1 }
    var r4 = { o: 6 }
    expect(Util.sortBy([r1, r2, r3, r4], 'o')).toEqual([r3, r2, r1, r4])
  })

  it('should keep the order of objects with equal values', () => {
    var list = []
    for (var i = 0; i < 20; i++) list.push({ o: i % 2, i })
    var sorted = Util.sortBy(list.slice(), 'o')
    expect(sorted.map((x) => x.i)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19])
  })
})

describe('delay', () => {
  it('should sort objects by property', () => {
    var cb = spyObject(['callback']); var f!: () => void

    vi.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void) => { f = fn }) as never)

    Util.delay(cb.callback, 10, 1, 2, 'THREE')

    expect(global.setTimeout).toHaveBeenCalledWith(expect.any(Function), 10)

    f()

    expect(cb.callback).toHaveBeenCalledWith(1, 2, 'THREE')
  })
})

describe('debounce', () => {
  it('should set up functions correctly', () => {
    var cb = spyObject(['callback']); var f; var ff!: () => unknown

    vi.spyOn(Util, 'delay').mockImplementation(((fn: () => unknown, w: number, t: unknown, a: unknown) => { ff = fn }) as never)

    var fn2 = Util.debounce(cb.callback, 10)

    expect(fn2).toEqual(expect.any(Function))

    fn2()
    ff()

    expect(Util.delay).toHaveBeenCalledWith(expect.any(Function), 10, undefined, undefined)
  })

  it('should not call if cancelled', () => {
    var cb = spyObject(['callback']); var f; var ff!: () => unknown

    vi.spyOn(Util, 'delay').mockImplementation(((fn: () => unknown) => { ff = fn }) as never)

    var fn2 = Util.debounce(cb.callback, 10)

    expect(fn2).toEqual(expect.any(Function))

    fn2.cancel()
    fn2()

    expect(Util.delay).toHaveBeenCalledWith(expect.any(Function), 10, undefined, undefined)
    expect(cb.callback).not.toHaveBeenCalled()
  })
})

describe('pointInPolygon', () => {
  // An L: the top right quarter is missing
  const l = [[0, 0], [10, 0], [10, 10], [20, 10], [20, 20], [0, 20]]

  it('should tell the inside from the outside, in a hollow too', () => {
    expect(Util.pointInPolygon(5, 5, l)).toBe(true)
    expect(Util.pointInPolygon(15, 15, l)).toBe(true)
    expect(Util.pointInPolygon(15, 5, l)).toBe(false)
    expect(Util.pointInPolygon(-1, 5, l)).toBe(false)
    expect(Util.pointInPolygon(5, 21, l)).toBe(false)
  })
})
