// The original's texts decoded: a code at or over 32 a letter, one under it a control code with its operands (8 bits,
// 8 bits signed, 16 bits or 32 bits, a code for each 8 bits, the high part first), a 0 the end. Each comes out as an
// instruction, { op, values }, op the code's name (see TextCursor for what each does) or 'letter' with the letter's
// code; a code the game gives no meaning reads as 'none', and the end as 'end'.

const END = 0
const FIRST_LETTER = 0x20
// Each control code: its name and its operands' kinds (u8, s8, u16, u32: their size in bits and whether signed)
const CODES = {
  2: ['setX', ['u16']],
  3: ['setY', ['u8']],
  4: ['setPlace', ['u16', 'u8']],
  5: ['moveX', ['u16']],
  6: ['moveY', ['s8']],
  7: ['move', ['u16', 's8']],
  8: ['string', ['u8']],
  9: ['newLine', []],
  10: ['flatAcross', []],
  11: ['slantAcross', []],
  12: ['flatDown', []],
  13: ['slantDown', []],
  14: ['spacing', ['s8']],
  15: ['leading', ['s8']],
  16: ['font', ['u32']],
  17: ['margin', ['u8']],
  18: ['repeat', ['u8']],
  19: ['slantUp', []],
  20: ['ink', ['u16']],
  21: ['save', []],
  22: ['restore', []],
  23: ['fixed', []],
  24: ['proportional', []],
  // the game's hook: the code after it the letter mobs' frame step, halved (the cursor passes over it)
  28: ['hook', ['u8']]
}
const NONE = ['none', []]

export class TextReader {
  /**
   * A text's instructions from a code on, and where it ended (past its 0).
   * @param {object} store anything with `code(i)` (a text's source: see Texts)
   * @param {number} at
   */
  read (store, at) {
    const out = []
    for (let p = at; ;) {
      const i = this.next(store, p)
      p = i.next
      if (i.op === 'end') return { instructions: out, end: p }
      out.push({ op: i.op, values: i.values })
    }
  }

  /** The instruction at a code, and the code after it, { op, values, next }. */
  next (store, at) {
    let p = at
    const operand = {
      u8: () => store.code(p++),
      s8: () => (store.code(p++) << 24) >> 24,
      u16: () => { const v = (store.code(p) << 8) | store.code(p + 1); p += 2; return v },
      u32: () => ((operand.u16() << 16) | operand.u16()) >>> 0
    }
    const c = store.code(p++)
    if (c === END) return { op: 'end', values: [], next: p }
    if (c >= FIRST_LETTER) return { op: 'letter', values: [c], next: p }
    const [op, kinds] = CODES[c] || NONE
    const values = kinds.map((k) => operand[k]())
    return { op, values, next: p }
  }
}
