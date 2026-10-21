// The original's random number generator.

/** The generator's state as plain data. */
export interface RandomSnapshot {
  x: number
}

/** The original's random numbers: x = rol7((x xor 0x29C7) + 7), 16 bits. */
export class Random {
  declare x: number

  constructor (seed = 0x030f) {
    this.x = seed
  }

  next (): number {
    const x = ((this.x ^ 0x29c7) + 7) & 0xffff
    this.x = ((x << 7) | (x >> 9)) & 0xffff
    return this.x
  }

  snapshot (): RandomSnapshot {
    return { x: this.x }
  }

  restore (s: RandomSnapshot): void {
    this.x = s.x
  }
}
