import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalText } from '../tools/original/OriginalText.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalText', () => {
  let memory, reader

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
