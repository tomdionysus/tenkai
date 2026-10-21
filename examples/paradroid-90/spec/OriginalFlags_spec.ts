import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFlags } from '../tools/original/OriginalFlags.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalFlags', () => {
  let memory: Memory
  let reader: OriginalFlags

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalFlags({ memory, names })
  })

  it('should read and write the four flag bytes', () => {
    reader.write([1, 2, 3, 0x80])
    expect(reader.read()).toEqual([1, 2, 3, 0x80])
    expect(memory.byte(names.at('displayFlags'))).toBe(2)
  })
})
