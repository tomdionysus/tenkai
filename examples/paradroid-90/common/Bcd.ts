// Binary-coded decimal, as the original keeps scores and prints numbers: a number of up to 8 digits and its
// 32 bits of BCD, four bits a digit.

const DIGITS = 8
const DIGIT_BITS = 4
const DIGIT = 0xf

export class Bcd {
  /** A number as 32 bits of BCD. */
  static from (n: number): number {
    let v = 0
    for (let shift = 0; shift < DIGITS * DIGIT_BITS; shift += DIGIT_BITS) {
      v += (n % 10) * 2 ** shift
      n = Math.floor(n / 10)
    }
    return v
  }

  /** 32 bits of BCD as a number. */
  static value (v: number): number {
    let n = 0
    for (let shift = (DIGITS - 1) * DIGIT_BITS; shift >= 0; shift -= DIGIT_BITS) n = n * 10 + ((v >>> shift) & DIGIT)
    return n
  }
}
