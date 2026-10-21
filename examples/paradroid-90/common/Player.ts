// The player's game: the score and what is owed to it, the droid's energy and its most, the form it has taken (a
// robot class, 0 the 001), the alert level, the ship and deck it is on, where it arrives on a deck and how it faces,
// the lift it stands on, and the game's tallies. Numbers are kept as the original keeps them (16 bits that wrap, the ship
// bits 8) except the score, a plain number up to 99,999,999.

import type { PlayerEightBit, PlayerField, PlayerSixteenBit, PlayerValues } from './types.ts'

const SIXTEEN_BIT = [
  'scoreToAdd', 'energy', 'maxEnergy', 'shownEnergy', 'shownMax', 'bonusBits', 'form', 'alert', 'ship', 'deck',
  'deckChange', 'arriveX', 'arriveY', 'arriveHeading', 'spare36', 'shipsBefore', 'inputDevice', 'shotsFired',
  'robotHits', 'transfers', 'robotsDestroyed', 'raidersDestroyed'
] as const satisfies readonly PlayerSixteenBit[]
const EIGHT_BIT = ['shipBit', 'shipBitDone'] as const satisfies readonly PlayerEightBit[]
const MOST_SCORE = 99999999
// The score in binary-coded decimal: eight digits of four bits
const DIGITS = 8
const DIGIT_BITS = 4

type Wrapped = PlayerSixteenBit | PlayerEightBit

/** The fields that wrap (each kept in its `_` field), as numbers. */
export interface Player extends Record<Wrapped, number>, Record<`_${Wrapped}`, number> {}

export class Player {
  declare score: number
  declare lift: number
  declare template: Partial<PlayerValues>

  /**
   * @param values the fields to start with (see `values`)
   * @param template the fields a new game sets
   */
  constructor (values: Partial<PlayerValues> = {}, template: Partial<PlayerValues> = {}) {
    this.score = 0
    this.lift = 0
    for (const k of [...SIXTEEN_BIT, ...EIGHT_BIT]) this[`_${k}` as const] = 0
    this.template = template
    this.reset(values)
  }

  /** A new game: the template's fields, on the ship the game starts on (its number among those entered). */
  newGame (ships: number, inputDevice: number): void {
    this.reset(this.template)
    this.inputDevice = inputDevice
    this.shipsBefore = ships
    this.ship = ships - 1
  }

  /** The score in binary-coded decimal, as the original's texts and tables take it. */
  get scoreBCD (): number {
    let v = 0
    let n = this.score
    for (let shift = 0; shift < DIGITS * DIGIT_BITS; shift += DIGIT_BITS) {
      v += (n % 10) * 2 ** shift
      n = Math.floor(n / 10)
    }
    return v
  }

  /** Sets the fields given (a game's start sets them from the original's template). */
  reset (values: Partial<PlayerValues>): void {
    for (const [k, v] of Object.entries(values) as [PlayerField, number][]) this[k] = v
  }

  /** Every field, as the census compares them. */
  values (): PlayerValues {
    const out: Partial<PlayerValues> = { score: this.score, lift: this.lift }
    for (const k of [...SIXTEEN_BIT, ...EIGHT_BIT]) out[k] = this[k]
    return out as PlayerValues
  }

  static get fields (): PlayerField[] { return [...SIXTEEN_BIT, ...EIGHT_BIT, 'score', 'lift'] }

  /** The score counted up (at most 99,999,999). */
  addScore (n: number): void {
    this.score = Math.min(MOST_SCORE, this.score + n)
  }

  /** The lift's deck: the low 8 bits of the deck change. */
  get liftDeck (): number { return this.deckChange & 0xff }
  set liftDeck (v: number) { this.deckChange = (this.deckChange & 0xff00) | (v & 0xff) }

  /** The facing kept for arriving: the low 8 bits of the arrival heading. */
  get arriveFacing (): number { return this.arriveHeading & 0xff }
  set arriveFacing (v: number) { this.arriveHeading = (this.arriveHeading & 0xff00) | (v & 0xff) }

  // The 16-bit and 8-bit fields wrap as the original's do
  static {
    const define = (k: Wrapped, mask: number): Player => Object.defineProperty(Player.prototype, k, {
      get (this: Player): number { return this[`_${k}` as const] },
      set (this: Player, v: number) { this[`_${k}` as const] = v & mask }
    })
    for (const k of SIXTEEN_BIT) define(k, 0xffff)
    for (const k of EIGHT_BIT) define(k, 0xff)
  }
}
