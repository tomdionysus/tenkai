import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalShip } from '../tools/original/OriginalShip.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalShip', () => {
  let memory: Memory
  let reader: OriginalShip

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalShip({ memory, names })
  })

  it('should write a ship and read it back the same', () => {
    const values = reader.read()
    values.palette = 3
    values.robotsLeft = 40
    values.record = 0x29800
    values.robots = values.robots.map((_, i) => i)
    values.tables = values.tables.map((_, i) => 0x30000 + i * 4)
    reader.write(values)
    expect(reader.read()).toEqual(values)
    expect(memory.word(names.at('robotsOnShip'))).toBe(40)
    expect(memory.word(names.at('robotsOnDeck') + 6)).toBe(3)
  })
})
