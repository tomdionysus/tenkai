import { describe, it, expect } from 'vitest'
import { ShipRecord } from '../common/ShipRecord.ts'
import { Memory } from '../tools/original/Memory.ts'
import { ShipRecordReader } from '../tools/original/ShipRecordReader.ts'

describe('ShipRecord', () => {
  const record = 0x10000
  const base = record + 0x1c
  const header = base + 0x400
  const decks = base + 0x1000

  const memory = () => {
    const m = new Memory()
    for (let i = 0; i < 6; i++) m.setLong(base + 0x0c + i * 4, 0x100 + i * 0x10)
    m.setLong(base + 8, header - base)
    let at = header
    const word = (v: number) => { m.setWord(at, v); at += 2 }
    word(2)
    word(0x0005)
    for (let i = 0; i < 8; i++) word(0x400 + i)
    for (let i = 0; i < 18; i++) word(i === 17 ? 0xfff0 : 0x100 + i * 0x20)
    for (let i = 0; i < 16; i++) word(20 + i)
    m.setWord(base + 0x24, 0x0bb8)
    for (let d = 0; d < 16; d++) {
      const deck = decks + d * 0x20
      m.setLong(base + 0x26 + d * 4, deck - base)
      m.setWord(deck + 0x18, 0x100 + d)
    }
    return m
  }

  it('should place its tables from its base', () => {
    const s = ShipRecordReader.read(memory(), record)
    expect(s.tables).toEqual([0, 1, 2, 3, 4, 5].map((i) => base + 0x100 + i * 0x10))
  })

  it('should read the band and the vertical pairing', () => {
    const s = ShipRecordReader.read(memory(), record)
    expect(s.band).toBe(2)
    expect(s.vertical).toBe(5)
  })

  it('should read the bands\' eight limits', () => {
    expect(ShipRecordReader.read(memory(), record).limits).toEqual([0x400, 0x401, 0x402, 0x403, 0x404, 0x405, 0x406, 0x407])
  })

  it('should place the eighteen streams from the header, signed', () => {
    const s = ShipRecordReader.read(memory(), record)
    expect(s.streams.length).toBe(18)
    expect(s.streams[0]).toBe(header + 0x100)
    expect(s.streams[16]).toBe(header + 0x100 + 16 * 0x20)
    expect(s.streams[17]).toBe(header - 0x10)
  })

  it('should read the sixteen decks\' heights', () => {
    const s = ShipRecordReader.read(memory(), record)
    expect(s.heights.length).toBe(16)
    expect(s.heights[0]).toBe(20)
    expect(s.heights[15]).toBe(35)
  })

  it('should read the raiders\' clock', () => {
    expect(ShipRecordReader.read(memory(), record).raiderClock).toBe(0x0bb8)
  })

  it('should decode its sixteen decks\' records', () => {
    const s = ShipRecordReader.read(memory(), record)
    expect(s.decks.length).toBe(16)
    expect(s.decks[0].at).toBe(decks)
    expect(s.decks[3].at).toBe(decks + 3 * 0x20)
    expect(s.decks[3].hum).toBe(0x103)
  })

  it('should give its values, and be made again from them', () => {
    const r = ShipRecordReader.read(memory(), record)
    expect(new ShipRecord(r.values()).values()).toEqual(r.values())
    expect(r.values().decks.length).toBe(16)
  })
})
