// The belt's random numbers: the original's generator, three bytes shifted through a carry, so a game started from
// the same seed makes the same belt as the original does. `next(n)` answers a number from 0 to n - 1 as the
// original's signed word division gives it: n read as a signed word, a remainder of 0 when the quotient would not
// fit a word, and for a "negative" n (a table's high below its low) the remainder of division by its size.

export class Random {
  declare bytes: number[]

  /**
   * @param seed Three bytes, or a number whose low three bytes are used
   */
  constructor (seed: number[] | number = 0x12345) {
    this.bytes = Array.isArray(seed) ? seed.slice(0, 3) : [(seed >>> 16) & 255, (seed >>> 8) & 255, seed & 255]
    if (!this.bytes.some((b) => b)) this.bytes[2] = 1
  }

  /** A number from 0 to n - 1 (n from 1 to 32767; other n as the original's division answers). */
  next (n: number): number {
    // The three bytes as the original keeps them: the word answered is the second and third
    let [first, second, third] = this.bytes
    let a = third
    let b = second
    let c = first
    let mixed = (b << 1) & 255
    let carry = (b >> 7) & 1
    mixed ^= c
    for (let i = 0; i < 2; i++) {
      const out = (mixed >> 7) & 1
      mixed = ((mixed << 1) | carry) & 255
      carry = out
    }
    let out = a & 1
    a = (a >> 1) | (carry << 7)
    carry = out
    out = b & 1
    b = (b >> 1) | (carry << 7)
    carry = out
    c = (c >> 1) | (carry << 7)
    first = a
    third = b
    second = c
    this.bytes = [first, second, third]
    const value = (second << 8) | third
    const divisor = (n << 16) >> 16
    if (divisor === 0) return 0
    const quotient = Math.trunc(value / divisor)
    if (quotient < -32768 || quotient > 32767) return 0
    return value - quotient * divisor
  }

  /** One of a list's items. */
  pick<T> (list: T[]): T {
    return list[this.next(list.length)]
  }

  save (): number[] {
    return this.bytes.slice()
  }

  static load (saved: number[]): Random {
    return new Random(saved)
  }
}
