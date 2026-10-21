import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalScripts } from '../tools/original/OriginalScripts.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalScripts', () => {
  let memory: Memory
  let reader: OriginalScripts

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalScripts({ memory, names })
  })

  it('should write what the scripts share and read it back the same', () => {
    const values = { madeFrom: 0x1000, childMadeFrom: 0x2000, result: 0xffff, lastPick: 3, shared: 0x10, alarm: 5 }
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
