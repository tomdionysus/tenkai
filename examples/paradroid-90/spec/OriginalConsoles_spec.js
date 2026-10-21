import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalConsoles } from '../tools/original/OriginalConsoles.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalConsoles', () => {
  let memory, reader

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
