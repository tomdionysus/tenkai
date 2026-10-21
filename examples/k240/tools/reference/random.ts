// The original's random number generator, literally (playk240 F_c095b4; notes/rules.md, "The random generator").
//
// Three bytes of state (the game keeps them at $C09605-$C09607; $C09604 is not used by the step). One step:
//   d1 = s7, d2 = s6, d3 = s5
//   x  = bit 7 of d2;  d4 = (d2 << 1) & 0xFF;  d4 ^= d3          (lsl.b sets X, eor leaves it)
//   roxl.b #2 through X: x ends as bit 6 of d4 before the rotate
//   roxr.b #1 through X: d1, then d2, then d3 (each takes X into bit 7 and gives its bit 0 to X)
//   s5 = d1, s7 = d2, s6 = d3
// The answer: the word (s6 << 8) | s7, divided signed by n (divs.w), the remainder. When the quotient does not fit
// a signed word (n = 1 and the word is 32768 or more) the 68000 leaves the dividend alone and the answer is its high
// word, 0: the same as the remainder would be. n is the low word of the argument (callers pass byte or word counts).
//
// Seeding (F_c09590): with a non-zero long the whole state long is set (the starfield drawing does this with a
// per-view seed and puts the old state back afterwards, so it never disturbs the game's sequence). With 0 the
// generator is stepped (beam position mod 100) + 1 times. At the language choice the state is mixed with the frame
// counter: word $C09606 = counter * word $C09606, word $C09604 = NOT that.

export class OriginalRandom {
  declare s5: number
  declare s6: number
  declare s7: number

  constructor (s5 = 0x13, s6 = 0xa5, s7 = 0x1d) {
    this.s5 = s5
    this.s6 = s6
    this.s7 = s7
  }

  static fromLong (long: number): OriginalRandom {
    return new OriginalRandom((long >>> 16) & 0xff, (long >>> 8) & 0xff, long & 0xff)
  }

  step (): void {
    let d1 = this.s7
    let d2 = this.s6
    let d3 = this.s5
    let x = (d2 >> 7) & 1
    let d4 = (d2 << 1) & 0xff
    d4 ^= d3
    for (let i = 0; i < 2; i++) {
      const out = (d4 >> 7) & 1
      d4 = ((d4 << 1) | x) & 0xff
      x = out
    }
    let out = d1 & 1
    d1 = (x << 7) | (d1 >> 1)
    x = out
    out = d2 & 1
    d2 = (x << 7) | (d2 >> 1)
    x = out
    d3 = (x << 7) | (d3 >> 1)
    this.s5 = d1
    this.s7 = d2
    this.s6 = d3
  }

  // random(n): 0 .. n-1 for n > 0, as F_c095b4 answers it.
  next (n: number): number {
    this.step()
    const word = (this.s6 << 8) | this.s7
    let divisor = n & 0xffff
    if (divisor & 0x8000) divisor -= 0x10000
    if (divisor === 0) throw new Error('the original would trap: division by zero')
    const quotient = Math.trunc(word / divisor)
    if (quotient > 32767 || quotient < -32768) return 0
    return word - quotient * divisor
  }
}
