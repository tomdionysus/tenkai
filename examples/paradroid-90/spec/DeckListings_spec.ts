import { describe, it, expect, beforeEach } from 'vitest'
import { DeckListings } from '../common/DeckListings.ts'
import { Memory } from '../tools/original/Memory.ts'
import { DeckListingsReader } from '../tools/original/DeckListingsReader.ts'

describe('DeckListings', () => {
  const LIST = 0x5000
  let data: Memory
  // Three entries: furniture at row 2, a robot in variants at row 3, a robot at row 9; then the end
  const entry = (at: number, row: number, column: number, type: number, bits: number) => {
    data.setByte(at, row)
    data.setByte(at + 1, column)
    data.setByte(at + 2, type)
    data.setByte(at + 3, bits)
  }
  beforeEach(() => {
    data = new Memory()
    entry(LIST, 2, 0x05, 0x10, 0x01)
    entry(LIST + 4, 3, 0x80 | 0x40 | 0x3f, 0x22, 0x80)
    entry(LIST + 8, 9, 0x80 | 0x07, 0x23, 0x00)
  })

  it('should take four bytes an entry, its bits the last', () => {
    expect(DeckListings.SIZE).toBe(4)
    expect(DeckListings.BITS).toBe(3)
  })

  it('should read an entry\'s row, column and type', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    expect(l.row(LIST + 4)).toBe(3)
    expect(l.column(LIST + 4)).toBe(0x3f)
    expect(l.type(LIST + 4)).toBe(0x22)
  })

  it('should say whether an entry is a robot and comes in variants', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    expect(l.robot(LIST)).toBe(false)
    expect(l.variants(LIST)).toBe(false)
    expect(l.robot(LIST + 4)).toBe(true)
    expect(l.variants(LIST + 4)).toBe(true)
    expect(l.robot(LIST + 8)).toBe(true)
    expect(l.variants(LIST + 8)).toBe(false)
  })

  it('should give a list\'s entries up to the row of nought', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    expect(l.entries(LIST)).toEqual([LIST, LIST + 4, LIST + 8])
    expect(l.entries(LIST + 12)).toEqual([])
  })

  it('should give an entry\'s bits from the data until they are set', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    expect(l.bits(LIST + 4)).toBe(0x80)
    l.setBits(LIST + 4, 0x1c3)
    expect(l.bits(LIST + 4)).toBe(0xc3)
    expect(data.byte(LIST + 4 + 3)).toBe(0x80)
  })

  it('should keep bits set to nought rather than fall back to the data', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    l.setBits(LIST, 0)
    expect(l.bits(LIST)).toBe(0)
  })

  it('should start from the bits given, keyed by place', () => {
    const l = new DeckListings(DeckListingsReader.entries(data), { [LIST + 8]: 0x44 })
    expect(l.bits(LIST + 8)).toBe(0x44)
    expect(l.bits(LIST)).toBe(0x01)
  })

  it('should give no census for no decks', () => {
    expect(new DeckListings(DeckListingsReader.entries(data)).census([])).toEqual([])
  })

  it('should walk every deck\'s entries for their bits, from each deck\'s first entry', () => {
    const l = new DeckListings(DeckListingsReader.entries(data))
    l.setBits(LIST + 8, 0x02)
    expect(l.census([LIST, LIST + 12])).toEqual([[0x01, 0x80, 0x02], []])
  })
})
