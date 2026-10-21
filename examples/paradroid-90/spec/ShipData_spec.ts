import { describe, it, expect, beforeAll } from 'vitest'
import fs from 'fs'
import { ShipData } from '../common/ShipData.ts'
import { ShipRecord } from '../common/ShipRecord.ts'
import type { ShipJson, ShipRecordValues } from '../common/types.ts'

const exported = JSON.parse(fs.readFileSync(new URL('../data/ship.json', import.meta.url), 'utf8')) as ShipJson

describe('ShipData', () => {
  let ship: ShipData
  let record: ShipRecordValues

  beforeAll(() => {
    ship = new ShipData(exported)
    record = exported.records[0]
  })

  it('should give the ship\'s record by its place', () => {
    expect(ship.record(record.at)).toEqual(expect.any(ShipRecord))
    expect(ship.record(record.at).values()).toEqual(record)
  })

  it('should give each deck\'s cells by its stream\'s place', () => {
    for (let d = 0; d < 16; d++) {
      const map = ship.maps.of(record.streams[d])
      if (map) expect(map.cells.length).toBe(map.height * 40)
    }
  })

  it('should give the decks\' waypoints and the start points by place', () => {
    const counts = record.decks.map((deck) => ship.waypoints.of(deck.waypoints).count)
    expect(Math.max(...counts)).toBeGreaterThan(0)
    expect(ship.stops.of(record.tables[0]).startsLength).toBeGreaterThan(0)
  })

  it('should give each deck\'s first listed thing, and none with no ship', () => {
    expect(ship.listed(record.at)).toEqual(record.decks.map((d) => d.listed))
    expect(ship.listed(0)).toEqual([])
  })

  it('should keep every deck\'s listed things, and the entry before each list', () => {
    for (const deck of record.decks) expect(() => ship.listings.of(deck.listed - 4)).not.toThrow()
  })
})
