import { DeckRecord } from './DeckRecord.js'

// A ship's record in the original's data: its tables (the start points and lifts, its texts), the header of its deck
// streams (the band pairs go in, which bands pair down, each band's last code, each deck's stream and height), the
// raiders' clock it starts with, and its sixteen decks' records. Places are places in the original's data.

// The record's places, measured from its base: the header of the deck streams, the tables, the raiders' clock (16
// bits), the decks' records

export class ShipRecord {
  /** @param {object} values { at, tables, band, vertical, limits, streams, heights, raiderClock, decks } (see `read`) */
  constructor ({ at, tables, band, vertical, limits, streams, heights, raiderClock, decks }) {
    this.at = at
    this.tables = tables.slice()
    this.band = band
    this.vertical = vertical
    this.limits = limits.slice()
    this.streams = streams.slice()
    this.heights = heights.slice()
    this.raiderClock = raiderClock
    this.decks = decks.map((d) => d instanceof DeckRecord ? d : new DeckRecord(d))
  }

  /** The starts and lifts table (see Ship.starts). */
  get starts () { return this.tables[0] }

  values () {
    return { at: this.at, tables: this.tables.slice(), band: this.band, vertical: this.vertical, limits: this.limits.slice(), streams: this.streams.slice(), heights: this.heights.slice(), raiderClock: this.raiderClock, decks: this.decks.map((d) => d.values()) }
  }
}
