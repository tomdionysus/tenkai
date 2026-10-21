// The second random number generator the original keeps beside its byte generator (OpenDUNE's Tools_RandomLCG: the
// Borland C linear congruential one, bits 30..16 of a 32-bit seed), for the starport's prices and stock. The Amiga
// program's own is not known yet; this is the PC's.

export class LinearRandom {
  declare value: number

  constructor (seed = 0) {
    this.value = seed >>> 0
  }

  seed (value: number): void {
    this.value = value >>> 0
  }

  /** 0-32767 */
  next (): number {
    this.value = (Math.imul(0x015A4E35, this.value) + 1) >>> 0
    return (this.value >>> 16) & 0x7fff
  }

  /** A whole number from min to max, both included (OpenDUNE's Tools_RandomLCG_Range). */
  range (min: number, max: number): number {
    if (min > max) [min, max] = [max, min]
    let r: number
    do r = Math.floor(this.next() * (max - min + 1) / 0x8000) + min
    while (r > max)
    return r
  }

  snapshot (): { value: number } {
    return { value: this.value }
  }

  restore (s: { value: number }): void {

    this.value = s.value >>> 0
  }
}
