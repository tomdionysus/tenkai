import type { Rectangle } from './types.ts'

/**
 * Util contains static utility functions for CompGeo and functional calls
 */
class Util {
  /**
	 * Return true if two rectangles intersect
	 * @param {Rectangle} r1 Rectangle 1
	 * @param {Rectangle} r2 Rectangle 2
	 * @returns {Boolean} True if the rectangles intersect
     */
  static intersects (r1: Rectangle, r2: Rectangle): boolean {
    return !(r2[0] > r1[2] || r2[2] < r1[0] || r2[1] > r1[3] || r2[3] < r1[1])
  }

  /**
	 * Return the larger bounding rectangle of two rectangles
	 * @param {Rectangle} r1 Rectangle 1
	 * @param {Rectangle} r2 Rectangle 2
	 * @returns {Rectangle} The bounding rectangle containing both r1 and r2
     */
  static bounding (r1: Rectangle, r2: Rectangle): Rectangle {
    return [
      Math.min(r1[0], r2[0]),
      Math.min(r1[1], r2[1]),
      Math.max(r1[2], r2[2]),
      Math.max(r1[3], r2[3])
    ]
  }

  /**
	* Sort an array of objects in order by a property, in place. Objects with equal values keep their order.
	* @param {Object[]} arr The array of objects
	* @param {String} p The property name
	*/
  static sortBy<T, K extends keyof T> (arr: T[], p: K): T[] {
    return arr.sort(function (a, b) { return a[p] > b[p] ? 1 : a[p] < b[p] ? -1 : 0 })
  }

  /**
   * A value read along `[x, y]` points by linear interpolation, holding the first and last values outside them:
   * the top of a walkable band at x, a speed over distance, any curve given as points.
   * @param {number[][]} points `[x, y]` pairs in increasing x
   * @param {number} x
   * @returns {number}
   */
  static along (points: number[][], x: number): number {
    if (x <= points[0][0]) return points[0][1]
    for (var i = 1; i < points.length; i++) {
      var [x0, y0] = points[i - 1]
      var [x1, y1] = points[i]
      if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    }
    return points[points.length - 1][1]
  }

  /**
	* Delay calling a function by a specific time in µs
	* @param {function} func The function to call
	* @param {integer} wait The time to wait in µs
	* @param {...args} args The arguments to the function
	* @returns {integer} The setTimeout indentifier
	*/
  static delay<A extends unknown[]> (func: (...args: A) => unknown, wait: number, ...args: A): ReturnType<typeof setTimeout> {
    return setTimeout(function () {
      return func(...args)
    }, wait)
  }

  /**
	* Debounce a function. This means that the function can be called repeatedly during a timeout, but will only execute once after the timeout. Each call during the timeout resets the timeout.
	* @param {function} func The function to call
	* @param {integer} wait The time to wait in µs
	* @returns {function} The debounced function
	*/
  static debounce<T, A extends unknown[], R> (func: (this: T, ...args: A) => R, wait: number): Debounced<T, A, R> {
    var to: ReturnType<typeof setTimeout> | null = null
    var res: R | undefined

    var callFn = function (obj: T, args: A | undefined) {
      to = null
      if (args) res = func.apply(obj, args)
    }

    var dbFn = function (this: T, args?: A) {
      if (to) clearTimeout(to)
      to = Util.delay(callFn, wait, this, args)

      return res
    } as Debounced<T, A, R>

    dbFn.cancel = function () {
      if (to) clearTimeout(to)
      to = null
    }

    return dbFn
  }
}

/**
 * A debounced function: called with the arguments as one array, it calls the function with them once the wait
 * has passed with no further call (and not at all without them); `cancel()` drops a pending call.
 */
export interface Debounced<T, A extends unknown[], R> {
  (this: T, args?: A): R | undefined
  cancel (): void
}

export default Util
