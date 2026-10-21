// The original's texts as the game prints them, by name: strings of letters and control codes (see TextReader), a
// code 0 ending each. Texts that share codes in the original are kept so (a text is its block and where in it it
// starts; a write shows in every text over it). The game writes into some (numbers, the high score table, the
// circuit's colours, the database's line, the letters being entered): a write into any other is a mistake in the
// remake. Besides, the texts by what names them: the strings by their number, the lines messages are printed between,
// the robots' descriptions by class, the ship's texts and its decks'. Read from remake/data/texts.json
// (tools/export/data.mjs).

const CODE = 0xff

export class Texts {
  /** @param {object} exported texts.json: { blocks, texts, strings, messageLines, descriptions, ship, written } */
  constructor ({ blocks, texts, strings, messageLines, descriptions, ship, written }) {
    this.blocks = blocks.map((codes) => Array.from(codes, (c) => c.charCodeAt(0)))
    this.texts = new Map(Object.entries(texts))
    this.strings = strings
    this.messageLines = messageLines
    this.descriptions = descriptions
    this.ship = ship
    this.written = new Set(written)
  }

  // A text's block and where in it a code is
  place (name, i) {
    const t = this.texts.get(name)
    if (!t) throw new Error('no text named ' + name)
    const [block, start] = t
    const codes = this.blocks[block]
    const k = start + i
    if (k < 0 || k >= codes.length) throw new Error(`no code ${i} in the text ${name}`)
    return [codes, k]
  }

  /** Whether there is a text of a name. */
  has (name) { return this.texts.has(name) }

  /** A text's code at i (from its start). */
  code (name, i) {
    const [codes, k] = this.place(name, i)
    return codes[k]
  }

  /** A code written into a text the game writes into. */
  setCode (name, i, v) {
    if (!this.written.has(name)) throw new Error('a text written that the game does not write: ' + name)
    const [codes, k] = this.place(name, i)
    codes[k] = v & CODE
  }

  /** A text as the reader reads it: `code(i)` from its start. */
  source (name) {
    this.place(name, 0)
    return { code: (i) => this.code(name, i) }
  }

  /** The string of a number (as a text's string code names it). */
  string (n) {
    const name = this.strings[n]
    if (!name) throw new Error('no string ' + n)
    return name
  }

  /** The n-th of the lines a message is printed between. */
  messageLine (n) { return this.messageLines[n] }

  /** A robot class's description (by its place among the classes). */
  description (n) { return this.descriptions[n] }

  /** One of the ship's texts (1 and 2 the headings its plans and lifts print, 3 its name). */
  shipText (n) { return this.ship.texts[n] }

  /** A deck's text: 'name', 'note' or 'title'. */
  deckText (deck, which) { return this.ship.decks[deck][which] }
}
