// The ship's data as exported (data/ship.json, tools/export/ship.ts): its record and its decks' records, each
// deck's cells decoded from its stream, the decks' waypoints, the start points and lift stops, and the things the
// decks list. All known by their places in the original's data, as the game names them.

import { ShipRecord } from './ShipRecord.ts'
import { Waypoints } from './Waypoints.ts'
import { LiftStops } from './LiftStops.ts'
import { Placed } from './Placed.ts'
import type { DeckCells, ListedThing, ShipJson } from './types.ts'

export class ShipData {
  declare records: Placed<ShipRecord>
  declare maps: Placed<DeckCells | null>
  declare waypoints: Placed<Waypoints>
  declare stops: Placed<LiftStops>
  declare listings: Placed<ListedThing>

  /** @param exported { records, maps, waypoints, stops, listings } as tools/export/ship.ts writes them */
  constructor ({ records, maps, waypoints, stops, listings }: ShipJson) {
    this.records = new Placed('ship record', records.map((r) => [r.at, new ShipRecord(r)] as const))
    this.maps = new Placed('deck stream', maps.map(({ stream, cells, height }) => [stream, cells ? { cells, height } : null] as const))
    this.waypoints = new Placed('waypoint list', waypoints.map((w) => [w.at, new Waypoints(w)] as const))
    this.stops = new Placed('lift stops', stops.map((s) => [s.at, new LiftStops(s)] as const))
    this.listings = new Placed('listed thing', listings.map((e) => [e.at, e] as const))
  }

  /** The ship's record at a place. */
  record (at: number): ShipRecord { return this.records.of(at) }

  /** The first thing each deck lists, in a ship's record (none when no ship is in play). */
  listed (record: number): number[] {
    return record ? this.record(record).decks.map((d) => d.listed) : []
  }
}
