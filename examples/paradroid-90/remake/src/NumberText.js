// The original's numbers written into its texts: five digits, leading noughts as a given character (the first digit
// after them and the last digit always as digits).

const POWERS = [10000, 1000, 100, 10]
const ZERO = 0x30 // the character '0'; a digit is it with the digit's bits

export class NumberText {
  /** @param {Texts} texts */
  constructor (texts) {
    this.texts = texts
  }

  /** A number written into a text (by name), from a code of it on. */
  write (value, lead, name, at = 0) {
    const t = this.texts
    let rest = value & 0xffff
    let fill = lead & 0xff
    for (const p of POWERS) {
      const q = Math.floor(rest / p)
      rest %= p
      if (q === 0) t.setCode(name, at++, fill)
      else {
        fill = ZERO
        t.setCode(name, at++, q | ZERO)
      }
    }
    t.setCode(name, at, rest | ZERO)
  }
}
