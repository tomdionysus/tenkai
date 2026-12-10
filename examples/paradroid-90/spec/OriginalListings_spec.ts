import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalListings } from '../tools/original/OriginalListings.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData, ShipJson } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

/** The original's memory is not in the repository (the README says how it is made): a clone without it skips its spec. */
const chip = new URL('../data/start/chip.bin', import.meta.url)

describe('OriginalListings', () => {
  let memory: Memory
  let reader: OriginalListings

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalListings({ memory, names })
  })

  it('should list no entries when no ship is in play', () => {
    expect(reader.read()).toEqual([])
    expect(reader.places().size).toBe(0)
    expect(reader.bits()).toEqual({})
  })

  it.skipIf(!fs.existsSync(chip))('should read every listed entry\'s bits of the ship in play, by place', () => {
    const start = fs.readFileSync(chip)
    const exported = JSON.parse(fs.readFileSync(new URL('../data/ship.json', import.meta.url), 'utf8')) as ShipJson
    const record = exported.records[0]
    memory = new Memory({ chip: start })
    memory.setLong(names.at('currentShip'), record.at)
    const bits = new OriginalListings({ memory, names }).bits()
    const first = record.decks[0].listed
    expect(bits[first]).toBe(memory.byte(first + 3))
    expect(Object.keys(bits).length).toBe(new OriginalListings({ memory, names }).places().size)
  })
})
