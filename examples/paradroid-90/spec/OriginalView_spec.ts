import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalView } from '../tools/original/OriginalView.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalView', () => {
  let memory: Memory
  let reader: OriginalView

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalView({ memory, names })
  })

  it('should read the ring\'s row from the map\'s place, none when it is 0', () => {
    expect(reader.read().ringRow).toBe(null)
    memory.setLong(names.at('deckMap'), 0x40000)
    memory.setLong(names.at('ringRow'), 0x40000 + 3 * 0xa0)
    expect(reader.read().ringRow).toBe(3)
  })

  it('should write a view and read it back the same', () => {
    memory.setLong(names.at('deckMap'), 0x40000)
    const values = reader.read()
    values.y = 0x120
    values.topLimit = 0xfff0
    values.ringRow = 7
    reader.write(values)
    expect(reader.read()).toEqual(values)
    values.ringRow = null
    reader.write(values)
    expect(memory.long(names.at('ringRow'))).toBe(0)
  })
})
