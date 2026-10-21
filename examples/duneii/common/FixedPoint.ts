// The original's 8.8 fixed-point helpers (the program's routines at $fc0c and $fc44), kept bit for bit because
// building costs and speeds go through them: a product rounded to the nearest 256th, and a quotient whose operands
// are halved (rounding up) until the scaled dividend fits 16 bits, both clamped to $ffff.

export class FixedPoint {
  /** (a * b + 128) >> 8, at most $ffff ($fc0c). */
  static mul (a: number, b: number): number {
    return Math.min(0xffff, Math.floor(((a & 0xffff) * (b & 0xffff) + 128) / 256))
  }

  /**
   * (b << 8) / a ($fc44): both halved (rounding up) while b << 8 has bits above 16; $ffff when a ends at 0; a
   * dividend of 2 or less returned as it is; at most $ffff.
   */
  static div (a: number, b: number): number {

    a &= 0xffff
    let v = (b & 0xffff) * 256
    while (v > 0xffff) {
      v = Math.floor((v + 1) / 2)
      a = Math.floor((a + 1) / 2)
    }
    if (a === 0) return 0xffff
    if (v > 2) v = Math.floor(v / a)
    return Math.min(v, 0xffff)
  }
}
