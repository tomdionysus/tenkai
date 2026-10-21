// The original's texts as the game prints them, by name: strings of letters and control codes (see TextReader), a
// code 0 ending each. Texts that share codes in the original are kept so (a text is its block and where in it it
// starts; a write shows in every text over it). The game writes into some (numbers, the high score table, the
// circuit's colours, the database's line, the letters being entered): a write into any other is a mistake in the
// remake. Besides, the texts by what names them: the strings by their number, the lines messages are printed between,
// the robots' descriptions by class, the ship's texts and its decks'. Read from data/texts.json
// (tools/export/data.ts).

import type { DeckTexts, TextsData } from './types.ts'
import type { TextSource } from './TextReader.ts'

const CODE = 0xff

export class Texts {
  declare blocks: number[][]
  declare texts: Map<string, [number, number]>
  declare strings: Record<string, string>
  declare messageLines: string[]
  declare descriptions: string[]
  declare ship: TextsData['ship']
  declare written: Set<string>

  /** @param exported texts.json: { blocks, texts, strings, messageLines, descriptions, ship, written } */
  constructor ({ blocks, texts, strings, messageLines, descriptions, ship, written }: TextsData) {
    this.blocks = blocks.map((codes) => Array.from(codes, (c) => c.charCodeAt(0)))
    this.texts = new Map(Object.entries(texts))
    this.strings = strings
    this.messageLines = messageLines
    this.descriptions = descriptions
    this.ship = ship
    this.written = new Set(written)
  }

  // A text's block and where in it a code is
  place (name: string, i: number): [number[], number] {
    const t = this.texts.get(name)
    if (!t) throw new Error('no text named ' + name)
    const [block, start] = t
    const codes = this.blocks[block]
    const k = start + i
    if (k < 0 || k >= codes.length) throw new Error(`no code ${i} in the text ${name}`)
    return [codes, k]
  }

  /** Whether there is a text of a name. */
  has (name: string): boolean { return this.texts.has(name) }

  /** A text's code at i (from its start). */
  code (name: string, i: number): number {
    const [codes, k] = this.place(name, i)
    return codes[k]
  }

  /** A code written into a text the game writes into. */
  setCode (name: string, i: number, v: number): void {
    if (!this.written.has(name)) throw new Error('a text written that the game does not write: ' + name)
    const [codes, k] = this.place(name, i)
    codes[k] = v & CODE
  }

  /** A text as the reader reads it: `code(i)` from its start. */
  source (name: string): TextSource {
    this.place(name, 0)
    return { code: (i: number) => this.code(name, i) }
  }

  /** The string of a number (as a text's string code names it). */
  string (n: number): string {
    const name = this.strings[n]
    if (!name) throw new Error('no string ' + n)
    return name
  }

  /** The n-th of the lines a message is printed between. */
  messageLine (n: number): string { return this.messageLines[n] }

  /** A robot class's description (by its place among the classes). */
  description (n: number): string { return this.descriptions[n] }

  /** One of the ship's texts (1 and 2 the headings its plans and lifts print, 3 its name). */
  shipText (n: number): string { return this.ship.texts[n] }

  /** A deck's text: 'name', 'note' or 'title'. */
  deckText (deck: number, which: keyof DeckTexts): string { return this.ship.decks[deck][which] }
}
