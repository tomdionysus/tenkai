// The original's random number generator: a 24-bit shift register in bytes 1-3 of a 32-bit seed (byte 0 is
// kept but never used), stepped by a rotate-and-subtract chain; each call returns a byte. The map generator seeds
// it with the scenario's Seed; the game uses the same generator throughout.

/** The generator's four bytes, as saved. */
export interface RandomSnapshot {
  b0: number
  b1: number
  b2: number
  b3: number
}


export class Random {
  declare b0: number
  declare b1: number
  declare b2: number
  declare b3: number

  constructor (seed = 0) {
    this.seed(seed)
  }

  seed (value: number): void {
    value = value >>> 0
    this.b0 = (value >>> 24) & 0xff
    this.b1 = (value >>> 16) & 0xff
    this.b2 = (value >>> 8) & 0xff
    this.b3 = value & 0xff
  }

  // A byte, 0-255
  next (): number {
    let x = (this.b3 >> 1) & 1                 // the last bit shifted out of b3 >> 2
    let d = this.b3 >> 2
    let carry = this.b1 >> 7
    this.b1 = ((this.b1 << 1) | x) & 0xff
    x = carry
    carry = this.b2 >> 7
    this.b2 = ((this.b2 << 1) | x) & 0xff
    x = carry ^ 1                              // the flags are flipped before the subtract
    d = d - this.b3 - x
    x = d & 1                                  // the subtract's low bit, shifted out
    this.b3 = (this.b3 >> 1) | (x << 7)
    return (this.b3 ^ this.b2) & 0xff
  }

  snapshot (): RandomSnapshot {
    return { b0: this.b0, b1: this.b1, b2: this.b2, b3: this.b3 }
  }

  restore (s: RandomSnapshot): void {
    this.b0 = s.b0; this.b1 = s.b1; this.b2 = s.b2; this.b3 = s.b3
  }
}
