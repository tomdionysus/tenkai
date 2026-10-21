// The player's record where the original keeps it (see Player): the score in BCD, the lift a long, the ship bits a
// byte each, the rest words; and the template a new game's record is made from.

import { OriginalPart } from './OriginalPart.js'
import { Bcd } from '../../remake/src/Bcd.js'

const SIZE = 0x36
// In the player's template, an offset with this bit set (inverted) is a long's
const TEMPLATE_LONG = 0x8000
const BYTE_FIELDS = ['shipBit', 'shipBitDone']

export class OriginalPlayer extends OriginalPart {
  /** The record's length. */
  static get SIZE () { return SIZE }

  // A field from where the record keeps it
  field (name, at) {
    const m = this.memory
    switch (name) {
      case 'score': return Bcd.value(m.long(at))
      case 'lift': return m.long(at)
      case 'shipBit': case 'shipBitDone': return m.byte(at)
      default: return m.word(at)
    }
  }

  read () {
    const record = this.at('playerRecord')
    const out = {}
    for (const [name, offset] of Object.entries(this.names.records.player)) out[name] = this.field(name, record + offset)
    return out
  }

  /** The template for a new game: its init list's fields (an offset over $8000 a long). */
  template () {
    const m = this.memory
    const byOffset = new Map(Object.entries(this.names.records.player).map(([k, v]) => [v, k]))
    const out = {}
    let at = this.at('playerTemplate')
    for (;;) {
      let offset = m.word(at); at += 2
      while (offset & TEMPLATE_LONG) {
        const o = ~offset & 0xffff
        out[byOffset.get(o)] = o === 0 ? Bcd.value(m.long(at)) : m.long(at)
        at += 4
        offset = m.word(at); at += 2
      }
      if (offset === SIZE) return out
      const name = byOffset.get(offset)
      if (name === undefined) throw new Error('the player template sets an unknown word at ' + offset)
      const w = m.word(at); at += 2
      // A word over two byte fields sets both
      if (BYTE_FIELDS.includes(name)) {
        out[name] = w >> 8
        out[byOffset.get(offset + 1)] = w & 0xff
      } else out[name] = w
    }
  }

  /** Writes the fields back where the original keeps them (for a check that sets memory on both sides). */
  write (values) {
    const m = this.memory
    const record = this.at('playerRecord')
    for (const [name, offset] of Object.entries(this.names.records.player)) {
      const v = values[name]
      switch (name) {
        case 'score': m.setLong(record + offset, Bcd.from(v)); break
        case 'lift': m.setLong(record + offset, v); break
        case 'shipBit': case 'shipBitDone': m.setByte(record + offset, v); break
        default: m.setWord(record + offset, v)
      }
    }
  }
}
