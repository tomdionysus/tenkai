// The bits of every entry the ship's decks list (see DeckListings), deck by deck, and where they are.

import { OriginalPart } from './OriginalPart.js'
import { DeckListings } from '../../remake/src/DeckListings.js'
import { ShipRecordReader } from './ShipRecordReader.js'
import { DeckListingsReader } from './DeckListingsReader.js'

export class OriginalListings extends OriginalPart {
  // The first entry of each deck's list in the ship in play's record (none before a ship is begun)
  firsts () {
    const record = this.memory.long(this.at('currentShip'))
    return record ? ShipRecordReader.read(this.memory, record).decks.map((d) => d.listed) : []
  }

  read () {
    return new DeckListings(DeckListingsReader.entries(this.memory)).census(this.firsts())
  }

  /** Every entry's bits, by its place ({ place: bits }), as the game starts from them (see DeckListings). */
  bits () {
    const listings = new DeckListings(DeckListingsReader.entries(this.memory))
    const out = {}
    for (const first of this.firsts()) {
      for (const at of listings.entries(first)) out[at] = listings.bits(at)
    }
    return out
  }

  /** Where the bits are: left to the census by the byte comparison. */
  places () {
    const listings = new DeckListings(DeckListingsReader.entries(this.memory))
    const out = new Set()
    for (const first of this.firsts()) {
      for (const at of listings.entries(first)) out.add(at + DeckListings.BITS)
    }
    return out
  }
}
