// The ship's data, read from the title snapshot's memory into remake/data/ship.json: the record of the ship a game
// begins with and its decks' records, each deck's cells decoded from its stream, the decks' waypoints, the start
// points and lift stops, and the things the decks list (each list's entries, from the one before it to its end). The
// game reads these instead of the original's memory (see ShipData).
//
//   node tools/export/ship.mjs
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { Memory } from '../original/Memory.js'
import { Names } from '../../remake/src/Names.js'
import { OriginalState } from '../original/OriginalState.js'
import { DeckMapDecoder } from '../original/DeckMapDecoder.js'
import { DeckListings } from '../../remake/src/DeckListings.js'
import { ShipRecordReader } from '../original/ShipRecordReader.js'
import { WaypointsReader } from '../original/WaypointsReader.js'
import { LiftStopsReader } from '../original/LiftStopsReader.js'
import { DeckListingsReader } from '../original/DeckListingsReader.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..')
const data = (file) => fs.readFileSync(path.join(root, 'remake/data', file))
const names = new Names(JSON.parse(data('names.json')))
const memory = new Memory({ chip: data('start/chip.bin'), slow: data('start/slow.bin') })

const at = new OriginalState({ memory, names }).flowState.read().shipRecord
const record = ShipRecordReader.read(memory, at)
const decoder = new DeckMapDecoder(memory)
const maps = new Map()
const waypoints = new Map()
const listings = new Map()
const reading = DeckListingsReader.entries(memory)
const lister = new DeckListings(reading)
record.decks.forEach((deck, d) => {
  const stream = record.streams[d]
  if (!maps.has(stream)) maps.set(stream, { stream, ...(decoder.decode(record, d) || { cells: null, height: record.heights[d] }) })
  if (!waypoints.has(deck.waypoints)) {
    const w = WaypointsReader.read(memory, deck.waypoints)
    waypoints.set(deck.waypoints, { at: deck.waypoints, count: w.count, waypoints: w.waypoints })
  }
  if (!listings.has(deck.listed)) {
    // The entry before the list (the row task walks back to it) to the list's end
    const from = deck.listed - DeckListings.SIZE
    const to = deck.listed + (lister.entries(deck.listed).length + 1) * DeckListings.SIZE
    for (let at = from; at < to; at += DeckListings.SIZE) listings.set(at, { at, ...reading.of(at) })
  }
})
const stops = LiftStopsReader.read(memory, record.starts)
const out = {
  records: [record.values()],
  maps: [...maps.values()],
  waypoints: [...waypoints.values()],
  stops: [{ at: stops.at, count: stops.count, stops: stops.stops }],
  listings: [...listings.values()]
}
fs.writeFileSync(path.join(root, 'remake/data/ship.json'), JSON.stringify(out))
console.log(`ship ${at.toString(16)}: ${out.maps.filter((m) => m.cells).length} decks decoded (of ${out.maps.length} streams), ${out.waypoints.length} waypoint lists, ${out.listings.length} listed things, ${stops.count} stops`)
