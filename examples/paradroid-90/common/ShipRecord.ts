import { DeckRecord } from './DeckRecord.ts'
import type { DeckRecordValues, ShipRecordValues } from './types.ts'

// A ship's record in the original's data: its tables (the start points and lifts, its texts), the header of its deck
// streams (the band pairs go in, which bands pair down, each band's last code, each deck's stream and height), the
// raiders' clock it starts with, and its sixteen decks' records. Places are places in the original's data.

// The record's places, measured from its base: the header of the deck streams, the tables, the raiders' clock (16
// bits), the decks' records

/** A ship's record's values, its decks given as records or as their values. */
export type ShipRecordFields = Omit<ShipRecordValues, 'decks'> & { decks: (DeckRecord | DeckRecordValues)[] }

export class ShipRecord {
  declare at: number
  declare tables: number[]
  declare band: number
  declare vertical: number
  declare limits: number[]
  declare streams: number[]
  declare heights: number[]
  declare raiderClock: number
  declare decks: DeckRecord[]

  /** @param values { at, tables, band, vertical, limits, streams, heights, raiderClock, decks } (see `read`) */
  constructor ({ at, tables, band, vertical, limits, streams, heights, raiderClock, decks }: ShipRecordFields) {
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
  get starts (): number { return this.tables[0] }

  values (): ShipRecordValues {
    return { at: this.at, tables: this.tables.slice(), band: this.band, vertical: this.vertical, limits: this.limits.slice(), streams: this.streams.slice(), heights: this.heights.slice(), raiderClock: this.raiderClock, decks: this.decks.map((d) => d.values()) }
  }
}
