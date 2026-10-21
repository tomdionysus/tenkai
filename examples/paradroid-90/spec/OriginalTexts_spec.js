import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalTexts } from '../tools/original/OriginalTexts.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalTexts', () => {
  let memory, reader

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalTexts({ memory, names })
  })

  it('should write the written texts and read them back the same', () => {
    const spans = OriginalTexts.SPANS.map(([from, to]) => Array.from({ length: to - from }, (_, i) => i & 0xff))
    reader.write(spans)
    expect(reader.read()).toEqual(spans)
  })
})
