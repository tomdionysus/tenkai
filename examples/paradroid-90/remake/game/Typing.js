// Each screen's typewriter, made from what it types (remake/data/typing.json): its texts by name, the ship's name or
// the deck's title where it types those, and what is done when it ends.

import { Typewriter } from './Typewriter.js'

const SHIP_NAME = 3 // the ship's text that is its name

export class Typing {
  /**
   * @param {object} options
   * @param {object} options.typing remake/data/typing.json
   * @param {object} options.text the printing: { cursor, reader, store (the Texts) }
   * @param {Things} options.things
   * @param {GameTables} options.tables the animation lists
   * @param {Player} options.player whose deck's title it types
   */
  constructor ({ typing, text, things, tables, player }) {
    this.typing = typing
    this.text = text
    this.things = things
    this.entrances = { animations: tables.animations, names: typing.entrances }
    this.shadowed = new Set(typing.shadowed || [])
    this.player = player
  }

  /** What a screen that types for itself needs: the printing, the entrances, the words (its text's name). */
  parts (screen) {
    return { text: this.text, entrances: this.entrances, words: this.typing.screens[screen][0].text, shadowed: this.shadowed.has(screen) }
  }

  /**
   * A screen's typewriter, taking turns from the next pass (or straight after a thing, `after`, from this pass): what
   * it calls when done given by name.
   */
  type (screen, { done = {}, x = 0, y = 0, after = null, things = this.things, sound = () => {} } = {}) {
    const program = this.typing.screens[screen].map((step) => {
      switch (step.text) {
        case 'shipName': return { text: this.text.store.shipText(SHIP_NAME) }
        case 'deckName': return { text: this.text.store.deckText(this.player.deck, 'title') }
        default: return step.done ? { done: done[step.done] } : step
      }
    })
    const typing = this.typing
    const typewriter = new Typewriter({ program, text: this.text, things, entrances: this.entrances, sound, x, y, shadowed: this.shadowed.has(screen), clears: (typing.clears || []).includes(screen), hook: (typing.hooks || {})[screen] || 0 })
    return after ? things.addAfter(after, typewriter) : things.add(typewriter)
  }
}
