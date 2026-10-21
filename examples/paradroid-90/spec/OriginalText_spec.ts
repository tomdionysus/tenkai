import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalText } from '../tools/original/OriginalText.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalText', () => {
  let memory: Memory
  let reader: OriginalText

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalText({ memory, names })
  })

  it('should write the text cursor and read it back the same', () => {
    const values = reader.read()
    values.saved = 0x1234
    values.fontAt = 0x5678
    values.x = 40
    values.colours = values.colours.map((_, i) => i & 0xff)
    values.waves = values.waves.map((_, i) => i + 1)
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
