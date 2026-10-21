// The ship in play where the original keeps it (see Ship): a word or a long for each field, and its lists.

import { OriginalPart } from './OriginalPart.js'
import { Ship } from './Ship.js'

const PLACES = {
  palette: 'shipPalette',
  band: 'deckBand',
  vertical: 'deckVertical',
  robotsLeft: 'robotsOnShip',
  raiderClock: 'raiderClock',
  shownDeck: 'currentDeckShown',
  otherDeck: 'otherDeck',
  hum: 'deckHum',
  raiders: 'raidersOnDeck',
  waypointCount: 'waypointCount',
  record: 'currentShip',
  deckRecord: 'deckRecord',
  waypoints: 'waypoints',
  furniture: 'deckObjects'
}
// The lists: where each begins, and its entries' size
const LISTS = {
  tables: ['shipTables', 4],
  limits: ['deckLimits', 2],
  streams: ['deckStreams', 4],
  heights: ['deckHeights', 2],
  names: ['deckNames', 4],
  notes: ['deckNotes', 4],
  robots: ['robotsOnDeck', 2],
  lists: ['deckLists', 4]
}
const LONG = 4

export class OriginalShip extends OriginalPart {
  read () {
    const m = this.memory
    const out = {}
    for (const k of Ship.SIXTEEN_BIT) out[k] = m.word(this.at(PLACES[k]))
    for (const k of Ship.THIRTY_TWO_BIT) out[k] = m.long(this.at(PLACES[k]))
    for (const [k, [place, size]] of Object.entries(LISTS)) {
      out[k] = Array.from({ length: Ship.LISTS[k] }, (_, i) => size === LONG ? m.long(this.at(place) + i * size) : m.word(this.at(place) + i * size))
    }
    return out
  }

  write (values) {
    const m = this.memory
    for (const k of Ship.SIXTEEN_BIT) m.setWord(this.at(PLACES[k]), values[k])
    for (const k of Ship.THIRTY_TWO_BIT) m.setLong(this.at(PLACES[k]), values[k])
    for (const [k, [place, size]] of Object.entries(LISTS)) {
      values[k].forEach((v, i) => size === LONG ? m.setLong(this.at(place) + i * size, v) : m.setWord(this.at(place) + i * size, v))
    }
  }
}
