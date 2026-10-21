import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalTexts } from '../tools/original/OriginalTexts.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalTexts', () => {
  let memory: Memory
  let reader: OriginalTexts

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
