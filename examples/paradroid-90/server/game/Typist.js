// Text typed a letter at a time for a thing on the screen (its owner): each call follows the text's control codes to
// its next letter and makes that letter, flying in by its entrance, straight after the owner. The typewriters and the
// screens that type for themselves use it.

import { Letter } from './Letter.js'
import { Frames } from './Frames.js'

const HOOK_STEP = 2 // a hook chooses the entrance at twice its number in the entrances' table (two places an entry)

export class Typist {
  /**
   * @param {object} options
   * @param {Thing} options.owner what types (the letters follow it in the turns)
   * @param {object} options.text the printing: { cursor (TextCursor), reader (TextReader), store (Texts) }
   * @param {Things} options.things
   * @param {object} options.entrances the letters' entrances: { animations, names (the list by the hook's entry) }
   * @param {number} options.x where it starts on the screen
   * @param {number} options.y
   * @param {boolean} options.shadowed whether its letters come in with a shadow
   */
  constructor ({ owner, text, things, entrances, x = 0, y = 0, shadowed = false }) {
    this.owner = owner
    this.shadowed = shadowed
    this.text = text
    this.things = things
    this.entrances = entrances
    this.x = x
    this.y = y
    this.source = null
    this.at = 0
    this.hook = 0
  }

  /** The text to type (by name), from its start. */
  from (name) {
    this.source = this.text.store.source(name)
    this.at = 0
  }

  /** One letter of the text (its control codes on the way followed); true at the text's end. */
  letter () {
    const cursor = this.text.cursor
    cursor.x = this.x
    cursor.y = this.y
    let p = this.at
    let ended = false
    for (;;) {
      const { op, values, next } = this.text.reader.next(this.source, p)
      if (op === 'end') { ended = true; break }
      p = next
      if (op === 'hook') {
        this.hook = values[0] * HOOK_STEP
        continue
      }
      if (op !== 'letter') {
        cursor.run(op, values)
        continue
      }
      const code = values[0]
      const x = cursor.signedX
      const y = cursor.signedY
      this.x = x
      this.y = y
      const glyph = cursor.fontRecord().glyph(code)
      if (!glyph) break
      this.x = this.x + glyph.width + cursor.spacing
      this.things.addAfter(this.owner, new Letter({ code, x: x + glyph.x, y, entrance: this.entrance(), things: this.things, shadowed: this.shadowed }))
      break
    }
    this.at = p
    return ended
  }

  // A letter's entrance, by the hook
  entrance () {
    const { animations, names } = this.entrances
    const entry = ((this.hook << 16) >> 16) / HOOK_STEP
    const list = names[entry]
    if (!list) throw new Error('no letters\' entrance at the hook\'s entry ' + entry)
    return new Frames({ animations, list })
  }
}
