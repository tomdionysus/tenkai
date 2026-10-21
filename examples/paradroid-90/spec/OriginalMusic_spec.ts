import { describe, it, expect, beforeEach } from 'vitest'
import fs from 'fs'
import { OriginalMusic } from '../tools/original/OriginalMusic.ts'
import { Memory } from '../tools/original/Memory.ts'
import { Names } from '../common/Names.ts'
import type { NamesData } from '../common/types.ts'

const names = new Names(JSON.parse(fs.readFileSync(new URL('../data/names.json', import.meta.url), 'utf8')) as NamesData)

describe('OriginalMusic', () => {
  let memory: Memory
  let reader: OriginalMusic

  beforeEach(() => {
    memory = new Memory()
    reader = new OriginalMusic({ memory, names })
  })

  it('should read the music\'s words', () => {
    memory.setWord(names.at('music'), 3)
    memory.setByte(names.at('musicPlaying'), 1)
    expect(reader.read()).toEqual({ number: 3, volumeTarget: 0, volumeStep: 0, playing: 1 })
  })
})
