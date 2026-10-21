import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalPart } from '../tools/original/OriginalPart.js'
import { Memory } from '../tools/original/Memory.js'
import { Names } from '../common/Names.js'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url))))

describe('OriginalPart', () => {
  let memory, part

  beforeEach(() => {
    memory = new Memory()
    part = new OriginalPart({ memory, names })
  })

  it('should give a named place', () => {
    expect(part.at('gameFlags')).toBe(names.at('gameFlags'))
  })

  it('should read a run of words', () => {
    memory.setWord(0x100, 1)
    memory.setWord(0x102, 0xffff)
    expect(part.words(0x100, 3)).toEqual([1, 0xffff, 0])
  })
})
