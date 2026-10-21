import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalStrips } from '../tools/original/OriginalStrips.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'
import { ContactStrips } from '../tools/original/ContactStrips.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalStrips', () => {
  let memory, reader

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
