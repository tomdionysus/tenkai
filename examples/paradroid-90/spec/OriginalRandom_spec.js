import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalRandom } from '../tools/original/OriginalRandom.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalRandom', () => {
  let memory, reader

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalRandom({ memory, names })
  })

  it('should read the taps, the table, the sequence and the noise walk', () => {
    memory.setWord(names.at('randomTaps'), 0x10)
    memory.setWord(names.at('randomTaps') + 2, 0x20)
    memory.setWord(names.at('randomTaps') + 4, 0x30)
    memory.setWord(names.at('randomTable'), 0x1234)
    memory.setWord(names.at('randomTable') + 254, 0xbeef)
    memory.setWord(names.at('randomSequence'), 0x77)
    memory.setLong(names.at('noisePointer'), 0x40006)
    memory.setWord(0x40000, 0xaaaa)
    memory.setWord(0x40002, 0xbbbb)
    const r = reader.read()
    expect(r.taps).toEqual([0x10, 0x20, 0x30])
    expect(r.table.length).toBe(128)
    expect(r.table[0]).toBe(0x1234)
    expect(r.table[127]).toBe(0xbeef)
    expect(r.sequence).toBe(0x77)
    expect(r.noise.length).toBe(128)
    expect(r.noise.slice(0, 2)).toEqual([0xaaaa, 0xbbbb])
    expect(r.noiseAt).toBe(6)
  })

  it('should write the taps, the table and the sequence back', () => {
    const table = Array.from({ length: 128 }, (_, i) => i * 3)
    reader.write({ taps: [1, 2, 3], table, sequence: 9 })
    const r = reader.read()
    expect(r.taps).toEqual([1, 2, 3])
    expect(r.table).toEqual(table)
    expect(r.sequence).toBe(9)
  })
})
