// The original's random numbers. Three taps step round a table of 128 16-bit numbers by fixed amounts each draw; the
// sum of the numbers at the first two taps and a small congruential sequence goes back into the table at the third,
// and is the number drawn. A second, cheaper source walks round a page of 128 numbers of noise, one a draw. The generator keeps its
// own state; it starts from the game's.

import type { RandomState } from './types.ts'

const STEPS = [0xca, 0xce, 0xda]
// The congruential sequence: its multiplier and modulus
const MULTIPLIER = 0xab
const MODULUS = 0x7673

export class Random {
  declare taps: number[]
  declare table: number[]
  declare sequence: number
  declare noise: number[]
  declare noiseAt: number

  /**
   * @param state where the game's generator stands
   * @param state.taps the three taps, offsets into the table counting two an entry (only their low 8 bits step)
   * @param state.table 128 16-bit numbers
   * @param state.sequence the congruential sequence's last value
   * @param state.noise the noise page's 128 16-bit numbers
   * @param state.noiseAt the noise walk's offset into its page, counting two an entry
   */
  constructor ({ taps, table, sequence, noise, noiseAt }: RandomState) {
    this.taps = taps.slice()
    this.table = table.slice()
    this.sequence = sequence
    this.noise = noise.slice()
    this.noiseAt = noiseAt
  }

  entry (offset: number): number { return this.table[(offset & 0xff) >> 1] }

  /** A number from 0 to 65535. */
  next (): number {
    for (let i = 0; i < STEPS.length; i++) this.taps[i] = (this.taps[i] & 0xff00) | ((this.taps[i] + STEPS[i]) & 0xff)
    let n = this.entry(this.taps[0]) + this.entry(this.taps[1])
    this.sequence = ((this.sequence * MULTIPLIER) % MODULUS + 1) & 0xffff
    n = (n + this.sequence) & 0xffff
    this.table[(this.taps[2] & 0xff) >> 1] = n
    return n
  }

  /** The cheaper source: the next number of the noise page. */
  nextNoise (): number {
    this.noiseAt = (this.noiseAt + 2) & 0xff
    return this.noise[this.noiseAt >> 1]
  }

  /** Where the generator stands (as the constructor takes it). */
  state (): RandomState {
    return { taps: this.taps.slice(), table: this.table.slice(), sequence: this.sequence, noise: this.noise.slice(), noiseAt: this.noiseAt }
  }
}
