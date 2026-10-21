import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalFlags } from '../tools/original/OriginalFlags.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalFlags', () => {
  let memory, reader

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
