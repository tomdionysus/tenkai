import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalConsoles } from '../tools/original/OriginalConsoles.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalConsoles', () => {
  let memory: Memory
  let reader: OriginalConsoles

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalConsoles({ memory, names })
  })

  it('should write the consoles and read them back the same', () => {
    const values = { choice: 2, lights: [1, 0, 1, 0, 1], robotText: 0x3283a, letterShown: 0x41, databaseState: 3, robotShown: 0x2e, robotLast: 0xfffe, letterAt: 4 }
    reader.write(values)
    expect(reader.read()).toEqual(values)
  })
})
