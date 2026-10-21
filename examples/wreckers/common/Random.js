// The original's random number generator.

/** The original's random numbers: x = rol7((x xor 0x29C7) + 7), 16 bits. */
export class Random {
  constructor (seed = 0x030f) {
    this.x = seed
  }

  next () {
    const x = ((this.x ^ 0x29c7) + 7) & 0xffff
    this.x = ((x << 7) | (x >> 9)) & 0xffff
    return this.x
  }

  snapshot () {
    return { x: this.x }
  }

  restore (s) {
    this.x = s.x
  }
}
