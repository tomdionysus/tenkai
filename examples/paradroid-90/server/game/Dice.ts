// The game's chances, all from its one random generator (so the same play draws the same numbers): a number below
// a count, one of a range that differs from the range's last pick, a coin, a number masked to some bits.

import type { Random } from '../../common/Random.ts'

export class Dice {
  declare random: Random
  declare lastPick: number

  /**
   * @param options
   * @param options.random the generator
   * @param options.lastPick the last pick of a range that must differ from it (the start state's)
   */
  constructor ({ random, lastPick = 0 }: { random: Random, lastPick?: number }) {
    this.random = random
    this.lastPick = lastPick
  }

  /** The next number, 16 bits. */
  next (): number { return this.random.next() }

  /** A number from 0 up to (not including) `count`. */
  below (count: number): number { return ((this.next() * (count & 0xffff)) >>> 16) }

  /** The next number's low bits. */
  masked (mask: number): number { return this.next() & mask }

  /** A number from `from` up to (not including) `to`. */
  between (from: number, to: number): number { return this.below(to - from) + from }

  /** A number from `from` up to (not including) `to`, not the last such pick (the next one along instead). */
  another (from: number, to: number): number {
    let v = this.between(from, to) & 0xffff
    if (v === this.lastPick) {
      v = (v + 1) & 0xffff
      if (v === to) v = from
    }
    this.lastPick = v
    return v
  }

  /** Heads or tails. */
  coin (): boolean { return (this.next() & 0x8000) !== 0 }
}
