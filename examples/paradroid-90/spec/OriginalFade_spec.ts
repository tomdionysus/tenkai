import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFade } from '../tools/original/OriginalFade.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalFade', () => {
  let memory: Memory
  let reader: OriginalFade

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalFade({ memory, names })
  })

  it('should write a fade and read it back the same', () => {
    const values = { step: 0xfff0, level: 128, target: 255, palette: 0x1234 }
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
