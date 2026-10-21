import { describe, it, expect } from 'vitest'
import { DeckRecord } from '../common/DeckRecord.ts'
import { Memory } from '../tools/original/Memory.ts'
import { DeckRecordReader } from '../tools/original/DeckRecordReader.ts'

describe('DeckRecord', () => {
  const at = 0x3000
  const memory = () => {
    const m = new Memory()
    m.setLong(at + 0x00, 0x100)
    m.setLong(at + 0x04, 0x200)
    m.setLong(at + 0x08, 0x300)
    m.setLong(at + 0x0c, 0x400)
    m.setLong(at + 0x10, 0x320)
    m.setLong(at + 0x14, 0x500)
    m.setWord(at + 0x18, 0x1234)
    return m
  }

  it('should keep its place', () => {
    expect(DeckRecordReader.read(memory(), at).at).toBe(at)
  })

  it('should place its waypoints from the record', () => {
    expect(DeckRecordReader.read(memory(), at).waypoints).toBe(at + 0x100)
  })

  it('should place the first thing listed from its own long', () => {
    expect(DeckRecordReader.read(memory(), at).listed).toBe(at + 4 + 0x200)
  })

  it('should place its three lists of robots from the record', () => {
    expect(DeckRecordReader.read(memory(), at).lists).toEqual([at + 0x300, at + 0x400, at + 0x320])
  })

  // As written, the second list's long and the name's are the same (both at $0c); whether the original's record
  // really shares them is not checked here
  it('should read its second list and its name from the same long', () => {
    const d = DeckRecordReader.read(memory(), at)
    expect(d.lists[1]).toBe(d.name)
  })

  it('should place its name and note from the record', () => {
    const d = DeckRecordReader.read(memory(), at)
    expect(d.name).toBe(at + 0x400)
    expect(d.note).toBe(at + 0x500)
  })

  it('should read its hum', () => {
    expect(DeckRecordReader.read(memory(), at).hum).toBe(0x1234)
  })

  it('should take a negative offset back before the record', () => {
    const m = memory()
    m.setLong(at + 0x14, -0x100)
    expect(DeckRecordReader.read(m, at).note).toBe(at - 0x100)
  })

  it('should give its values, and be made again from them', () => {
    const d = DeckRecordReader.read(memory(), at)
    expect(new DeckRecord(d.values())).toEqual(d)
  })
})
