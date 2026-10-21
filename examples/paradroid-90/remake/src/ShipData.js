// The ship's data as exported (remake/data/ship.json, tools/export/ship.mjs): its record and its decks' records, each
// deck's cells decoded from its stream, the decks' waypoints, the start points and lift stops, and the things the
// decks list. All known by their places in the original's data, as the game names them.

import { ShipRecord } from './ShipRecord.js'
import { Waypoints } from './Waypoints.js'
import { LiftStops } from './LiftStops.js'
import { Placed } from './Placed.js'

export class ShipData {
  /** @param {object} exported { records, maps, waypoints, stops, listings } as tools/export/ship.mjs writes them */
  constructor ({ records, maps, waypoints, stops, listings }) {
    this.records = new Placed('ship record', records.map((r) => [r.at, new ShipRecord(r)]))
    this.maps = new Placed('deck stream', maps.map(({ stream, cells, height }) => [stream, cells ? { cells, height } : null]))
    this.waypoints = new Placed('waypoint list', waypoints.map((w) => [w.at, new Waypoints(w)]))
    this.stops = new Placed('lift stops', stops.map((s) => [s.at, new LiftStops(s)]))
    this.listings = new Placed('listed thing', listings.map((e) => [e.at, e]))
  }

  /** The ship's record at a place. */
  record (at) { return this.records.of(at) }

  /** The first thing each deck lists, in a ship's record (none when no ship is in play). */
  listed (record) {
    return record ? this.record(record).decks.map((d) => d.listed) : []
  }
}
