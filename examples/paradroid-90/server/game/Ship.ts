// The ship in play: its record (decks, lifts and start points, the raider clock each deck starts from), what each deck lists (robots and
// furniture, with the bits that say which have been met and used up), how many robots each deck still holds, its
// palette, and every one of its decks, all live at once: each pass every deck takes its turn, whoever is on it or
// not. Beginning a ship counts its robots, gives listed things that come in variants one at random and makes its
// decks; the droids start at one of the ship's start points at random.

import { Clock } from './Clock.ts'
import type { ShipData } from '../../common/ShipData.ts'
import type { DeckListings } from '../../common/DeckListings.ts'
import type { ShipRecord } from '../../common/ShipRecord.ts'
import type { DeckRecord } from '../../common/DeckRecord.ts'
import type { LiftStops } from '../../common/LiftStops.ts'
import type { Player } from '../../common/Player.ts'
import type { Dice } from './Dice.ts'
import type { Deck } from './Deck.ts'

/** The options of a {@link Ship}. */
export interface ShipOptions {
  data: ShipData
  listings: DeckListings
  dice: Dice
  makeDeck: (ship: Ship, number: number) => Deck
}

const START_SIZE = 4 // a start point's entry: its lift (0), its deck, its row and its column
const KEPT_BITS = 0xf0 // a listed thing's bits kept when a ship is begun
const VARIANT = 3 // a listed thing's variant, in its low two bits

export class Ship {
  declare data: ShipData
  declare listings: DeckListings
  declare dice: Dice
  declare makeDeck: (ship: Ship, number: number) => Deck
  /** Its record (none until a ship is boarded). */
  declare record: ShipRecord | null
  declare palette: number
  declare robots: number[]
  declare robotsLeft: number
  declare decks: Deck[]
  declare clock: Clock
  declare number: number
  declare visitBit: number
  declare doneBit: number
  declare coloured: boolean
  declare live: boolean
  /** Its start points and lift stops (from its boarding). */
  declare stops: LiftStops
  /** The deck a lift's ride set off from, as its screen shows it. */
  declare otherDeck?: number

  /**
   * @param options
   * @param options.data the ships' records, lift stops and listings
   * @param options.listings every listed thing's bits
   * @param options.dice the game's dice
   * @param options.makeDeck `(ship, number)`: one of its decks, made
   */
  constructor ({ data, listings, dice, makeDeck }: ShipOptions) {
    this.data = data
    this.listings = listings
    this.dice = dice
    this.makeDeck = makeDeck
    this.record = null
    this.palette = 0
    this.robots = []
    this.robotsLeft = 0
    this.decks = []
    /** The pass clock the decks keep time by (robots looking, energy draining, the raiders). */
    this.clock = new Clock()
    /** Its number among the ships (the visit and done bits of its listings), and its level. */
    this.number = 0
    this.visitBit = 0
    this.doneBit = 0
    /** Whether a ship has been begun: the palettes are made from its palette from then on (as loaded before). */
    this.coloured = false
    /** Taking its passes: from the first droid's arrival until the last player's game ends. */
    this.live = false
  }

  /** A ship boarded from its record's place (as the start state names the first), for a player's ship number. */
  board (recordAt: number, player: Player): void {
    this.record = this.data.record(recordAt)
    this.stops = this.data.stops.of(this.record.starts)
    this.number = player.ship
    this.visitBit = player.shipBit & 7
    this.doneBit = player.shipBitDone & 7
    this.decks = []
    this.live = false
  }

  /** The decks' robots counted, the listings' visit bits cleared, variants chosen; every deck made. */
  begin (): void {
    const listings = this.listings
    this.coloured = true
    this.robotsLeft = 0
    // A ship is begun once boarded
    this.robots = this.record!.decks.map((deck) => {
      let robots = 0
      for (const at of listings.entries(deck.listed)) {
        listings.setBits(at, listings.bits(at) & KEPT_BITS)
        if (listings.robot(at)) robots++
        if (listings.variants(at)) listings.setBits(at, listings.bits(at) | this.dice.masked(VARIANT))
      }
      this.robotsLeft += robots
      return robots
    })
    this.decks = this.record!.decks.map((_, n) => this.makeDeck(this, n))
  }

  /** A start point at random: { deck, x, y } in pixels. */
  startPoint (): { deck: number, x: number, y: number } {
    const stops = this.stops
    let length = 0
    while (stops.lift(stops.at + length) === 0) length += START_SIZE
    const at = stops.at + (this.dice.below(length) & ~(START_SIZE - 1))
    return { deck: stops.deck(at), x: stops.column(at) << 3, y: stops.row(at) << 3 }
  }

  /** A deck's record. */
  deck (n: number): DeckRecord { return this.record!.decks[n] }

  /** Its first pass: the clock where the first player's left it. */
  start (clock: Clock): void {
    if (this.live) return
    this.live = true
    this.clock.value = clock.value
  }

  /** The game over for everyone aboard: its decks stop. */
  stop (): void {
    this.live = false
    this.decks = []
  }

  /**
   * One pass of the whole ship: the raider clock and each deck's work between passes, the playing players' sticks
   * read (`read`), the clock, then every deck's things and contacts.
   */
  pass (read: () => void = () => {}): void {
    for (const deck of this.decks) deck.raiderTime()
    for (const deck of this.decks) deck.between()
    read()
    this.clock.tick()
    for (const deck of this.decks) deck.pass()
  }
}
