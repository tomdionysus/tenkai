// The console's deck data: the deck's map with the droid on it, and its alert level, the robots and raiders on the
// deck and the robots left on the ship written into its text; fire leaves. The map is a pixel a cell, each tile's
// colour from a table of nibbles (two tiles a byte), drawn straight onto the screen with the droid's picture on it.

const ALERT_TEXT = 6 // an alert level's word, its letters
const LEAD = 1 // the character a number's leading noughts are written as
const MAP_ROWS = 0xc4
const MAP_COLUMNS = 40
const MAP_X = 8
const MAP_Y = 8
const DROID = 0x50

import type { ScreenParts } from './Voyager.ts'
import type { Turns } from './types.ts'
import type { Table } from '../../common/Table.ts'
import type { Droid } from './Droid.ts'
import type { Deck } from './Deck.ts'

export class DeckReport {
  declare mapColours: Table
  declare flow: ScreenParts['flow']
  declare stick: ScreenParts['stick']
  declare things: ScreenParts['things']
  declare typing: ScreenParts['typing']
  declare ship: ScreenParts['ship']
  declare player: ScreenParts['player']
  declare texts: ScreenParts['texts']

  /**
   * @param options
   * @param options.flow
   * @param options.stick
   * @param options.things
   * @param options.typing
   * @param options.ship
   * @param options.player
   * @param options.texts the texts printed and written into: { store (the Texts), numbers }
   * @param options.tables the map's colours
   */
  constructor ({ flow, stick, things, typing, ship, player, texts, tables }: ScreenParts) {
    this.mapColours = tables.table('mapColours')
    this.flow = flow
    this.stick = stick
    this.things = things
    this.typing = typing
    this.ship = ship
    this.player = player
    this.texts = texts
  }

  * show (): Turns {
    const flow = this.flow
    const t = this.texts
    flow.voyage.screen('deckReport')
    this.map()
    yield * flow.cycle()
    const alert = (this.player.alert >> 6) * ALERT_TEXT
    for (let i = 0; i < ALERT_TEXT; i++) t.store.setCode('alertText', i, t.store.code('alertTexts', alert + i))
    t.numbers.write(this.ship.robots[this.player.deck], LEAD, 'textRobotsHere')
    t.numbers.write(this.ship.decks[this.player.deck].raiders, LEAD, 'textRaidersHere')
    t.numbers.write(this.ship.robotsLeft, LEAD, 'textRobotsLeft')
    this.typing.type('deckReport')
    do yield * flow.cycle()
    while (!this.stick.pressed)
    this.things.clear()
  }

  // The deck's map, from its third row (the last rows run past the map's end, as the original's do: blank), and the
  // droid on it
  map (): void {
    const v = this.flow.voyage
    // At a console the player's droid stands on its deck
    const deck = v.deck as Deck
    const droid = v.droid as Droid
    const tiles = deck.map.tiles
    let cell = MAP_COLUMNS * 2
    let hex = ''
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLUMNS; c++, cell++) {
        const tile = tiles[cell] || 0
        const b = this.mapColours.entry(tile >>> 6)
        hex += ((tile >> 5) & 1 ? b & 0xf : b >> 4).toString(16)
      }
    }
    v.display.pixels({ x: MAP_X, y: MAP_Y, width: MAP_COLUMNS, height: MAP_ROWS, hex })
    v.display.stamp(DROID, droid.px >>> 3, droid.py >>> 3)
  }
}
