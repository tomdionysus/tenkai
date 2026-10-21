// The player's game: the score and what is owed to it, the droid's energy and its most, the form it has taken (a
// robot class, 0 the 001), the alert level, the ship and deck it is on, where it arrives on a deck and how it faces,
// the lift it stands on, and the game's tallies. Numbers are kept as the original keeps them (16 bits that wrap, the ship
// bits 8) except the score, a plain number up to 99,999,999.

const SIXTEEN_BIT = [
  'scoreToAdd', 'energy', 'maxEnergy', 'shownEnergy', 'shownMax', 'bonusBits', 'form', 'alert', 'ship', 'deck',
  'deckChange', 'arriveX', 'arriveY', 'arriveHeading', 'spare36', 'shipsBefore', 'inputDevice', 'shotsFired',
  'robotHits', 'transfers', 'robotsDestroyed', 'raidersDestroyed'
]
const EIGHT_BIT = ['shipBit', 'shipBitDone']
const MOST_SCORE = 99999999
// The score in binary-coded decimal: eight digits of four bits
const DIGITS = 8
const DIGIT_BITS = 4

export class Player {
  /**
   * @param {object} values the fields to start with (see `values`)
   * @param {object} template the fields a new game sets
   */
  constructor (values = {}, template = {}) {
    this.score = 0
    this.lift = 0
    for (const k of SIXTEEN_BIT.concat(EIGHT_BIT)) this['_' + k] = 0
    this.template = template
    this.reset(values)
  }

  /** A new game: the template's fields, on the ship the game starts on (its number among those entered). */
  newGame (ships, inputDevice) {
    this.reset(this.template)
    this.inputDevice = inputDevice
    this.shipsBefore = ships
    this.ship = ships - 1
  }

  /** The score in binary-coded decimal, as the original's texts and tables take it. */
  get scoreBCD () {
    let v = 0
    let n = this.score
    for (let shift = 0; shift < DIGITS * DIGIT_BITS; shift += DIGIT_BITS) {
      v += (n % 10) * 2 ** shift
      n = Math.floor(n / 10)
    }
    return v
  }

  /** Sets the fields given (a game's start sets them from the original's template). */
  reset (values) {
    for (const [k, v] of Object.entries(values)) this[k] = v
  }

  /** Every field, as the census compares them. */
  values () {
    const out = { score: this.score, lift: this.lift }
    for (const k of SIXTEEN_BIT.concat(EIGHT_BIT)) out[k] = this[k]
    return out
  }

  static get fields () { return SIXTEEN_BIT.concat(EIGHT_BIT, ['score', 'lift']) }

  /** The score counted up (at most 99,999,999). */
  addScore (n) {
    this.score = Math.min(MOST_SCORE, this.score + n)
  }

  /** The lift's deck: the low 8 bits of the deck change. */
  get liftDeck () { return this.deckChange & 0xff }
  set liftDeck (v) { this.deckChange = (this.deckChange & 0xff00) | (v & 0xff) }

  /** The facing kept for arriving: the low 8 bits of the arrival heading. */
  get arriveFacing () { return this.arriveHeading & 0xff }
  set arriveFacing (v) { this.arriveHeading = (this.arriveHeading & 0xff00) | (v & 0xff) }

  // The 16-bit and 8-bit fields wrap as the original's do
  static {
    const define = (k, mask) => Object.defineProperty(Player.prototype, k, {
      get () { return this['_' + k] },
      set (v) { this['_' + k] = v & mask }
    })
    for (const k of SIXTEEN_BIT) define(k, 0xffff)
    for (const k of EIGHT_BIT) define(k, 0xff)
  }
}
