import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalPalettes } from '../tools/original/OriginalPalettes.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalPalettes', () => {
  let memory: Memory
  let reader: OriginalPalettes

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalPalettes({ memory, names })
  })

  it('should read the four palettes and write the shown one', () => {
    memory.setLong(names.at('deckPalette'), 0x100)
    memory.setLong(names.at('deckPalette') + 4, 0x200)
    memory.setLong(names.at('clearPalette'), 0x300)
    reader.write({ shown: 0x400 })
    expect(reader.read()).toEqual({ shown: 0x400, deck: 0x100, other: 0x200, cleared: 0x300 })
  })
})
