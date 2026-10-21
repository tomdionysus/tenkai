// A screen's typewriter: its texts typed in turn a letter a pass (see Typist), the next starting in the pass the last
// ends; some type a single letter first, and some do something when done. Some clear the screen (a box of colour 1)
// until they type.

import { Thing } from './Thing.js'
import { Typist } from './Typist.js'

const BOX = 0x30
const CLEAR_COLOUR = 1

export class Typewriter extends Thing {
  /**
   * @param {object} options
   * @param {object[]} options.program its steps in turn: { text } (a text, by place, to type from), { type } (letters a
   *   pass to the text's end), { letter } (one letter now), { wait } (passes), { done } (a function called); it ends
   *   in the pass its last step is done
   * @param {object} options.text the printing: { cursor, reader, store }
   * @param {Things} options.things
   * @param {object} options.entrances the letters' entrances: { animations, names (the list by the hook's entry) }
   * @param {function} options.sound `(number, channel)` for a { sound, channel } step
   * @param {number} options.x where it starts on the screen (optional)
   * @param {number} options.y
   * @param {boolean} options.shadowed whether its letters come in with a shadow
   * @param {boolean} options.clears whether it clears the screen until it types
   * @param {number} options.hook its letters' first entrance (where its text gives none)
   */
  constructor ({ program, text, things, entrances, sound = () => {}, x = 0, y = 0, shadowed = false, clears = false, hook = 0 }) {
    super()
    this.program = program
    this.sound = sound
    this.typist = new Typist({ owner: this, text, things, entrances, x, y, shadowed })
    this.typist.hook = hook
    if (clears) {
      this.draw = BOX
      this.heldStep = CLEAR_COLOUR
    }
  }

  * life () {
    for (const step of this.program) {
      if (step.text !== undefined) {
        this.hidden = true
        this.typist.from(step.text)
      } else if (step.wait) yield * this.wait(step.wait)
      else if (step.letter) this.typist.letter()
      else if (step.done) step.done()
      else if (step.sound) this.sound(step.sound, step.channel)
      else if (step.type) {
        while (!this.typist.letter()) yield
      }
    }
  }
}
