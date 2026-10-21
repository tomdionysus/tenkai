import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalStrips } from '../tools/original/OriginalStrips.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import { ContactStrips } from '../tools/original/ContactStrips.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalStrips', () => {
  let memory: Memory
  let reader: OriginalStrips

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalStrips({ memory, names })
  })

  it('should write the contact strips and read them back the same', () => {
    const across = Array.from({ length: ContactStrips.ACROSS }, (_, i) => i)
    const down = Array.from({ length: ContactStrips.DOWN }, (_, i) => 0x80000000 + i)
    reader.write({ across, down })
    expect(reader.read()).toEqual({ across, down })
  })
})
