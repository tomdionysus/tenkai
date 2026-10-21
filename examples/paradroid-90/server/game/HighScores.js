// The high scores at a game's end: a score above the table's lowest takes the lowest's entry, put in its place, and
// the player picks its three letters with the stick (left and right between them, up and down through the letters,
// fire to go on) over the high score screen, until fire after the last or the time runs out; then the table's text
// is written again and the screen fades out. The texts printed are the original's, written into as it writes them.

import { Bcd } from '../../common/Bcd.js'
import { HighScoreShow } from './HighScoreShow.js'

const LETTERS = 0x1c
const BLANK = 0x23
const DIGIT = 0x30
const LAST_RANK = 0x36 // '6', the rank of a score that beats no other
const NAME_LETTERS = 3
// The entry's text: the score three on from the rank, the letters four apart; a table's row: the score five on
const SCORE_AFTER_RANK = 3
const LETTERS_APART = 4
const SCORE_IN_ROW = 5
const ENTRY_TICKS = 0x200
const LETTER_SOUND = 0x53 // on channel 3 for a move between the letters, 2 for a letter taken
// The volume faded out after the entry, by steps of eight
const SILENT = 0
const FADE_STEP = 8

export class HighScores {
  /**
   * @param {object} options
   * @param {HighScoreTable} options.table the high scores (the start state's)
   * @param {Player} options.player
   * @param {Flow} options.flow whose cycles and printing it uses
   * @param {Things} options.things
   * @param {Stick} options.stick
   * @param {Clock} options.clock
   * @param {Fade} options.fade
   * @param {Dice} options.dice
   * @param {Geometry} options.geometry
   * @param {Sounds} options.sounds the player's sound
   * @param {object} options.texts the texts: { at (a text's place by name), store }
   * @param {GameTables} options.tables where each letter shows across, and the waits after a move from each
   */
  constructor ({ table, player, flow, things, stick, clock, fade, dice, geometry, sounds, texts, tables }) {
    this.table = table
    this.player = player
    this.flow = flow
    this.things = things
    this.stick = stick
    this.clock = clock
    this.fade = fade
    this.dice = dice
    this.geometry = geometry
    this.sounds = sounds
    this.texts = texts
    this.letterXs = tables.table('entryLetterXs')
    this.waits = tables.table('entryWaits')
    /** The letter being chosen, and the one shown flashing. */
    this.letterAt = 0
    this.letterShown = 0
  }

  get store () { return this.texts.store }
  print (name) { this.flow.print(name) }

  /** The score entered when it beats the lowest. */
  * enter () {
    const score = this.player.score
    if (score <= this.table.lowest.score) return
    const beaten = this.table.beats(score)
    const ship = (this.player.ship + 1) & 0xffff
    const entry = this.table.enter(score, ship, beaten)
    // The entry's text: its rank, its score, its ship, the letters as they stand
    const rank = 'textRank'
    this.store.setCode(rank, 0, LAST_RANK - beaten)
    let at = this.digits(Bcd.from(score), rank, SCORE_AFTER_RANK) + 1
    this.store.setCode(rank, at, ship | DIGIT)
    for (let i = 0; i < NAME_LETTERS; i++) {
      at += LETTERS_APART
      entry.letters[i] = this.store.code(rank, at)
    }
    yield * this.entering(entry)
  }

  // The letters chosen over the screen (drawn over what the last left: its top lines show through), a letter's move
  // each other pass
  * entering (entry) {
    const flow = this.flow
    this.letterAt = 0
    flow.voyage.screen('highScores', null, true)
    this.things.add(new HighScoreShow({ things: this.things, dice: this.dice, fade: this.fade, geometry: this.geometry, sounds: this.sounds }))
    this.clock.value = ENTRY_TICKS
    yield * flow.cycle()
    yield * flow.cycle()
    this.print('textNameEntry')
    yield * flow.cycle()
    this.print('textNameEntry')
    do {
      this.letter(entry)
      this.print('textEntryLine')
      yield * flow.cycle()
      this.flash()
      this.print('textEntryLine')
      this.things.pass()
      yield
    } while (this.clock.signed >= 0)
    this.rewrite()
    this.sounds.volume(SILENT, FADE_STEP)
    this.fade.out()
    yield * flow.fading()
  }

  // 32 bits of BCD as 8 characters into a text from a code on, leading noughts as blanks; the code after them
  digits (bcd, text, to) {
    let lead = BLANK
    for (let shift = 24; shift >= 0; shift -= 8) {
      const b = (bcd >>> shift) & 0xff
      for (const n of [b >> 4, b & 0xf]) {
        if (n) lead = DIGIT
        this.store.setCode(text, to++, n ? n | DIGIT : lead)
      }
    }
    return to
  }

  flash () { this.store.setCode('entryFlash', 0, this.letterShown) }

  // One pass of the letters' entry: after the last, fire ends it; else left and right move between the letters, up
  // and down change the letter, fire takes it and goes on to the next
  letter (entry) {
    const at = this.letterAt
    const stick = this.stick
    if (at >= NAME_LETTERS) {
      if (stick.pressed) this.clock.value = 0
      return
    }
    if (stick.x) {
      const to = ((stick.x + at) << 16) >> 16
      if (to >= 0 && to < NAME_LETTERS) {
        this.letterAt = to
        this.sounds.sound(LETTER_SOUND, 3)
        this.flash()
        this.wait()
        return
      }
    }
    this.store.setCode('entryLetterX', 0, this.letterXs.entry(at))
    const now = entry.letters[at]
    this.store.setCode('entryLetter', 0, now)
    let n = 0
    while (n < LETTERS && this.store.code('entryLetters', n) !== now) n++
    if (n === LETTERS) n = 0
    n = ((n + stick.y) << 16) >> 16
    if (n < 0) n = LETTERS - 1
    else if (n >= LETTERS) n = 0
    const chosen = this.store.code('entryLetters', n)
    entry.letters[at] = chosen
    this.store.setCode('entryShown', at * LETTERS_APART, chosen)
    this.letterShown = chosen
    this.store.setCode('entryFlash', 0, 1)
    if (stick.pressed) {
      this.letterAt = at + 1
      this.sounds.sound(LETTER_SOUND, 2)
      this.flash()
      this.wait()
      return
    }
    if (stick.x | stick.y) this.wait()
  }

  // The entry waits a while after a move (the clock set by the letter now chosen)
  wait () { this.clock.value = this.waits.entry(this.letterAt) }

  /** The table's text written from the table, highest first. */
  rewrite () {
    const text = 'hiScoreTexts'
    let at = 0
    for (const entry of this.table.highestFirst()) {
      at = this.digits(Bcd.from(entry.score), text, at + SCORE_IN_ROW) + 1
      this.store.setCode(text, at++, (entry.ship | DIGIT) & 0xff)
      at++
      for (let k = 0; k < NAME_LETTERS; k++) this.store.setCode(text, at++, entry.letters[k])
      at++
    }
  }
}
