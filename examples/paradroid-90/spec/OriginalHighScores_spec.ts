import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalHighScores } from '../tools/original/OriginalHighScores.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import { Bcd } from '../common/Bcd.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalHighScores', () => {
  let memory: Memory
  let reader: OriginalHighScores

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalHighScores({ memory, names })
  })

  // Five records in a ring from the head, laid out in a given order
  const lay = (order: number[]) => {
    const head = names.at('hiScores')
    const records = [0, 1, 2, 3, 4].map((i) => head + 0x10 + i * 0x14)
    const ring = [head, ...order.map((i) => records[i]), head]
    memory.setLong(head, ring[1])
    for (let k = 1; k <= 5; k++) memory.setLong(ring[k], ring[k + 1])
    return records
  }

  it('should read the ring\'s records, lowest first', () => {
    const records = lay([2, 0, 1, 3, 4])
    records.forEach((a, i) => {
      memory.setLong(a + 8, Bcd.from((i + 1) * 1000))
      memory.setWord(a + 0x0c, i + 1)
      memory.setByte(a + 0x0e, 0x41 + i)
    })
    const scores = reader.read()
    expect(scores.map((e) => e.score)).toEqual([3000, 1000, 2000, 4000, 5000])
    expect(scores[0].ship).toBe(3)
    expect(scores[0].letters).toEqual([0x43, 0, 0])
  })

  it('should write entries into the records in address order, the ring following them', () => {
    lay([4, 3, 2, 1, 0])
    const entries = [1, 2, 3, 4, 5].map((n) => ({ score: n * 100, ship: n, letters: [0x41, 0x42, 0x43], rest: n }))
    reader.write(entries)
    expect(reader.read()).toEqual(entries)
    const head = names.at('hiScores')
    expect(memory.long(head)).toBe(head + 0x10)
    expect(memory.long(head + 4)).toBe(head + 0x10 + 4 * 0x14)
  })

  it('should stop at five records when the ring does not come back to the head', () => {
    expect(reader.read().length).toBe(5)
  })
})
